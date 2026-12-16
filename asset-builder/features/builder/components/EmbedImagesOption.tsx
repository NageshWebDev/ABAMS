"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";

import type { BuilderDocument } from "../types";
import {
  type EmbedSizeEstimate,
  estimateDocumentEmbedSizes,
  estimateHtmlEmbedSizes,
  formatExportBytes,
} from "../utils/embedExportImages";
import { getEmailExportHtml } from "../utils/exportDocument";

export type EmbedPayloadKind = "html" | "json" | "email-html";

type EmbedImagesOptionProps = {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  document: BuilderDocument;
  /** How to build the payload used for size estimates. */
  payloadKind: EmbedPayloadKind;
  /** Optional HTML override (e.g. multi-page HTML export preview). */
  htmlPayload?: string | null;
};

function formatLabel(kind: EmbedPayloadKind): string {
  return kind === "json" ? "JSON" : "HTML";
}

function headline(
  kind: EmbedPayloadKind,
  estimate: EmbedSizeEstimate | null
): string {
  const label = formatLabel(kind);
  if (!estimate || estimate.remoteCount === 0) {
    return `Embedding makes the ${label} self-contained but much larger.`;
  }
  const n = estimate.remoteCount;
  return `Embedding ${n} remote image${n === 1 ? "" : "s"} makes the ${label} self-contained but much larger.`;
}

export default function EmbedImagesOption({
  enabled,
  onEnabledChange,
  document,
  payloadKind,
  htmlPayload = null,
}: EmbedImagesOptionProps) {
  const [estimate, setEstimate] = useState<EmbedSizeEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setEstimate(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        let next: EmbedSizeEstimate;
        if (payloadKind === "json") {
          next = await estimateDocumentEmbedSizes(document);
        } else {
          const html =
            htmlPayload ??
            (payloadKind === "email-html" || payloadKind === "html"
              ? await getEmailExportHtml(document)
              : "");
          next = await estimateHtmlEmbedSizes(html);
        }
        if (!cancelled) setEstimate(next);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setEstimate(null);
          setError(
            "Couldn’t calculate file size. Some images may be blocked (CORS)."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, document, payloadKind, htmlPayload]);

  return (
    <div className="mt-3 space-y-2">
      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-sm shadow-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900/20"
        />
        <span>
          <span className="block font-medium text-zinc-900">
            Embed images as base64
          </span>
          <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
            Convert CDN / URL images into the file so it works offline.
          </span>
        </span>
      </label>

      {enabled ? (
        <div
          className="rounded-xl border px-3 py-3"
          style={{
            backgroundColor: "#FFF9EA",
            borderColor: "#F0DFA8",
            color: "#3A3A2E",
          }}
        >
          <div className="flex gap-2">
            <AlertTriangle
              size={15}
              className="mt-0.5 shrink-0"
              style={{ color: "#8A5A0B" }}
              strokeWidth={2.25}
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="text-[12px] font-medium leading-snug">
                {loading
                  ? "Fetching images and calculating exact file size…"
                  : error
                    ? error
                    : headline(payloadKind, estimate)}
              </p>

              {!loading && !error && estimate ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div
                      className="rounded-lg border px-2.5 py-2"
                      style={{ borderColor: "#ECE3C4", backgroundColor: "#fff" }}
                    >
                      <p
                        className="text-[10px] font-medium leading-none"
                        style={{ color: "#8A8368" }}
                      >
                        Without embedding
                      </p>
                      <p
                        className="mt-1.5 text-[15px] font-semibold tabular-nums leading-none tracking-tight"
                        style={{ color: "#3A3A2E" }}
                      >
                        {formatExportBytes(estimate.withoutEmbedBytes)}
                      </p>
                    </div>
                    <div
                      className="rounded-lg border px-2.5 py-2"
                      style={{ borderColor: "#E0B24A", backgroundColor: "#fff" }}
                    >
                      <p
                        className="text-[10px] font-medium leading-none"
                        style={{ color: "#8A8368" }}
                      >
                        With embedding
                      </p>
                      <p
                        className="mt-1.5 text-[15px] font-semibold tabular-nums leading-none tracking-tight"
                        style={{ color: "#8A5A0B" }}
                      >
                        {formatExportBytes(estimate.withEmbedBytes)}
                      </p>
                    </div>
                  </div>
                  {estimate.failedCount > 0 ? (
                    <p
                      className="text-[10px] leading-snug"
                      style={{ color: "#8A8368" }}
                    >
                      {estimate.failedCount} image
                      {estimate.failedCount === 1 ? "" : "s"} couldn’t be
                      embedded and will stay as URL.
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
