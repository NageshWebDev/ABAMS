"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

import AssetMetadataForm from "@/features/builder/components/AssetMetadataForm";
import { appConfirm } from "@/features/builder/store/uiDialogStore";
import type { AssetType } from "@/features/builder/types";
import {
  type AssetMetadata,
  createDefaultMetadata,
  isMetadataEqual,
  languageToRegion,
  validateAssetMetadata,
} from "@/features/builder/utils/assetMetadata";

import { fetchAssetPackage, updateAssetPackage } from "./api";
import type { AssetPackage } from "./types";

function metadataFromPackage(pkg: AssetPackage): AssetMetadata {
  const asset =
    pkg.asset && typeof pkg.asset === "object"
      ? (pkg.asset as Record<string, unknown>)
      : {};
  const raw =
    pkg.metadata && typeof pkg.metadata === "object"
      ? (pkg.metadata as Partial<AssetMetadata>)
      : {};
  const assetId =
    typeof asset.id === "string" && asset.id
      ? asset.id
      : typeof raw.assetId === "string" && raw.assetId
        ? raw.assetId
        : String(pkg.id);
  const assetType =
    typeof asset.assetType === "string" ? (asset.assetType as AssetType) : "";
  const language = typeof asset.language === "string" ? asset.language : undefined;

  return {
    ...createDefaultMetadata({
      assetId,
      title: pkg.name,
      resourceType: assetType || null,
      language,
    }),
    ...raw,
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    coBranded: Boolean(raw.coBranded),
    campaignAsset: Boolean(raw.campaignAsset),
    assetId,
    title:
      (typeof raw.title === "string" && raw.title.trim()) || pkg.name || "Untitled Asset",
    resourceType: assetType || raw.resourceType || "",
  };
}

export default function PackageMetadataDrawer({
  packageId,
  onClose,
  onSaved,
}: {
  packageId: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pkg, setPkg] = useState<AssetPackage | null>(null);
  const [draft, setDraft] = useState<AssetMetadata | null>(null);
  const [baseline, setBaseline] = useState<AssetMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const errorRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    void fetchAssetPackage(packageId)
      .then((data) => {
        if (cancelled) return;
        const next = metadataFromPackage(data);
        setPkg(data);
        setDraft(next);
        setBaseline(JSON.parse(JSON.stringify(next)) as AssetMetadata);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load metadata");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [packageId]);

  const dirty = draft != null && baseline != null && !isMetadataEqual(draft, baseline);

  const requestClose = async () => {
    if (dirty) {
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
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") void requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleSave = async () => {
    if (!draft || !pkg || saving) return;
    const nextErrors = validateAssetMetadata({
      ...draft,
      title: draft.title.trim(),
    });
    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      requestAnimationFrame(() => {
        errorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      });
      return;
    }

    const title = draft.title.trim();
    const saved: AssetMetadata = {
      ...draft,
      title,
      updatedAt: new Date().toISOString(),
    };
    const asset =
      pkg.asset && typeof pkg.asset === "object"
        ? { ...(pkg.asset as Record<string, unknown>) }
        : null;
    if (!asset) {
      setErrors(["This package is missing asset.json."]);
      return;
    }
    asset.name = title;
    asset.language = saved.language;
    asset.region = languageToRegion(saved.language, saved.geo);

    setSaving(true);
    setErrors([]);
    try {
      await updateAssetPackage(pkg.id, {
        name: title,
        asset,
        metadata: saved,
      });
      onSaved();
      onClose();
    } catch (err) {
      setErrors([
        err instanceof Error ? err.message : "Could not save metadata. Please try again.",
      ]);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[80] flex justify-end">
      <button
        type="button"
        aria-label="Dismiss metadata drawer"
        className="pointer-events-auto absolute inset-0 bg-zinc-950/25 backdrop-blur-[1px]"
        onClick={() => void requestClose()}
      />
      <aside
        className="pointer-events-auto relative flex h-full w-full max-w-[500px] flex-col border-l border-zinc-200/80 bg-white shadow-[-12px_0_40px_rgba(24,24,27,0.08)]"
        role="dialog"
        aria-labelledby="package-metadata-title"
      >
        <div className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 border-b border-zinc-100 bg-white/95 px-5 py-4 backdrop-blur-sm">
          <div className="min-w-0 pt-0.5">
            <h2
              id="package-metadata-title"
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
            onClick={() => void requestClose()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X size={16} />
          </button>
        </div>

        <div ref={scrollRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {loading ? (
            <div className="flex h-40 items-center justify-center text-zinc-400">
              <Loader2 size={18} className="animate-spin" />
            </div>
          ) : loadError ? (
            <p className="text-[13px] text-app-danger">{loadError}</p>
          ) : draft ? (
            <AssetMetadataForm
              draft={draft}
              errors={errors}
              errorRef={errorRef}
              lockResourceType
              onChange={(patch) =>
                setDraft((current) => (current ? { ...current, ...patch } : current))
              }
              onAddTag={(tag) => {
                const cleaned = tag.trim();
                if (!cleaned) return;
                setDraft((current) => {
                  if (!current || current.tags.includes(cleaned)) return current;
                  return { ...current, tags: [...current.tags, cleaned] };
                });
              }}
              onRemoveTag={(tag) =>
                setDraft((current) =>
                  current
                    ? { ...current, tags: current.tags.filter((item) => item !== tag) }
                    : current
                )
              }
            />
          ) : null}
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
              onClick={() => void requestClose()}
              className="h-10 rounded-lg px-4 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading || saving || !draft}
              onClick={() => void handleSave()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-app-accent px-4 text-[13px] font-medium text-app-accent-fg shadow-sm transition hover:bg-app-accent-hover disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : null}
              Save metadata
            </button>
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
}
