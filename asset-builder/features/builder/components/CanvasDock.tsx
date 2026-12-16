"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FilePlus2,
  Hand,
  LayoutGrid,
  Maximize2,
  MessageCircle,
  Maximize,
  Minimize,
  Redo2,
  Rows2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { useBuilderStore, ZOOM_MAX, ZOOM_MIN } from "../store/builderStore";
import { appAlert } from "../store/uiDialogStore";
import { notifyBuilderChromeResized } from "../utils/builderChrome";

const PILL =
  "pointer-events-auto flex h-11 items-center gap-0.5 rounded-2xl border border-zinc-200/90 bg-white px-1.5 text-zinc-800 shadow-lg shadow-zinc-950/10";

const ICON_BTN_BASE =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition disabled:pointer-events-none disabled:opacity-35";

const ICON_BTN =
  `${ICON_BTN_BASE} text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900`;

const ICON_BTN_ACTIVE =
  `${ICON_BTN_BASE} bg-app-accent text-app-accent-fg hover:bg-app-accent-hover hover:text-app-accent-fg`;

const DIVIDER = "mx-0.5 h-5 w-px shrink-0 bg-zinc-200";

function toggleBtnClass(active: boolean) {
  return active ? ICON_BTN_ACTIVE : ICON_BTN;
}

/** Layout guide modes for the dock button (email tiles and Email DAD). */
export type TileLayoutMode =
  | "off"
  | "all"
  | "hover"
  | "grid"
  | "badges"
  | "badges-hover";

/** Dashed layout outlines. */
export function layoutShowsGrid(mode: TileLayoutMode): boolean {
  return mode === "all" || mode === "hover" || mode === "grid";
}

/** Letter badges. Hover modes show them only while the pointer is over the region. */
export function layoutShowsBadges(mode: TileLayoutMode, hovered: boolean): boolean {
  if (mode === "all" || mode === "badges") return true;
  if (mode === "hover" || mode === "badges-hover") return hovered;
  return false;
}

export function layoutTracksHover(mode: TileLayoutMode): boolean {
  return mode === "hover" || mode === "badges-hover";
}

function layoutGuideOptions(badgeLabel: string): Array<{
  mode: TileLayoutMode;
  label: string;
  description: string;
}> {
  return [
    {
      mode: "all",
      label: "Grid + badges",
      description: `Grid and ${badgeLabel} badges are always visible.`,
    },
    {
      mode: "hover",
      label: "Grid + badges on hover",
      description: `Grid stays visible; ${badgeLabel} badges appear only while hovering.`,
    },
    {
      mode: "grid",
      label: "Show grid only",
      description: "Grid stays visible. Badges stay hidden.",
    },
    {
      mode: "badges",
      label: "Show badge only",
      description: `${badgeLabel} badges stay visible. Grid stays hidden.`,
    },
    {
      mode: "badges-hover",
      label: "Show badge on hover only",
      description: `${badgeLabel} badges appear only while hovering. Grid stays hidden.`,
    },
    {
      mode: "off",
      label: "Hide layout guides",
      description: "No grid and no badges.",
    },
  ];
}

export default function CanvasDock({
  onFit,
  handToolActive = false,
  onToggleHandTool,
  showPageControls = true,
  fullscreenTargetRef,
  tileLayoutMode = "off",
  onTileLayoutModeChange,
  layoutBadgeLabel = "B / C / S",
}: {
  onFit: () => void;
  handToolActive?: boolean;
  onToggleHandTool?: () => void;
  /** Undo/redo + page controls (Design mode). */
  showPageControls?: boolean;
  /** Element to put into browser fullscreen (canvas workspace). */
  fullscreenTargetRef?: RefObject<HTMLElement | null>;
  /** Email-tiles: layout guide mode (grid / B·C·S). */
  tileLayoutMode?: TileLayoutMode;
  onTileLayoutModeChange?: (mode: TileLayoutMode) => void;
  /** Badge names shown in the layout menu, such as "B / C / S". */
  layoutBadgeLabel?: string;
}) {
  const zoom = useBuilderStore((state) => state.zoom);
  const zoomIn = useBuilderStore((state) => state.zoomIn);
  const zoomOut = useBuilderStore((state) => state.zoomOut);
  const setZoom = useBuilderStore((state) => state.setZoom);
  const undo = useBuilderStore((state) => state.undo);
  const redo = useBuilderStore((state) => state.redo);
  const canUndo = useBuilderStore((state) => state.past.length > 0);
  const canRedo = useBuilderStore((state) => state.future.length > 0);
  const previewMode = useBuilderStore((state) => state.previewMode);
  const commentMode = useBuilderStore((state) => state.commentMode);
  const commentToolActive = useBuilderStore((state) => state.commentToolActive);
  const setCommentMode = useBuilderStore((state) => state.setCommentMode);
  const setCommentToolActive = useBuilderStore(
    (state) => state.setCommentToolActive
  );

  const pages = useBuilderStore((state) => state.document.pages);
  const components = useBuilderStore((state) => state.document.components);
  const activePageId = useBuilderStore((state) => state.document.activePageId);
  const pageArrangement = useBuilderStore(
    (state) => state.document.pageArrangement
  );
  const setActivePage = useBuilderStore((state) => state.setActivePage);
  const addPage = useBuilderStore((state) => state.addPage);
  const removePage = useBuilderStore((state) => state.removePage);
  const setPageArrangement = useBuilderStore(
    (state) => state.setPageArrangement
  );

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [layoutMenuPos, setLayoutMenuPos] = useState<{
    bottom: number;
    left: number;
  } | null>(null);
  const layoutMenuRef = useRef<HTMLDivElement>(null);
  const layoutButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sync = () => {
      const target = fullscreenTargetRef?.current ?? null;
      setIsFullscreen(Boolean(target && document.fullscreenElement === target));
      requestAnimationFrame(() => notifyBuilderChromeResized());
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [fullscreenTargetRef]);

  useLayoutEffect(() => {
    if (!layoutMenuOpen) {
      setLayoutMenuPos(null);
      return;
    }
    const update = () => {
      const btn = layoutButtonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      setLayoutMenuPos({
        // Sit above the button in viewport space (escapes overflow:hidden).
        bottom: window.innerHeight - rect.top + 8,
        left: rect.left + rect.width / 2,
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [layoutMenuOpen]);

  useEffect(() => {
    if (!layoutMenuOpen) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (layoutMenuRef.current?.contains(target)) return;
      if (layoutButtonRef.current?.contains(target)) return;
      setLayoutMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLayoutMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [layoutMenuOpen]);

  const toggleFullscreen = useCallback(async () => {
    const target = fullscreenTargetRef?.current;
    if (!target) return;
    try {
      if (document.fullscreenElement === target) {
        await document.exitFullscreen();
      } else if (!document.fullscreenElement) {
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
        await target.requestFullscreen();
      }
    } catch {
      // Browser may deny fullscreen without a gesture or policy support.
    }
  }, [fullscreenTargetRef]);

  const percent = Math.round(zoom * 100);

  const safePages =
    pages?.length > 0
      ? pages
      : [
        {
          id: activePageId || "page-1",
          name: "Page 1",
          components: components ?? [],
        },
      ];
  const safeActiveId = safePages.some((page) => page.id === activePageId)
    ? activePageId
    : safePages[0].id;
  const arrangement =
    pageArrangement === "horizontal" ? "horizontal" : "vertical";
  const activeIndex = Math.max(
    0,
    safePages.findIndex((page) => page.id === safeActiveId)
  );
  const pageCount = safePages.length;
  const showOrientation = showPageControls && pageCount > 1;

  const goPrevPage = () => {
    if (activeIndex <= 0) return;
    setActivePage(safePages[activeIndex - 1].id);
  };
  const goNextPage = () => {
    if (activeIndex >= pageCount - 1) return;
    setActivePage(safePages[activeIndex + 1].id);
  };

  const layoutMenu =
    layoutMenuOpen &&
    layoutMenuPos &&
    typeof document !== "undefined" &&
    createPortal(
      <div
        ref={layoutMenuRef}
        role="menu"
        aria-label="Layout guide options"
        className="pointer-events-auto fixed z-[300] w-64 -translate-x-1/2 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl shadow-zinc-950/15"
        style={{
          bottom: layoutMenuPos.bottom,
          left: layoutMenuPos.left,
        }}
      >
        {layoutGuideOptions(layoutBadgeLabel).map((option) => {
          const selected = tileLayoutMode === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              role="menuitemradio"
              aria-checked={selected}
              className={`flex w-full items-start gap-2 px-3 py-2.5 text-left transition hover:bg-zinc-50 ${selected ? "bg-zinc-50" : ""
                }`}
              onClick={() => {
                onTileLayoutModeChange?.(option.mode);
                setLayoutMenuOpen(false);
              }}
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                {selected ? (
                  <Check size={14} className="text-zinc-900" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-zinc-900">
                  {option.label}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                  {option.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>,
      document.body
    );

  return (
    <>
      {/* Top — history + pages (+ orientation when multi-page) */}
      {showPageControls && (
        <div
          data-canvas-dock-top
          className="pointer-events-none absolute left-1/2 top-3 z-[90] max-w-[calc(100%-1.5rem)] -translate-x-1/2"
        >
          <div
            role="toolbar"
            aria-label="Page and history controls"
            className={PILL}
          >
            <button
              type="button"
              title="Undo"
              aria-label="Undo"
              disabled={previewMode || !canUndo}
              onClick={undo}
              className={ICON_BTN}
            >
              <Undo2 size={16} />
            </button>
            <button
              type="button"
              title="Redo"
              aria-label="Redo"
              disabled={previewMode || !canRedo}
              onClick={redo}
              className={ICON_BTN}
            >
              <Redo2 size={16} />
            </button>

            <div className={DIVIDER} />

            <button
              type="button"
              title="Previous page"
              aria-label="Previous page"
              disabled={activeIndex <= 0}
              onClick={goPrevPage}
              className={ICON_BTN}
            >
              <ChevronLeft size={16} />
            </button>

            <label className="relative flex h-8 min-w-0 cursor-pointer items-center rounded-lg px-2 hover:bg-zinc-100">
              <select
                value={safeActiveId}
                onChange={(event) => setActivePage(event.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Select page"
              >
                {safePages.map((page, index) => (
                  <option key={page.id} value={page.id}>
                    {`Page ${index + 1} / ${pageCount}`}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none whitespace-nowrap text-xs font-semibold tabular-nums text-zinc-800">
                {`Page ${activeIndex + 1} / ${pageCount}`}
              </span>
              <ChevronDown
                size={14}
                className="pointer-events-none ml-1 shrink-0 text-zinc-400"
              />
            </label>

            <button
              type="button"
              title="Next page"
              aria-label="Next page"
              disabled={activeIndex >= pageCount - 1}
              onClick={goNextPage}
              className={ICON_BTN}
            >
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              title={
                arrangement === "horizontal"
                  ? "Add page to the right"
                  : "Add page below"
              }
              aria-label="Add page"
              onClick={() =>
                addPage(arrangement === "horizontal" ? "right" : "below")
              }
              className={ICON_BTN}
            >
              <FilePlus2 size={16} />
            </button>

            <button
              type="button"
              title="Delete page"
              aria-label="Delete page"
              onClick={async () => {
                if (pageCount <= 1) {
                  await appAlert("You need at least one page.", "Pages");
                  return;
                }
                removePage(safeActiveId);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-red-600"
            >
              <Trash2 size={16} />
            </button>

            {showOrientation && (
              <>
                <div className={DIVIDER} />
                <span className="hidden whitespace-nowrap px-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500 sm:inline">
                  Arrange
                </span>
                <button
                  type="button"
                  title="Arrange pages vertically (stacked)"
                  aria-label="Arrange pages vertically"
                  aria-pressed={arrangement === "vertical"}
                  onClick={() => setPageArrangement("vertical")}
                  className={toggleBtnClass(arrangement === "vertical")}
                >
                  <Rows2 size={16} />
                </button>
                <button
                  type="button"
                  title="Arrange pages horizontally (side by side)"
                  aria-label="Arrange pages horizontally"
                  aria-pressed={arrangement === "horizontal"}
                  onClick={() => setPageArrangement("horizontal")}
                  className={toggleBtnClass(arrangement === "horizontal")}
                >
                  <Columns2 size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom — pan + zoom + fullscreen */}
      <div
        data-canvas-dock
        className="pointer-events-none absolute bottom-4 left-1/2 z-[90] max-w-[calc(100%-1.5rem)] -translate-x-1/2"
      >
        <div
          role="toolbar"
          aria-label="Canvas view controls"
          className={PILL}
          data-zoom-controls
        >
          <button
            type="button"
            title="Comment — click the page to drop a pin"
            aria-label="Comment"
            aria-pressed={commentToolActive}
            onClick={() => {
              if (commentToolActive) {
                setCommentToolActive(false);
                return;
              }
              if (!commentMode) {
                setCommentMode(true);
                return;
              }
              setCommentToolActive(true);
            }}
            className={toggleBtnClass(commentToolActive)}
          >
            <MessageCircle size={16} />
          </button>
          <div className={DIVIDER} />

          {onToggleHandTool ? (
            <>
              <button
                type="button"
                title="Hand tool (H) — pan the canvas"
                aria-label="Hand tool"
                aria-pressed={handToolActive}
                onClick={onToggleHandTool}
                className={toggleBtnClass(handToolActive)}
              >
                <Hand size={16} />
              </button>
              <div className={DIVIDER} />
            </>
          ) : null}

          {onTileLayoutModeChange ? (
            <>
              <button
                ref={layoutButtonRef}
                type="button"
                title="Layout guides"
                aria-label="Layout guides"
                aria-haspopup="menu"
                aria-expanded={layoutMenuOpen}
                aria-pressed={tileLayoutMode !== "off"}
                onClick={() => setLayoutMenuOpen((open) => !open)}
                className={toggleBtnClass(tileLayoutMode !== "off")}
              >
                <LayoutGrid size={16} />
              </button>
              <div className={DIVIDER} />
            </>
          ) : null}

          <button
            type="button"
            title="Zoom out"
            aria-label="Zoom out"
            disabled={zoom <= ZOOM_MIN}
            onClick={zoomOut}
            className={ICON_BTN}
          >
            <ZoomOut size={16} />
          </button>

          <button
            type="button"
            title="Reset to 100%"
            aria-label={`Zoom ${percent}%`}
            onClick={() => setZoom(1)}
            className="min-w-[2.75rem] rounded-lg px-1.5 py-1.5 text-center text-xs font-semibold tabular-nums text-zinc-800 hover:bg-zinc-100"
          >
            {percent}%
          </button>

          <button
            type="button"
            title="Zoom in"
            aria-label="Zoom in"
            disabled={zoom >= ZOOM_MAX}
            onClick={zoomIn}
            className={ICON_BTN}
          >
            <ZoomIn size={16} />
          </button>

          <div className={DIVIDER} />

          <button
            type="button"
            title="Fit to screen"
            aria-label="Fit to screen"
            onClick={onFit}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <Maximize2 size={14} />
            Fit
          </button>

          <div className={DIVIDER} />

          <button
            type="button"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-pressed={isFullscreen}
            disabled={!fullscreenTargetRef}
            onClick={() => void toggleFullscreen()}
            className={toggleBtnClass(isFullscreen)}
          >
            {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
      </div>

      {layoutMenu}
    </>
  );
}
