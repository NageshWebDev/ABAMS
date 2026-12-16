"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
} from "lucide-react";

import type { EmailTileText } from "../types";
import SourceColorSwatches, { NamedHexInput } from "./SourceColorSwatches";
import {
  applyColorToTileSelection,
  applyCommandToTileSelection,
  applyFontFamilyToTileSelection,
  applyFontSizeToTileSelection,
  applyLinkToTileSelection,
  applyListToTileEditor,
  getTileTextEditScope,
  querySelectionFormat,
  querySelectionLink,
  removeLinkFromTileSelection,
  saveTileTextSelection,
  type SelectionFormatState,
} from "./TileFormatToolbar";
import TilePaddingFields, {
  TileMarginFields,
} from "./TilePaddingFields";

const EMAIL_FONTS = [
  "Arial",
  "Helvetica",
  "Verdana",
  "Georgia",
  "Times New Roman",
  "Tahoma",
  "Trebuchet MS",
  "Courier New",
  "Inter",
] as const;

const inputCls =
  "h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[13px] text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-app-accent focus:ring-2 focus:ring-app-accent/25";
const labelCls = "mb-1.5 block text-[12px] font-medium text-zinc-500";

type PatchFn = (
  patch: Partial<EmailTileText>,
  record?: boolean
) => void;

function FormatToggle({
  label,
  title,
  active,
  onMouseDown,
  className = "",
}: {
  label: ReactNode;
  title: string;
  active: boolean;
  onMouseDown: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`flex h-8 min-w-8 items-center justify-center rounded-md text-[12px] font-semibold transition ${
        active
          ? "bg-app-accent-soft text-app-accent-soft-fg ring-1 ring-inset ring-app-accent/30"
          : "text-zinc-700 hover:bg-zinc-100"
      } ${className}`}
      onMouseDown={(e) => {
        e.preventDefault();
        onMouseDown();
      }}
    >
      {label}
    </button>
  );
}

export default function TextTileInspector({
  tile,
  onPatch,
  showCornerRadius = true,
}: {
  tile: EmailTileText;
  onPatch: PatchFn;
  /** False when the parent stack owns card chrome (radius). */
  showCornerRadius?: boolean;
}) {
  const [format, setFormat] = useState<SelectionFormatState>(() => ({
    bold: Boolean(tile.bold),
    italic: Boolean(tile.italic),
    underline: Boolean(tile.underline),
    unorderedList: false,
    orderedList: false,
    fontSize: tile.fontSize,
    color: tile.color,
    fontFamily: tile.fontFamily || "Arial",
  }));
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState("");
  const [linkActive, setLinkActive] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const linkInputFocusedRef = useRef(false);

  const refreshFormat = () => {
    const scope = getTileTextEditScope(tile.id);
    if (scope === "entire") {
      setFormat({
        bold: Boolean(tile.bold),
        italic: Boolean(tile.italic),
        underline: Boolean(tile.underline),
        unorderedList: false,
        orderedList: false,
        fontSize: tile.fontSize,
        color: tile.color,
        fontFamily: tile.fontFamily || "Arial",
      });
      const legacy = tile.href?.trim() || "";
      setLinkActive(Boolean(legacy));
      if (!linkInputFocusedRef.current) setLinkDraft(legacy);
    } else {
      setFormat(
        querySelectionFormat(tile.id, {
          bold: tile.bold,
          italic: tile.italic,
          underline: tile.underline,
          fontSize: tile.fontSize,
          color: tile.color,
          fontFamily: tile.fontFamily,
        })
      );
      const href = querySelectionLink(tile.id);
      setLinkActive(Boolean(href));
      if (!linkInputFocusedRef.current) setLinkDraft(href ?? "");
    }
  };

  useEffect(() => {
    refreshFormat();
    const onSel = () => refreshFormat();
    document.addEventListener("selectionchange", onSel);
    document.addEventListener("focusin", onSel);
    document.addEventListener("focusout", onSel);
    return () => {
      document.removeEventListener("selectionchange", onSel);
      document.removeEventListener("focusin", onSel);
      document.removeEventListener("focusout", onSel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tile.id,
    tile.bold,
    tile.italic,
    tile.underline,
    tile.fontSize,
    tile.color,
    tile.fontFamily,
  ]);

  const commitRich = () => ({
    onCommitStart: () => onPatch({}, true),
    onChange: (next: { richHtml: string; text: string }) =>
      // Clear legacy whole-tile href once inline links are used.
      onPatch({ ...next, href: undefined }, false),
  });

  const applyLinkDraft = (raw: string) => {
    const { onCommitStart, onChange } = commitRich();
    const scope = getTileTextEditScope(tile.id);
    const applied = applyLinkToTileSelection(
      tile.id,
      raw,
      onCommitStart,
      onChange
    );
    if (!applied && scope === "entire") {
      // Fallback: whole-tile link when nothing is selected in the editor.
      onPatch({ href: raw.trim() || undefined });
      setLinkActive(Boolean(raw.trim()));
    } else if (applied) {
      setLinkActive(true);
      refreshFormat();
    }
  };

  const removeLink = () => {
    const { onCommitStart, onChange } = commitRich();
    const removed = removeLinkFromTileSelection(
      tile.id,
      onCommitStart,
      onChange
    );
    if (!removed) onPatch({ href: undefined });
    setLinkDraft("");
    setLinkActive(false);
    setLinkOpen(false);
    refreshFormat();
  };

  const applyOrDefault = (
    applied: boolean,
    patch: Partial<EmailTileText>
  ) => {
    if (!applied) onPatch(patch);
    refreshFormat();
  };

  const displaySize =
    format.fontSize === "mixed" ? "" : String(format.fontSize);
  const displayColor =
    format.color === "mixed" ? tile.color : format.color;
  const displayFamily =
    format.fontFamily === "mixed"
      ? ""
      : format.fontFamily || tile.fontFamily || "Arial";

  return (
    <div className="space-y-5">
      {/* Typography — primary */}
      <section className="space-y-3">
        <div>
          <span className={labelCls}>Font</span>
          <select
            className={inputCls}
            value={displayFamily}
            style={{ fontFamily: `${displayFamily || "Arial"}, sans-serif` }}
            onMouseDown={() => saveTileTextSelection(tile.id)}
            onChange={(e) => {
              const family = e.target.value;
              const { onCommitStart, onChange } = commitRich();
              const applied = applyFontFamilyToTileSelection(
                tile.id,
                family,
                onCommitStart,
                onChange
              );
              applyOrDefault(applied, { fontFamily: family });
            }}
          >
            {displayFamily &&
            !(EMAIL_FONTS as readonly string[]).includes(displayFamily) ? (
              <option value={displayFamily}>{displayFamily}</option>
            ) : null}
            {EMAIL_FONTS.map((font) => (
              <option key={font} value={font} style={{ fontFamily: font }}>
                {font}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className={labelCls}>Size</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Decrease size"
              aria-label="Decrease size"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              onMouseDown={(e) => {
                e.preventDefault();
                saveTileTextSelection(tile.id);
                const current =
                  format.fontSize === "mixed" ? tile.fontSize : format.fontSize;
                const next = Math.max(10, current - 1);
                const { onCommitStart, onChange } = commitRich();
                const applied = applyFontSizeToTileSelection(
                  tile.id,
                  next,
                  onCommitStart,
                  onChange
                );
                applyOrDefault(applied, { fontSize: next });
              }}
            >
              <Minus size={14} />
            </button>
            <input
              type="number"
              className={`${inputCls} text-center tabular-nums`}
              min={10}
              max={72}
              placeholder="—"
              value={displaySize}
              onMouseDown={() => saveTileTextSelection(tile.id)}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) return;
                const next = Math.max(10, Math.min(72, Number(raw)));
                if (!Number.isFinite(next)) return;
                const { onCommitStart, onChange } = commitRich();
                const applied = applyFontSizeToTileSelection(
                  tile.id,
                  next,
                  onCommitStart,
                  onChange
                );
                applyOrDefault(applied, { fontSize: next });
              }}
            />
            <button
              type="button"
              title="Increase size"
              aria-label="Increase size"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              onMouseDown={(e) => {
                e.preventDefault();
                saveTileTextSelection(tile.id);
                const current =
                  format.fontSize === "mixed" ? tile.fontSize : format.fontSize;
                const next = Math.min(72, current + 1);
                const { onCommitStart, onChange } = commitRich();
                const applied = applyFontSizeToTileSelection(
                  tile.id,
                  next,
                  onCommitStart,
                  onChange
                );
                applyOrDefault(applied, { fontSize: next });
              }}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <div>
          <span className={labelCls}>Line height</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Decrease line height"
              aria-label="Decrease line height"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              onClick={() => {
                const current =
                  typeof tile.lineHeight === "number" && tile.lineHeight > 0
                    ? tile.lineHeight
                    : 1.5;
                const next = Math.max(
                  1,
                  Math.round((current - 0.1) * 10) / 10
                );
                onPatch({ lineHeight: next });
              }}
            >
              <Minus size={14} />
            </button>
            <input
              type="number"
              className={`${inputCls} text-center tabular-nums`}
              min={1}
              max={3}
              step={0.1}
              value={
                typeof tile.lineHeight === "number" && tile.lineHeight > 0
                  ? tile.lineHeight
                  : 1.5
              }
              onChange={(e) => {
                const next = Math.max(
                  1,
                  Math.min(3, Math.round(Number(e.target.value) * 10) / 10)
                );
                if (!Number.isFinite(next)) return;
                onPatch({ lineHeight: next });
              }}
            />
            <button
              type="button"
              title="Increase line height"
              aria-label="Increase line height"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              onClick={() => {
                const current =
                  typeof tile.lineHeight === "number" && tile.lineHeight > 0
                    ? tile.lineHeight
                    : 1.5;
                const next = Math.min(
                  3,
                  Math.round((current + 0.1) * 10) / 10
                );
                onPatch({ lineHeight: next });
              }}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <div>
          <span className={labelCls}>Format</span>
          <div className="flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-1">
            <FormatToggle
              label="B"
              title="Bold"
              active={format.bold === true}
              className="font-bold"
              onMouseDown={() => {
                saveTileTextSelection(tile.id);
                const { onCommitStart, onChange } = commitRich();
                const applied = applyCommandToTileSelection(
                  tile.id,
                  "bold",
                  onCommitStart,
                  onChange
                );
                applyOrDefault(applied, { bold: !tile.bold });
              }}
            />
            <FormatToggle
              label="I"
              title="Italic"
              active={format.italic === true}
              className="italic"
              onMouseDown={() => {
                saveTileTextSelection(tile.id);
                const { onCommitStart, onChange } = commitRich();
                const applied = applyCommandToTileSelection(
                  tile.id,
                  "italic",
                  onCommitStart,
                  onChange
                );
                applyOrDefault(applied, { italic: !tile.italic });
              }}
            />
            <FormatToggle
              label="U"
              title="Underline"
              active={format.underline === true}
              className="underline"
              onMouseDown={() => {
                saveTileTextSelection(tile.id);
                const { onCommitStart, onChange } = commitRich();
                const applied = applyCommandToTileSelection(
                  tile.id,
                  "underline",
                  onCommitStart,
                  onChange
                );
                applyOrDefault(applied, { underline: !tile.underline });
              }}
            />
            <span className="mx-0.5 h-4 w-px bg-zinc-200" />
            <FormatToggle
              label={<List size={14} />}
              title="Bulleted list"
              active={format.unorderedList === true}
              onMouseDown={() => {
                saveTileTextSelection(tile.id);
                const { onCommitStart, onChange } = commitRich();
                applyListToTileEditor(
                  tile.id,
                  "unordered",
                  onCommitStart,
                  onChange
                );
              }}
            />
            <FormatToggle
              label={<ListOrdered size={14} />}
              title="Numbered list"
              active={format.orderedList === true}
              onMouseDown={() => {
                saveTileTextSelection(tile.id);
                const { onCommitStart, onChange } = commitRich();
                applyListToTileEditor(
                  tile.id,
                  "ordered",
                  onCommitStart,
                  onChange
                );
              }}
            />
            <span className="mx-0.5 h-4 w-px bg-zinc-200" />
            <button
              type="button"
              title="Link selected text"
              aria-label="Link"
              aria-pressed={linkActive || linkOpen}
              className={`flex h-8 min-w-8 items-center justify-center rounded-md transition ${
                linkActive || linkOpen
                  ? "bg-app-accent-soft text-app-accent-soft-fg ring-1 ring-inset ring-app-accent/30"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
              onMouseDown={(e) => {
                e.preventDefault();
                saveTileTextSelection(tile.id);
                setLinkOpen((v) => {
                  const next = !v;
                  if (next) {
                    const href =
                      querySelectionLink(tile.id) ?? tile.href?.trim() ?? "";
                    setLinkDraft(href);
                  }
                  return next;
                });
              }}
            >
              <Link2 size={14} />
            </button>
          </div>
          {linkOpen && (
            <div className="mt-2 space-y-1.5">
              <input
                className={inputCls}
                value={linkDraft}
                placeholder="https://…"
                onMouseDown={() => saveTileTextSelection(tile.id)}
                onFocus={() => {
                  linkInputFocusedRef.current = true;
                  saveTileTextSelection(tile.id);
                }}
                onBlur={() => {
                  linkInputFocusedRef.current = false;
                  if (linkDraft.trim()) applyLinkDraft(linkDraft);
                }}
                onChange={(e) => setLinkDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyLinkDraft(linkDraft);
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
              <p className="text-[10px] leading-snug text-zinc-400">
                Select text on the canvas, then enter a URL. Each selection can
                have its own link.
              </p>
              {linkActive || linkDraft.trim() ? (
                <button
                  type="button"
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    saveTileTextSelection(tile.id);
                    removeLink();
                  }}
                >
                  Remove link
                </button>
              ) : null}
            </div>
          )}
        </div>

        <div>
          <span className={labelCls}>Text color</span>
          <div className="flex items-center gap-2">
            <label
              className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-200 shadow-sm"
              onMouseDown={() => saveTileTextSelection(tile.id)}
            >
              <span
                className="absolute inset-0"
                style={{ backgroundColor: displayColor }}
                aria-hidden
              />
              <input
                type="color"
                className="absolute inset-0 cursor-pointer opacity-0"
                value={
                  /^#[0-9a-fA-F]{6}$/i.test(displayColor)
                    ? displayColor
                    : "#18181b"
                }
                onChange={(e) => {
                  const color = e.target.value;
                  const { onCommitStart, onChange } = commitRich();
                  const applied = applyColorToTileSelection(
                    tile.id,
                    color,
                    onCommitStart,
                    onChange
                  );
                  applyOrDefault(applied, { color });
                }}
              />
            </label>
            <NamedHexInput
              className={`${inputCls} font-mono`}
              value={format.color === "mixed" ? "—" : displayColor}
              onFocus={() => saveTileTextSelection(tile.id)}
              onChange={(raw) => {
                let next = raw.trim();
                if (!next.startsWith("#")) next = `#${next}`;
                if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next)) {
                  if (next.length === 4) {
                    next = `#${next[1]}${next[1]}${next[2]}${next[2]}${next[3]}${next[3]}`;
                  }
                  next = next.toLowerCase();
                  const { onCommitStart, onChange } = commitRich();
                  const applied = applyColorToTileSelection(
                    tile.id,
                    next,
                    onCommitStart,
                    onChange
                  );
                  applyOrDefault(applied, { color: next });
                }
              }}
            />
          </div>
          <SourceColorSwatches
            value={displayColor}
            onPick={(hex) => {
              const { onCommitStart, onChange } = commitRich();
              const applied = applyColorToTileSelection(
                tile.id,
                hex,
                onCommitStart,
                onChange
              );
              applyOrDefault(applied, { color: hex });
            }}
          />
        </div>

        <div>
          <span className={labelCls}>Alignment</span>
          <div className="flex overflow-hidden rounded-md border border-zinc-200 bg-white">
            {(
              [
                ["left", AlignLeft, "Align left"],
                ["center", AlignCenter, "Align center"],
                ["right", AlignRight, "Align right"],
              ] as const
            ).map(([value, Icon, title], i) => {
              const active = tile.align === value;
              return (
                <button
                  key={value}
                  type="button"
                  title={title}
                  aria-label={title}
                  aria-pressed={active}
                  className={`flex h-8 flex-1 items-center justify-center transition ${
                    active
                      ? "bg-app-accent-soft text-app-accent-soft-fg"
                      : "text-zinc-600 hover:bg-zinc-50"
                  } ${i > 0 ? "border-l border-zinc-200" : ""}`}
                  onClick={() => onPatch({ align: value })}
                >
                  <Icon size={15} />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="border-t border-zinc-100" />

      {/* Layout — secondary */}
      <section className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
          Layout
        </div>
        {showCornerRadius === false ? (
          <p className="text-[11px] leading-snug text-zinc-400">
            Padding and margin are on the Stack.
          </p>
        ) : (
          <>
            <TilePaddingFields tile={tile} onPatch={onPatch} />
            <TileMarginFields tile={tile} onPatch={onPatch} />
          </>
        )}
        {showCornerRadius ? (
          <div>
            <span className={labelCls}>Corner radius</span>
            <div className="relative">
              <input
                type="number"
                className={`${inputCls} pr-9`}
                min={0}
                max={48}
                value={tile.borderRadius ?? 8}
                onChange={(e) =>
                  onPatch({ borderRadius: Number(e.target.value) })
                }
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
                px
              </span>
            </div>
          </div>
        ) : null}
        <div>
          <span className={labelCls}>Background</span>
          <div className="flex items-center gap-2">
            <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-200 shadow-sm">
              <span
                className="absolute inset-0"
                style={{
                  backgroundColor: tile.backgroundColor || "#ffffff",
                }}
                aria-hidden
              />
              <input
                type="color"
                className="absolute inset-0 cursor-pointer opacity-0"
                value={tile.backgroundColor || "#ffffff"}
                onChange={(e) => onPatch({ backgroundColor: e.target.value })}
              />
            </label>
            <NamedHexInput
              className={`${inputCls} font-mono`}
              value={tile.backgroundColor || "#ffffff"}
              onChange={(raw) => {
                let next = raw.trim();
                if (!next.startsWith("#")) next = `#${next}`;
                if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next)) {
                  if (next.length === 4) {
                    next = `#${next[1]}${next[1]}${next[2]}${next[2]}${next[3]}${next[3]}`;
                  }
                  onPatch({ backgroundColor: next.toLowerCase() });
                }
              }}
            />
          </div>
          <SourceColorSwatches
            value={tile.backgroundColor || "#ffffff"}
            onPick={(hex) => onPatch({ backgroundColor: hex })}
          />
        </div>
      </section>

      <div className="border-t border-zinc-100" />

      {/* Advanced */}
      <section>
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
            Advanced
          </span>
          <ChevronDown
            size={14}
            className={`text-zinc-400 transition ${
              advancedOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {advancedOpen ? (
          <div className="mt-3 space-y-3">
            <div>
              <span className={labelCls}>Vertical align</span>
              <div className="flex overflow-hidden rounded-md border border-zinc-200 bg-white">
                {(
                  [
                    ["top", "Top"],
                    ["middle", "Middle"],
                    ["bottom", "Bottom"],
                  ] as const
                ).map(([value, label], i) => {
                  const active = (tile.verticalAlign ?? "top") === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      className={`h-8 flex-1 text-[11px] font-medium transition ${
                        active
                          ? "bg-app-accent-soft text-app-accent-soft-fg"
                          : "text-zinc-600 hover:bg-zinc-50"
                      } ${i > 0 ? "border-l border-zinc-200" : ""}`}
                      onClick={() => onPatch({ verticalAlign: value })}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
