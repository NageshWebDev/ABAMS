"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ImagePlus, LayoutTemplate, Loader2, X } from "lucide-react";

import { createBlockTemplate } from "../blockTemplates/client";
import { BlockTemplateThumbnail } from "../blockTemplates/BlockTemplateThumbnail";
import { useBuilderStore } from "../store/builderStore";
import { useSaveBlockTemplateUi } from "../store/saveBlockTemplateUi";
import { appAlert } from "../store/uiDialogStore";
import { templateFromBlock } from "../utils/emailBlockTemplates";

const MAX_THUMB_EDGE = 480;
const MAX_THUMB_BYTES = 900_000;

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

/** Downscale large uploads so template JSON stays manageable. */
async function compressThumbnailDataUrl(dataUrl: string): Promise<string> {
  if (typeof window === "undefined") return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        1,
        MAX_THUMB_EDGE / Math.max(img.width, img.height)
      );
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      try {
        const jpeg = canvas.toDataURL("image/jpeg", 0.82);
        resolve(jpeg.length < dataUrl.length ? jpeg : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * App-shell modal host. Portaled to document.body with a z-index above
 * canvas chrome (sidebar z-120, floating bars z-220).
 */
export default function SaveBlockTemplateDialog() {
  const open = useSaveBlockTemplateUi((s) => s.open);
  const block = useSaveBlockTemplateUi((s) => s.block);
  const close = useSaveBlockTemplateUi((s) => s.close);
  const setEmailTilesLeftPanelOpen = useBuilderStore(
    (s) => s.setEmailTilesLeftPanelOpen
  );

  const [name, setName] = useState("Block template");
  const [description, setDescription] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [thumbBusy, setThumbBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setName("Block template");
    setDescription("");
    setThumbnailUrl(null);
    setThumbBusy(false);
    setError(null);
    setSaving(false);
    if (fileRef.current) fileRef.current.value = "";
    const t = window.setTimeout(() => {
      nameRef.current?.focus();
      nameRef.current?.select();
    }, 40);
    return () => window.clearTimeout(t);
  }, [open, block?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, close]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!mounted || !open || !block) return null;

  const trimmed = name.trim();
  const canSave = trimmed.length > 0 && !saving && !thumbBusy;

  const handleThumbnailFile = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose a PNG, JPG, WEBP, or GIF image.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Image is too large (max 8 MB). Try a smaller file.");
      return;
    }
    setThumbBusy(true);
    setError(null);
    try {
      const raw = await readImageAsDataUrl(file);
      const compressed = await compressThumbnailDataUrl(raw);
      if (compressed.length > MAX_THUMB_BYTES * 1.4) {
        setError(
          "Thumbnail is still too large after compress. Try a smaller image."
        );
        return;
      }
      setThumbnailUrl(compressed);
    } catch {
      setError("Could not read that image. Try another file.");
    } finally {
      setThumbBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const draft = templateFromBlock(block, trimmed);
      if (description.trim()) {
        draft.description = description.trim();
      }
      if (thumbnailUrl) {
        draft.thumbnailUrl = thumbnailUrl;
      }
      const saved = await createBlockTemplate(draft);
      close();
      setEmailTilesLeftPanelOpen(true);
      window.dispatchEvent(
        new CustomEvent("block-templates-changed", {
          detail: { openPanel: true },
        })
      );
      void appAlert(
        `“${saved.name}” was saved to blockTemplates/. Commit the new file to keep it permanently.`,
        "Template saved"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save block template"
      );
      setSaving(false);
    }
  };

  return createPortal(
    <div
      style={{ zIndex: 9999 }}
      className="fixed inset-0 flex items-center justify-center p-4"
      data-save-block-template-modal=""
    >
      <button
        type="button"
        aria-label="Dismiss dialog"
        disabled={saving}
        className="absolute inset-0"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.72)" }}
        onClick={() => {
          if (!saving) close();
        }}
      />

      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-block-template-title"
        onSubmit={(e) => void handleSubmit(e)}
        style={{
          width: "min(100%, 400px)",
          maxWidth: 400,
          minWidth: 0,
          boxSizing: "border-box",
        }}
        className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-black/40"
      >
        <div className="px-5 pt-5 pb-3">
          <div className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
              <LayoutTemplate size={18} />
            </div>
            <div className="min-w-0 pt-0.5">
              <h2
                id="save-block-template-title"
                className="text-[15px] font-semibold tracking-tight text-zinc-950"
              >
                Save block template
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-zinc-600">
                Reuse this block layout from the Templates panel.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3 px-5 pb-2">
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/80 p-2">
            <BlockTemplateThumbnail
              block={block}
              thumbnailUrl={thumbnailUrl}
              className="rounded-lg"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-zinc-500">
                Thumbnail
                <span className="ml-1 font-normal text-zinc-400">
                  (optional)
                </span>
              </span>
              {thumbnailUrl ? (
                <button
                  type="button"
                  disabled={saving || thumbBusy}
                  onClick={() => setThumbnailUrl(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 disabled:opacity-50"
                >
                  <X size={12} />
                  Use schematic
                </button>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={saving || thumbBusy}
              onChange={(e) => void handleThumbnailFile(e.target.files)}
            />
            <button
              type="button"
              disabled={saving || thumbBusy}
              onClick={() => fileRef.current?.click()}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 bg-white text-[12px] font-medium text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:opacity-50"
            >
              {thumbBusy ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Preparing…
                </>
              ) : (
                <>
                  <ImagePlus size={14} />
                  {thumbnailUrl ? "Replace image" : "Upload thumbnail"}
                </>
              )}
            </button>
            <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
              Shown in the Templates list instead of the T / image schematic.
            </p>
          </div>

          <div>
            <label
              htmlFor="block-template-name"
              className="mb-1.5 block text-[12px] font-medium text-zinc-500"
            >
              Name
            </label>
            <input
              ref={nameRef}
              id="block-template-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="e.g. Hero with CTA"
              disabled={saving}
              className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="block-template-description"
              className="mb-1.5 block text-[12px] font-medium text-zinc-500"
            >
              Description
              <span className="ml-1 font-normal text-zinc-400">(optional)</span>
            </label>
            <textarea
              id="block-template-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Short note for your team"
              disabled={saving}
              className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[13px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5 disabled:opacity-60"
            />
          </div>

          {error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-[12px] leading-snug text-red-700">
              {error}
            </p>
          ) : (
            <p className="text-[11px] leading-snug text-zinc-400">
              Writes to{" "}
              <code className="rounded bg-zinc-100 px-1 py-px text-[10px] text-zinc-600">
                blockTemplates/
              </code>{" "}
              — commit the file to keep it permanently.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3">
          <button
            type="button"
            disabled={saving}
            onClick={close}
            className="h-9 rounded-lg px-3.5 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-app-accent px-3.5 text-[13px] font-medium text-app-accent-fg shadow-sm transition hover:bg-app-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Saving…
              </>
            ) : (
              "Save template"
            )}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
