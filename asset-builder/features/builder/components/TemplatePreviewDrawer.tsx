"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import type { StarterTemplate, TemplateCategory } from "../types";
import {
  clampZoom,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
} from "../store/builderStore";
import { useZoomPan } from "../hooks/useZoomPan";
import { getArtboardBackgroundStyle } from "../utils/artboardBackground";
import ButtonBlock from "./ButtonBlock";
import ImageBlock from "./ImageBlock";
import ShapeBlock from "./ShapeBlock";
import TextBlock from "./TextBlock";

const PREVIEW_PADDING = 28;

const CATEGORY_LABEL: Record<TemplateCategory, string> = {
  email: "Email",
  "email-tiles": "Email tiles",
  "email-dnd": "Simple email",
  "email-dad": "Email DAD",
  flyer: "Flyer",
  banner: "Banner",
  social: "Social",
  infographic: "Infographic",
  html: "HTML",
};

type TemplatePreviewDrawerProps = {
  template: StarterTemplate | null;
  onClose: () => void;
  onUse: (id: string) => void;
};

export default function TemplatePreviewDrawer({
  template,
  onClose,
  onUse,
}: TemplatePreviewDrawerProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [zoomMode, setZoomMode] = useState<"fit" | "manual">("fit");
  const {
    resetPan,
    panHandlers,
    contentStyle,
    scaleStyle,
    cursorClass,
  } = useZoomPan({ variant: "preview" });

  const contentWidth = template?.document.theme.contentWidth ?? 1;
  const contentHeight = template?.document.theme.contentHeight ?? 1;

  const fitToScreen = useCallback(() => {
    const el = viewportRef.current;
    if (!el || !template) return;

    const availableW = Math.max(0, el.clientWidth - PREVIEW_PADDING * 2);
    const availableH = Math.max(0, el.clientHeight - PREVIEW_PADDING * 2);
    if (availableW <= 0 || availableH <= 0) return;

    const scale = Math.min(
      availableW / contentWidth,
      availableH / contentHeight
    );
    setZoom(clampZoom(scale));
    setZoomMode("fit");
    resetPan();
  }, [contentHeight, contentWidth, resetPan, template]);

  useEffect(() => {
    if (!template) return;
    setZoomMode("fit");
    const id = requestAnimationFrame(() => fitToScreen());
    return () => cancelAnimationFrame(id);
  }, [template, fitToScreen]);

  useEffect(() => {
    if (!template) return;
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (zoomMode === "fit") fitToScreen();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [template, zoomMode, fitToScreen]);

  useEffect(() => {
    if (!template) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [template, onClose]);

  if (!template) return null;

  const { document: doc } = template;
  const scaledWidth = contentWidth * zoom;
  const scaledHeight = contentHeight * zoom;
  const layers = [...doc.components].sort(
    (a, b) => a.layout.zIndex - b.layout.zIndex
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Dismiss preview"
        className="pointer-events-auto absolute inset-0 bg-zinc-950/30 backdrop-blur-[1px] transition"
        onClick={onClose}
      />

      <aside
        className="pointer-events-auto relative flex h-full w-full max-w-[min(720px,100vw)] flex-col border-l border-zinc-200/80 bg-white shadow-[-16px_0_48px_rgba(24,24,27,0.12)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-preview-title"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-100 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              {CATEGORY_LABEL[template.category]}
            </p>
            <h2
              id="template-preview-title"
              className="mt-1 truncate text-[15px] font-semibold tracking-tight text-zinc-950"
            >
              {template.name}
            </h2>
            <p className="mt-1 text-[12px] leading-snug text-zinc-500">
              {template.description}
            </p>
          </div>
          <button
            type="button"
            title="Close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative min-h-0 flex-1 bg-zinc-100">
          <div
            ref={viewportRef}
            className={`flex h-full w-full items-center justify-center overflow-hidden ${cursorClass}`}
            style={{ padding: PREVIEW_PADDING }}
            {...panHandlers}
          >
            <div
              style={{
                width: scaledWidth,
                height: scaledHeight,
                flexShrink: 0,
                ...contentStyle(),
              }}
            >
              <div
                style={{
                  width: contentWidth,
                  height: contentHeight,
                  ...scaleStyle(zoom),
                }}
              >
                <div
                  className="relative overflow-hidden shadow-[0_16px_48px_rgba(24,24,27,0.18)] ring-1 ring-black/10"
                  style={{
                    width: contentWidth,
                    height: contentHeight,
                    ...getArtboardBackgroundStyle(doc.theme),
                  }}
                >
                  {layers.map((component) => (
                    <div
                      key={component.id}
                      className="pointer-events-none absolute"
                      style={{
                        left: component.layout.x,
                        top: component.layout.y,
                        width: component.layout.width,
                        height: component.layout.height,
                        zIndex: component.layout.zIndex,
                        transform: component.layout.rotation
                          ? `rotate(${component.layout.rotation}deg)`
                          : undefined,
                        transformOrigin: "center center",
                      }}
                    >
                      {component.type === "text" && (
                        <TextBlock {...component.props} />
                      )}
                      {component.type === "image" && (
                        <ImageBlock {...component.props} />
                      )}
                      {component.type === "button" && (
                        <ButtonBlock {...component.props} />
                      )}
                      {component.type === "shape" && (
                        <ShapeBlock
                          {...component.props}
                          width={component.layout.width}
                          height={component.layout.height}
                          markerKey={`preview-${component.id}`}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div
            data-zoom-controls
            className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2"
          >
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-zinc-700/80 bg-zinc-950/90 p-1 text-white shadow-xl backdrop-blur">
              <button
                type="button"
                title="Zoom out"
                disabled={zoom <= ZOOM_MIN}
                onClick={() => {
                  setZoomMode("manual");
                  setZoom((z) => clampZoom(z - ZOOM_STEP));
                }}
                className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                title="Reset to 100%"
                onClick={() => {
                  setZoomMode("manual");
                  setZoom(1);
                }}
                className="min-w-[3.25rem] rounded-md px-1.5 py-1.5 text-center text-xs font-semibold tabular-nums text-zinc-100 hover:bg-zinc-800"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                title="Zoom in"
                disabled={zoom >= ZOOM_MAX}
                onClick={() => {
                  setZoomMode("manual");
                  setZoom((z) => clampZoom(z + ZOOM_STEP));
                }}
                className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              >
                <ZoomIn size={16} />
              </button>
              <div className="mx-0.5 h-5 w-px bg-zinc-700" />
              <button
                type="button"
                title="Fit to screen"
                onClick={fitToScreen}
                className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium hover:bg-zinc-800 ${
                  zoomMode === "fit" ? "bg-zinc-800 text-white" : "text-zinc-200"
                }`}
              >
                <Maximize2 size={14} />
                Fit
              </button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-100 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg px-4 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onUse(template.id)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-app-accent px-4 text-[13px] font-medium text-app-accent-fg shadow-sm transition hover:bg-app-accent-hover"
          >
            Use template
            <ArrowRight size={14} />
          </button>
        </div>
      </aside>
    </div>
  );
}
