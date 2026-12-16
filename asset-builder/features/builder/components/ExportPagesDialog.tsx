"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Download } from "lucide-react";

import type { BuilderDocument, BuilderPage } from "../types";
import type { ExportFormat } from "../store/exportHistoryStore";
import type { HtmlExportMode } from "../utils/exportDocument";
import EmbedImagesOption from "./EmbedImagesOption";

const FORMAT_LABEL: Record<
  Exclude<ExportFormat, "json" | "eml" | "for-ai">,
  string
> = {
  png: "PNG",
  jpg: "JPG",
  pdf: "PDF",
  html: "HTML",
};

export type ExportPagesConfirm = {
  pageIds: string[];
  htmlMode?: HtmlExportMode;
  embedImages?: boolean;
};

export default function ExportPagesDialog({
  open,
  format,
  pages,
  activePageId,
  document,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  format: Exclude<ExportFormat, "json" | "eml" | "for-ai">;
  pages: BuilderPage[];
  activePageId: string;
  document: BuilderDocument;
  onCancel: () => void;
  onConfirm: (result: ExportPagesConfirm) => void;
}) {
  const defaultIds = useMemo(() => {
    if (format === "png" || format === "jpg") {
      const active = pages.find((page) => page.id === activePageId);
      return active ? [active.id] : pages[0] ? [pages[0].id] : [];
    }
    return pages.map((page) => page.id);
  }, [activePageId, format, pages]);

  const [selected, setSelected] = useState<string[]>(defaultIds);
  const [htmlMode, setHtmlMode] = useState<HtmlExportMode>("single");
  const [embedImages, setEmbedImages] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setSelected(defaultIds);
      setHtmlMode("single");
      setEmbedImages(false);
    }
  }, [open, defaultIds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open || !mounted) return null;

  const allSelected =
    pages.length > 0 && selected.length === pages.length;
  const noneSelected = selected.length === 0;

  const toggle = (pageId: string) => {
    setSelected((prev) =>
      prev.includes(pageId)
        ? prev.filter((id) => id !== pageId)
        : [...prev, pageId]
    );
  };

  const hint =
    format === "png" || format === "jpg"
      ? selected.length > 1
        ? "Multiple pages download as a ZIP of images."
        : "Exports a single image of the selected page."
      : format === "pdf"
        ? "Selected pages become pages in one PDF (document order)."
        : htmlMode === "separate"
          ? selected.length > 1
            ? "Each page downloads as its own HTML file in a ZIP."
            : "Exports one HTML file for the selected page."
          : "All selected pages are combined into one HTML file.";

  return createPortal(
    <div className="builder-shell">
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Dismiss dialog"
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-pages-title"
        className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-zinc-950/10"
      >
        <div className="px-5 pt-5 pb-3">
          <div className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
              <Download size={18} />
            </div>
            <div className="min-w-0 pt-0.5">
              <h2
                id="export-pages-title"
                className="text-[15px] font-semibold tracking-tight text-zinc-950"
              >
                Export {FORMAT_LABEL[format]}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-zinc-600">
                Choose which pages to include.
              </p>
            </div>
          </div>
        </div>

        <div className="max-h-[min(70vh,560px)] overflow-y-auto px-5 pb-2">
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setSelected(
                  allSelected ? [] : pages.map((page) => page.id)
                )
              }
              className="text-xs font-medium text-zinc-600 hover:text-zinc-900"
            >
              {allSelected ? "Clear all" : "Select all"}
            </button>
            <span className="text-xs tabular-nums text-zinc-400">
              {selected.length}/{pages.length} selected
            </span>
          </div>

          <ul className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50/80 p-1.5">
            {pages.map((page, index) => {
              const checked = selected.includes(page.id);
              return (
                <li key={page.id}>
                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${
                      checked
                        ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200"
                        : "text-zinc-600 hover:bg-white/70"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(page.id)}
                      className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900/20"
                    />
                    <span className="font-medium">{`Page ${index + 1}`}</span>
                    {page.id === activePageId && (
                      <span className="rounded bg-zinc-900/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                        Active
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>

          {format === "html" && (
            <fieldset className="mt-3 space-y-1.5">
              <legend className="text-xs font-medium text-zinc-700">
                HTML file
              </legend>
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-sm transition ${
                  htmlMode === "single"
                    ? "border-zinc-300 bg-white shadow-sm"
                    : "border-transparent bg-zinc-50/80 text-zinc-600 hover:bg-white/70"
                }`}
              >
                <input
                  type="radio"
                  name="html-export-mode"
                  checked={htmlMode === "single"}
                  onChange={() => setHtmlMode("single")}
                  className="mt-0.5 h-4 w-4 border-zinc-300 text-zinc-900 focus:ring-zinc-900/20"
                />
                <span>
                  <span className="block font-medium text-zinc-900">
                    Single HTML
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                    One file with all selected pages.
                  </span>
                </span>
              </label>
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-sm transition ${
                  htmlMode === "separate"
                    ? "border-zinc-300 bg-white shadow-sm"
                    : "border-transparent bg-zinc-50/80 text-zinc-600 hover:bg-white/70"
                }`}
              >
                <input
                  type="radio"
                  name="html-export-mode"
                  checked={htmlMode === "separate"}
                  onChange={() => setHtmlMode("separate")}
                  className="mt-0.5 h-4 w-4 border-zinc-300 text-zinc-900 focus:ring-zinc-900/20"
                />
                <span>
                  <span className="block font-medium text-zinc-900">
                    Separate HTML
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                    One file per page
                    {selected.length > 1 ? " (ZIP download)" : ""}.
                  </span>
                </span>
              </label>
            </fieldset>
          )}

          {format === "html" ? (
            <EmbedImagesOption
              enabled={embedImages}
              onEnabledChange={setEmbedImages}
              document={document}
              payloadKind="html"
            />
          ) : null}

          <p className="mt-2.5 text-[11px] leading-snug text-zinc-400">
            {hint}
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-100 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={noneSelected}
            onClick={() => {
              const ordered = pages
                .filter((page) => selected.includes(page.id))
                .map((page) => page.id);
              onConfirm({
                pageIds: ordered,
                htmlMode: format === "html" ? htmlMode : undefined,
                embedImages: format === "html" ? embedImages : undefined,
              });
            }}
            className="h-9 rounded-lg bg-app-accent px-3.5 text-sm font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            Export
          </button>
        </div>
      </div>
    </div>
    </div>,
    window.document.body
  );
}
