"use client";

import { useLayoutEffect, useState } from "react";
import { Copy, Lock, Trash2, Unlock } from "lucide-react";

type MenuPos = {
  left: number;
  top: number;
  place: "above" | "below";
};

export default function SelectionQuickMenu({
  componentId,
  locked,
  layoutVersion,
  onDuplicate,
  onToggleLock,
  onDelete,
}: {
  componentId: string;
  locked: boolean;
  /** Bumps when selection moves/resizes/zooms so the menu repositions. */
  layoutVersion: string;
  onDuplicate: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
}) {
  const [pos, setPos] = useState<MenuPos | null>(null);

  useLayoutEffect(() => {
    const el = window.document.querySelector(
      `[data-component-id="${componentId}"]`
    ) as HTMLElement | null;

    if (!el) {
      setPos(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const menuHeight = 40;
    const gap = 8;
    const place: "above" | "below" =
      rect.top < menuHeight + gap + 8 ? "below" : "above";

    const next: MenuPos = {
      left: rect.left + rect.width / 2,
      top: place === "above" ? rect.top - gap : rect.bottom + gap,
      place,
    };

    setPos((prev) =>
      prev &&
      Math.abs(prev.left - next.left) < 0.5 &&
      Math.abs(prev.top - next.top) < 0.5 &&
      prev.place === next.place
        ? prev
        : next
    );

    const workspace = window.document.querySelector(".builder-stage");
    const onScrollOrResize = () => {
      const node = window.document.querySelector(
        `[data-component-id="${componentId}"]`
      ) as HTMLElement | null;
      if (!node) return;
      const r = node.getBoundingClientRect();
      const p: "above" | "below" =
        r.top < menuHeight + gap + 8 ? "below" : "above";
      setPos({
        left: r.left + r.width / 2,
        top: p === "above" ? r.top - gap : r.bottom + gap,
        place: p,
      });
    };

    workspace?.addEventListener("pointermove", onScrollOrResize, {
      passive: true,
    });
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      workspace?.removeEventListener("pointermove", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [componentId, layoutVersion]);

  if (!pos) return null;

  return (
    <div
      className="pointer-events-auto fixed z-[60] flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg"
      style={{
        left: pos.left,
        top: pos.top,
        transform:
          pos.place === "above"
            ? "translate(-50%, -100%)"
            : "translate(-50%, 0)",
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        title="Duplicate"
        onClick={onDuplicate}
        className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
      >
        <Copy size={14} />
        Duplicate
      </button>
      <button
        type="button"
        title={locked ? "Unlock" : "Lock"}
        onClick={onToggleLock}
        className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
      >
        {locked ? <Unlock size={14} /> : <Lock size={14} />}
        {locked ? "Unlock" : "Lock"}
      </button>
      <button
        type="button"
        title="Delete"
        onClick={onDelete}
        className="flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-xs font-medium text-app-danger hover:border-app-danger-border hover:bg-app-danger-soft"
      >
        <Trash2 size={14} />
        Delete
      </button>
    </div>
  );
}
