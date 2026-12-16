"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Check, Pipette, Plus } from "lucide-react";

import {
  addSourceColor,
  fetchSourceColors,
  type SourceColorLink,
} from "@/features/projects/api";
import { getProjectAssetContext } from "@/features/projects/projectAssetContext";
import { appAlert } from "../store/uiDialogStore";

let sourceColorRevision = 0;
const sourceColorListeners = new Set<() => void>();

const FALLBACK_COLORS = ["#2563eb", "#0f766e", "#7c3aed", "#ea580c", "#db2777"];

function refreshSourceColors() {
  sourceColorRevision += 1;
  sourceColorListeners.forEach((listener) => listener());
}

function useSourceColorRevision() {
  const [revision, setRevision] = useState(sourceColorRevision);
  useEffect(() => {
    const listener = () => setRevision(sourceColorRevision);
    sourceColorListeners.add(listener);
    return () => {
      sourceColorListeners.delete(listener);
    };
  }, []);
  return revision;
}

export function normalizeHex(value: string): string | null {
  const raw = value.trim();
  const withHash = raw.startsWith("#") ? raw : `#${raw}`;
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [r, g, b] = withHash.slice(1).split("");
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) return withHash.toLowerCase();
  return null;
}

function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 170;
}

type Hsv = { h: number; s: number; v: number };

function rgbOf(hex: string): { r: number; g: number; b: number } {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const part = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): Hsv {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function hsvToHex(hsv: Hsv): string {
  const c = hsv.v * hsv.s;
  const x = c * (1 - Math.abs(((hsv.h / 60) % 2) - 1));
  const m = hsv.v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hsv.h < 60) [r, g, b] = [c, x, 0];
  else if (hsv.h < 120) [r, g, b] = [x, c, 0];
  else if (hsv.h < 180) [r, g, b] = [0, c, x];
  else if (hsv.h < 240) [r, g, b] = [0, x, c];
  else if (hsv.h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function hsvFromHex(hex: string): Hsv {
  const { r, g, b } = rgbOf(hex);
  return rgbToHsv(r, g, b);
}

function nextColorName(colors: SourceColorLink[]): string {
  const used = new Set(colors.map((color) => color.name.trim().toLowerCase()));
  let n = colors.length + 1;
  while (used.has(`color ${n}`)) n += 1;
  return `Color ${n}`;
}

function freshHex(colors: SourceColorLink[]): string {
  const used = new Set(colors.map((color) => color.value));
  return FALLBACK_COLORS.find((hex) => !used.has(hex)) ?? "#2563eb";
}

function ColorHoverCard({
  anchor,
  name,
  hex,
}: {
  anchor: DOMRect;
  name: string;
  hex: string;
}) {
  const above = anchor.top > 64;
  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[80] flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-2 py-1.5 shadow-md"
      style={{
        left: anchor.left + anchor.width / 2,
        top: above ? anchor.top - 8 : anchor.bottom + 8,
        transform: above ? "translate(-50%, -100%)" : "translate(-50%, 0)",
      }}
    >
      <span
        className="h-6 w-6 shrink-0 rounded shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)]"
        style={{ backgroundColor: hex }}
      />
      <span className="min-w-0">
        <span className="block truncate text-[12px] font-medium leading-tight text-zinc-900">
          {name}
        </span>
        <span className="block font-mono text-[11px] uppercase leading-tight text-zinc-500">
          {hex}
        </span>
      </span>
    </div>,
    document.body
  );
}

const POPOVER_WIDTH = 248;
const POPOVER_HEIGHT = 318;

function placePopover(anchor: DOMRect, height: number): {
  left: number;
  top: number;
  side: "left" | "right";
  arrow: number;
  height: number;
} {
  const gap = 12;
  const spaceLeft = anchor.left;
  const spaceRight = window.innerWidth - anchor.right;
  const side: "left" | "right" =
    spaceLeft >= POPOVER_WIDTH + gap + 8 || spaceLeft >= spaceRight
      ? "left"
      : "right";
  const left =
    side === "left"
      ? Math.max(8, anchor.left - gap - POPOVER_WIDTH)
      : Math.min(window.innerWidth - POPOVER_WIDTH - 8, anchor.right + gap);
  const top = Math.max(
    8,
    Math.min(
      anchor.top + anchor.height / 2 - height / 2,
      window.innerHeight - height - 8
    )
  );
  return {
    left,
    top,
    side,
    arrow: anchor.top + anchor.height / 2 - top,
    height,
  };
}

function AddColorPopover({
  anchor,
  hex,
  hsv,
  name,
  namePlaceholder,
  hexError,
  nameError,
  canSave,
  saving,
  hexId,
  nameId,
  hexRef,
  popRef,
  onHex,
  onHsv,
  onName,
  onEyedrop,
  onClose,
  onSave,
}: {
  anchor: DOMRect;
  hex: string;
  hsv: Hsv;
  name: string;
  namePlaceholder: string;
  hexError: string | null;
  nameError: string | null;
  canSave: boolean;
  saving: boolean;
  hexId: string;
  nameId: string;
  hexRef: RefObject<HTMLInputElement | null>;
  popRef: RefObject<HTMLFormElement | null>;
  onHex: (value: string) => void;
  onHsv: (value: Hsv) => void;
  onName: (value: string) => void;
  onEyedrop: () => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const [spot, setSpot] = useState(() => placePopover(anchor, POPOVER_HEIGHT));
  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const planeRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const height = popRef.current?.offsetHeight ?? POPOVER_HEIGHT;
    const next = placePopover(anchor, height);
    setSpot((prev) =>
      prev.left === next.left &&
      prev.top === next.top &&
      prev.side === next.side &&
      prev.arrow === next.arrow &&
      prev.height === next.height
        ? prev
        : next
    );
  }, [anchor, hexError, nameError, popRef]);

  const dragPlane = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = planeRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const v = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
    onHsv({ ...hsv, s, v });
  };

  const dragHue = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const h = Math.min(360, Math.max(0, ((event.clientX - rect.left) / rect.width) * 360));
    onHsv({ ...hsv, h });
  };

  return createPortal(
    <form
      ref={popRef}
      className="fixed z-[150] rounded-lg border border-zinc-200 bg-white p-3 shadow-xl"
      data-floating-popover=""
      style={{ left: spot.left, top: spot.top, width: POPOVER_WIDTH }}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <span
        aria-hidden
        className="absolute h-2.5 w-2.5 rotate-45 border-zinc-200 bg-white"
        style={
          spot.side === "left"
            ? {
                right: -6,
                top: Math.max(12, Math.min(spot.arrow - 5, spot.height - 22)),
                borderTopWidth: 1,
                borderRightWidth: 1,
              }
            : {
                left: -6,
                top: Math.max(12, Math.min(spot.arrow - 5, spot.height - 22)),
                borderBottomWidth: 1,
                borderLeftWidth: 1,
              }
        }
      />
      <div
        ref={planeRef}
        className="relative h-36 w-full cursor-crosshair overflow-hidden rounded-md"
        style={{
          backgroundColor: hueColor,
          backgroundImage:
            "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragPlane(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) dragPlane(event);
        }}
      >
        <span
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>
      <div
        ref={hueRef}
        className="relative mt-3 h-3 w-full cursor-pointer rounded-full"
        style={{
          backgroundImage:
            "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragHue(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) dragHue(event);
        }}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hueColor }}
        />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          title="Pick a color from the screen"
          aria-label="Pick a color from the screen"
          onClick={onEyedrop}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
        >
          <Pipette size={14} />
        </button>
        <input
          id={hexId}
          ref={hexRef}
          value={hex}
          onChange={(event) => onHex(event.target.value)}
          placeholder="#2563EB"
          spellCheck={false}
          aria-invalid={hexError != null}
          className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200 px-2 font-mono text-xs uppercase text-zinc-900 outline-none focus:border-zinc-400"
        />
      </div>
      {hexError ? <p className="mt-1 text-[11px] text-red-600">{hexError}</p> : null}
      <label htmlFor={nameId} className="mb-1 mt-3 block text-[11px] text-zinc-500">
        Name <span className="text-zinc-400">optional</span>
      </label>
      <input
        id={nameId}
        value={name}
        onChange={(event) => onName(event.target.value)}
        placeholder={namePlaceholder}
        aria-invalid={nameError != null}
        className="h-8 w-full rounded-md border border-zinc-200 px-2 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400"
      />
      {nameError ? <p className="mt-1 text-[11px] text-red-600">{nameError}</p> : null}
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onClose}
          className="h-8 rounded-md border border-zinc-200 bg-white text-xs font-medium text-zinc-600 hover:bg-zinc-100"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSave}
          className="h-8 rounded-md bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-default disabled:opacity-40"
        >
          {saving ? "Saving…" : "Add"}
        </button>
      </div>
    </form>,
    document.body
  );
}

function useSourceColors(): SourceColorLink[] {
  const revision = useSourceColorRevision();
  const [colors, setColors] = useState<SourceColorLink[]>([]);

  useEffect(() => {
    const packageId = getProjectAssetContext()?.packageFolderId;
    if (packageId == null) {
      setColors([]);
      return;
    }
    let cancelled = false;
    void fetchSourceColors(packageId)
      .then((next) => {
        if (!cancelled) setColors(next);
      })
      .catch(() => {
        if (!cancelled) setColors([]);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  return colors;
}

/** Palette entry that matches this hex, when the asset has a source folder. */
export function useMatchedSourceColor(value: string): SourceColorLink | null {
  const colors = useSourceColors();
  const hex = normalizeHex(value);
  if (!hex) return null;
  return colors.find((color) => color.value === hex) ?? null;
}

/** Hex field that shows "Paper · #FFFFFF" until it is focused for editing. */
export function NamedHexInput({
  value,
  onChange,
  onFocus,
  onBlur,
  className,
  readOnly,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: (value: string) => void;
  className?: string;
  readOnly?: boolean;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  const match = useMatchedSourceColor(value);
  const hex = normalizeHex(value);
  const showingName = !focused && match != null && hex != null;
  return (
    <input
      value={showingName ? `${match.name} · ${hex.toUpperCase()}` : value}
      readOnly={readOnly}
      placeholder={placeholder}
      spellCheck={false}
      style={{ textTransform: showingName ? "none" : undefined }}
      className={className}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event.target.value);
      }}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Named colors from the parent source folder. The palette picker stays in place. */
export default function SourceColorSwatches({
  value,
  onPick,
}: {
  value: string;
  onPick: (hex: string) => void;
}) {
  const colors = useSourceColors();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#2563eb");
  const [hsv, setHsv] = useState<Hsv>(() => hsvFromHex("#2563eb"));
  const [saving, setSaving] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const hexRef = useRef<HTMLInputElement>(null);
  const popRef = useRef<HTMLFormElement>(null);
  const ghostRef = useRef<HTMLSpanElement>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);
  const nameId = useId();
  const hexId = useId();
  const selected = normalizeHex(value);
  const packageId = getProjectAssetContext()?.packageFolderId;
  const [tip, setTip] = useState<{
    name: string;
    hex: string;
    anchor: DOMRect;
  } | null>(null);

  const showTip = (element: HTMLElement, colorName: string, colorHex: string) => {
    setTip({
      name: colorName,
      hex: colorHex.toUpperCase(),
      anchor: element.getBoundingClientRect(),
    });
  };

  const close = () => {
    setAdding(false);
    setName("");
    setAnchor(null);
  };

  useLayoutEffect(() => {
    if (!adding) return;
    const update = () => {
      const el = ghostRef.current;
      if (!el) return;
      const next = el.getBoundingClientRect();
      setAnchor((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [adding]);

  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!adding) {
      focusedOnce.current = false;
      return;
    }
    if (!anchor || focusedOnce.current) return;
    focusedOnce.current = true;
    hexRef.current?.focus();
  }, [adding, anchor]);

  useEffect(() => {
    if (!adding) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        target instanceof Element &&
        target.closest("[data-floating-popover]")
      ) {
        return;
      }
      if (popRef.current?.contains(target)) return;
      if (ghostRef.current?.contains(target)) return;
      if (addBtnRef.current?.contains(target)) return;
      setAdding(false);
      setName("");
      setAnchor(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAdding(false);
        setName("");
        setAnchor(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [adding]);

  if (packageId == null) return null;

  const parsed = normalizeHex(hex);
  const duplicate = parsed != null && colors.some((color) => color.value === parsed);
  const nameTaken =
    name.trim() !== "" &&
    colors.some((color) => color.name.trim().toLowerCase() === name.trim().toLowerCase());
  const hexError = hex.trim() === ""
    ? null
    : parsed == null
      ? "Use fff, #fff, or #ffffff."
      : duplicate
        ? "Already in palette."
        : null;
  const nameError = nameTaken ? "Name already used." : null;
  const canSave = parsed != null && !duplicate && !nameTaken && !saving;
  const preview = parsed ?? "#e4e4e7";

  const openAdd = () => {
    const start = freshHex(colors);
    setHex(start);
    setHsv(hsvFromHex(start));
    setName("");
    setAdding(true);
  };

  const applyHex = (next: string) => {
    setHex(next);
    const parsedHex = normalizeHex(next);
    if (parsedHex) setHsv(hsvFromHex(parsedHex));
  };

  const applyHsv = (next: Hsv) => {
    setHsv(next);
    setHex(hsvToHex(next));
  };

  const eyedrop = async () => {
    const Ctor = (
      window as Window & {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }
    ).EyeDropper;
    if (!Ctor) return;
    try {
      const result = await new Ctor().open();
      const next = normalizeHex(result.sRGBHex);
      if (next) applyHex(next);
    } catch {
      /* The user dismissed the eyedropper. */
    }
  };

  const save = async () => {
    if (!canSave || parsed == null) return;
    const id = getProjectAssetContext()?.packageFolderId;
    if (id == null) return;
    const cleanedName = name.trim() || nextColorName(colors);
    setSaving(true);
    try {
      await addSourceColor(id, { name: cleanedName, value: parsed });
      refreshSourceColors();
      setName("");
      setAdding(false);
      setAnchor(null);
      onPick(parsed);
    } catch (err) {
      await appAlert(
        err instanceof Error ? err.message : "Could not save that color.",
        "Add color"
      );
    } finally {
      setSaving(false);
    }
  };

  const namePlaceholder = nextColorName(colors);

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-1.5 py-1">
        {colors.map((color) => {
          const active = selected === color.value;
          const light = isLight(color.value);
          return (
            <button
              key={`${color.name}-${color.value}`}
              type="button"
              aria-label={`${color.name}, ${color.value.toUpperCase()}`}
              aria-pressed={active}
              onMouseEnter={(event) =>
                showTip(event.currentTarget, color.name, color.value)
              }
              onMouseLeave={() => setTip(null)}
              onFocus={(event) =>
                showTip(event.currentTarget, color.name, color.value)
              }
              onBlur={() => setTip(null)}
              onClick={() => onPick(color.value)}
              className={`relative h-7 w-7 shrink-0 rounded-md shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${
                active ? "ring-2 ring-zinc-900 ring-offset-2" : ""
              }`}
              style={{ backgroundColor: color.value }}
            >
              {active ? (
                <Check
                  size={14}
                  strokeWidth={2.5}
                  className={`absolute inset-0 m-auto ${light ? "text-zinc-900" : "text-white"}`}
                />
              ) : null}
            </button>
          );
        })}
        {adding ? (
          <span
            ref={ghostRef}
            aria-hidden
            className="h-7 w-7 shrink-0 rounded-md shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)] ring-2 ring-blue-500 ring-offset-2"
            style={{ backgroundColor: preview }}
          />
        ) : null}
        <button
          ref={addBtnRef}
          type="button"
          title="Add color"
          aria-label="Add color"
          aria-expanded={adding}
          onClick={() => (adding ? close() : openAdd())}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-dashed border-zinc-300 text-zinc-500 hover:border-zinc-400 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2"
        >
          <Plus size={14} strokeWidth={2} />
        </button>
      </div>
      {tip ? (
        <ColorHoverCard anchor={tip.anchor} name={tip.name} hex={tip.hex} />
      ) : null}
      {adding && anchor ? (
        <AddColorPopover
          anchor={anchor}
          hex={hex}
          hsv={hsv}
          name={name}
          namePlaceholder={namePlaceholder}
          hexError={hexError}
          nameError={nameError}
          canSave={canSave}
          saving={saving}
          hexId={hexId}
          nameId={nameId}
          hexRef={hexRef}
          popRef={popRef}
          onHex={applyHex}
          onHsv={applyHsv}
          onName={setName}
          onEyedrop={() => void eyedrop()}
          onClose={close}
          onSave={() => void save()}
        />
      ) : null}
    </div>
  );
}
