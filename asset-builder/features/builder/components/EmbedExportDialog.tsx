"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download } from "lucide-react";

import type { BuilderDocument } from "../types";
import EmbedImagesOption, {
  type EmbedPayloadKind,
} from "./EmbedImagesOption";

export type EmbedExportConfirm = {
  embedImages: boolean;
};

const TITLE: Record<string, string> = {
  json: "Download JSON",
  eml: "Download .eml",
  "gmail-rich": "Copy for Gmail",
  "gmail-source": "Copy HTML source",
};

const SUBTITLE: Record<string, string> = {
  json: "Optional: embed CDN images as base64 in the JSON.",
  eml: "Optional: embed CDN images as base64 in the message.",
  "gmail-rich": "Optional: embed CDN images as base64 before copying.",
  "gmail-source": "Optional: embed CDN images as base64 before copying.",
};

const CONFIRM: Record<string, string> = {
  json: "Download",
  eml: "Download",
  "gmail-rich": "Copy",
  "gmail-source": "Copy",
};

export type EmbedExportKind =
  | "json"
  | "eml"
  | "gmail-rich"
  | "gmail-source";

function payloadKindFor(kind: EmbedExportKind): EmbedPayloadKind {
  return kind === "json" ? "json" : "email-html";
}

export default function EmbedExportDialog({
  open,
  kind,
  document,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  kind: EmbedExportKind;
  document: BuilderDocument;
  onCancel: () => void;
  onConfirm: (result: EmbedExportConfirm) => void;
}) {
  const [embedImages, setEmbedImages] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) setEmbedImages(false);
  }, [open, kind]);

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
        aria-labelledby="embed-export-title"
        className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-zinc-950/10"
      >
        <div className="px-5 pt-5 pb-3">
          <div className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
              <Download size={18} />
            </div>
            <div className="min-w-0 pt-0.5">
              <h2
                id="embed-export-title"
                className="text-[15px] font-semibold tracking-tight text-zinc-950"
              >
                {TITLE[kind]}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-zinc-600">
                {SUBTITLE[kind]}
              </p>
            </div>
          </div>
        </div>

        <div className="px-5 pb-2">
          <EmbedImagesOption
            enabled={embedImages}
            onEnabledChange={setEmbedImages}
            document={document}
            payloadKind={payloadKindFor(kind)}
          />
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
            onClick={() => onConfirm({ embedImages })}
            className="h-9 rounded-lg bg-app-accent px-3.5 text-sm font-medium text-app-accent-fg hover:bg-app-accent-hover"
          >
            {CONFIRM[kind]}
          </button>
        </div>
      </div>
    </div>
    </div>,
    window.document.body
  );
}
