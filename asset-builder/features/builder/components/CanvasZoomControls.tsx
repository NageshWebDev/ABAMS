"use client";

import { Hand, Maximize2, ZoomIn, ZoomOut } from "lucide-react";

import { useBuilderStore, ZOOM_MAX, ZOOM_MIN } from "../store/builderStore";

export default function CanvasZoomControls({
  onFit,
  handToolActive = false,
  onToggleHandTool,
}: {
  onFit: () => void;
  handToolActive?: boolean;
  onToggleHandTool?: () => void;
}) {
  const zoom = useBuilderStore((state) => state.zoom);
  const zoomIn = useBuilderStore((state) => state.zoomIn);
  const zoomOut = useBuilderStore((state) => state.zoomOut);
  const setZoom = useBuilderStore((state) => state.setZoom);

  const percent = Math.round(zoom * 100);

  return (
    <div
      data-zoom-controls
      className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white/95 p-1 text-zinc-900 shadow-xl backdrop-blur"
    >
      {onToggleHandTool ? (
        <>
          <button
            type="button"
            title="Hand tool (H) — pan the canvas"
            aria-pressed={handToolActive}
            onClick={onToggleHandTool}
            className={`flex h-8 w-8 items-center justify-center rounded-md transition ${
              handToolActive
                ? "bg-app-accent text-app-accent-fg"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <Hand size={16} />
          </button>
          <div className="mx-0.5 h-5 w-px bg-zinc-200" />
        </>
      ) : null}

      <button
        type="button"
        title="Zoom out"
        disabled={zoom <= ZOOM_MIN}
        onClick={zoomOut}
        className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
      >
        <ZoomOut size={16} />
      </button>

      <button
        type="button"
        title="Reset to 100%"
        onClick={() => setZoom(1)}
        className="min-w-[3.25rem] rounded-md px-1.5 py-1.5 text-center text-xs font-semibold tabular-nums text-zinc-800 hover:bg-zinc-100"
      >
        {percent}%
      </button>

      <button
        type="button"
        title="Zoom in"
        disabled={zoom >= ZOOM_MAX}
        onClick={zoomIn}
        className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
      >
        <ZoomIn size={16} />
      </button>

      <div className="mx-0.5 h-5 w-px bg-zinc-200" />

      <button
        type="button"
        title="Fit to screen"
        onClick={onFit}
        className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
      >
        <Maximize2 size={14} />
        Fit
      </button>
    </div>
  );
}
