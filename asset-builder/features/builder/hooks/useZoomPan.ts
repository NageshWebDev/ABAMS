"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

export type PanOffset = { x: number; y: number };

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
};

export type UseZoomPanOptions = {
  /**
   * `preview` — drag anywhere to pan.
   * `builder` — Space / middle-mouse / Hand tool only (never moves elements).
   */
  variant?: "preview" | "builder";
  /** Optional: disable pan (e.g. while editing text). */
  enabled?: boolean;
};

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  const tag = el?.tagName?.toLowerCase();
  return (
    tag === "input" || tag === "textarea" || Boolean(el?.isContentEditable)
  );
}

/**
 * Viewport-only pan for zoomed canvases (does not touch document coordinates).
 */
export function useZoomPan(options: UseZoomPanOptions = {}) {
  const { variant = "preview", enabled = true } = options;
  const isBuilder = variant === "builder";

  const [pan, setPan] = useState<PanOffset>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [handToolActive, setHandToolActive] = useState(false);

  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef(pan);
  const pannedRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const handToolRef = useRef(false);
  panRef.current = pan;
  spaceHeldRef.current = spaceHeld;
  handToolRef.current = handToolActive;

  const handReady = spaceHeld || handToolActive;

  const resetPan = useCallback(() => {
    setPan({ x: 0, y: 0 });
  }, []);

  const setPanOffset = useCallback((next: PanOffset) => {
    setPan(next);
  }, []);

  const toggleHandTool = useCallback(() => {
    setHandToolActive((v) => !v);
  }, []);

  const setHandTool = useCallback((active: boolean) => {
    setHandToolActive(active);
  }, []);

  /** True if the last gesture moved enough to count as a pan (clears after read). */
  const consumeDidPan = useCallback(() => {
    const value = pannedRef.current;
    pannedRef.current = false;
    return value;
  }, []);

  useEffect(() => {
    if (!isBuilder) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;

      if (event.code === "Space" && !event.repeat) {
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }

      if (event.key.toLowerCase() === "h" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setHandToolActive((v) => !v);
        return;
      }

      if (event.key === "Escape" && handToolRef.current) {
        event.preventDefault();
        setHandToolActive(false);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpaceHeld(false);
    };

    const onBlur = () => setSpaceHeld(false);

    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [isBuilder]);

  const endPan = useCallback((pointerId?: number) => {
    if (
      pointerId != null &&
      dragRef.current &&
      dragRef.current.pointerId !== pointerId
    ) {
      return;
    }
    dragRef.current = null;
    setIsPanning(false);
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!enabled) return;

      const isMiddle = event.button === 1;
      const isLeft = event.button === 0;
      if (!isLeft && !isMiddle) return;

      const target = event.target as HTMLElement | null;
      const onChrome = Boolean(
        target?.closest(
          "[data-resize-handle], [data-rotate-handle], [data-zoom-controls]"
        )
      );

      const ready =
        !isBuilder ||
        isMiddle ||
        spaceHeldRef.current ||
        handToolRef.current;

      if (onChrome && !ready) return;
      if (!ready) return;

      event.preventDefault();
      event.stopPropagation();

      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: panRef.current.x,
        originY: panRef.current.y,
      };
      pannedRef.current = false;
      setIsPanning(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [enabled, isBuilder]
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 2) {
        pannedRef.current = true;
      }

      setPan({
        x: drag.originX + dx,
        y: drag.originY + dy,
      });
    },
    []
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (dragRef.current?.pointerId === event.pointerId) {
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          /* already released */
        }
      }
      endPan(event.pointerId);
    },
    [endPan]
  );

  // Block browser middle-click autoscroll / default middle behavior on the stage.
  useEffect(() => {
    if (!enabled) return;
    const blockAuxClick = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };
    window.addEventListener("auxclick", blockAuxClick, { capture: true });
    return () =>
      window.removeEventListener("auxclick", blockAuxClick, { capture: true });
  }, [enabled]);

  const panHandlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
  };

  const contentStyle = (): CSSProperties => ({
    transform: `translate(${pan.x}px, ${pan.y}px)`,
  });

  const scaleStyle = (zoom: number): CSSProperties => ({
    transform: `scale(${zoom})`,
    transformOrigin: "top left",
  });

  const cursorClass = !enabled
    ? ""
    : isPanning
      ? "cursor-grabbing"
      : handReady || !isBuilder
        ? "cursor-grab"
        : "";

  /** When true, artboard interactions (select/move) must be disabled. */
  const blockElementInteraction = isBuilder && (handReady || isPanning);

  return {
    pan,
    resetPan,
    setPanOffset,
    consumeDidPan,
    isPanning,
    spaceHeld,
    handToolActive,
    handReady,
    blockElementInteraction,
    toggleHandTool,
    setHandTool,
    panHandlers,
    contentStyle,
    scaleStyle,
    cursorClass,
  };
}
