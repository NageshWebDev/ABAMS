"use client";

import type { CSSProperties, MouseEvent } from "react";

import { useBuilderStore } from "../store/builderStore";
import { useCommentPinsOptional } from "./CommentPinsProvider";

const CHAT_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path fill="#dc2626" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" d="M7 3.5h13a4.5 4.5 0 0 1 4.5 4.5v7A4.5 4.5 0 0 1 20 19.5h-6.2L7.2 25.2c-.8.7-2.2.1-2.2-.9V19.5H7A4.5 4.5 0 0 1 2.5 15V8A4.5 4.5 0 0 1 7 3.5z"/></svg>`
)}") 6 25, pointer`;

const PIN_LIFT =
  "shadow-[0_12px_20px_rgba(24,24,27,0.34),0_3px_6px_rgba(24,24,27,0.2)]";

const PIN_LIFT_HOVER =
  "hover:shadow-[0_18px_28px_rgba(24,24,27,0.42),0_6px_10px_rgba(24,24,27,0.24)]";

const PIN_FACE =
  "pointer-events-auto flex h-7 min-w-7 origin-bottom scale-100 cursor-pointer items-center justify-center rounded-full rounded-bl-sm border-2 border-white px-1.5 text-[11px] font-semibold transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-110";

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function pinFaceClass(selected: boolean, resolved: boolean): string {
  const tone = resolved
    ? `bg-zinc-600 text-white ${selected ? "ring-2 ring-zinc-900/30" : ""}`
    : `bg-app-accent text-app-accent-fg ${selected ? "ring-2 ring-app-accent/40" : ""}`;
  return [PIN_FACE, PIN_LIFT, PIN_LIFT_HOVER, tone].join(" ");
}

/** Keep the pin one size on screen. The artboard scale would otherwise shrink it. */
function pinStyle(x: number, y: number, zoom: number, emphasis = 1): CSSProperties {
  const scale = emphasis / (zoom > 0 ? zoom : 1);
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    transformOrigin: "center bottom",
    transform: `translate(-50%, -100%) scale(${scale})`,
  };
}

export default function CommentPinLayer({ pageKey }: { pageKey: string }) {
  const commentMode = useBuilderStore((state) => state.commentMode);
  const commentToolActive = useBuilderStore((state) => state.commentToolActive);
  const zoom = useBuilderStore((state) => state.zoom);
  const api = useCommentPinsOptional();

  if (!commentMode || !api) return null;

  const pagePins = api.pins.filter((pin) => (pin.page_key ?? pageKey) === pageKey);
  const showDraft = api.draft?.pageKey === pageKey;

  const place = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    api.placeDraft({
      pageKey,
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top) / rect.height),
    });
  };

  return (
    <div
      data-export-ignore="true"
      className="pointer-events-none absolute inset-0 z-[1000]"
    >
      {commentToolActive ? (
        <div
          className="pointer-events-auto absolute inset-0"
          style={{ cursor: CHAT_CURSOR } as CSSProperties}
          onClick={place}
        />
      ) : null}
      {pagePins.map((pin) => {
        const number = api.pins.findIndex((item) => item.id === pin.id) + 1;
        const selected = api.selectedPinId === pin.id;
        return (
          <div
            key={pin.id}
            className="pointer-events-none absolute z-10"
            style={pinStyle(pin.x, pin.y, zoom, selected ? 1.12 : 1)}
          >
            <button
              type="button"
              data-comment-pin
              title={pin.resolved ? `Pin ${number}, resolved` : `Pin ${number}`}
              aria-label={pin.resolved ? `Pin ${number}, resolved` : `Pin ${number}`}
              aria-pressed={selected}
              className={pinFaceClass(selected, Boolean(pin.resolved))}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                event.preventDefault();
                api.selectPin(pin.id);
              }}
            >
              {number}
            </button>
          </div>
        );
      })}
      {showDraft && api.draft ? (
        <span
          data-comment-pin
          className={`pointer-events-none absolute z-10 flex h-7 w-7 items-center justify-center rounded-full rounded-bl-sm border-2 border-white bg-app-accent text-app-accent-fg ring-2 ring-app-accent/40 ${PIN_LIFT}`}
          style={pinStyle(api.draft.x, api.draft.y, zoom, 1.12)}
        >
          +
        </span>
      ) : null}
    </div>
  );
}
