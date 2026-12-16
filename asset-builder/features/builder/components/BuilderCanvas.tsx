"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { registerCanvasInsertPoint } from "../canvasInsertBridge";
import type { BuilderComponent, ComponentLayout } from "../types";
import { useBuilderStore } from "../store/builderStore";
import { useZoomPan } from "../hooks/useZoomPan";
import { BUILDER_CHROME_RESIZED_EVENT } from "../utils/builderChrome";
import { getArtboardBackgroundStyle } from "../utils/artboardBackground";
import { pageStackSize } from "../utils/pages";

import TextBlock from "./TextBlock";
import ImageBlock from "./ImageBlock";
import ButtonBlock from "./ButtonBlock";
import ShapeBlock from "./ShapeBlock";
import SelectionQuickMenu from "./SelectionQuickMenu";
import CanvasDock from "./CanvasDock";
import CommentPinLayer from "../comments/CommentPinLayer";
import { useCommentPinsOptional } from "../comments/CommentPinsProvider";
import { useCommentHandExclusive } from "../comments/useCommentHandExclusive";

const MIN_SIZE = 24;
const STAGE_PADDING = 40;
const PAGE_GAP = 48;
const SNAP_THRESHOLD_PX = 6;
const DRAG_ACTIVATION_PX = 4;

type HandlePosition =
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w";

const ALL_HANDLES: {
  id: HandlePosition;
  className: string;
  cursor: string;
}[] = [
  { id: "nw", className: "left-0 top-0 -translate-x-1/2 -translate-y-1/2", cursor: "nwse-resize" },
  { id: "n", className: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2", cursor: "ns-resize" },
  { id: "ne", className: "right-0 top-0 translate-x-1/2 -translate-y-1/2", cursor: "nesw-resize" },
  { id: "e", className: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2", cursor: "ew-resize" },
  { id: "se", className: "bottom-0 right-0 translate-x-1/2 translate-y-1/2", cursor: "nwse-resize" },
  { id: "s", className: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2", cursor: "ns-resize" },
  { id: "sw", className: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2", cursor: "nesw-resize" },
  { id: "w", className: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2", cursor: "ew-resize" },
];

type SnapGuides = { v: number[]; h: number[] };

function clampResize(
  handle: HandlePosition,
  start: ComponentLayout,
  dx: number,
  dy: number,
  canvasW: number,
  canvasH: number,
  options?: {
    widthOnly?: boolean;
    measuredHeight?: number;
    lockAspect?: boolean;
  }
): Pick<ComponentLayout, "x" | "y" | "width" | "height"> {
  let { x, y, width, height } = start;

  if (options?.widthOnly) {
    if (handle === "e" || handle === "ne" || handle === "se") {
      width = start.width + dx;
    }
    if (handle === "w" || handle === "nw" || handle === "sw") {
      width = start.width - dx;
      x = start.x + dx;
    }
    if (width < MIN_SIZE) {
      if (handle.includes("w")) {
        x = start.x + start.width - MIN_SIZE;
      }
      width = MIN_SIZE;
    }
    if (x < 0) {
      width += x;
      x = 0;
    }
    if (x + width > canvasW) {
      width = canvasW - x;
    }
    width = Math.max(MIN_SIZE, width);
    height = options.measuredHeight ?? height;
    if (y + height > canvasH) {
      height = Math.max(MIN_SIZE, canvasH - y);
    }
    return { x, y, width, height };
  }

  const fromLeft = handle.includes("w");
  const fromRight = handle.includes("e");
  const fromTop = handle === "n" || handle === "ne" || handle === "nw";
  const fromBottom = handle === "s" || handle === "se" || handle === "sw";
  const isCorner =
    (fromLeft || fromRight) && (fromTop || fromBottom);

  if (fromRight) width = start.width + dx;
  if (fromLeft) {
    width = start.width - dx;
    x = start.x + dx;
  }
  if (fromBottom) height = start.height + dy;
  if (fromTop) {
    height = start.height - dy;
    y = start.y + dy;
  }

  if (options?.lockAspect && start.height > 0) {
    const aspect = start.width / start.height;
    if (isCorner) {
      const nextH = Math.max(MIN_SIZE, width / aspect);
      if (fromTop) {
        y = start.y + start.height - nextH;
      }
      height = nextH;
    } else if (fromLeft || fromRight) {
      const nextH = Math.max(MIN_SIZE, width / aspect);
      y = start.y + (start.height - nextH) / 2;
      height = nextH;
    } else {
      const nextW = Math.max(MIN_SIZE, height * aspect);
      x = start.x + (start.width - nextW) / 2;
      width = nextW;
    }
  }

  if (width < MIN_SIZE) {
    if (fromLeft) x = start.x + start.width - MIN_SIZE;
    width = MIN_SIZE;
  }
  if (height < MIN_SIZE) {
    if (fromTop) y = start.y + start.height - MIN_SIZE;
    height = MIN_SIZE;
  }

  if (x < 0) {
    if (fromLeft) {
      width += x;
      x = 0;
    } else x = 0;
  }
  if (y < 0) {
    if (fromTop) {
      height += y;
      y = 0;
    } else y = 0;
  }
  if (x + width > canvasW) width = canvasW - x;
  if (y + height > canvasH) height = canvasH - y;

  return {
    x,
    y,
    width: Math.max(MIN_SIZE, width),
    height: Math.max(MIN_SIZE, height),
  };
}

function computeSnap(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasW: number,
  canvasH: number,
  others: BuilderComponent[],
  threshold: number
): { x: number; y: number; guides: SnapGuides } {
  const guides: SnapGuides = { v: [], h: [] };
  let nextX = x;
  let nextY = y;

  const cx = x + width / 2;
  const cy = y + height / 2;
  const xTargets = [0, canvasW / 2, canvasW];
  const yTargets = [0, canvasH / 2, canvasH];

  for (const other of others) {
    xTargets.push(
      other.layout.x,
      other.layout.x + other.layout.width / 2,
      other.layout.x + other.layout.width
    );
    yTargets.push(
      other.layout.y,
      other.layout.y + other.layout.height / 2,
      other.layout.y + other.layout.height
    );
  }

  const selfX = [x, cx, x + width];
  const selfY = [y, cy, y + height];

  let bestDx = threshold + 1;
  let bestDy = threshold + 1;
  let snapVx: number | null = null;
  let snapHy: number | null = null;

  for (const sx of selfX) {
    for (const tx of xTargets) {
      const d = Math.abs(sx - tx);
      if (d < bestDx) {
        bestDx = d;
        nextX = x + (tx - sx);
        snapVx = tx;
      }
    }
  }

  for (const sy of selfY) {
    for (const ty of yTargets) {
      const d = Math.abs(sy - ty);
      if (d < bestDy) {
        bestDy = d;
        nextY = y + (ty - sy);
        snapHy = ty;
      }
    }
  }

  if (snapVx != null && bestDx <= threshold) guides.v.push(snapVx);
  if (snapHy != null && bestDy <= threshold) guides.h.push(snapHy);

  return {
    x: Math.min(Math.max(0, nextX), Math.max(0, canvasW - width)),
    y: Math.min(Math.max(0, nextY), Math.max(0, canvasH - height)),
    guides,
  };
}

interface CanvasItemProps {
  component: BuilderComponent;
  others: BuilderComponent[];
  selected: boolean;
  editing: boolean;
  previewMode: boolean;
  canvasWidth: number;
  canvasHeight: number;
  zoom: number;
  onGuides: (guides: SnapGuides) => void;
  onDraggingChange: (dragging: boolean) => void;
}

function CanvasItem({
  component,
  others,
  selected,
  editing,
  previewMode,
  canvasWidth,
  canvasHeight,
  zoom,
  onGuides,
  onDraggingChange,
}: CanvasItemProps) {
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const setEditingComponent = useBuilderStore(
    (state) => state.setEditingComponent
  );
  const updateLayout = useBuilderStore((state) => state.updateLayout);
  const updateComponent = useBuilderStore((state) => state.updateComponent);
  const checkpointHistory = useBuilderStore(
    (state) => state.checkpointHistory
  );
  const textEditCheckpointed = useRef(false);

  const locked = Boolean(component.locked);
  const canDrag = selected && !previewMode && !editing && !locked;

  const handles = ALL_HANDLES;

  const onResizePointerDown = useCallback(
    (handle: HandlePosition, event: React.PointerEvent) => {
      if (locked || previewMode || editing) return;
      event.preventDefault();
      event.stopPropagation();

      const startLayout = { ...component.layout };
      const startX = event.clientX;
      const startY = event.clientY;
      const scale = zoom || 1;
      checkpointHistory();

      const onMove = (moveEvent: PointerEvent) => {
        const dx = (moveEvent.clientX - startX) / scale;
        const dy = (moveEvent.clientY - startY) / scale;

        const lockAspect =
          moveEvent.shiftKey &&
          (component.type === "shape" ||
            component.type === "image" ||
            component.type === "button");

        updateLayout(
          component.id,
          clampResize(
            handle,
            startLayout,
            dx,
            dy,
            canvasWidth,
            canvasHeight,
            { lockAspect }
          ),
          { recordHistory: false }
        );
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [
      canvasHeight,
      canvasWidth,
      checkpointHistory,
      component,
      editing,
      locked,
      previewMode,
      updateLayout,
      zoom,
    ]
  );

  const onRotatePointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (locked || previewMode || editing) return;
      event.preventDefault();
      event.stopPropagation();

      const target = (event.currentTarget as HTMLElement).closest(
        "[data-component-id]"
      ) as HTMLElement | null;
      if (!target) return;

      const rect = target.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const startAngle = Math.atan2(event.clientY - cy, event.clientX - cx);
      const startRotation = component.layout.rotation || 0;
      checkpointHistory();

      const onMove = (moveEvent: PointerEvent) => {
        const angle = Math.atan2(moveEvent.clientY - cy, moveEvent.clientX - cx);
        let degrees =
          startRotation + ((angle - startAngle) * 180) / Math.PI;
        if (moveEvent.shiftKey) {
          degrees = Math.round(degrees / 15) * 15;
        }
        updateLayout(
          component.id,
          { rotation: Math.round(degrees * 10) / 10 },
          { recordHistory: false }
        );
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [
      checkpointHistory,
      component.id,
      component.layout.rotation,
      editing,
      locked,
      previewMode,
      updateLayout,
    ]
  );

  const onDragPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (!canDrag) return;
      if ((event.target as HTMLElement).closest("[data-resize-handle]")) {
        return;
      }
      if ((event.target as HTMLElement).closest("[data-rotate-handle]")) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const startClientX = event.clientX;
      const startClientY = event.clientY;
      const startLayout = { ...component.layout };
      const scale = zoom || 1;
      const snapThreshold = SNAP_THRESHOLD_PX / scale;
      let activated = false;

      const onMove = (moveEvent: PointerEvent) => {
        const dxScreen = moveEvent.clientX - startClientX;
        const dyScreen = moveEvent.clientY - startClientY;

        if (!activated) {
          if (Math.hypot(dxScreen, dyScreen) < DRAG_ACTIVATION_PX) return;
          activated = true;
          checkpointHistory();
          onDraggingChange(true);
        }

        const snapped = computeSnap(
          startLayout.x + dxScreen / scale,
          startLayout.y + dyScreen / scale,
          startLayout.width,
          startLayout.height,
          canvasWidth,
          canvasHeight,
          others,
          snapThreshold
        );
        onGuides(snapped.guides);
        updateLayout(
          component.id,
          { x: snapped.x, y: snapped.y },
          { recordHistory: false }
        );
      };

      const onUp = () => {
        if (activated) {
          onDraggingChange(false);
          onGuides({ v: [], h: [] });
        }
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [
      canDrag,
      canvasHeight,
      canvasWidth,
      checkpointHistory,
      component.id,
      component.layout,
      onDraggingChange,
      onGuides,
      others,
      updateLayout,
      zoom,
    ]
  );

  useEffect(() => {
    if (!editing) textEditCheckpointed.current = false;
  }, [editing]);

  return (
    <div
      data-component-id={component.id}
      onPointerDown={onDragPointerDown}
      onClick={(event) => {
        event.stopPropagation();
        if (!previewMode) {
          selectComponent(component.id);
        }
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (
          !previewMode &&
          !locked &&
          (component.type === "text" || component.type === "button")
        ) {
          textEditCheckpointed.current = false;
          setEditingComponent(component.id);
        }
      }}
      style={{
        position: "absolute",
        left: component.layout.x,
        top: component.layout.y,
        width: component.layout.width,
        height: component.layout.height,
        // Keep selection chrome (incl. height handles) above overlapping siblings.
        zIndex:
          selected && !previewMode
            ? Math.max(component.layout.zIndex, 10000)
            : component.layout.zIndex,
        cursor: canDrag ? "move" : "default",
        transform: component.layout.rotation
          ? `rotate(${component.layout.rotation}deg)`
          : undefined,
        transformOrigin: "center center",
        overflow: selected && !previewMode ? "visible" : undefined,
      }}
      className={`group ${editing ? "" : "select-none"} ${
        selected && !previewMode
          ? "ring-2 ring-app-accent ring-offset-2 ring-offset-transparent"
          : ""
      } ${locked ? "opacity-90" : ""}`}
    >
      {component.type === "text" && (
        <TextBlock
          {...component.props}
          editing={editing}
          onChangeText={(text) => {
            if (!textEditCheckpointed.current) {
              checkpointHistory();
              textEditCheckpointed.current = true;
            }
            updateComponent(component.id, { text }, { recordHistory: false });
          }}
          onFinishEditing={() => setEditingComponent(null)}
        />
      )}
      {component.type === "image" && <ImageBlock {...component.props} />}
      {component.type === "button" && (
        <ButtonBlock
          {...component.props}
          editing={editing}
          onChangeText={(text) => {
            if (!textEditCheckpointed.current) {
              checkpointHistory();
              textEditCheckpointed.current = true;
            }
            updateComponent(
              component.id,
              { text },
              { recordHistory: false }
            );
          }}
          onFinishEditing={() => setEditingComponent(null)}
        />
      )}
      {component.type === "shape" && (
        <ShapeBlock
          {...component.props}
          width={component.layout.width}
          height={component.layout.height}
          markerKey={component.id}
        />
      )}

      {selected && !previewMode && !editing && !locked && (
        <>
          <div className="pointer-events-none absolute -inset-px border border-app-accent" />
          <div
            data-rotate-handle
            role="presentation"
            title="Rotate"
            onPointerDown={onRotatePointerDown}
            onClick={(event) => event.stopPropagation()}
            className="absolute left-1/2 top-0 z-20 flex h-5 w-5 -translate-x-1/2 -translate-y-[28px] cursor-grab items-center justify-center active:cursor-grabbing"
          >
            <span className="absolute top-full h-3 w-px bg-app-accent" />
            <span className="h-3.5 w-3.5 rounded-full border-2 border-app-accent bg-white shadow-sm" />
          </div>
          {handles.map((handle) => (
            <div
              key={handle.id}
              data-resize-handle
              data-handle={handle.id}
              role="presentation"
              title={`Resize ${handle.id}`}
              onPointerDown={(event) =>
                onResizePointerDown(handle.id, event)
              }
              onClick={(event) => event.stopPropagation()}
              className={`absolute z-30 h-3 w-3 rounded-sm border-2 border-app-accent bg-white shadow-sm ${handle.className}`}
              style={{ cursor: handle.cursor }}
            />
          ))}
        </>
      )}

      {selected && !previewMode && locked && (
        <div className="pointer-events-none absolute -inset-px border border-dashed border-zinc-400" />
      )}
    </div>
  );
}

export default function BuilderCanvas() {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const canvasChromeRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const [guides, setGuides] = useState<SnapGuides>({ v: [], h: [] });
  const [isDragging, setIsDragging] = useState(false);

  const document = useBuilderStore((state) => state.document);
  const selectedComponentId = useBuilderStore(
    (state) => state.selectedComponentId
  );
  const editingComponentId = useBuilderStore(
    (state) => state.editingComponentId
  );
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const setEditingComponent = useBuilderStore(
    (state) => state.setEditingComponent
  );
  const updateLayout = useBuilderStore((state) => state.updateLayout);
  const removeComponent = useBuilderStore((state) => state.removeComponent);
  const duplicateComponent = useBuilderStore(
    (state) => state.duplicateComponent
  );
  const toggleLock = useBuilderStore((state) => state.toggleLock);
  const undo = useBuilderStore((state) => state.undo);
  const redo = useBuilderStore((state) => state.redo);
  const previewMode = useBuilderStore((state) => state.previewMode);
  const commentMode = useBuilderStore((state) => state.commentMode);
  const commentPins = useCommentPinsOptional();
  const zoom = useBuilderStore((state) => state.zoom);
  const applyFitZoom = useBuilderStore((state) => state.applyFitZoom);
  const designFitNonce = useBuilderStore((state) => state.designFitNonce);
  const setActivePage = useBuilderStore((state) => state.setActivePage);

  const {
    pan,
    setPanOffset,
    consumeDidPan,
    isPanning,
    spaceHeld,
    handToolActive,
    blockElementInteraction,
    toggleHandTool,
    setHandTool,
    panHandlers,
    contentStyle,
    scaleStyle,
    cursorClass,
  } = useZoomPan({
    variant: "builder",
    enabled: !editingComponentId,
  });
  useCommentHandExclusive(handToolActive, setHandTool);

  const contentWidth = document.theme.contentWidth;
  const contentHeight = document.theme.contentHeight;
  const pages = document.pages?.length
    ? document.pages
    : [
        {
          id: document.activePageId || "page-1",
          name: "Page 1",
          components: document.components,
        },
      ];
  const arrangement =
    document.pageArrangement === "horizontal" ? "horizontal" : "vertical";
  const stack = pageStackSize(
    pages.length,
    contentWidth,
    contentHeight,
    arrangement,
    PAGE_GAP
  );
  const activePageIndex = Math.max(
    0,
    pages.findIndex((page) => page.id === document.activePageId)
  );

  const selected = useMemo(
    () => document.components.find((c) => c.id === selectedComponentId),
    [document.components, selectedComponentId]
  );

  /** Fit the active page into the viewport (not the whole page stack). */
  const fitToScreen = useCallback(() => {
    const el = workspaceRef.current;
    if (!el) return;

    const availableW = Math.max(0, el.clientWidth - STAGE_PADDING * 2);
    const availableH = Math.max(0, el.clientHeight - STAGE_PADDING * 2);
    if (availableW <= 0 || availableH <= 0) return;

    const scale = Math.min(
      availableW / contentWidth,
      availableH / contentHeight
    );
    applyFitZoom(scale);

    const pageLeft =
      arrangement === "horizontal"
        ? activePageIndex * (contentWidth + PAGE_GAP)
        : 0;
    const pageTop =
      arrangement === "vertical"
        ? activePageIndex * (contentHeight + PAGE_GAP)
        : 0;
    const dx =
      pageLeft + contentWidth / 2 - stack.width / 2;
    const dy =
      pageTop + contentHeight / 2 - stack.height / 2;
    setPanOffset({ x: -dx * scale, y: -dy * scale });
  }, [
    activePageIndex,
    applyFitZoom,
    arrangement,
    contentHeight,
    contentWidth,
    setPanOffset,
    stack.height,
    stack.width,
  ]);

  // Fit active page when document / page / layout changes.
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      fitToScreen();
    };
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(run);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [
    document.assetType,
    document.id,
    document.activePageId,
    contentWidth,
    contentHeight,
    pages.length,
    arrangement,
    fitToScreen,
  ]);

  // Entering Design mode: Fit after layout from Code remount.
  useEffect(() => {
    if (designFitNonce === 0) return;
    selectComponent(null);
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (cancelled) return;
        fitToScreen();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [designFitNonce, fitToScreen, selectComponent]);

  // Re-fit only when main-nav chrome width changes and user is in Fit mode.
  useEffect(() => {
    const onChromeResized = () => {
      if (useBuilderStore.getState().zoomMode !== "fit") return;
      requestAnimationFrame(() => fitToScreen());
    };
    window.addEventListener(BUILDER_CHROME_RESIZED_EVENT, onChromeResized);
    return () =>
      window.removeEventListener(BUILDER_CHROME_RESIZED_EVENT, onChromeResized);
  }, [fitToScreen]);

  // Mouse wheel / trackpad pinch → zoom (does not affect document coordinates).
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;

    const onWheel = (event: WheelEvent) => {
      // Don't steal scroll from nested editable fields.
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        target?.isContentEditable
      ) {
        return;
      }

      event.preventDefault();
      const { zoom: current, setZoom } = useBuilderStore.getState();
      // Trackpad pinch often arrives as ctrlKey + wheel; treat all stage wheel as zoom.
      const factor = Math.exp(-event.deltaY * 0.0018);
      setZoom(current * factor);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const compute = () => {
      const workspace = workspaceRef.current;
      const artboard = artboardRef.current;
      if (!workspace || !artboard) return null;

      const scale = zoom || 1;
      const ws = workspace.getBoundingClientRect();
      const ab = artboard.getBoundingClientRect();

      const viewLeft = (ws.left - ab.left) / scale;
      const viewTop = (ws.top - ab.top) / scale;
      const viewW = ws.width / scale;
      const viewH = ws.height / scale;

      const visibleLeft = Math.max(0, viewLeft);
      const visibleTop = Math.max(0, viewTop);
      const visibleRight = Math.min(contentWidth, viewLeft + viewW);
      const visibleBottom = Math.min(contentHeight, viewTop + viewH);

      if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) {
        return {
          x: Math.round(contentWidth / 2),
          y: Math.round(contentHeight / 2),
        };
      }

      return {
        x: Math.round((visibleLeft + visibleRight) / 2),
        y: Math.round((visibleTop + visibleBottom) / 2),
      };
    };

    registerCanvasInsertPoint(() => compute());
    return () => registerCanvasInsertPoint(null);
  }, [contentHeight, contentWidth, zoom]);

  useEffect(() => {
    if (previewMode) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        target?.isContentEditable
      ) {
        if (event.key === "Escape") {
          setEditingComponent(null);
        }
        return;
      }

      if (editingComponentId) {
        if (event.key === "Escape") {
          event.preventDefault();
          setEditingComponent(null);
        }
        return;
      }

      const meta = event.metaKey || event.ctrlKey;

      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }

      if (!selected) {
        if (event.key === "Escape") selectComponent(null);
        return;
      }

      if (selected.locked) {
        if (event.key === "Escape") {
          selectComponent(null);
          return;
        }
        if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault();
          removeComponent(selected.id);
        }
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        selectComponent(null);
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeComponent(selected.id);
        return;
      }

      if (meta && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateComponent(selected.id);
        return;
      }

      const step = event.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;
      if (event.key === "ArrowLeft") dx = -step;
      if (event.key === "ArrowRight") dx = step;
      if (event.key === "ArrowUp") dy = -step;
      if (event.key === "ArrowDown") dy = step;

      if (dx !== 0 || dy !== 0) {
        event.preventDefault();
        const maxX = Math.max(0, contentWidth - selected.layout.width);
        const maxY = Math.max(0, contentHeight - selected.layout.height);
        updateLayout(selected.id, {
          x: Math.min(maxX, Math.max(0, selected.layout.x + dx)),
          y: Math.min(maxY, Math.max(0, selected.layout.y + dy)),
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    contentHeight,
    contentWidth,
    duplicateComponent,
    editingComponentId,
    previewMode,
    redo,
    removeComponent,
    selectComponent,
    selected,
    setEditingComponent,
    undo,
    updateLayout,
  ]);

  const scaledWidth = stack.width * zoom;
  const scaledHeight = stack.height * zoom;

  return (
    <div ref={canvasChromeRef} className="relative h-full w-full min-h-0">
      <div
        ref={workspaceRef}
        className={`builder-stage flex h-full w-full items-center justify-center overflow-hidden ${cursorClass}`}
        style={{ padding: STAGE_PADDING }}
        {...panHandlers}
        onClick={() => {
          if (
            consumeDidPan() ||
            isPanning ||
            handToolActive ||
            spaceHeld
          ) {
            return;
          }
          if (commentMode) {
            commentPins?.closePanel();
            return;
          }
          if (!previewMode) {
            setEditingComponent(null);
            selectComponent(null);
          }
        }}
        onContextMenu={(event) => {
          if (spaceHeld || handToolActive || isPanning) event.preventDefault();
        }}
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
            className="relative"
            style={{
              width: stack.width,
              height: stack.height,
              ...scaleStyle(zoom),
            }}
          >
            {pages.map((page, pageIndex) => {
              const isActive = page.id === document.activePageId;
              const layers = isActive ? document.components : page.components;
              const top =
                arrangement === "vertical"
                  ? pageIndex * (contentHeight + PAGE_GAP)
                  : 0;
              const left =
                arrangement === "horizontal"
                  ? pageIndex * (contentWidth + PAGE_GAP)
                  : 0;

              return (
                <div
                  key={page.id}
                  className="absolute"
                  style={{
                    top,
                    left,
                    width: contentWidth,
                    height: contentHeight,
                  }}
                >
                  {!previewMode && (
                    <div
                      data-export-ignore="true"
                      className={`pointer-events-none absolute left-0 z-[60] -top-6 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        isActive
                          ? "bg-app-accent text-app-accent-fg"
                          : "bg-black/50 text-white/90"
                      }`}
                    >
                      Page {pageIndex + 1}
                    </div>
                  )}
                  <div
                    ref={isActive ? artboardRef : undefined}
                    data-export-page={page.id}
                    data-export-root={isActive ? true : undefined}
                    className={`absolute inset-0 shadow-[0_24px_80px_rgba(0,0,0,0.45)] ring-1 ${
                      isActive
                        ? "overflow-visible ring-app-accent/80"
                        : `${commentMode ? "overflow-visible" : "overflow-hidden"} ring-black/20 opacity-95`
                    } ${blockElementInteraction ? "pointer-events-none" : ""}`}
                    style={{
                      width: contentWidth,
                      height: contentHeight,
                      ...getArtboardBackgroundStyle(document.theme),
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (!isActive && !previewMode) {
                        setActivePage(page.id);
                      }
                    }}
                  >
                  {[...layers]
                    .sort((a, b) => a.layout.zIndex - b.layout.zIndex)
                    .map((component) =>
                      isActive ? (
                        <CanvasItem
                          key={component.id}
                          component={component}
                          others={layers.filter((c) => c.id !== component.id)}
                          selected={selectedComponentId === component.id}
                          editing={editingComponentId === component.id}
                          previewMode={previewMode}
                          canvasWidth={contentWidth}
                          canvasHeight={contentHeight}
                          zoom={zoom}
                          onGuides={setGuides}
                          onDraggingChange={setIsDragging}
                        />
                      ) : (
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
                            />
                          )}
                        </div>
                      )
                    )}

                  {isActive &&
                    guides.v.map((x) => (
                      <div
                        key={`v-${x}`}
                        className="pointer-events-none absolute top-0 z-50 w-px bg-pink-500"
                        style={{ left: x, height: contentHeight }}
                      />
                    ))}
                  {isActive &&
                    guides.h.map((y) => (
                      <div
                        key={`h-${y}`}
                        className="pointer-events-none absolute left-0 z-50 h-px bg-pink-500"
                        style={{ top: y, width: contentWidth }}
                      />
                    ))}
                  <CommentPinLayer pageKey={page.id} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <CanvasDock
        onFit={fitToScreen}
        handToolActive={handToolActive}
        onToggleHandTool={toggleHandTool}
        showPageControls={!previewMode}
        fullscreenTargetRef={canvasChromeRef}
      />

      {!previewMode &&
        selected &&
        !editingComponentId &&
        !isDragging &&
        !blockElementInteraction && (
        <SelectionQuickMenu
          componentId={selected.id}
          locked={Boolean(selected.locked)}
          layoutVersion={`${selected.layout.x}:${selected.layout.y}:${selected.layout.width}:${selected.layout.height}:${zoom}:${pan.x}:${pan.y}`}
          onDuplicate={() => duplicateComponent(selected.id)}
          onToggleLock={() => toggleLock(selected.id)}
          onDelete={() => removeComponent(selected.id)}
        />
      )}
    </div>
  );
}
