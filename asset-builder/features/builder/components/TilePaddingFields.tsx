"use client";

import { useEffect, useState } from "react";

import type { EmailTileContent, EmailTileNodeBase } from "../types";
import {
  marginPatchAll,
  marginPatchSide,
  paddingPatchAll,
  paddingPatchSide,
  resolveTileMargin,
  resolveTilePadding,
  type TilePaddingBox,
} from "../utils/emailTiles";

const inputCls =
  "h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[12px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";
const labelCls = "mb-1.5 block text-[12px] font-medium text-zinc-500";

type Patch = Partial<EmailTileNodeBase>;

function isUniform(box: TilePaddingBox) {
  return (
    box.top === box.right && box.right === box.bottom && box.bottom === box.left
  );
}

function TileBoxFields({
  label,
  box,
  onAll,
  onSide,
  onSyncAll,
  max,
}: {
  label: string;
  box: TilePaddingBox;
  onAll: (raw: number) => void;
  onSide: (side: keyof TilePaddingBox, raw: number) => void;
  onSyncAll: (top: number) => void;
  /** Omit for no upper bound (e.g. margin). */
  max?: number;
}) {
  const [mode, setMode] = useState<"all" | "each">(() =>
    isUniform(box) ? "all" : "each"
  );

  useEffect(() => {
    if (!isUniform(box) && mode === "all") setMode("each");
  }, [box, mode]);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className={labelCls + " mb-0"}>{label}</span>
        <div className="flex overflow-hidden rounded-md border border-zinc-200">
          {(
            [
              ["all", "All"],
              ["each", "Each"],
            ] as const
          ).map(([value, text], i) => {
            const active = mode === value;
            return (
              <button
                key={value}
                type="button"
                className={`h-7 px-2 text-[11px] font-medium transition ${
                  active
                    ? "bg-app-accent text-app-accent-fg"
                    : "bg-white text-zinc-600 hover:bg-zinc-50"
                } ${i > 0 ? "border-l border-zinc-200" : ""}`}
                onClick={() => {
                  if (value === "all" && mode === "each") {
                    onSyncAll(box.top);
                  }
                  setMode(value);
                }}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>

      {mode === "all" ? (
        <div className="relative">
          <input
            type="number"
            className={`${inputCls} pr-9`}
            min={0}
            max={max}
            value={box.top}
            onChange={(e) => onAll(Number(e.target.value))}
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
            px
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["top", "Top", box.top],
              ["right", "Right", box.right],
              ["bottom", "Bottom", box.bottom],
              ["left", "Left", box.left],
            ] as const
          ).map(([side, sideLabel, value]) => (
            <label key={side} className="block">
              <span className="mb-1 block text-[10px] font-medium text-zinc-400">
                {sideLabel}
              </span>
              <div className="relative">
                <input
                  type="number"
                  className={`${inputCls} pr-8`}
                  min={0}
                  max={max}
                  value={value}
                  onChange={(e) => onSide(side, Number(e.target.value))}
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400">
                  px
                </span>
              </div>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TilePaddingFields({
  tile,
  onPatch,
}: {
  tile: EmailTileContent | EmailTileNodeBase;
  onPatch: (patch: Patch, record?: boolean) => void;
}) {
  const box = resolveTilePadding(tile);
  return (
    <TileBoxFields
      label="Padding"
      box={box}
      max={64}
      onAll={(raw) => onPatch(paddingPatchAll(raw))}
      onSide={(side, raw) => onPatch(paddingPatchSide(side, raw, box))}
      onSyncAll={(top) => onPatch(paddingPatchAll(top))}
    />
  );
}

export function TileMarginFields({
  tile,
  onPatch,
}: {
  tile: EmailTileContent | EmailTileNodeBase;
  onPatch: (patch: Patch, record?: boolean) => void;
}) {
  const box = resolveTileMargin(tile);
  return (
    <div className="space-y-1">
      <TileBoxFields
        label="Margin"
        box={box}
        onAll={(raw) => onPatch(marginPatchAll(raw))}
        onSide={(side, raw) => onPatch(marginPatchSide(side, raw, box))}
        onSyncAll={(top) => onPatch(marginPatchAll(top))}
      />
      <p className="text-[10px] leading-snug text-zinc-400">
        Space outside the tile (email-safe). Use Right to inset from the block
        edge.
      </p>
    </div>
  );
}
