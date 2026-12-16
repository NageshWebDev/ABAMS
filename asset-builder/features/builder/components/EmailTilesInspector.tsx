"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Columns2,
  Image as ImageIcon,
  Layers,
  Minus,
  MousePointerClick,
  PanelRightClose,
  Rows2,
  Space,
  Square,
  Smile,
  Type,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import SourceColorSwatches, { NamedHexInput } from "./SourceColorSwatches";
import type {
  EmailTileContent,
  EmailTileContentType,
  EmailTileSplit,
} from "../types";
import { clampEmailTemplateWidth } from "../utils/emailBlocks";
import {
  EMAIL_TILE_CONTENT_TYPES,
  findEmailTile,
  findEmailTileParent,
  getActiveEmailTileTree,
  getEmailTileLayoutRole,
  isChooseContentTile,
  isEmailTileSlotStack,
  minWeightPct,
  type EmailTileLayoutRole,
} from "../utils/emailTiles";
import ImageLibraryPicker from "./ImageLibraryPicker";
import TextTileInspector from "./TextTileInspector";
import TilePaddingFields, {
  TileMarginFields,
} from "./TilePaddingFields";

const CONTENT_ICON: Record<EmailTileContentType, typeof Type> = {
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  spacer: Space,
  divider: Minus,
  icon: Smile,
};

const TILE_META: Record<
  EmailTileContentType,
  { title: string; subtitle: string }
> = {
  text: { title: "Text", subtitle: "Edit text on the canvas" },
  image: { title: "Image", subtitle: "Add and style your image" },
  button: { title: "Button", subtitle: "Create a call-to-action" },
  spacer: { title: "Spacer", subtitle: "Add vertical breathing room" },
  divider: { title: "Divider", subtitle: "Add a horizontal separator" },
  icon: { title: "Icon", subtitle: "Exported as PNG for Gmail & Outlook" },
};

const inputCls =
  "h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[12px] text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";
const labelCls = "mb-1.5 block text-[12px] font-medium text-zinc-600";
const sectionTitleCls =
  "mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400";

type PatchFn = (
  patch: Partial<EmailTileContent>,
  record?: boolean
) => void;

function InspectorSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-zinc-100 pb-4 last:border-b-0 last:pb-0">
      <div className={sectionTitleCls}>{title}</div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  children,
  asDiv,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  /** Use a div instead of label (required around contenteditable). */
  asDiv?: boolean;
}) {
  const Wrapper = asDiv ? "div" : "label";
  return (
    <Wrapper className="block">
      <span className={labelCls}>{label}</span>
      {children}
      {hint ? (
        <p className="mt-1 text-[11px] leading-snug text-zinc-400">{hint}</p>
      ) : null}
    </Wrapper>
  );
}

function isTransparentColor(value: string | undefined | null): boolean {
  if (value == null) return false;
  const v = value.trim().toLowerCase();
  return v === "" || v === "transparent" || v === "none";
}

function ColorField({
  label,
  value,
  hint,
  onChange,
  onPickerOpen,
  allowTransparent = false,
}: {
  label: string;
  value: string;
  hint?: string;
  onChange: (hex: string) => void;
  /** Called before the native picker opens — save canvas selection here. */
  onPickerOpen?: () => void;
  /** Show a Transparent control (Block / Column / Stack chrome). */
  allowTransparent?: boolean;
}) {
  const transparent = allowTransparent && isTransparentColor(value);
  const hex = transparent
    ? "#ffffff"
    : value?.startsWith("#")
      ? value
      : `#${value || "ffffff"}`;
  return (
    <Field label={label} hint={hint} asDiv>
      <div className="flex items-center gap-2">
        <label
          className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-200 shadow-sm"
          onMouseDown={() => onPickerOpen?.()}
          title={transparent ? "Transparent — click to pick a color" : undefined}
        >
          <span
            className="absolute inset-0"
            style={
              transparent
                ? {
                    backgroundImage:
                      "linear-gradient(45deg,#e4e4e7 25%,transparent 25%),linear-gradient(-45deg,#e4e4e7 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e4e4e7 75%),linear-gradient(-45deg,transparent 75%,#e4e4e7 75%)",
                    backgroundSize: "8px 8px",
                    backgroundPosition: "0 0,0 4px,4px -4px,-4px 0",
                  }
                : { backgroundColor: hex }
            }
            aria-hidden
          />
          <input
            type="color"
            className="absolute inset-0 cursor-pointer opacity-0"
            value={/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#ffffff"}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
        <NamedHexInput
          className={`${inputCls} font-mono ${transparent ? "normal-case text-zinc-500" : ""}`}
          value={transparent ? "transparent" : hex}
          readOnly={transparent}
          onFocus={() => onPickerOpen?.()}
          onChange={(raw) => {
            let next = raw.trim();
            if (allowTransparent && /^transparent$/i.test(next)) {
              onChange("transparent");
              return;
            }
            if (!next.startsWith("#")) next = `#${next}`;
            if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next)) {
              if (next.length === 4) {
                next = `#${next[1]}${next[1]}${next[2]}${next[2]}${next[3]}${next[3]}`;
              }
              onChange(next.toLowerCase());
            }
          }}
        />
        {allowTransparent ? (
          <button
            type="button"
            className={`h-8 shrink-0 rounded-md border px-2 text-[11px] font-medium transition ${
              transparent
                ? "border-app-accent bg-app-accent text-app-accent-fg"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
            }`}
            title={
              transparent
                ? "Background is transparent"
                : "Remove fill — show what’s behind"
            }
            onClick={() => {
              onPickerOpen?.();
              onChange(transparent ? "#ffffff" : "transparent");
            }}
          >
            Transparent
          </button>
        ) : null}
      </div>
      <SourceColorSwatches
        value={transparent ? "" : hex}
        onPick={(next) => {
          onPickerOpen?.();
          onChange(next);
        }}
      />
    </Field>
  );
}

function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Field label={label} asDiv>
      <div className="flex overflow-hidden rounded-md border border-zinc-200 bg-white">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`h-8 flex-1 text-[11px] font-medium transition ${
                active
                  ? "bg-app-accent text-app-accent-fg"
                  : "bg-white text-zinc-600 hover:bg-zinc-50"
              } ${opt !== options[0] ? "border-l border-zinc-200" : ""}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

function AlignFields({
  align,
  verticalAlign,
  onPatch,
  defaultVertical = "top",
}: {
  align: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  onPatch: PatchFn;
  defaultVertical?: "top" | "middle" | "bottom";
}) {
  return (
    <div className="space-y-3">
      <SegmentedControl
        label="Horizontal"
        value={align}
        options={[
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
          { value: "right", label: "Right" },
        ]}
        onChange={(next) => onPatch({ align: next })}
      />
      <SegmentedControl
        label="Vertical"
        value={verticalAlign ?? defaultVertical}
        options={[
          { value: "top", label: "Top" },
          { value: "middle", label: "Middle" },
          { value: "bottom", label: "Bottom" },
        ]}
        onChange={(next) => onPatch({ verticalAlign: next })}
      />
    </div>
  );
}

function AdvancedSection({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!children) return null;
  return (
    <section className="border-b border-zinc-100 pb-4 last:border-b-0 last:pb-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className={sectionTitleCls + " mb-0"}>Advanced</span>
        <ChevronDown
          size={14}
          className={`text-zinc-400 transition ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? <div className="mt-3 space-y-3">{children}</div> : null}
    </section>
  );
}

function UnitInput({
  label,
  value,
  min,
  max,
  placeholder,
  unit = "px",
  hint,
  onChange,
  onFocus,
}: {
  label: string;
  value: number | string;
  min?: number;
  max?: number;
  placeholder?: string;
  unit?: string;
  hint?: string;
  onChange: (raw: string) => void;
  onFocus?: () => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="relative">
        <input
          type="number"
          className={`${inputCls} pr-9`}
          min={min}
          max={max}
          value={value}
          placeholder={placeholder}
          onFocus={onFocus}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
          {unit}
        </span>
      </div>
    </Field>
  );
}

function TileImageField({
  src,
  onCommitStart,
  onChangeSrc,
  onChangeAlt,
}: {
  src: string;
  onCommitStart: () => void;
  onChangeSrc: (src: string) => void;
  onChangeAlt?: (alt: string) => void;
}) {
  const [libraryOpen, setLibraryOpen] = useState(false);

  return (
    <div className="space-y-2">
      {src ? (
        <div className="overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            className="max-h-28 w-full object-cover object-center"
          />
        </div>
      ) : (
        <div className="flex h-20 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-zinc-200 bg-zinc-50 text-[12px] text-zinc-400">
          <ImageIcon size={16} className="text-zinc-300" />
          Add image
        </div>
      )}
      <button
        type="button"
        onClick={() => setLibraryOpen((open) => !open)}
        className="h-8 w-full rounded-md bg-app-accent text-[12px] font-medium text-app-accent-fg hover:bg-app-accent-hover"
      >
        {src
          ? libraryOpen
            ? "Hide library"
            : "Replace image"
          : libraryOpen
            ? "Hide library"
            : "Choose image"}
      </button>
      {libraryOpen ? (
        <ImageLibraryPicker
          onSelect={(item) => {
            onChangeSrc(item.src);
            onChangeAlt?.(item.name);
            setLibraryOpen(false);
          }}
        />
      ) : null}
      <Field label="Image URL">
        <input
          value={src}
          onFocus={onCommitStart}
          onChange={(event) => onChangeSrc(event.target.value)}
          placeholder="https://…"
          className={inputCls}
        />
      </Field>
    </div>
  );
}

/** Column width + mobile stack — only for horizontal (row) parents. */
function LayoutSection({
  tileId,
  weight,
}: {
  tileId: string;
  weight: number;
}) {
  const document = useBuilderStore((s) => s.document);
  const setEmailTileWeight = useBuilderStore((s) => s.setEmailTileWeight);
  const updateEmailTileSplitMeta = useBuilderStore(
    (s) => s.updateEmailTileSplitMeta
  );
  const checkpointHistory = useBuilderStore((s) => s.checkpointHistory);

  const tree = getActiveEmailTileTree(document);
  let parent = findEmailTileParent(tree, tileId);
  let widthId = tileId;
  let displayWeight = weight;

  // Column width lives on the slot stack when content is stacked in a card.
  if (parent && (parent.slotStack || isEmailTileSlotStack(parent))) {
    widthId = parent.id;
    displayWeight = parent.weight;
    parent = findEmailTileParent(tree, parent.id);
  }

  if (!parent || parent.children.length < 2 || parent.direction !== "row") {
    return null;
  }

  const templateW = clampEmailTemplateWidth(document.theme.contentWidth);
  const minPct = minWeightPct(templateW, true, parent.children.length);

  const applyPct = (raw: number) => {
    checkpointHistory();
    setEmailTileWeight(widthId, raw, {
      recordHistory: false,
      minPct,
    });
  };

  return (
    <InspectorSection title="Layout">
      <UnitInput
        label="Column width"
        value={Math.round(displayWeight * 10) / 10}
        min={Math.round(minPct)}
        max={100 - Math.round(minPct)}
        unit="%"
        hint={`Min ~${Math.round(minPct)}%. This block’s tile widths (${parent.children.map((c) => Math.round(c.weight)).join(" / ")}). Editing one adjusts its neighbor.`}
        onFocus={() => checkpointHistory()}
        onChange={(raw) => applyPct(Number(raw))}
      />
      <label className="flex items-center justify-between gap-3 text-[12px] text-zinc-700">
        <span>Stack on mobile</span>
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-zinc-300"
          checked={Boolean(parent.stackOnMobile)}
          onChange={(e) => {
            checkpointHistory();
            updateEmailTileSplitMeta(
              parent.id,
              { stackOnMobile: e.target.checked },
              { recordHistory: false }
            );
          }}
        />
      </label>
    </InspectorSection>
  );
}

const LAYOUT_META: Record<
  Exclude<EmailTileLayoutRole, "content" | "blocksRoot">,
  { title: string; subtitle: string; Icon: typeof Square }
> = {
  block: {
    title: "Block",
    subtitle: "Full-width band of columns",
    Icon: Rows2,
  },
  column: {
    title: "Column",
    subtitle: "Vertical lane inside a block",
    Icon: Columns2,
  },
  stack: {
    title: "Stack",
    subtitle: "Card chrome for stacked content",
    Icon: Layers,
  },
  stackRow: {
    title: "Stack row",
    subtitle: "Stacks side by side in a column",
    Icon: Columns2,
  },
};

/** Shared chrome controls for Block / Column / Stack / Stack row. */
function LayoutChromeSection({
  split,
  role,
}: {
  split: EmailTileSplit;
  role: EmailTileLayoutRole;
}) {
  const updateEmailTileSplitMeta = useBuilderStore(
    (s) => s.updateEmailTileSplitMeta
  );
  const moveEmailTileSibling = useBuilderStore((s) => s.moveEmailTileSibling);
  const checkpointHistory = useBuilderStore((s) => s.checkpointHistory);
  const document = useBuilderStore((s) => s.document);
  const tree = getActiveEmailTileTree(document);
  const parent = findEmailTileParent(tree, split.id);
  const siblingCount = parent?.children.length ?? 0;
  const index = parent?.children.findIndex((c) => c.id === split.id) ?? -1;
  const horizontal = Boolean(
    parent && (parent.direction === "row" || parent.stackRow)
  );

  const patch = (
    next: Parameters<typeof updateEmailTileSplitMeta>[1],
    record = true
  ) => {
    if (record) checkpointHistory();
    updateEmailTileSplitMeta(split.id, next, { recordHistory: false });
  };

  const meta =
    role === "blocksRoot"
      ? { title: "Blocks", subtitle: "Page section list", Icon: Rows2 }
      : LAYOUT_META[role as keyof typeof LAYOUT_META] ?? {
          title: "Layout",
          subtitle: "Background and spacing",
          Icon: Square,
        };

  return (
    <>
      <InspectorSection title={meta.title}>
        <p className="mb-2 text-[11px] leading-snug text-zinc-400">
          {role === "block"
            ? "Block chrome only — does not change column or stack spacing."
            : role === "column"
              ? "Column chrome only — stack cards keep their own padding."
              : role === "stack"
                ? "Stack (card) chrome only — content inside stays flush."
                : meta.subtitle}
        </p>
        <ColorField
          label="Background"
          allowTransparent
          hint="Transparent shows the page or parent color behind this layer."
          value={
            isTransparentColor(split.backgroundColor)
              ? "transparent"
              : split.backgroundColor ||
                (role === "column"
                  ? "transparent"
                  : role === "stack"
                    ? "#f4f4f4"
                    : "#ffffff")
          }
          onChange={(backgroundColor) => patch({ backgroundColor })}
        />
        <UnitInput
          label="Corner radius"
          value={split.borderRadius ?? (role === "stack" ? 12 : 0)}
          min={0}
          max={48}
          unit="px"
          onFocus={() => checkpointHistory()}
          onChange={(raw) =>
            patch(
              { borderRadius: Math.max(0, Math.min(48, Number(raw))) },
              false
            )
          }
        />
        {role === "stack" || role === "block" || role === "column" ? (
          <UnitInput
            label="Min height"
            value={
              typeof split.height === "number" && split.height > 0
                ? split.height
                : ""
            }
            min={0}
            placeholder="Auto"
            unit="px"
            hint="Empty = hug content. Min is content height; no max. Drag the bottom edge on the canvas to set."
            onFocus={() => checkpointHistory()}
            onChange={(raw) => {
              const n = Number(raw);
              patch(
                {
                  height:
                    raw.trim() === "" || !Number.isFinite(n) || n <= 0
                      ? undefined
                      : Math.max(0, Math.round(n)),
                },
                false
              );
            }}
          />
        ) : null}
        <TilePaddingFields
          tile={split}
          onPatch={(p, record = true) => patch(p, record)}
        />
        <TileMarginFields
          tile={split}
          onPatch={(p, record = true) => patch(p, record)}
        />
        {role === "block" || role === "column" || role === "stackRow" ? (
          <UnitInput
            label={role === "block" ? "Column gap" : "Stack gap"}
            value={split.gap ?? 0}
            min={0}
            max={64}
            unit="px"
            hint={
              role === "block"
                ? "Space between columns only (not stack padding)."
                : role === "column"
                  ? "Space between stacks only (not stack padding)."
                  : "Space between side-by-side stacks."
            }
            onFocus={() => checkpointHistory()}
            onChange={(raw) =>
              patch(
                { gap: Math.max(0, Math.min(64, Number(raw) || 0)) },
                false
              )
            }
          />
        ) : null}
      </InspectorSection>

      {siblingCount >= 2 && index >= 0 ? (
        <InspectorSection title="Order">
          <div className="flex gap-2">
            {horizontal ? (
              <>
                <button
                  type="button"
                  disabled={index <= 0}
                  className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  onClick={() => moveEmailTileSibling("left", split.id)}
                >
                  <ArrowLeft size={14} /> Move left
                </button>
                <button
                  type="button"
                  disabled={index >= siblingCount - 1}
                  className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  onClick={() => moveEmailTileSibling("right", split.id)}
                >
                  Move right <ArrowRight size={14} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={index <= 0}
                  className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  onClick={() => moveEmailTileSibling("up", split.id)}
                >
                  <ArrowUp size={14} /> Move up
                </button>
                <button
                  type="button"
                  disabled={index >= siblingCount - 1}
                  className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  onClick={() => moveEmailTileSibling("down", split.id)}
                >
                  Move down <ArrowDown size={14} />
                </button>
              </>
            )}
          </div>
        </InspectorSection>
      ) : null}
    </>
  );
}

/** Card chrome when editing content inside a stack — targets the stack. */
function CardStackSection({ tileId }: { tileId: string }) {
  const document = useBuilderStore((s) => s.document);
  const selectComponent = useBuilderStore((s) => s.selectComponent);
  const tree = getActiveEmailTileTree(document);
  const parent = findEmailTileParent(tree, tileId);
  if (!parent || !(parent.slotStack || isEmailTileSlotStack(parent))) {
    return null;
  }
  const stack = parent as EmailTileSplit;

  return (
    <>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-400">
          Card styles apply to the stack
        </span>
        <button
          type="button"
          className="text-[11px] font-medium text-zinc-700 underline-offset-2 hover:underline"
          onClick={() => selectComponent(stack.id)}
        >
          Select stack
        </button>
      </div>
      <LayoutChromeSection split={stack} role="stack" />
    </>
  );
}

export default function EmailTilesInspector() {
  const document = useBuilderStore((s) => s.document);
  const selectedId = useBuilderStore((s) => s.selectedComponentId);
  const updateEmailTile = useBuilderStore((s) => s.updateEmailTile);
  const replaceEmailTileContentType = useBuilderStore(
    (s) => s.replaceEmailTileContentType
  );
  const checkpointHistory = useBuilderStore((s) => s.checkpointHistory);
  const selectComponent = useBuilderStore((s) => s.selectComponent);
  const updateEmailTileSplitMeta = useBuilderStore(
    (s) => s.updateEmailTileSplitMeta
  );

  const tree = getActiveEmailTileTree(document);
  const selected = selectedId ? findEmailTile(tree, selectedId) : null;

  if (!selected) return null;

  // Layout node selected (block / column / stack / stack row)
  if (selected.kind === "split") {
    const role = getEmailTileLayoutRole(tree, selected.id) ?? "block";
    const meta =
      role === "blocksRoot"
        ? { title: "Blocks", subtitle: "Page sections", Icon: Rows2 }
        : LAYOUT_META[role as keyof typeof LAYOUT_META] ?? {
            title: "Layout",
            subtitle: "Structure",
            Icon: Square,
          };
    const HeaderIcon = meta.Icon;

    return (
      <aside
        className="pointer-events-auto absolute right-2 top-2 bottom-2 z-[120] flex w-[min(330px,calc(100%-1rem))] max-w-[330px] max-h-[calc(100%-1rem)] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-xl lg:w-[310px] xl:w-[330px]"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-600">
              <HeaderIcon size={14} />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-zinc-900">
                {meta.title}
              </div>
              <div className="truncate text-[11px] text-zinc-500">
                {meta.subtitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            title="Close"
            onClick={() => selectComponent(null)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <PanelRightClose size={14} />
          </button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
          <LayoutChromeSection split={selected} role={role} />
          {role === "block" ||
          (selected.direction === "row" && !selected.stackRow) ? (
            <label className="flex items-center justify-between gap-3 text-[12px] text-zinc-700">
              <span>Stack columns on mobile</span>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-zinc-300"
                checked={Boolean(selected.stackOnMobile)}
                onChange={(e) => {
                  checkpointHistory();
                  updateEmailTileSplitMeta(
                    selected.id,
                    { stackOnMobile: e.target.checked },
                    { recordHistory: false }
                  );
                }}
              />
            </label>
          ) : null}
        </div>
      </aside>
    );
  }

  const tile = selected;
  const choosing = isChooseContentTile(tile);
  const meta = choosing
    ? { title: "Choose content", subtitle: "Add content to this tile" }
    : TILE_META[tile.type];
  const HeaderIcon = choosing ? Type : CONTENT_ICON[tile.type];

  return (
    <aside
      className="pointer-events-auto absolute right-2 top-2 bottom-2 z-[120] flex w-[min(330px,calc(100%-1rem))] max-w-[330px] max-h-[calc(100%-1rem)] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-xl lg:w-[310px] xl:w-[330px]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-600">
            <HeaderIcon size={14} />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-zinc-900">
              {meta.title}
            </div>
            {meta.subtitle ? (
              <div className="truncate text-[11px] text-zinc-500">
                {meta.subtitle}
              </div>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          title="Close"
          onClick={() => selectComponent(null)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        >
          <PanelRightClose size={14} />
        </button>
      </div>

      <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {choosing ? (
          <>
            <LayoutSection tileId={tile.id} weight={tile.weight} />
            <InspectorSection title="Content">
              <div className="grid grid-cols-2 gap-2">
                {EMAIL_TILE_CONTENT_TYPES.map((entry) => {
                  const Icon = CONTENT_ICON[entry.type];
                  return (
                    <button
                      key={entry.type}
                      type="button"
                      onClick={() =>
                        replaceEmailTileContentType(tile.id, entry.type)
                      }
                      className="flex h-16 flex-col items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white text-[12px] font-medium text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50"
                    >
                      <Icon size={16} className="text-zinc-500" />
                      {entry.name}
                    </button>
                  );
                })}
              </div>
            </InspectorSection>
          </>
        ) : (
          <TileFields
            tile={tile}
            onPatch={(patch, record = true) => {
              if (record) checkpointHistory();
              updateEmailTile(tile.id, patch, { recordHistory: false });
            }}
          />
        )}
      </div>
    </aside>
  );
}

function TileFields({
  tile,
  onPatch,
}: {
  tile: EmailTileContent;
  onPatch: PatchFn;
}) {
  const document = useBuilderStore((s) => s.document);
  const tree = getActiveEmailTileTree(document);
  const parent = findEmailTileParent(tree, tile.id);
  const inStack = Boolean(
    parent && (parent.slotStack || isEmailTileSlotStack(parent))
  );
  // Inside a stack, card chrome (incl. radius) lives on the stack — not the leaf.
  const showContentRadius = !inStack;
  const checkpointHistory = useBuilderStore((s) => s.checkpointHistory);

  const spacerFields =
    tile.type === "spacer" ? (
      <>
        <InspectorSection title="Size">
          <UnitInput
            label="Height"
            value={
              typeof tile.height === "number" && Number.isFinite(tile.height)
                ? tile.height
                : 24
            }
            min={4}
            max={900}
            hint="Vertical space in pixels. Drag the stack’s bottom edge on the canvas to resize."
            onFocus={() => checkpointHistory()}
            onChange={(raw) => {
              const n = Number(raw);
              if (!Number.isFinite(n)) return;
              onPatch({ height: Math.max(4, Math.min(900, Math.round(n))) });
            }}
          />
        </InspectorSection>

        <InspectorSection title="Style">
          <ColorField
            label="Background"
            allowTransparent
            hint="Transparent shows the parent or page color behind this spacer."
            value={
              isTransparentColor(tile.backgroundColor)
                ? "transparent"
                : tile.backgroundColor || "transparent"
            }
            onChange={(backgroundColor) => onPatch({ backgroundColor })}
          />
        </InspectorSection>
      </>
    ) : null;

  return (
    <>
      {spacerFields}

      <CardStackSection tileId={tile.id} />

      {tile.type !== "text" && (
        <LayoutSection tileId={tile.id} weight={tile.weight} />
      )}

      {tile.type === "text" && (
        <>
          <TextTileInspector
            tile={tile}
            showCornerRadius={showContentRadius}
            onPatch={(patch, record = true) => onPatch(patch, record)}
          />
          <LayoutSection tileId={tile.id} weight={tile.weight} />
        </>
      )}

      {tile.type === "image" && (
        <>
          <InspectorSection title="Content">
            <TileImageField
              src={tile.src}
              onCommitStart={() => onPatch({}, true)}
              onChangeSrc={(src) => onPatch({ src }, false)}
              onChangeAlt={(alt) => onPatch({ alt }, false)}
            />
            <Field
              label="Alt text"
              hint={
                !tile.alt.trim()
                  ? "Helps recipients using screen readers."
                  : undefined
              }
            >
              <input
                className={inputCls}
                value={tile.alt}
                placeholder="Describe this image…"
                onChange={(e) => onPatch({ alt: e.target.value })}
              />
            </Field>
            <Field label="Link">
              <input
                className={inputCls}
                value={tile.href ?? ""}
                placeholder="https://…"
                onChange={(e) =>
                  onPatch({ href: e.target.value || undefined })
                }
              />
            </Field>
          </InspectorSection>

          <InspectorSection title="Size">
            <UnitInput
              label="Width"
              value={tile.width ?? ""}
              min={40}
              placeholder="Auto"
              onChange={(raw) =>
                onPatch({
                  width: raw ? Number(raw) : undefined,
                })
              }
            />
            <UnitInput
              label="Height"
              value={tile.height ?? ""}
              min={0}
              placeholder="Auto"
              hint="Empty = natural image size. Drag the bottom edge on the canvas to set height."
              onChange={(raw) =>
                onPatch({
                  height: raw ? Number(raw) : undefined,
                })
              }
            />
          </InspectorSection>

          <InspectorSection title="Alignment">
            <AlignFields
              align={tile.align ?? "center"}
              verticalAlign={tile.verticalAlign ?? "middle"}
              defaultVertical="middle"
              onPatch={onPatch}
            />
          </InspectorSection>

          <InspectorSection title="Style">
            <ColorField
              label="Background"
              value={tile.backgroundColor || "#ffffff"}
              onChange={(backgroundColor) => onPatch({ backgroundColor })}
            />
          </InspectorSection>

          <InspectorSection title="Spacing">
            {inStack ? (
              <p className="text-[11px] leading-snug text-zinc-400">
                Padding and margin are on the Stack above.
              </p>
            ) : (
              <>
                <TilePaddingFields tile={tile} onPatch={onPatch} />
                <TileMarginFields tile={tile} onPatch={onPatch} />
              </>
            )}
            {showContentRadius ? (
              <UnitInput
                label="Corner radius"
                value={tile.borderRadius ?? 8}
                min={0}
                max={48}
                onChange={(raw) => onPatch({ borderRadius: Number(raw) })}
              />
            ) : null}
          </InspectorSection>
        </>
      )}

      {tile.type === "button" && (
        <>
          <InspectorSection title="Content">
            <Field label="Label">
              <input
                className={inputCls}
                value={tile.label}
                onChange={(e) => onPatch({ label: e.target.value })}
              />
            </Field>
            <Field label="Link">
              <input
                className={inputCls}
                value={tile.href}
                placeholder="https://…"
                onChange={(e) => onPatch({ href: e.target.value })}
              />
            </Field>
          </InspectorSection>

          <InspectorSection title="Alignment">
            <AlignFields
              align={tile.align}
              verticalAlign={tile.verticalAlign ?? "middle"}
              defaultVertical="middle"
              onPatch={onPatch}
            />
          </InspectorSection>

          <InspectorSection title="Style">
            <ColorField
              label="Button color"
              value={tile.buttonColor}
              onChange={(buttonColor) => onPatch({ buttonColor })}
            />
            <ColorField
              label="Text color"
              value={tile.textColor}
              onChange={(textColor) => onPatch({ textColor })}
            />
            <ColorField
              label="Background"
              value={tile.backgroundColor || "#ffffff"}
              onChange={(backgroundColor) => onPatch({ backgroundColor })}
            />
          </InspectorSection>

          <InspectorSection title="Spacing">
            {inStack ? (
              <p className="text-[11px] leading-snug text-zinc-400">
                Padding and margin are on the Stack above.
              </p>
            ) : (
              <>
                <TilePaddingFields tile={tile} onPatch={onPatch} />
                <TileMarginFields tile={tile} onPatch={onPatch} />
              </>
            )}
            {showContentRadius ? (
              <UnitInput
                label="Corner radius"
                value={tile.borderRadius ?? 8}
                min={0}
                max={48}
                onChange={(raw) => onPatch({ borderRadius: Number(raw) })}
              />
            ) : null}
          </InspectorSection>

          <AdvancedSection>
            <label className="flex items-center justify-between gap-3 text-[12px] text-zinc-700">
              <span>Outlook compatibility</span>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-zinc-300"
                checked={tile.outlookVml !== false}
                onChange={(e) => onPatch({ outlookVml: e.target.checked })}
              />
            </label>
          </AdvancedSection>
        </>
      )}

      {tile.type === "spacer" && (
        <AdvancedSection>
          {inStack ? (
            <p className="text-[11px] leading-snug text-zinc-400">
              Padding and margin are on the Stack above.
            </p>
          ) : (
            <>
              <TilePaddingFields tile={tile} onPatch={onPatch} />
              <TileMarginFields tile={tile} onPatch={onPatch} />
            </>
          )}
          {showContentRadius ? (
            <UnitInput
              label="Corner radius"
              value={tile.borderRadius ?? 0}
              min={0}
              max={48}
              onChange={(raw) => onPatch({ borderRadius: Number(raw) })}
            />
          ) : null}
        </AdvancedSection>
      )}

      {tile.type === "divider" && (
        <>
          <InspectorSection title="Style">
            <ColorField
              label="Color"
              value={tile.color}
              onChange={(color) => onPatch({ color })}
            />
            <UnitInput
              label="Thickness"
              value={tile.thickness}
              min={1}
              max={8}
              onChange={(raw) => onPatch({ thickness: Number(raw) })}
            />
            <ColorField
              label="Background"
              value={tile.backgroundColor || "#ffffff"}
              onChange={(backgroundColor) => onPatch({ backgroundColor })}
            />
          </InspectorSection>

          <InspectorSection title="Spacing">
            <UnitInput
              label="Horizontal inset"
              value={tile.inset ?? 0}
              min={0}
              max={80}
              onChange={(raw) => onPatch({ inset: Number(raw) })}
            />
            {inStack ? (
              <p className="text-[11px] leading-snug text-zinc-400">
                Padding and margin are on the Stack above.
              </p>
            ) : (
              <>
                <TilePaddingFields tile={tile} onPatch={onPatch} />
                <TileMarginFields tile={tile} onPatch={onPatch} />
              </>
            )}
            {showContentRadius ? (
              <UnitInput
                label="Corner radius"
                value={tile.borderRadius ?? 8}
                min={0}
                max={48}
                onChange={(raw) => onPatch({ borderRadius: Number(raw) })}
              />
            ) : null}
          </InspectorSection>
        </>
      )}

      {tile.type === "icon" && (
        <>
          <InspectorSection title="Icon">
            <Field label="Name">
              <input
                className={inputCls}
                value={tile.iconName}
                readOnly
                title="Pick a different icon from the Icons panel"
              />
            </Field>
            <div>
              <span className={labelCls}>Style</span>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-0.5">
                {(["outline", "solid"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onPatch({ iconStyle: s })}
                    className={`h-8 rounded-md text-[12px] font-medium capitalize transition ${
                      tile.iconStyle === s
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-zinc-500 hover:text-zinc-800"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <UnitInput
              label="Size"
              value={tile.size}
              min={12}
              max={128}
              onChange={(raw) => onPatch({ size: Number(raw) })}
            />
            <ColorField
              label="Color"
              value={tile.color}
              onChange={(color) => onPatch({ color })}
            />
            <Field label="Link">
              <input
                className={inputCls}
                value={tile.href ?? ""}
                placeholder="https://…"
                onChange={(e) =>
                  onPatch({ href: e.target.value || undefined })
                }
              />
            </Field>
          </InspectorSection>

          <InspectorSection title="Alignment">
            <AlignFields
              align={tile.align}
              verticalAlign={tile.verticalAlign ?? "middle"}
              defaultVertical="middle"
              onPatch={onPatch}
            />
          </InspectorSection>

          <InspectorSection title="Style">
            <ColorField
              label="Background"
              value={tile.backgroundColor || "#ffffff"}
              onChange={(backgroundColor) => onPatch({ backgroundColor })}
            />
          </InspectorSection>

          <InspectorSection title="Spacing">
            {inStack ? (
              <p className="text-[11px] leading-snug text-zinc-400">
                Padding and margin are on the Stack above.
              </p>
            ) : (
              <>
                <TilePaddingFields tile={tile} onPatch={onPatch} />
                <TileMarginFields tile={tile} onPatch={onPatch} />
              </>
            )}
            {showContentRadius ? (
              <UnitInput
                label="Corner radius"
                value={tile.borderRadius ?? 8}
                min={0}
                max={48}
                onChange={(raw) => onPatch({ borderRadius: Number(raw) })}
              />
            ) : null}
          </InspectorSection>
        </>
      )}
    </>
  );
}
