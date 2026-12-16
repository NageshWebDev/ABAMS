"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Columns2,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  Megaphone,
  Minus,
  MousePointerClick,
  PanelRightClose,
  PanelRightOpen,
  PanelTop,
  RectangleHorizontal,
  Rows2,
  Rows3,
  Rows4,
  Space,
  Type,
  type LucideIcon,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import SourceColorSwatches, { NamedHexInput } from "./SourceColorSwatches";
import type { EmailBlock, EmailBlockType, EmailCellContent, EmailStructureBlock } from "../types";
import {
  clampEmailTemplateWidth,
  createCellContent,
  defaultLayoutForType,
  EMAIL_TEMPLATE_WIDTH_DEFAULT,
  getActiveEmailBlocks,
  structureContainsContentId,
} from "../utils/emailBlocks";
import ImageLibraryPicker from "./ImageLibraryPicker";

const panelBg = "bg-white";
const inputBg =
  "h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";
const labelCls =
  "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500";

const BLOCK_ICON: Record<EmailBlockType, LucideIcon> = {
  header: PanelTop,
  hero: LayoutTemplate,
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  divider: Minus,
  spacer: Space,
  footer: PanelTop,
  columns: Columns2,
  productRow: Rows2,
  accent: Megaphone,
  featureRow2: RectangleHorizontal,
  featureRow3: Rows3,
  featureRow4: Rows4,
  structure: LayoutGrid,
};

function blockIcon(type: string): LucideIcon {
  return BLOCK_ICON[type as EmailBlockType] ?? LayoutTemplate;
}

function supportsGap(type: EmailBlockType) {
  return (
    type === "featureRow2" ||
    type === "featureRow3" ||
    type === "featureRow4" ||
    type === "columns" ||
    type === "productRow" ||
    type === "structure"
  );
}

function Field({
  label,
  children,
  asDiv = false,
}: {
  label: string;
  children: ReactNode;
  asDiv?: boolean;
}) {
  const Tag = asDiv ? "div" : "label";
  return (
    <Tag className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </Tag>
  );
}

/** Upload, CDN link, or pick from library for email image fields. */
function EmailImageField({
  label,
  src,
  onCommitStart,
  onChangeSrc,
  onChangeAlt,
}: {
  label: string;
  src: string;
  onCommitStart: () => void;
  onChangeSrc: (src: string) => void;
  onChangeAlt?: (alt: string) => void;
}) {
  const [libraryOpen, setLibraryOpen] = useState(false);

  return (
    <div className="space-y-2">
      <div className={labelCls}>{label}</div>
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
        <div className="flex h-16 items-center justify-center rounded-md border border-dashed border-zinc-200 bg-zinc-50 text-[11px] text-zinc-400">
          No image yet
        </div>
      )}
      <input
        value={src}
        onFocus={onCommitStart}
        onChange={(event) => onChangeSrc(event.target.value)}
        placeholder="https://… or choose below"
        className={inputBg}
      />
      <button
        type="button"
        onClick={() => setLibraryOpen((open) => !open)}
        className="h-7 w-full rounded-md bg-app-accent text-[11px] font-medium text-app-accent-fg hover:bg-app-accent-hover"
      >
        {libraryOpen ? "Hide upload / CDN" : "Upload or use CDN link"}
      </button>
      {libraryOpen ? (
        <div className="thin-scroll max-h-64 overflow-y-auto rounded-md border border-zinc-200 p-1">
          <ImageLibraryPicker
            variant="light"
            selectOnUpload
            selectOnCdnAdd
            onSelect={(item) => {
              onCommitStart();
              onChangeSrc(item.src);
              onChangeAlt?.(item.name);
              setLibraryOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function EmailImageSizeFields({
  width,
  height,
  defaultWidth,
  maxWidth = 800,
  onCommitStart,
  onChange,
}: {
  width: number;
  height: number;
  defaultWidth: number;
  maxWidth?: number;
  onCommitStart: () => void;
  onChange: (patch: { width?: number; height?: number }) => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        Image size
      </div>
      <Field label="Width (px)">
        <input
          type="number"
          min={40}
          max={maxWidth}
          value={width || defaultWidth}
          onFocus={onCommitStart}
          onChange={(event) =>
            onChange({
              width: Math.max(
                40,
                Math.min(
                  maxWidth,
                  Number(event.target.value) || defaultWidth
                )
              ),
            })
          }
          className={inputBg}
        />
      </Field>
      <Field label="Height (px) · 0 = auto">
        <input
          type="number"
          min={0}
          max={1200}
          value={height || 0}
          onFocus={onCommitStart}
          onChange={(event) =>
            onChange({
              height: Math.max(0, Number(event.target.value) || 0),
            })
          }
          className={inputBg}
        />
      </Field>
    </div>
  );
}

function sidesEqual(a: number, b: number, c: number, d: number) {
  return a === b && b === c && c === d;
}

function clampLayoutPx(value: unknown, max = 120) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.round(n)));
}

/** Single value + unit, full-width — avoids cramped helper text beside the input. */
function UnitField({
  value,
  max = 120,
  onCommitStart,
  onChange,
}: {
  value: number;
  max?: number;
  onCommitStart: () => void;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex h-8 items-center rounded-md border border-zinc-200 bg-white focus-within:border-zinc-300 focus-within:ring-2 focus-within:ring-zinc-900/5">
      <input
        type="number"
        min={0}
        max={max}
        value={value}
        onFocus={onCommitStart}
        onChange={(event) =>
          onChange(clampLayoutPx(event.target.value, max))
        }
        className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[12px] tabular-nums text-zinc-900 outline-none"
      />
      <span className="shrink-0 pr-2.5 text-[11px] text-zinc-400">px</span>
    </div>
  );
}

function SideModeToggle({
  mode,
  onChange,
}: {
  mode: "all" | "each";
  onChange: (mode: "all" | "each") => void;
}) {
  return (
    <div
      role="group"
      aria-label="Spacing mode"
      className="inline-grid shrink-0 grid-cols-2 gap-0.5 rounded-md bg-zinc-100 p-0.5"
    >
      {(
        [
          ["all", "All"],
          ["each", "Each"],
        ] as const
      ).map(([id, label]) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={`h-6 min-w-[2.75rem] rounded-[5px] px-2 text-[10px] font-medium transition ${
              active
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function SideInputs({
  values,
  keys,
  onCommitStart,
  onChange,
}: {
  values: [number, number, number, number];
  keys: [string, string, string, string];
  onCommitStart: () => void;
  onChange: (patch: Partial<EmailBlock>) => void;
}) {
  const labels = ["Top", "Right", "Bottom", "Left"] as const;
  return (
    <div className="grid grid-cols-2 gap-2">
      {labels.map((label, index) => (
        <label key={keys[index]} className="min-w-0 space-y-1">
          <span className="block text-[10px] font-medium text-zinc-500">
            {label}
          </span>
          <div className="flex h-8 items-center rounded-md border border-zinc-200 bg-white focus-within:border-zinc-300 focus-within:ring-2 focus-within:ring-zinc-900/5">
            <input
              type="number"
              min={0}
              max={120}
              value={values[index]}
              onFocus={onCommitStart}
              onChange={(event) =>
                onChange({
                  [keys[index]]: clampLayoutPx(event.target.value),
                })
              }
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-[12px] tabular-nums text-zinc-900 outline-none"
            />
            <span className="shrink-0 pr-2 text-[10px] text-zinc-400">px</span>
          </div>
        </label>
      ))}
    </div>
  );
}

function SpacingControl({
  label,
  hintAll,
  hintEach,
  mode,
  onModeChange,
  allValue,
  onAllChange,
  sideValues,
  sideKeys,
  onCommitStart,
  onChange,
}: {
  label: string;
  hintAll: string;
  hintEach: string;
  mode: "all" | "each";
  onModeChange: (mode: "all" | "each") => void;
  allValue: number;
  onAllChange: (next: number) => void;
  sideValues: [number, number, number, number];
  sideKeys: [string, string, string, string];
  onCommitStart: () => void;
  onChange: (patch: Partial<EmailBlock>) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-medium text-zinc-900">{label}</span>
        <SideModeToggle mode={mode} onChange={onModeChange} />
      </div>
      {mode === "all" ? (
        <UnitField
          value={allValue}
          onCommitStart={onCommitStart}
          onChange={onAllChange}
        />
      ) : (
        <SideInputs
          values={sideValues}
          keys={sideKeys}
          onCommitStart={onCommitStart}
          onChange={onChange}
        />
      )}
      <p className="text-[10px] leading-snug text-zinc-400">
        {mode === "all" ? hintAll : hintEach}
      </p>
    </div>
  );
}

function SimplePxRow({
  label,
  value,
  max = 48,
  onCommitStart,
  onChange,
}: {
  label: string;
  value: number;
  max?: number;
  onCommitStart: () => void;
  onChange: (next: number) => void;
}) {
  return (
    <div className="space-y-2">
      <span className="text-[12px] font-medium text-zinc-900">{label}</span>
      <UnitField
        value={value}
        max={max}
        onCommitStart={onCommitStart}
        onChange={onChange}
      />
    </div>
  );
}

function LayoutFields({
  block,
  onChange,
  onCommitStart,
}: {
  block: EmailBlock;
  onChange: (patch: Partial<EmailBlock>) => void;
  onCommitStart: () => void;
}) {
  const d = defaultLayoutForType(block.type);
  const paddingTop = block.paddingTop ?? d.paddingTop;
  const paddingRight = block.paddingRight ?? d.paddingRight;
  const paddingBottom = block.paddingBottom ?? d.paddingBottom;
  const paddingLeft = block.paddingLeft ?? d.paddingLeft;
  const marginTop = block.marginTop ?? d.marginTop;
  const marginRight = block.marginRight ?? d.marginRight;
  const marginBottom = block.marginBottom ?? d.marginBottom;
  const marginLeft = block.marginLeft ?? d.marginLeft;
  const borderRadius = block.borderRadius ?? d.borderRadius;
  const gap = block.gap ?? d.gap;

  const [paddingMode, setPaddingMode] = useState<"all" | "each">(() =>
    sidesEqual(paddingTop, paddingRight, paddingBottom, paddingLeft)
      ? "all"
      : "each"
  );
  const [marginMode, setMarginMode] = useState<"all" | "each">(() =>
    sidesEqual(marginTop, marginRight, marginBottom, marginLeft)
      ? "all"
      : "each"
  );

  useEffect(() => {
    setPaddingMode(
      sidesEqual(paddingTop, paddingRight, paddingBottom, paddingLeft)
        ? "all"
        : "each"
    );
    setMarginMode(
      sidesEqual(marginTop, marginRight, marginBottom, marginLeft)
        ? "all"
        : "each"
    );
    // Reset when switching blocks only.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- block.id gate
  }, [block.id]);

  const setAllPadding = (next: number) => {
    onChange({
      paddingTop: next,
      paddingRight: next,
      paddingBottom: next,
      paddingLeft: next,
    });
  };

  const setAllMargin = (next: number) => {
    onChange({
      marginTop: next,
      marginRight: next,
      marginBottom: next,
      marginLeft: next,
    });
  };

  const onPaddingModeChange = (mode: "all" | "each") => {
    if (mode === "all") setAllPadding(paddingTop);
    setPaddingMode(mode);
  };

  const onMarginModeChange = (mode: "all" | "each") => {
    if (mode === "all") setAllMargin(marginTop);
    setMarginMode(mode);
  };

  return (
    <div className="space-y-4">
      <div className={labelCls}>Layout</div>

      <SpacingControl
        label="Padding"
        hintAll="Inside spacing, same on all sides"
        hintEach="Inside spacing for each side"
        mode={paddingMode}
        onModeChange={onPaddingModeChange}
        allValue={paddingTop}
        onAllChange={setAllPadding}
        sideValues={[paddingTop, paddingRight, paddingBottom, paddingLeft]}
        sideKeys={[
          "paddingTop",
          "paddingRight",
          "paddingBottom",
          "paddingLeft",
        ]}
        onCommitStart={onCommitStart}
        onChange={onChange}
      />

      <SpacingControl
        label="Margin"
        hintAll="Outside spacing, same on all sides"
        hintEach="Outside spacing for each side"
        mode={marginMode}
        onModeChange={onMarginModeChange}
        allValue={marginTop}
        onAllChange={setAllMargin}
        sideValues={[marginTop, marginRight, marginBottom, marginLeft]}
        sideKeys={["marginTop", "marginRight", "marginBottom", "marginLeft"]}
        onCommitStart={onCommitStart}
        onChange={onChange}
      />

      <SimplePxRow
        label="Border radius"
        value={borderRadius}
        max={48}
        onCommitStart={onCommitStart}
        onChange={(next) => onChange({ borderRadius: next })}
      />

      {supportsGap(block.type) ? (
        <SimplePxRow
          label="Gap"
          value={gap}
          max={48}
          onCommitStart={onCommitStart}
          onChange={(next) => onChange({ gap: next })}
        />
      ) : null}
    </div>
  );
}

function EmailBlockFields({
  block,
  templateWidth,
  selectedContentId,
  onChange,
  onCommitStart,
  onSelectContent,
  onClearContentSelection,
}: {
  block: EmailBlock;
  templateWidth: number;
  selectedContentId: string | null;
  onChange: (patch: Partial<EmailBlock>) => void;
  onCommitStart: () => void;
  onSelectContent: (columnId: string, contentId: string) => void;
  onClearContentSelection: () => void;
}) {
  const maxImageWidth = clampEmailTemplateWidth(templateWidth);
  const defaultImageWidth = Math.min(
    EMAIL_TEMPLATE_WIDTH_DEFAULT,
    maxImageWidth
  );

  const text = (
    key: string,
    value: string,
    label: string,
    multiline = false
  ) => (
    <Field label={label}>
      {multiline ? (
        <textarea
          value={value}
          rows={4}
          onFocus={onCommitStart}
          onChange={(event) =>
            onChange({ [key]: event.target.value } as Partial<EmailBlock>)
          }
          className={`${inputBg} h-auto min-h-[5rem] py-2`}
        />
      ) : (
        <input
          value={value}
          onFocus={onCommitStart}
          onChange={(event) =>
            onChange({ [key]: event.target.value } as Partial<EmailBlock>)
          }
          className={inputBg}
        />
      )}
    </Field>
  );

  const color = (key: string, value: string, label: string) => (
    <Field label={label} asDiv>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value || "#ffffff"}
          onFocus={onCommitStart}
          onChange={(event) =>
            onChange({ [key]: event.target.value } as Partial<EmailBlock>)
          }
          className="h-7 w-9 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
        />
        <NamedHexInput
          value={value}
          onFocus={onCommitStart}
          onChange={(next) =>
            onChange({ [key]: next } as Partial<EmailBlock>)
          }
          className={inputBg}
        />
      </div>
      <SourceColorSwatches
        value={value}
        onPick={(hex) => {
          onCommitStart();
          onChange({ [key]: hex } as Partial<EmailBlock>);
        }}
      />
    </Field>
  );

  let fields: ReactNode = null;

  switch (block.type) {
    case "header":
      fields = (
        <div className="space-y-3">
          {text("logoText", block.logoText, "Logo text")}
          <EmailImageField
            label="Logo image"
            src={block.logoSrc || ""}
            onCommitStart={onCommitStart}
            onChangeSrc={(src) => onChange({ logoSrc: src })}
          />
          {color("backgroundColor", block.backgroundColor, "Background")}
          {color("textColor", block.textColor, "Text color")}
        </div>
      );
      break;
    case "hero":
      fields = (
        <div className="space-y-3">
          {text("headline", block.headline, "Headline", true)}
          {text("support", block.support, "Support", true)}
          <EmailImageField
            label="Hero image"
            src={block.imageSrc}
            onCommitStart={onCommitStart}
            onChangeSrc={(src) => onChange({ imageSrc: src })}
            onChangeAlt={(alt) => onChange({ imageAlt: alt })}
          />
          <EmailImageSizeFields
            width={block.width ?? defaultImageWidth}
            height={block.height ?? 0}
            defaultWidth={defaultImageWidth}
            maxWidth={maxImageWidth}
            onCommitStart={onCommitStart}
            onChange={(patch) => onChange(patch)}
          />
          {text("imageAlt", block.imageAlt, "Image alt")}
          {color("backgroundColor", block.backgroundColor, "Background")}
          {color("textColor", block.textColor, "Text color")}
        </div>
      );
      break;
    case "text":
      fields = (
        <div className="space-y-3">
          {text("text", block.text, "Copy", true)}
          <Field label="Align">
            <select
              value={block.align}
              onFocus={onCommitStart}
              onChange={(event) =>
                onChange({
                  align: event.target.value as "left" | "center" | "right",
                })
              }
              className={inputBg}
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </Field>
          <Field label="Font size">
            <input
              type="number"
              min={12}
              max={48}
              value={block.fontSize}
              onFocus={onCommitStart}
              onChange={(event) =>
                onChange({ fontSize: Number(event.target.value) || 16 })
              }
              className={inputBg}
            />
          </Field>
          {color("color", block.color, "Text color")}
          {color("backgroundColor", block.backgroundColor, "Background")}
        </div>
      );
      break;
    case "image":
      fields = (
        <div className="space-y-3">
          <EmailImageField
            label="Image"
            src={block.src}
            onCommitStart={onCommitStart}
            onChangeSrc={(src) => onChange({ src })}
            onChangeAlt={(alt) => onChange({ alt })}
          />
          <EmailImageSizeFields
            width={block.width ?? defaultImageWidth}
            height={block.height ?? 0}
            defaultWidth={defaultImageWidth}
            maxWidth={maxImageWidth}
            onCommitStart={onCommitStart}
            onChange={(patch) => onChange(patch)}
          />
          {text("alt", block.alt, "Alt text")}
          {text("href", block.href || "", "Link URL")}
          {color("backgroundColor", block.backgroundColor, "Background")}
        </div>
      );
      break;
    case "button":
      fields = (
        <div className="space-y-3">
          {text("label", block.label, "Label")}
          {text("href", block.href, "Link URL")}
          <Field label="Align">
            <select
              value={block.align}
              onFocus={onCommitStart}
              onChange={(event) =>
                onChange({
                  align: event.target.value as "left" | "center" | "right",
                })
              }
              className={inputBg}
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </Field>
          {color("buttonColor", block.buttonColor, "Button color")}
          {color("textColor", block.textColor, "Label color")}
          {color("backgroundColor", block.backgroundColor, "Row background")}
        </div>
      );
      break;
    case "divider":
      fields = (
        <div className="space-y-3">
          {color("color", block.color, "Line color")}
          {color("backgroundColor", block.backgroundColor, "Background")}
        </div>
      );
      break;
    case "spacer":
      fields = (
        <div className="space-y-3">
          <Field label="Height (px)">
            <input
              type="number"
              min={4}
              max={120}
              value={block.height}
              onFocus={onCommitStart}
              onChange={(event) =>
                onChange({ height: Number(event.target.value) || 24 })
              }
              className={inputBg}
            />
          </Field>
          {color("backgroundColor", block.backgroundColor, "Background")}
        </div>
      );
      break;
    case "footer":
      fields = (
        <div className="space-y-3">
          {text("text", block.text, "Footer text", true)}
          {color("backgroundColor", block.backgroundColor, "Background")}
          {color("textColor", block.textColor, "Text color")}
        </div>
      );
      break;
    case "columns":
      fields = (
        <div className="space-y-3">
          {text("leftTitle", block.leftTitle, "Left title")}
          {text("leftBody", block.leftBody, "Left body", true)}
          {text("rightTitle", block.rightTitle, "Right title")}
          {text("rightBody", block.rightBody, "Right body", true)}
          {color("backgroundColor", block.backgroundColor, "Background")}
          {color("textColor", block.textColor, "Text color")}
        </div>
      );
      break;
    case "productRow":
      fields = (
        <div className="space-y-3">
          {text("title", block.title, "Product name", true)}
          {text("body", block.body, "Bullets / details", true)}
          <EmailImageField
            label="Product image"
            src={block.imageSrc}
            onCommitStart={onCommitStart}
            onChangeSrc={(src) => onChange({ imageSrc: src })}
            onChangeAlt={(alt) => onChange({ imageAlt: alt })}
          />
          <EmailImageSizeFields
            width={block.width ?? Math.min(300, maxImageWidth)}
            height={block.height ?? 0}
            defaultWidth={Math.min(300, maxImageWidth)}
            maxWidth={maxImageWidth}
            onCommitStart={onCommitStart}
            onChange={(patch) => onChange(patch)}
          />
          {text("imageAlt", block.imageAlt, "Image description")}
          <Field label="Image on left / right">
            <select
              value={block.imageSide}
              onFocus={onCommitStart}
              onChange={(event) =>
                onChange({
                  imageSide: event.target.value as "left" | "right",
                })
              }
              className={inputBg}
            >
              <option value="left">Image on left</option>
              <option value="right">Image on right</option>
            </select>
          </Field>
          {color("backgroundColor", block.backgroundColor, "Background")}
          {color("textColor", block.textColor, "Text color")}
        </div>
      );
      break;
    case "accent":
      fields = (
        <div className="space-y-3">
          {text("text", block.text, "Announcement text", true)}
          {color("backgroundColor", block.backgroundColor, "Band color")}
          {color("textColor", block.textColor, "Text color")}
        </div>
      );
      break;
    case "featureRow2":
    case "featureRow3":
    case "featureRow4":
      fields = (
        <FeatureRowFields
          block={block}
          onChange={onChange}
          onCommitStart={onCommitStart}
        />
      );
      break;
    case "structure":
      fields = (
        <StructureFields
          block={block}
          selectedContentId={selectedContentId}
          onChange={onChange}
          onCommitStart={onCommitStart}
          onSelectContent={onSelectContent}
          onClearContentSelection={onClearContentSelection}
        />
      );
      break;
  }

  // When editing a nested structure child, skip the row Layout section.
  if (block.type === "structure" && selectedContentId) {
    return <div className="space-y-4">{fields}</div>;
  }

  return (
    <div className="space-y-4">
      <LayoutFields
        block={block}
        onChange={onChange}
        onCommitStart={onCommitStart}
      />
      {fields}
    </div>
  );
}

function StructureFields({
  block,
  selectedContentId,
  onChange,
  onCommitStart,
  onSelectContent,
  onClearContentSelection,
}: {
  block: EmailStructureBlock;
  selectedContentId: string | null;
  onChange: (patch: Partial<EmailBlock>) => void;
  onCommitStart: () => void;
  onSelectContent: (columnId: string, contentId: string) => void;
  onClearContentSelection: () => void;
}) {
  const setColumns = (columns: EmailStructureBlock["columns"]) => {
    onChange({ columns } as Partial<EmailBlock>);
  };

  const findContent = () => {
    if (!selectedContentId) return null;
    for (let ci = 0; ci < block.columns.length; ci += 1) {
      const col = block.columns[ci];
      const contentIndex = col.contents.findIndex(
        (item) => item.id === selectedContentId
      );
      if (contentIndex >= 0) {
        return {
          column: col,
          columnIndex: ci,
          content: col.contents[contentIndex],
          contentIndex,
          nestedHostIndex: null as number | null,
          nestedColumnIndex: null as number | null,
        };
      }

      for (let hi = 0; hi < col.contents.length; hi += 1) {
        const host = col.contents[hi];
        if (host.type !== "structure") continue;
        for (let nci = 0; nci < host.columns.length; nci += 1) {
          const nestedCol = host.columns[nci];
          const nestedContentIndex = nestedCol.contents.findIndex(
            (item) => item.id === selectedContentId
          );
          if (nestedContentIndex >= 0) {
            return {
              column: nestedCol,
              columnIndex: ci,
              content: nestedCol.contents[nestedContentIndex],
              contentIndex: nestedContentIndex,
              nestedHostIndex: hi,
              nestedColumnIndex: nci,
            };
          }
        }
      }
    }
    return null;
  };

  const updateContent = (
    columnIndex: number,
    contentIndex: number,
    patch: Partial<EmailCellContent>,
    nestedHostIndex: number | null = null,
    nestedColumnIndex: number | null = null
  ) => {
    const columns = block.columns.map((col, ci) => {
      if (ci !== columnIndex) return col;
      if (nestedHostIndex == null || nestedColumnIndex == null) {
        return {
          ...col,
          contents: col.contents.map((item, ii) =>
            ii === contentIndex
              ? ({ ...item, ...patch } as EmailCellContent)
              : item
          ),
        };
      }
      return {
        ...col,
        contents: col.contents.map((entry, hi) => {
          if (hi !== nestedHostIndex || entry.type !== "structure") return entry;
          return {
            ...entry,
            columns: entry.columns.map((nc, nci) => {
              if (nci !== nestedColumnIndex) return nc;
              return {
                ...nc,
                contents: nc.contents.map((item, ii) =>
                  ii === contentIndex
                    ? ({ ...item, ...patch } as EmailCellContent)
                    : item
                ),
              };
            }),
          };
        }),
      };
    });
    setColumns(columns);
  };

  const addContent = (
    columnIndex: number,
    type: Exclude<EmailCellContent["type"], "structure">
  ) => {
    onCommitStart();
    const nextItem = createCellContent(type);
    const columns = block.columns.map((col, ci) => {
      if (ci !== columnIndex) return col;
      // One content cell per section — replace, don't stack.
      return { ...col, contents: [nextItem] };
    });
    setColumns(columns);
    onSelectContent(block.columns[columnIndex].id, nextItem.id);
  };

  const removeContent = (columnIndex: number, contentIndex: number) => {
    onCommitStart();
    const columns = block.columns.map((col, ci) => {
      if (ci !== columnIndex) return col;
      return {
        ...col,
        contents: col.contents.filter((_, ii) => ii !== contentIndex),
      };
    });
    setColumns(columns);
    onClearContentSelection();
  };

  const selected = findContent();

  // If nested id is stale, fall back to structure controls.
  if (selectedContentId && selected) {
    const {
      column,
      columnIndex,
      content,
      contentIndex,
      nestedHostIndex,
      nestedColumnIndex,
    } = selected;
    const patchContent = (patch: Partial<EmailCellContent>) =>
      updateContent(
        columnIndex,
        contentIndex,
        patch,
        nestedHostIndex,
        nestedColumnIndex
      );
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-500">
          <button
            type="button"
            onClick={onClearContentSelection}
            className="font-medium text-zinc-700 underline-offset-2 hover:underline"
          >
            Structure
          </button>
          <span className="text-zinc-300">/</span>
          <span>
            {nestedHostIndex != null ? "Nested · " : ""}Column {columnIndex + 1}
          </span>
          <span className="text-zinc-300">/</span>
          <span className="capitalize text-zinc-800">{content.type}</span>
        </div>

        <div className="flex flex-wrap gap-0.5">
          <button
            type="button"
            title="Remove"
            className="rounded-md border border-red-200 px-2 py-1 text-[10px] text-red-600 hover:bg-red-50"
            onClick={() => removeContent(columnIndex, contentIndex)}
          >
            Delete
          </button>
        </div>

        {content.type === "text" ? (
          <div className="space-y-3">
            <Field label="Copy">
              <textarea
                value={content.text}
                rows={5}
                onFocus={onCommitStart}
                onChange={(event) =>
                  patchContent({
                    text: event.target.value,
                  })
                }
                className={`${inputBg} h-auto min-h-[5rem] py-2`}
              />
            </Field>
            <Field label="Font size">
              <input
                type="number"
                min={10}
                max={48}
                value={content.fontSize}
                onFocus={onCommitStart}
                onChange={(event) =>
                  patchContent({
                    fontSize: Number(event.target.value) || 14,
                  })
                }
                className={inputBg}
              />
            </Field>
            {colorField(
              content.color,
              "Text color",
              onCommitStart,
              (value) => patchContent({ color: value })
            )}
          </div>
        ) : null}

        {content.type === "image" ? (
          <div className="space-y-3">
            <EmailImageField
              label="Image"
              src={content.src}
              onCommitStart={onCommitStart}
              onChangeSrc={(src) => patchContent({ src })}
              onChangeAlt={(alt) => patchContent({ alt })}
            />
            <Field label="Width (px)">
              <input
                type="number"
                min={40}
                max={800}
                value={content.width || 280}
                onFocus={onCommitStart}
                onChange={(event) =>
                  patchContent({
                    width: Number(event.target.value) || 280,
                  })
                }
                className={inputBg}
              />
            </Field>
            <Field label="Height (px) · 0 = auto">
              <input
                type="number"
                min={0}
                max={1200}
                value={content.height || 0}
                onFocus={onCommitStart}
                onChange={(event) =>
                  patchContent({
                    height: Number(event.target.value) || 0,
                  })
                }
                className={inputBg}
              />
            </Field>
          </div>
        ) : null}

        {content.type === "button" ? (
          <div className="space-y-3">
            <Field label="Label">
              <input
                value={content.label}
                onFocus={onCommitStart}
                onChange={(event) =>
                  patchContent({
                    label: event.target.value,
                  })
                }
                className={inputBg}
              />
            </Field>
            <Field label="Link URL">
              <input
                value={content.href}
                onFocus={onCommitStart}
                onChange={(event) =>
                  patchContent({
                    href: event.target.value,
                  })
                }
                className={inputBg}
              />
            </Field>
            {colorField(
              content.buttonColor,
              "Button color",
              onCommitStart,
              (value) => patchContent({ buttonColor: value })
            )}
            {colorField(
              content.textColor,
              "Label color",
              onCommitStart,
              (value) => patchContent({ textColor: value })
            )}
          </div>
        ) : null}

        {content.type === "spacer" ? (
          <Field label="Height (px)">
            <input
              type="number"
              min={4}
              max={200}
              value={content.height}
              onFocus={onCommitStart}
              onChange={(event) =>
                patchContent({
                  height: Number(event.target.value) || 16,
                })
              }
              className={inputBg}
            />
          </Field>
        ) : null}

        {content.type === "structure" ? (
          <p className="text-[10px] leading-snug text-zinc-400">
            Nested layout with {content.columns.length} column
            {content.columns.length === 1 ? "" : "s"}. Select it on the canvas
            to manage cells, or delete and insert another layout.
          </p>
        ) : null}

        <p className="text-[10px] leading-snug text-zinc-400">
          Column width {Math.round(column.widthPct)}%. Click empty structure
          area for row settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[10px] leading-snug text-zinc-400">
        Click a section or content cell on the canvas to edit it. Change layout
        from the canvas block or section bar.
      </p>

      {colorField(
        block.backgroundColor,
        "Row background",
        onCommitStart,
        (value) => onChange({ backgroundColor: value } as Partial<EmailBlock>)
      )}

      {block.columns.map((col, columnIndex) => (
        <div
          key={col.id}
          className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-800">
              {block.direction === "stack"
                ? `Section ${columnIndex + 1}`
                : `Column ${columnIndex + 1}`}
            </span>
            <span className="text-[10px] tabular-nums text-zinc-400">
              {block.direction === "stack"
                ? "100%"
                : `${Math.round(col.widthPct)}%`}
            </span>
          </div>

          {colorField(
            col.backgroundColor,
            "Column background",
            onCommitStart,
            (value) => {
              const columns = block.columns.map((item, index) =>
                index === columnIndex
                  ? { ...item, backgroundColor: value }
                  : item
              );
              setColumns(columns);
            }
          )}

          {col.contents.length > 0 ? (
            <div className="space-y-1">
              {col.contents.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectContent(col.id, item.id)}
                  className="flex w-full items-center justify-between rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-left hover:bg-zinc-50"
                >
                  <span className="truncate text-[11px] capitalize text-zinc-800">
                    {item.type}
                    {item.type === "text"
                      ? ` · ${item.text.slice(0, 24)}`
                      : ""}
                  </span>
                  <span className="text-[10px] text-zinc-400">Edit</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-zinc-400">Empty column</p>
          )}

          <div className="flex flex-wrap gap-1">
            {(["text", "image", "button", "spacer"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => addContent(columnIndex, type)}
                className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[10px] font-medium capitalize text-zinc-600 hover:bg-zinc-100"
              >
                Set {type}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function colorField(
  value: string,
  label: string,
  onCommitStart: () => void,
  onChange: (value: string) => void
) {
  return (
    <Field label={label} asDiv>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value || "#ffffff"}
          onFocus={onCommitStart}
          onChange={(event) => onChange(event.target.value)}
          className="h-7 w-9 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
        />
        <NamedHexInput
          value={value}
          onFocus={onCommitStart}
          onChange={(next) => onChange(next)}
          className={inputBg}
        />
      </div>
      <SourceColorSwatches
        value={value}
        onPick={(hex) => {
          onCommitStart();
          onChange(hex);
        }}
      />
    </Field>
  );
}

function FeatureRowFields({
  block,
  onChange,
  onCommitStart,
}: {
  block: Extract<
    EmailBlock,
    { type: "featureRow2" | "featureRow3" | "featureRow4" }
  >;
  onChange: (patch: Partial<EmailBlock>) => void;
  onCommitStart: () => void;
}) {
  const columns =
    block.type === "featureRow2" ? 2 : block.type === "featureRow3" ? 3 : 4;
  const cells = [...block.cells];
  while (cells.length < columns) {
    cells.push({
      title: `Feature ${cells.length + 1}`,
      body: "Short supporting copy for this card.",
      backgroundColor: "#334155",
    });
  }

  const updateCell = (
    index: number,
    patch: Partial<(typeof cells)[number]>
  ) => {
    const next = cells.map((cell, i) =>
      i === index ? { ...cell, ...patch } : cell
    );
    onChange({ cells: next } as Partial<EmailBlock>);
  };

  return (
    <div className="space-y-4">
      <Field label="Text color (all cards)" asDiv>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={block.textColor || "#ffffff"}
            onFocus={onCommitStart}
            onChange={(event) => onChange({ textColor: event.target.value })}
            className="h-7 w-9 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
          />
          <NamedHexInput
            value={block.textColor}
            onFocus={onCommitStart}
            onChange={(next) => onChange({ textColor: next })}
            className={inputBg}
          />
        </div>
        <SourceColorSwatches
          value={block.textColor || "#ffffff"}
          onPick={(hex) => {
            onCommitStart();
            onChange({ textColor: hex });
          }}
        />
      </Field>
      <Field label="Gap / outer color" asDiv>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={block.gapColor || "#ffffff"}
            onFocus={onCommitStart}
            onChange={(event) => onChange({ gapColor: event.target.value })}
            className="h-7 w-9 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
          />
          <NamedHexInput
            value={block.gapColor}
            onFocus={onCommitStart}
            onChange={(next) => onChange({ gapColor: next })}
            className={inputBg}
          />
        </div>
        <SourceColorSwatches
          value={block.gapColor || "#ffffff"}
          onPick={(hex) => {
            onCommitStart();
            onChange({ gapColor: hex });
          }}
        />
      </Field>

      {cells.slice(0, columns).map((cell, index) => (
        <div
          key={index}
          className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/80 p-2.5"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
            Card {index + 1}
          </div>
          <Field label="Title">
            <input
              value={cell.title}
              onFocus={onCommitStart}
              onChange={(event) =>
                updateCell(index, { title: event.target.value })
              }
              className={inputBg}
            />
          </Field>
          <Field label="Body">
            <textarea
              value={cell.body}
              rows={3}
              onFocus={onCommitStart}
              onChange={(event) =>
                updateCell(index, { body: event.target.value })
              }
              className={`${inputBg} h-auto min-h-[4rem] py-2`}
            />
          </Field>
          <Field label="Card color" asDiv>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={cell.backgroundColor || "#334155"}
                onFocus={onCommitStart}
                onChange={(event) =>
                  updateCell(index, { backgroundColor: event.target.value })
                }
                className="h-7 w-9 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
              />
              <NamedHexInput
                value={cell.backgroundColor}
                onFocus={onCommitStart}
                onChange={(next) =>
                  updateCell(index, { backgroundColor: next })
                }
                className={inputBg}
              />
            </div>
            <SourceColorSwatches
              value={cell.backgroundColor || "#334155"}
              onPick={(hex) => {
                onCommitStart();
                updateCell(index, { backgroundColor: hex });
              }}
            />
          </Field>
        </div>
      ))}
    </div>
  );
}

export default function EmailBlockInspector() {
  const [collapsed, setCollapsed] = useState(false);
  const document = useBuilderStore((state) => state.document);
  const selectedId = useBuilderStore((state) => state.selectedComponentId);
  const selectedEmailContentId = useBuilderStore(
    (state) => state.selectedEmailContentId
  );
  const updateEmailBlock = useBuilderStore((state) => state.updateEmailBlock);
  const selectEmailContent = useBuilderStore(
    (state) => state.selectEmailContent
  );
  const clearEmailContentSelection = useBuilderStore(
    (state) => state.clearEmailContentSelection
  );
  const checkpointHistory = useBuilderStore((state) => state.checkpointHistory);

  const blocks = getActiveEmailBlocks(document);
  const block = blocks.find((item) => item.id === selectedId) ?? null;
  const templateWidth = clampEmailTemplateWidth(document.theme.contentWidth);

  useEffect(() => {
    if (!selectedId) setCollapsed(false);
  }, [selectedId]);

  // Drop stale nested selection if content was removed.
  useEffect(() => {
    if (!block || block.type !== "structure" || !selectedEmailContentId) {
      return;
    }
    if (!structureContainsContentId(block, selectedEmailContentId)) {
      clearEmailContentSelection();
    }
  }, [block, selectedEmailContentId, clearEmailContentSelection]);

  if (!block) return null;

  if (collapsed) {
    return (
      <aside className="pointer-events-auto absolute right-3 top-3 z-40">
        <button
          type="button"
          title="Expand inspector"
          onClick={() => setCollapsed(false)}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 shadow-xl hover:bg-zinc-50 hover:text-zinc-900"
        >
          <PanelRightOpen size={15} />
        </button>
      </aside>
    );
  }

  const nestedContent =
    block.type === "structure" && selectedEmailContentId
      ? (() => {
          for (const col of block.columns) {
            const top = col.contents.find(
              (item) => item.id === selectedEmailContentId
            );
            if (top) return top;
            for (const item of col.contents) {
              if (item.type !== "structure") continue;
              for (const nestedCol of item.columns) {
                const nested = nestedCol.contents.find(
                  (entry) => entry.id === selectedEmailContentId
                );
                if (nested) return nested;
              }
            }
          }
          return null;
        })()
      : null;
  const Icon = nestedContent
    ? blockIcon(nestedContent.type === "spacer" ? "spacer" : nestedContent.type)
    : blockIcon(block.type);
  const title = nestedContent
    ? nestedContent.type
    : block.type;

  return (
    <aside
      className={`pointer-events-auto absolute right-2 top-2 bottom-2 z-40 flex w-[min(330px,calc(100%-1rem))] max-w-[330px] max-h-[calc(100%-1rem)] flex-col overflow-hidden rounded-xl border border-zinc-200 text-zinc-900 shadow-xl lg:w-[310px] xl:w-[330px] ${panelBg}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-zinc-100 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center text-zinc-400">
            <Icon size={14} />
          </span>
          <span className="truncate text-[12px] font-medium capitalize text-zinc-900">
            {title}
          </span>
        </div>
        <button
          type="button"
          title="Collapse inspector"
          onClick={() => setCollapsed(true)}
          className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100"
        >
          <PanelRightClose size={15} />
        </button>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-3">
        <EmailBlockFields
          block={block}
          templateWidth={templateWidth}
          selectedContentId={selectedEmailContentId}
          onCommitStart={checkpointHistory}
          onChange={(patch) =>
            updateEmailBlock(block.id, patch, { recordHistory: false })
          }
          onSelectContent={(columnId, contentId) =>
            selectEmailContent(block.id, columnId, contentId)
          }
          onClearContentSelection={clearEmailContentSelection}
        />
      </div>
    </aside>
  );
}
