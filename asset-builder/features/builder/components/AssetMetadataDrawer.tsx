"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import { assetTypes } from "../assetTypes";
import { useAssetMetadataStore } from "../store/assetMetadataStore";
import { useBuilderStore } from "../store/builderStore";
import { saveCurrentDocumentToLibrary } from "../store/savedDocumentsStore";
import { appConfirm } from "../store/uiDialogStore";
import { languageToRegion } from "../utils/assetMetadata";
import type { AssetType } from "../types";
import AssetMetadataForm from "./AssetMetadataForm";

export default function AssetMetadataDrawer() {
  const drawerOpen = useAssetMetadataStore((s) => s.drawerOpen);
  const draft = useAssetMetadataStore((s) => s.draft);
  const closeDrawer = useAssetMetadataStore((s) => s.closeDrawer);
  const updateDraft = useAssetMetadataStore((s) => s.updateDraft);
  const addDraftTag = useAssetMetadataStore((s) => s.addDraftTag);
  const removeDraftTag = useAssetMetadataStore((s) => s.removeDraftTag);
  const saveDraft = useAssetMetadataStore((s) => s.saveDraft);
  const isDraftDirty = useAssetMetadataStore((s) => s.isDraftDirty);
  const syncIdentityFromMetadata = useBuilderStore(
    (s) => s.syncIdentityFromMetadata
  );
  const convertAssetType = useBuilderStore((s) => s.convertAssetType);
  const builderAssetType = useBuilderStore((s) => s.document.assetType);

  const [errors, setErrors] = useState<string[]>([]);
  const errorRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!drawerOpen) {
      setErrors([]);
    }
  }, [drawerOpen]);

  if (!drawerOpen || !draft) return null;

  const typeLabel = (type: AssetType | "" | null) => {
    if (!type) return "Untitled type";
    return assetTypes.find((entry) => entry.type === type)?.name ?? type;
  };

  const handleResourceTypeChange = async (next: AssetType | "") => {
    if (!next) {
      updateDraft({ resourceType: "" });
      return;
    }

    const currentType = builderAssetType;
    if (next === draft.resourceType && next === currentType) {
      return;
    }

    if (currentType && next !== currentType) {
      const ok = await appConfirm(
        [
          `Change this asset from ${typeLabel(currentType)} to ${typeLabel(next)}?`,
          "",
          `The canvas will resize to the ${typeLabel(next)} default.`,
          "Layers stay on the canvas. Export formats (PDF, PNG, HTML, …) remain available for any type.",
          next === "email" ||
          currentType === "email" ||
          next === "email-tiles" ||
          currentType === "email-tiles" ||
          next === "email-dnd" ||
          currentType === "email-dnd"
            ? "\nNote: Email / Email tiles use specialized editors; other types use the free canvas."
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
        {
          title: "Change asset type",
          confirmLabel: "Change type",
        }
      );
      if (!ok) return;
      convertAssetType(next);
      const doc = useBuilderStore.getState().document;
      useAssetMetadataStore.getState().ensureForDocument({
        documentId: doc.id,
        title: draft.title || doc.name,
        resourceType: next,
        language: doc.language,
        region: doc.region,
      });
    }

    updateDraft({ resourceType: next });
  };

  const requestClose = async () => {
    if (isDraftDirty()) {
      const ok = await appConfirm(
        "You have unsaved metadata changes. Discard them?",
        {
          title: "Unsaved changes",
          confirmLabel: "Discard",
          tone: "danger",
        }
      );
      if (!ok) return;
    }
    closeDrawer();
  };

  const handleSave = () => {
    try {
      const nextErrors = saveDraft();
      if (nextErrors.length > 0) {
        setErrors(nextErrors);
        requestAnimationFrame(() => {
          errorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        });
        return;
      }
      setErrors([]);
      const saved = useAssetMetadataStore.getState().draft;
      if (saved) {
        syncIdentityFromMetadata({
          name: saved.title,
          language: saved.language,
          region: languageToRegion(saved.language, saved.geo),
        });
        const docType = useBuilderStore.getState().document.assetType;
        if (saved.resourceType && saved.resourceType !== docType) {
          convertAssetType(saved.resourceType as AssetType);
        }
      }
      saveCurrentDocumentToLibrary(useBuilderStore.getState().document);
      closeDrawer();
    } catch (error) {
      console.error(error);
      setErrors(["Could not save metadata. Please try again."]);
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-[200] flex justify-end">
      <button
        type="button"
        aria-label="Dismiss metadata drawer"
        className="pointer-events-auto absolute inset-0 bg-zinc-950/25 backdrop-blur-[1px] transition"
        onClick={requestClose}
      />

      <aside
        className="pointer-events-auto relative flex h-full w-full max-w-[500px] flex-col border-l border-zinc-200/80 bg-white shadow-[-12px_0_40px_rgba(24,24,27,0.08)]"
        role="dialog"
        aria-labelledby="asset-metadata-title"
      >
        <div className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 border-b border-zinc-100 bg-white/95 px-5 py-4 backdrop-blur-sm">
          <div className="min-w-0 pt-0.5">
            <h2
              id="asset-metadata-title"
              className="text-[15px] font-semibold tracking-tight text-zinc-950"
            >
              Asset metadata
            </h2>
            <p className="mt-1 text-[12px] leading-snug text-zinc-500">
              Describe, classify, and set rights for this asset. Canvas content
              is unchanged.
            </p>
          </div>
          <button
            type="button"
            title="Close"
            onClick={requestClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X size={16} />
          </button>
        </div>

        <div ref={scrollRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <AssetMetadataForm
            draft={draft}
            errors={errors}
            errorRef={errorRef}
            onChange={updateDraft}
            onAddTag={addDraftTag}
            onRemoveTag={removeDraftTag}
            onResourceTypeChange={(next) => void handleResourceTypeChange(next)}
          />
        </div>

        <div className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-2 border-t border-zinc-100 bg-white/95 px-5 py-3.5 backdrop-blur-sm">
          {errors.length > 0 && (
            <p className="text-[11px] text-app-danger">
              Required: title, language, and usage rights.
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="h-10 rounded-lg px-4 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-10 rounded-lg bg-app-accent px-4 text-[13px] font-medium text-app-accent-fg shadow-sm transition hover:bg-app-accent-hover"
            >
              Save metadata
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
