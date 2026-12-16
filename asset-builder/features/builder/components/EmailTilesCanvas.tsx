"use client";

import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Copy,
  Image as ImageIcon,
  Layers,
  Minus,
  MousePointerClick,
  Move,
  Plus,
  Rows2,
  Save,
  Smile,
  Space,
  Trash2,
  Type,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import { useSaveBlockTemplateUi } from "../store/saveBlockTemplateUi";
import type {
  EmailTileContent,
  EmailTileContentType,
  EmailTileNode,
  EmailTileSplit,
} from "../types";
import { clampEmailTemplateWidth } from "../utils/emailBlocks";
import {
  emailIconLucideProps,
  resolveEmailIcon,
} from "../utils/emailIconCatalog";
import {
  EMAIL_TILE_CONTENT_TYPES,
  describeEmailTileStructure,
  EMAIL_TILE_MIN_HEIGHT_PX,
  findEmailTile,
  findEmailTileParent,
  flattenEmailTileContents,
  getActiveEmailTileTree,
  getEmailTileInsertContextRole,
  getInsertLayoutSchematic,
  isChooseContentTile,
  isEmailTileBlockRow,
  isEmailTileLayoutColumn,
  isEmailTileSlotStack,
  isEmailTileStackColumn,
  isEmailTileStackRow,
  isSoloRootStarter,
  hasTileMargin,
  minWeightPct,
  resolveTileGap,
  resolveTilePadding,
  resolveTileMargin,
  resolveTileBorderRadius,
  tileMarginCss,
  tilePaddingCss,
  isDefaultWhite,
  pageBackgroundCss,
  type EmailTileLayoutRole,
  type EmailTileMoveDirection,
  type InsertSchematic,
  type InsertSchematicAction,
  type InsertSchematicRow,
} from "../utils/emailTiles";
import {
  effectiveRichHtml,
  richHtmlToPlainText,
  sanitizeEmailTileHtml,
} from "../utils/emailTileRichText";
import { useZoomPan } from "../hooks/useZoomPan";
import CanvasDock, {
  layoutShowsBadges,
  layoutShowsGrid,
  layoutTracksHover,
  type TileLayoutMode,
} from "./CanvasDock";
import CommentPinLayer from "../comments/CommentPinLayer";
import { useCommentPinsOptional } from "../comments/CommentPinsProvider";
import { useCommentHandExclusive } from "../comments/useCommentHandExclusive";
import EmailTilesInspector from "./EmailTilesInspector";
import EmailTilesSidebar from "./EmailTilesSidebar";

type InsertPreviewAction = InsertSchematicAction;

const TILE_TYPE_ICON: Record<EmailTileContentType, typeof Type> = {
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  spacer: Space,
  divider: Minus,
  icon: Smile,
};

type TileResizeEdge = "left" | "right";

type TileColumnResize = {
  edge: TileResizeEdge;
  parent: EmailTileSplit;
  leftIndex: number;
};

/**
 * Horizontal column edges. If the tile sits in a vertical stack inside a
 * column pair, climb to that row split so left/right still resize widths.
 */
function tileColumnResizeEdges(
  root: EmailTileNode,
  tileId: string
): TileColumnResize[] {
  let nodeId = tileId;
  for (let depth = 0; depth < 32; depth++) {
    const parent = findEmailTileParent(root, nodeId);
    if (!parent) return [];
    const index = parent.children.findIndex((c) => c.id === nodeId);
    if (index < 0) return [];

    if (parent.direction === "row" && parent.children.length >= 2) {
      const edges: TileColumnResize[] = [];
      if (index > 0) {
        edges.push({ edge: "left", parent, leftIndex: index - 1 });
      }
      if (index < parent.children.length - 1) {
        edges.push({ edge: "right", parent, leftIndex: index });
      }
      return edges;
    }

    if (parent.id === root.id) return [];
    nodeId = parent.id;
  }
  return [];
}

/**
 * Width handles only when this stack sits beside another stack (stack row).
 * Does not climb to the block — column width stays separate.
 */
function tileStackRowResizeEdges(
  root: EmailTileNode,
  stackOrContentId: string
): TileColumnResize[] {
  let cellId = stackOrContentId;
  const node = findEmailTile(root, stackOrContentId);
  if (node?.kind === "content") {
    const parent = findEmailTileParent(root, stackOrContentId);
    if (parent && (isEmailTileSlotStack(parent) || parent.slotStack)) {
      cellId = parent.id;
    } else {
      return [];
    }
  } else if (
    node &&
    (isEmailTileStackColumn(node) ||
      (node.kind === "split" && node.stackColumn))
  ) {
    cellId = node.id;
  } else if (
    !node ||
    !(isEmailTileSlotStack(node) || (node.kind === "split" && node.slotStack))
  ) {
    return [];
  }

  // Climb out of a stack column to the stack-row cell.
  let parent = findEmailTileParent(root, cellId);
  if (parent && (isEmailTileStackColumn(parent) || parent.stackColumn)) {
    cellId = parent.id;
    parent = findEmailTileParent(root, cellId);
  }

  if (
    !parent ||
    !(isEmailTileStackRow(parent) || parent.stackRow) ||
    parent.children.length < 2
  ) {
    return [];
  }

  const index = parent.children.findIndex((c) => c.id === cellId);
  if (index < 0) return [];

  const edges: TileColumnResize[] = [];
  if (index > 0) {
    edges.push({ edge: "left", parent, leftIndex: index - 1 });
  }
  if (index < parent.children.length - 1) {
    edges.push({ edge: "right", parent, leftIndex: index });
  }
  return edges;
}

function canDragContentHeight(tile: EmailTileContent): boolean {
  return tile.type === "image" || tile.type === "spacer";
}

function contentHeightPx(tile: EmailTileContent, fallback: number): number {
  if (tile.type === "spacer") {
    return typeof tile.height === "number" && Number.isFinite(tile.height)
      ? Math.max(4, tile.height)
      : fallback;
  }
  if (tile.type === "image" && tile.height && tile.height > 0) {
    return tile.height;
  }
  return fallback;
}

/** Floor for stack-height drag — spacer can be thin; images use 40. */
function stackHeightMinPx(content: EmailTileContent | null): number {
  if (content?.type === "spacer") return 4;
  // Text floors at measured content height at drag time (not a fixed 8).
  if (content?.type === "text") return 8;
  return EMAIL_TILE_MIN_HEIGHT_PX;
}

/**
 * Intrinsic content height of a stack (tiles + chrome padding), ignoring
 * a stored min-height that may be taller or shorter than the copy.
 */
function measureStackContentHeightPx(
  stackEl: HTMLElement,
  stack: EmailTileNode,
  zoom: number
): number {
  const z = Math.max(zoom, 0.01);
  // Prefer direct in-flow children so nested tile ids are not double-counted
  // and an existing min-height does not inflate the floor.
  const cs = getComputedStyle(stackEl);
  const padY =
    (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  let contentH = 0;
  let flowCount = 0;
  Array.from(stackEl.children).forEach((child) => {
    if (!(child instanceof HTMLElement)) return;
    if (child.hasAttribute("data-resize-handle")) return;
    const pos = getComputedStyle(child).position;
    if (pos === "absolute" || pos === "fixed") return;
    contentH += child.getBoundingClientRect().height / z;
    flowCount += 1;
  });
  if (flowCount > 1 && stack.kind === "split") {
    const gap = resolveTileGap(stack);
    contentH += gap * (flowCount - 1);
  }
  if (contentH <= 0) {
    const tiles = stackEl.querySelectorAll<HTMLElement>("[data-email-tile-id]");
    tiles.forEach((el) => {
      // Only count top-level tile roots under this stack (avoid nested sum).
      const owner = el.closest("[data-email-tile-split]");
      if (owner && owner !== stackEl) return;
      contentH += el.getBoundingClientRect().height / z;
    });
  }
  if (contentH <= 0) {
    contentH = stackEl.getBoundingClientRect().height / z;
  } else {
    contentH += padY / z;
  }
  return Math.max(1, Math.round(contentH));
}

/** Empty Choose-content stacks have nothing to size — hide the height handle. */
function stackAllowsHeightDrag(stack: EmailTileNode): boolean {
  const contents = flattenEmailTileContents(stack).map((e) => e.tile);
  if (contents.length === 0) return false;
  if (contents.every((c) => isChooseContentTile(c))) return false;
  // Divider thickness is inspector-only; don't offer stack height for divider-only.
  if (contents.every((c) => c.type === "divider")) return false;
  return true;
}

/** Image/spacer inside a stack that the stack height handle should drive. */
function stackHeightContentTarget(
  stack: EmailTileNode,
  preferredId?: string | null
): EmailTileContent | null {
  const contents = flattenEmailTileContents(stack).map((e) => e.tile);
  if (preferredId) {
    const preferred = contents.find(
      (c) => c.id === preferredId && canDragContentHeight(c)
    );
    if (preferred) return preferred;
  }
  return (
    contents.find((c) => c.type === "image") ??
    contents.find((c) => canDragContentHeight(c)) ??
    null
  );
}

function flexJustify(align?: "left" | "center" | "right") {
  if (align === "left") return "flex-start";
  if (align === "right") return "flex-end";
  return "center";
}

function flexAlignItems(v?: "top" | "middle" | "bottom") {
  if (v === "bottom") return "flex-end";
  if (v === "top") return "flex-start";
  return "center";
}

function CanvasTileTextEditor({
  tile,
  compact = false,
  onCommitStart,
  onChange,
}: {
  tile: Extract<EmailTileContent, { type: "text" }>;
  /** Inside a stack — stack padding owns spacing; ignore content padding. */
  compact?: boolean;
  onCommitStart: () => void;
  onChange: (next: { richHtml: string; text: string }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const focusedRef = useRef(false);
  const lastEmittedRef = useRef<string | null>(null);
  const source = effectiveRichHtml(tile);

  useEffect(() => {
    const el = ref.current;
    if (!el || focusedRef.current) return;
    if (lastEmittedRef.current === source) return;
    if (el.innerHTML !== source) {
      el.innerHTML = source || "";
    }
  }, [source]);

  // Seed DOM once on mount so the first paint isn't blank.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.innerHTML) {
      el.innerHTML = source || "";
    }
    // Focus so typing works immediately after choosing Text.
    el.focus();
    if (tile.text === "Add your copy" && !tile.richHtml) {
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(el);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const cleaned = sanitizeEmailTileHtml(el.innerHTML);
    lastEmittedRef.current = cleaned;
    onChange({
      richHtml: cleaned,
      text: richHtmlToPlainText(cleaned),
    });
  };

  const pad = compact ? "0px" : tilePaddingCss(tile);
  const empty =
    !tile.text.trim() &&
    !(tile.richHtml && tile.richHtml.replace(/<[^>]+>/g, "").trim());

  return (
    <div
      className="flex w-full"
      style={{
        justifyContent: flexJustify(tile.align),
        alignItems: flexAlignItems(tile.verticalAlign ?? "top"),
        padding: pad,
        minHeight: empty ? 72 : undefined,
        height: "100%",
      }}
    >
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        contentEditable={true}
        suppressContentEditableWarning
        data-tile-rich-text
        data-placeholder="Add your copy"
        className="w-full min-h-[1.5em] cursor-text outline-none empty:before:pointer-events-none empty:before:text-zinc-400 empty:before:content-[attr(data-placeholder)] [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline [&_a]:underline [&_a]:text-blue-600 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5"
        style={{
          textAlign: tile.align,
          fontFamily: `${tile.fontFamily || "Arial"}, Helvetica, sans-serif`,
          fontSize: tile.fontSize,
          color: tile.color,
          lineHeight:
            typeof tile.lineHeight === "number" && tile.lineHeight > 0
              ? tile.lineHeight
              : 1.5,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          fontWeight: tile.bold ? 700 : 400,
          fontStyle: tile.italic ? "italic" : "normal",
          textDecoration: tile.underline ? "underline" : "none",
        }}
        onFocus={() => {
          focusedRef.current = true;
          onCommitStart();
          const el = ref.current;
          if (!el) return;
          // Replace starter placeholder on first edit.
          if (tile.text === "Add your copy" && !tile.richHtml) {
            const selection = window.getSelection();
            if (!selection) return;
            const range = document.createRange();
            range.selectNodeContents(el);
            selection.removeAllRanges();
            selection.addRange(range);
          }
        }}
        onBlur={() => {
          focusedRef.current = false;
          emit();
        }}
        onInput={emit}
        onClick={(e) => {
          e.stopPropagation();
          // Don't navigate while editing.
          if ((e.target as HTMLElement).closest("a")) e.preventDefault();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </div>
  );
}

function ContentPreview({
  tile,
  isRootStarter,
  editable,
  compact,
  onSetType,
  onSplit,
  onCommitStart,
  onTextChange,
}: {
  tile: EmailTileContent;
  isRootStarter?: boolean;
  editable?: boolean;
  /** Inside a slot stack — hug content, don't stretch to fill the column. */
  compact?: boolean;
  onSetType?: (type: EmailTileContent["type"]) => void;
  onSplit?: (side: "left" | "right" | "above" | "below") => void;
  onCommitStart?: () => void;
  onTextChange?: (next: { richHtml: string; text: string }) => void;
}) {
  if (isRootStarter && tile.type === "text") {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-3 px-6 py-10 text-center">
        <div>
          <p className="text-[14px] font-semibold text-zinc-800">
            Start building your email layout
          </p>
          <p className="mt-1 text-[12px] text-zinc-500">
            Blocks stack top to bottom. Tiles sit left to right inside a block.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
            onClick={(e) => {
              e.stopPropagation();
              onSplit?.("right");
            }}
          >
            Add tile
          </button>
          <button
            type="button"
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
            onClick={(e) => {
              e.stopPropagation();
              onSplit?.("below");
            }}
          >
            Add block below
          </button>
        </div>
      </div>
    );
  }

  if (isChooseContentTile(tile)) {
    return (
      <div className="flex min-h-[50px] w-full flex-col items-center justify-center px-4 py-2 text-center">
        <p className="text-[14px] font-medium tracking-tight text-zinc-700">
          Choose content
        </p>
        <p className="mt-1 text-[12px] font-normal text-zinc-400">
          Use the panel on the right
        </p>
      </div>
    );
  }

  switch (tile.type) {
    case "text": {
      if (editable && onTextChange && onCommitStart) {
        return (
          <CanvasTileTextEditor
            tile={tile}
            compact={compact}
            onCommitStart={onCommitStart}
            onChange={onTextChange}
          />
        );
      }
      const html = sanitizeEmailTileHtml(effectiveRichHtml(tile));
      const empty = !html && !tile.text.trim();
      const pad = compact ? "0px" : tilePaddingCss(tile);
      return (
        <div
          className="flex w-full"
          style={{
            justifyContent: flexJustify(tile.align),
            alignItems: flexAlignItems(tile.verticalAlign ?? "top"),
            padding: pad,
            minHeight: empty ? 72 : undefined,
            height: "100%",
          }}
        >
          <div
            className="w-full [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline [&_a]:underline [&_a]:text-blue-600 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5"
            style={{
              textAlign: tile.align,
              fontFamily: `${tile.fontFamily || "Arial"}, Helvetica, sans-serif`,
              fontSize: tile.fontSize,
              color: tile.color,
              lineHeight:
            typeof tile.lineHeight === "number" && tile.lineHeight > 0
              ? tile.lineHeight
              : 1.5,
              whiteSpace: "pre-wrap",
              fontWeight: tile.bold ? 700 : 400,
              fontStyle: tile.italic ? "italic" : "normal",
              textDecoration: tile.underline ? "underline" : "none",
            }}
            dangerouslySetInnerHTML={
              empty ? undefined : { __html: html || "Add your copy" }
            }
          >
            {empty ? "Add your copy" : null}
          </div>
        </div>
      );
    }
    case "image":
      if (!tile.src) {
        return (
          <div className="flex min-h-[100px] w-full flex-col items-center justify-center gap-1 border border-dashed border-zinc-300 bg-zinc-100 px-3 py-6 text-center">
            <span className="text-[12px] font-medium text-zinc-500">
              Add image
            </span>
            <span className="text-[10px] text-zinc-400">
              Upload or paste a CDN link in the inspector
            </span>
          </div>
        );
      }
      {
        const fixedH = tile.height && tile.height > 0 ? tile.height : null;
        const fixedW = tile.width && tile.width > 0 ? tile.width : null;
        return (
          <div
            className={`box-border flex w-full overflow-hidden ${
              compact ? "min-h-0" : "h-full min-h-[80px]"
            }`}
            style={{
              padding: compact ? 0 : tilePaddingCss(tile),
              justifyContent: flexJustify(tile.align ?? "center"),
              alignItems: flexAlignItems(tile.verticalAlign ?? "middle"),
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={tile.src}
              alt={tile.alt || ""}
              className="max-w-full shrink-0"
              style={{
                width: fixedW ?? "100%",
                maxWidth: "100%",
                height: fixedH ?? "auto",
                objectFit: fixedH ? "cover" : "contain",
              }}
            />
          </div>
        );
      }
    case "button":
      return (
        <div
          className={`flex w-full ${compact ? "min-h-0" : "min-h-[48px] py-2"}`}
          style={{
            justifyContent: flexJustify(tile.align),
            alignItems: flexAlignItems(tile.verticalAlign ?? "middle"),
            padding: compact ? 0 : tilePaddingCss(tile),
          }}
        >
          <span
            className="inline-block rounded px-4 py-2.5 text-[13px] font-semibold"
            style={{
              background: tile.buttonColor,
              color: tile.textColor,
            }}
          >
            {tile.label || "Button"}
          </span>
        </div>
      );
    case "spacer": {
      const spacerBg = tile.backgroundColor?.trim();
      const transparent =
        !spacerBg ||
        /^(transparent|none)$/i.test(spacerBg);
      const h =
        typeof tile.height === "number" && Number.isFinite(tile.height)
          ? Math.max(4, tile.height)
          : 24;
      return (
        <div
          style={{
            height: h,
            background: transparent ? "transparent" : spacerBg,
          }}
          aria-hidden
          className="w-full"
        />
      );
    }
    case "divider": {
      const box = compact
        ? { top: 0, right: 0, bottom: 0, left: 0 }
        : resolveTilePadding(tile);
      const inset = Math.max(0, tile.inset ?? 0);
      return (
        <div
          className="w-full"
          style={{
            padding: `${box.top}px ${box.right + inset}px ${box.bottom}px ${box.left + inset}px`,
          }}
        >
          <div
            style={{
              borderTop: `${tile.thickness}px solid ${tile.color}`,
            }}
          />
        </div>
      );
    }
    case "icon": {
      const Icon = resolveEmailIcon(tile.iconName);
      const props = emailIconLucideProps(
        tile.iconStyle,
        tile.color,
        tile.size
      );
      return (
        <div
          className={`flex w-full ${compact ? "min-h-0" : "min-h-[40px]"}`}
          style={{
            justifyContent: flexJustify(tile.align),
            alignItems: flexAlignItems(tile.verticalAlign ?? "middle"),
            padding: compact ? 0 : tilePaddingCss(tile),
          }}
        >
          {Icon ? (
            <Icon {...props} aria-hidden />
          ) : (
            <span className="text-[11px] text-zinc-400">{tile.iconName}</span>
          )}
        </div>
      );
    }
  }
}

type TipBox = { top: number; right: number; bottom: number; left: number };

/** Mini box-model via SVG — dashed outer, solid center, side values in gutter. */
function TipBoxModel({ box }: { box: TipBox }) {
  const W = 112;
  const H = 64;
  const ix = 26;
  const iy = 18;
  const iw = W - ix * 2;
  const ih = H - iy * 2;
  // Soft gray card: sky for set sides, muted for zeros.
  const sideColor = (n: number) => (n > 0 ? "#0284c7" : "#a1a1aa");
  const textStyle = {
    fontSize: 10,
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums" as const,
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
  };

  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      className="shrink-0"
      aria-label={`Top ${box.top}, right ${box.right}, bottom ${box.bottom}, left ${box.left}`}
    >
      <rect
        x={1}
        y={1}
        width={W - 2}
        height={H - 2}
        rx={4}
        fill="#f4f4f5"
        stroke="#a1a1aa"
        strokeWidth={1}
        strokeDasharray="3.5 2.5"
      />
      <rect
        x={ix}
        y={iy}
        width={iw}
        height={ih}
        rx={2}
        fill="#e4e4e7"
        stroke="#d4d4d8"
        strokeWidth={1}
      />
      <text
        x={W / 2}
        y={12}
        textAnchor="middle"
        fill={sideColor(box.top)}
        style={textStyle}
      >
        {box.top}
      </text>
      <text
        x={W - 6}
        y={H / 2 + 3.5}
        textAnchor="end"
        fill={sideColor(box.right)}
        style={textStyle}
      >
        {box.right}
      </text>
      <text
        x={W / 2}
        y={H - 4}
        textAnchor="middle"
        fill={sideColor(box.bottom)}
        style={textStyle}
      >
        {box.bottom}
      </text>
      <text
        x={6}
        y={H / 2 + 3.5}
        textAnchor="start"
        fill={sideColor(box.left)}
        style={textStyle}
      >
        {box.left}
      </text>
    </svg>
  );
}

function TipBgSwatch({ value }: { value: string }) {
  const none = /^(transparent|none)$/i.test(value) || value === "";
  if (none) {
    return (
      <span
        aria-hidden
        className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-zinc-300"
        style={{
          backgroundImage:
            "linear-gradient(45deg,#d4d4d8 25%,transparent 25%),linear-gradient(-45deg,#d4d4d8 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d4d4d8 75%),linear-gradient(-45deg,transparent 75%,#d4d4d8 75%)",
          backgroundSize: "6px 6px",
          backgroundPosition: "0 0,0 3px,3px -3px,-3px 0",
          backgroundColor: "#fafafa",
        }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-zinc-300 ring-1 ring-black/5"
      style={{ backgroundColor: value }}
    />
  );
}

function formatBgTip(value: string | undefined | null): {
  label: string;
  color: string;
} {
  if (value == null || value.trim() === "") {
    return { label: "None", color: "transparent" };
  }
  const v = value.trim();
  if (/^(transparent|none)$/i.test(v)) {
    return { label: "None", color: "transparent" };
  }
  return { label: v, color: v };
}

const BADGE_TIP_DELAY_MS = 300;

const TIP_BADGE_CLASS: Record<"block" | "column" | "stack", string> = {
  block: "bg-blue-500 text-white",
  column: "bg-fuchsia-500 text-white",
  stack: "bg-violet-400 text-violet-950",
};

/** Visible tile/block guides when layout mode is on (not export/preview). */
function TileLayoutGuide({
  show,
  role,
  node,
  onSelect,
  hideBadge = false,
  showBadge = true,
  showGrid = true,
}: {
  show: boolean;
  role?: "block" | "column" | "stack" | null;
  /** Layout node for the hover tip (block / column / stack). */
  node?: EmailTileNode | null;
  onSelect?: () => void;
  /** Hide the letter when the layout navbar is already showing for this node. */
  hideBadge?: boolean;
  /** When false, keep the outline and hide B/C/S. */
  showBadge?: boolean;
  /** When false, keep the badges and hide the dashed outline. */
  showGrid?: boolean;
}) {
  const badgeRef = useRef<HTMLButtonElement>(null);
  const tipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tipPos, setTipPos] = useState<{ top: number; left: number } | null>(
    null
  );

  const clearTipTimer = () => {
    if (tipTimerRef.current != null) {
      clearTimeout(tipTimerRef.current);
      tipTimerRef.current = null;
    }
  };

  const hideTip = () => {
    clearTipTimer();
    setTipPos(null);
  };

  useEffect(() => () => clearTipTimer(), []);

  if (!show) return null;
  const letter =
    hideBadge || !showBadge
      ? null
      : role === "block"
        ? "B"
        : role === "column"
          ? "C"
          : role === "stack"
            ? "S"
            : null;
  if (!showGrid && !letter) return null;
  const badgeClass =
    role === "block"
      ? "bg-blue-500 text-white hover:bg-blue-600"
      : role === "column"
        ? "bg-purple-500 text-white hover:bg-purple-600"
        : role === "stack"
          ? "bg-violet-300 text-violet-950 hover:bg-violet-400"
          : null;
  // Pin each level to a different corner so nested badges don't stack.
  // S stays fully inside — half-outside would sit in the next column and steal clicks.
  const badgePos =
    role === "block"
      ? "top-0 right-0 -translate-y-1/2 translate-x-1/2"
      : role === "column"
        ? "top-0 left-0 -translate-y-1/2 -translate-x-1/2"
        : role === "stack"
          ? "bottom-1 right-1"
          : "";
  const roleLabel =
    role === "block" ? "Block" : role === "column" ? "Column" : "Stack";
  // Outer levels sit above nested ones so overlapping corner badges stay clickable.
  // Keep below LayoutNavBar (z-[120]) so the floating bar is never covered.
  const guideZ =
    role === "block"
      ? "z-[80]"
      : role === "column"
        ? "z-[70]"
        : role === "stack"
          ? "z-[60]"
          : "z-[50]";

  const tipNode =
    node && node.kind === "split" && role
      ? node
      : null;

  const tipData = tipNode
    ? (() => {
        const pad = resolveTilePadding(tipNode);
        const margin = resolveTileMargin(tipNode);
        const gap = resolveTileGap(tipNode);
        const height =
          typeof tipNode.height === "number" && tipNode.height > 0
            ? `${Math.round(tipNode.height)}px`
            : "Fits content";
        const directionLabel =
          tipNode.direction === "row" ? "Horizontal" : "Vertical";
        const bg = formatBgTip(tipNode.backgroundColor);
        return { pad, margin, gap, height, directionLabel, bg };
      })()
    : null;

  const tipCard =
    tipPos && tipData && role
      ? createPortal(
          <div
            data-export-ignore="true"
            data-tile-layout-tip
            className="pointer-events-none fixed z-[320] rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.28),0_2px_8px_rgba(0,0,0,0.12)]"
            style={{ top: tipPos.top, left: tipPos.left, width: 240 }}
          >
            {/* Nib pointing at the badge */}
            <span
              aria-hidden
              className="absolute left-0 top-3 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-l border-zinc-200 bg-white"
            />

            <div className="relative mb-1 flex items-center gap-2 border-b border-zinc-400 pb-2.5">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-[10px] font-bold leading-none ${TIP_BADGE_CLASS[role]}`}
              >
                {role === "block" ? "B" : role === "column" ? "C" : "S"}
              </span>
              <span className="text-[13px] font-semibold tracking-tight text-zinc-900">
                {roleLabel}
              </span>
              <span className="ml-auto text-[11px] font-medium text-zinc-500">
                {tipData.directionLabel}
              </span>
            </div>

            <div className="relative divide-y divide-zinc-400">
              <div className="flex items-center justify-between gap-3 py-2 first:pt-0">
                <span className="text-[11px] font-medium text-zinc-500">
                  Height
                </span>
                <span className="text-[12px] font-medium text-zinc-800">
                  {tipData.height}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">
                  Padding
                </span>
                <TipBoxModel box={tipData.pad} />
              </div>

              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">
                  Margin
                </span>
                <TipBoxModel box={tipData.margin} />
              </div>

              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">Gap</span>
                <span className="text-[12px] font-medium tabular-nums text-zinc-800">
                  {tipData.gap}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-2 last:pb-0">
                <span className="text-[11px] font-medium text-zinc-500">
                  Background
                </span>
                <span className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-800">
                  <TipBgSwatch value={tipData.bg.color} />
                  {tipData.bg.label}
                </span>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div
      aria-hidden={!letter}
      data-export-ignore="true"
      className={`pointer-events-none absolute inset-0 box-border ${
        showGrid ? "border border-dashed border-zinc-600" : ""
      } ${guideZ}`}
    >
      {letter && badgeClass ? (
        <button
          ref={badgeRef}
          type="button"
          data-tile-layout-badge
          className={`pointer-events-auto absolute z-[1] flex h-5 w-5 cursor-pointer items-center justify-center rounded-[3px] text-[10px] font-bold leading-none shadow-sm outline-none ring-offset-1 focus-visible:ring-2 focus-visible:ring-zinc-400 ${badgePos} ${badgeClass}`}
          aria-label={`Select ${roleLabel}`}
          onMouseEnter={() => {
            if (!tipData) return;
            clearTipTimer();
            tipTimerRef.current = setTimeout(() => {
              const rect = badgeRef.current?.getBoundingClientRect();
              if (!rect) return;
              // Align card top with badge top; place to the right.
              setTipPos({
                top: rect.top,
                left: rect.right + 10,
              });
            }, BADGE_TIP_DELAY_MS);
          }}
          onMouseLeave={hideTip}
          onClick={(event) => {
            hideTip();
            event.stopPropagation();
            event.preventDefault();
            onSelect?.();
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
          }}
        >
          {letter}
        </button>
      ) : null}
      {tipCard}
    </div>
  );
}

function TileNodeView({
  node,
  rootTree,
  selectedId,
  previewMode,
  isRoot,
  zoom,
  tileLayoutMode,
  insertMenuOpen,
  insertMenuAnchor,
  onInsertMenuOpenChange,
  onInsertMenuAnchor,
  onSelect,
  onSplit,
  onFullWidthRow,
  onStack,
  onStackSibling,
  onOpenInsert,
  onDelete,
  onDuplicate,
  onSetType,
  onTextCommitStart,
  onTextChange,
  onColumnResizeStart,
  onContentHeightStart,
  onStackHeightStart,
  resizeLabel,
  heightLabelPx,
}: {
  node: EmailTileNode;
  rootTree: EmailTileNode;
  selectedId: string | null;
  previewMode: boolean;
  isRoot?: boolean;
  zoom: number;
  tileLayoutMode: TileLayoutMode;
  insertMenuOpen?: boolean;
  insertMenuAnchor?: { top: number; left: number } | null;
  onInsertMenuOpenChange?: (open: boolean) => void;
  onInsertMenuAnchor?: (pos: { top: number; left: number }) => void;
  onSelect: (id: string) => void;
  onSplit: (side: "left" | "right" | "above" | "below") => void;
  onFullWidthRow: (side: "above" | "below") => void;
  onStack: (side: "above" | "below") => void;
  onStackSibling: (side: "above" | "below" | "left" | "right") => void;
  onOpenInsert: (kind: "block" | "column" | "stack") => void;
  onDelete: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onSetType: (id: string, type: EmailTileContent["type"]) => void;
  onTextCommitStart: (id: string) => void;
  onTextChange: (
    id: string,
    next: { richHtml: string; text: string }
  ) => void;
  onColumnResizeStart: (
    parent: EmailTileSplit,
    leftIndex: number,
    event: ReactPointerEvent
  ) => void;
  onContentHeightStart: (
    tile: EmailTileContent,
    event: ReactPointerEvent
  ) => void;
  onStackHeightStart: (stackId: string, event: ReactPointerEvent) => void;
  resizeLabel: {
    parentId: string;
    leftPct: number;
    rightPct: number;
    tileId?: string;
    tilePct?: number;
  } | null;
  heightLabelPx: { tileId: string; height: number } | null;
}) {
  const [guideHovered, setGuideHovered] = useState(false);

  if (node.kind === "content") {
    const selected = selectedId === node.id && !previewMode;
    const rootStarter = Boolean(isRoot && isSoloRootStarter(node));
    const columnEdges = selected ? tileColumnResizeEdges(rootTree, node.id) : [];
    const stackParent = findEmailTileParent(rootTree, node.id);
    const inSlotStack = Boolean(
      stackParent &&
        (isEmailTileSlotStack(stackParent) || stackParent.slotStack)
    );
    // Inside a stack, height is driven by the purple stack handle only.
    const showHeightHandle =
      selected && canDragContentHeight(node) && !inSlotStack;
    const showTilePct =
      resizeLabel?.tileId === node.id && resizeLabel.tilePct != null;
    const showHeightPx =
      heightLabelPx?.tileId === node.id && heightLabelPx.height != null;
    const showGrid = layoutShowsGrid(tileLayoutMode);
    const showBadge = layoutShowsBadges(tileLayoutMode, guideHovered);
    const showGuides = (showGrid || showBadge) && !previewMode;
    const textEditable =
      selected &&
      node.type === "text" &&
      !rootStarter &&
      !isChooseContentTile(node);
    const structureBadge = selected
      ? describeEmailTileStructure(rootTree, node.id)
      : null;

    const hugContent =
      inSlotStack ||
      node.type === "button" ||
      node.type === "divider" ||
      node.type === "spacer" ||
      node.type === "icon";

    return (
      <div
        data-email-tile-id={node.id}
        tabIndex={previewMode ? -1 : 0}
        className={`relative flex w-full flex-col outline-none transition ${
          hugContent ? "self-start" : "h-full"
        } ${selected ? "z-20" : ""} ${!previewMode ? "cursor-pointer" : ""}`}
        style={{
          padding: inSlotStack ? undefined : tileMarginCss(node),
          minHeight:
            inSlotStack
              ? undefined
              : !hugContent &&
                  node.type === "text" &&
                  !node.text.trim() &&
                  !(node.richHtml && node.richHtml.replace(/<[^>]+>/g, "").trim())
                ? 72
                : undefined,
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (!previewMode) onSelect(node.id);
        }}
        onMouseEnter={() => {
          if (layoutTracksHover(tileLayoutMode)) setGuideHovered(true);
        }}
        onMouseLeave={() => setGuideHovered(false)}
        onKeyDown={(event) => {
          if (previewMode) return;
          const target = event.target as HTMLElement | null;
          if (
            target?.isContentEditable ||
            target?.closest?.("[data-tile-rich-text]")
          ) {
            return;
          }
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect(node.id);
          }
        }}
      >
        {/* Stack already draws the guide and selection ring. */}
        <TileLayoutGuide
          show={showGuides && !inSlotStack}
          showBadge={showBadge}
          showGrid={showGrid}
        />
        {selected && (
          <SelectedTileChrome
            tile={node}
            zoom={zoom}
            structureBadge={structureBadge}
            columnEdges={inSlotStack ? [] : columnEdges}
            showHeightHandle={showHeightHandle}
            showTilePct={showTilePct}
            showHeightPx={showHeightPx}
            resizeLabel={resizeLabel}
            heightLabelPx={heightLabelPx}
            insertMenuOpen={insertMenuOpen}
            insertMenuAnchor={insertMenuAnchor}
            onInsertMenuOpenChange={onInsertMenuOpenChange}
            onInsertMenuAnchor={onInsertMenuAnchor}
            onSplit={onSplit}
            onFullWidthRow={onFullWidthRow}
            onStack={onStack}
            onDelete={() => onDelete(node.id)}
            onSetType={(type) => onSetType(node.id, type)}
            onColumnResizeStart={onColumnResizeStart}
            onContentHeightStart={(event) =>
              onContentHeightStart(node, event)
            }
            showRing={!inSlotStack}
            showBar={!inSlotStack}
            ringClassName="ring-app-accent"
            barOffsetClassName={inSlotStack ? "left-full ml-1.5" : "left-0"}
          />
        )}
        <div
          className={`flex min-h-0 w-full flex-col ${
            inSlotStack ? "" : "flex-1"
          }`}
          style={{
            background: inSlotStack
              ? "transparent"
              : node.backgroundColor || "#ffffff",
            borderRadius: inSlotStack ? 0 : resolveTileBorderRadius(node),
            overflow: "hidden",
          }}
        >
          <div
            className={`flex w-full flex-col ${inSlotStack ? "" : "flex-1"}`}
          >
            <ContentPreview
              tile={node}
              isRootStarter={rootStarter}
              editable={textEditable}
              compact={inSlotStack}
              onSetType={(type) => onSetType(node.id, type)}
              onSplit={onSplit}
              onCommitStart={() => onTextCommitStart(node.id)}
              onTextChange={(next) => onTextChange(node.id, next)}
            />
          </div>
        </div>
      </div>
    );
  }

  const isRow = node.direction === "row";
  const isSlotStack = isEmailTileSlotStack(node) || Boolean(node.slotStack);
  const isLayoutCol = isEmailTileLayoutColumn(node) || Boolean(node.layoutColumn);
  const isStackCol =
    isEmailTileStackColumn(node) || Boolean(node.stackColumn);
  const isStackRowNode = isEmailTileStackRow(node) || Boolean(node.stackRow);
  const isBlockRow = isRow && !isStackRowNode;
  const hasChrome = isSlotStack || isLayoutCol || isStackRowNode || isBlockRow;
  const selected = selectedId === node.id && !previewMode;
  // minmax(0, fr) — not min-content — so 50/50 columns stay equal and don't blow out.
  const colTrack = node.children
    .map((child) => `minmax(0, ${Math.max(8, child.weight)}fr)`)
    .join(" ");
  const showGrid = layoutShowsGrid(tileLayoutMode);
  const showBadge = layoutShowsBadges(tileLayoutMode, guideHovered);
  const showGuides = (showGrid || showBadge) && !previewMode;
  const containsSelection = Boolean(
    selectedId && findEmailTile(node, selectedId)
  );
  const applyPadding = isSlotStack || isLayoutCol || isBlockRow;
  const layoutRole: "block" | "column" | "stack" | null = isBlockRow
    ? "block"
    : isLayoutCol
      ? "column"
      : isSlotStack
        ? "stack"
        : null;
  // Stack nav also when a content child inside this stack is selected
  const showLayoutNav =
    !previewMode &&
    layoutRole != null &&
    (selected ||
      (layoutRole === "stack" &&
        Boolean(
          selectedId && node.children.some((c) => c.id === selectedId)
        )));
  const stackContentTile =
    layoutRole === "stack"
      ? (() => {
          if (selectedId) {
            const hit = findEmailTile(node, selectedId);
            if (hit?.kind === "content") return hit;
          }
          return flattenEmailTileContents(node)[0]?.tile ?? null;
        })()
      : null;

  // Email-safe margin: outer padding shell (never CSS margin + width:100%).
  // Blocks, columns, and stacks all support inspector margin.
  const wrapOuterMargin =
    (isBlockRow || isLayoutCol || isSlotStack) && hasTileMargin(node);
  const childGap = resolveTileGap(node);
  const layoutParent =
    node.kind === "split" ? findEmailTileParent(rootTree, node.id) : null;
  // Equal height only with a stack (or stack-column cell) sitting left or right.
  const stretchWithSideStack = Boolean(
    (isSlotStack || isStackCol) &&
      layoutParent &&
      (isEmailTileStackRow(layoutParent) || layoutParent.stackRow) &&
      layoutParent.children.length >= 2
  );
  const stackRowEqualizes =
    isStackRowNode && node.children.length >= 2;

  const stackRadius =
    isSlotStack || isLayoutCol || isBlockRow
      ? resolveTileBorderRadius(node)
      : 0;
  // Keep overflow visible on the outer shell so resize handles / badges
  // that sit on the edge stay clickable; clip content in an inner layer.
  const splitBody = (
    <div
      data-email-tile-split={node.id}
      tabIndex={previewMode ? -1 : 0}
      onMouseEnter={() => {
        if (layoutTracksHover(tileLayoutMode)) setGuideHovered(true);
      }}
      onMouseLeave={() => setGuideHovered(false)}
      className={`${
        isBlockRow
          ? "relative grid h-full w-full"
          : isStackRowNode
            ? "relative grid w-full"
            : isLayoutCol
              ? "relative flex w-full flex-col"
              : isStackCol
                ? stretchWithSideStack
                  ? "relative flex h-full min-h-0 w-full flex-col"
                  : "relative flex w-full flex-col"
                : isSlotStack
                  ? stretchWithSideStack
                    ? "relative flex h-full min-h-0 w-full flex-col"
                    : "relative flex w-full flex-col"
                  : "relative flex h-full w-full flex-col"
      } ${containsSelection && !isRoot ? "z-20" : ""} ${
        showLayoutNav ? "z-20" : ""
      } ${!previewMode ? "cursor-pointer" : ""}`}
      style={{
        // Background / radius / padding live on the clip shell for stacks so
        // the outer box can stay overflow:visible for drag handles.
        background:
          isBlockRow && isDefaultWhite(node.backgroundColor)
            ? "transparent"
            : hasChrome && !isSlotStack
              ? node.backgroundColor ||
                (isBlockRow ? "#ffffff" : undefined)
              : !hasChrome
                ? node.backgroundColor
                : undefined,
        borderRadius:
          hasChrome && (isLayoutCol || isBlockRow) && !isSlotStack
            ? stackRadius
            : undefined,
        padding:
          applyPadding && !isSlotStack ? tilePaddingCss(node) : undefined,
        boxSizing: "border-box",
        overflow: "visible",
        ...(isLayoutCol
          ? {
              alignSelf: "start",
              width: "100%",
              height: "auto",
              minHeight:
                typeof node.height === "number" && node.height > 0
                  ? node.height
                  : 0,
              gap: childGap > 0 ? childGap : undefined,
            }
          : isStackCol
            ? stretchWithSideStack
              ? {
                  alignSelf: "stretch",
                  width: "100%",
                  height: "100%",
                  minHeight: 0,
                  gap: childGap > 0 ? childGap : undefined,
                }
              : {
                  alignSelf: "stretch",
                  width: "100%",
                  height: "auto",
                  gap: childGap > 0 ? childGap : undefined,
                }
          : isSlotStack
            ? stretchWithSideStack
              ? {
                  alignSelf: "stretch",
                  width: "100%",
                  height: "100%",
                  minHeight: 0,
                }
              : {
                  alignSelf: "start",
                  width: "100%",
                  height: "auto",
                  minHeight:
                    typeof node.height === "number" && node.height > 0
                      ? node.height
                      : undefined,
                }
            : {}),
        ...(isBlockRow || isStackRowNode
          ? {
              gridTemplateColumns: colTrack,
              minHeight:
                isBlockRow &&
                typeof node.height === "number" &&
                node.height > 0
                  ? node.height
                  : undefined,
              // Top-align columns so short columns stay content-height
              // unless the user sets a column min-height.
              alignItems: isBlockRow ? "start" : "stretch",
              justifyItems: "stretch",
              gap: childGap > 0 ? childGap : undefined,
              height: isStackRowNode ? "auto" : undefined,
            }
          : null),
      }}
      onClick={(e) => {
        if (previewMode) return;
        if (isStackCol) return;
        const target = e.target as HTMLElement;
        if (
          target.closest("[data-email-tile-id]") ||
          target.closest("[data-tile-quick-bar]") ||
          target.closest("[data-email-tile-split]") !== e.currentTarget
        ) {
          return;
        }
        e.stopPropagation();
        onSelect(node.id);
      }}
    >
      {showLayoutNav && layoutRole ? (
        <LayoutNavBar
          role={layoutRole}
          zoom={zoom}
          columnEdges={
            layoutRole === "column" && selected
              ? tileColumnResizeEdges(rootTree, node.id)
              : layoutRole === "stack" && showLayoutNav
                ? tileStackRowResizeEdges(rootTree, node.id)
                : []
          }
          showHeightHandle={
            Boolean(layoutRole) &&
            showLayoutNav &&
            !(layoutRole === "stack" && stretchWithSideStack) &&
            (layoutRole === "block" ||
              layoutRole === "column" ||
              (layoutRole === "stack" && stackAllowsHeightDrag(node)))
          }
          resizeLabel={resizeLabel}
          heightLabelPx={heightLabelPx}
          tileId={node.id}
          contentTile={stackContentTile}
          onColumnResizeStart={onColumnResizeStart}
          onStackHeightStart={(event) => onStackHeightStart(node.id, event)}
          onOpenInsert={() => {
            if (layoutRole === "block" || layoutRole === "column" || layoutRole === "stack") {
              onOpenInsert(layoutRole);
            }
          }}
          onSetType={(type) => {
            const targetId = stackContentTile?.id;
            if (targetId) onSetType(targetId, type);
          }}
          onDelete={() => onDelete(node.id)}
          onDuplicate={
            layoutRole === "column" && onDuplicate
              ? () => onDuplicate(node.id)
              : undefined
          }
        />
      ) : null}
      {isSlotStack ? (
        <div
          className={`relative flex w-full flex-col ${
            stretchWithSideStack ? "h-full min-h-0" : ""
          }`}
          style={{
            background:
              node.backgroundColor || "transparent",
            borderRadius: stackRadius > 0 ? stackRadius : undefined,
            overflow: stackRadius > 0 ? "hidden" : "visible",
            padding: applyPadding ? tilePaddingCss(node) : undefined,
            boxSizing: "border-box",
            minHeight:
              typeof node.height === "number" && node.height > 0
                ? node.height
                : undefined,
            flex: stretchWithSideStack ? "1 1 auto" : undefined,
          }}
        >
          {node.children.map((child) => {
            const childContainsSelection = Boolean(
              selectedId && findEmailTile(child, selectedId)
            );
            return (
              <div
                key={child.id}
                className={`relative flex min-w-0 flex-col w-full shrink-0 self-start overflow-visible ${
                  childContainsSelection ? "z-20" : ""
                }`}
              >
                <TileNodeView
                  node={child}
                  rootTree={rootTree}
                  selectedId={selectedId}
                  previewMode={previewMode}
                  zoom={zoom}
                  tileLayoutMode={tileLayoutMode}
                  insertMenuOpen={insertMenuOpen}
                  insertMenuAnchor={insertMenuAnchor}
                  onInsertMenuOpenChange={onInsertMenuOpenChange}
                  onInsertMenuAnchor={onInsertMenuAnchor}
                  onSelect={onSelect}
                  onSplit={onSplit}
                  onFullWidthRow={onFullWidthRow}
                  onStack={onStack}
                  onStackSibling={onStackSibling}
                  onOpenInsert={onOpenInsert}
                  onDelete={onDelete}
                  onDuplicate={onDuplicate}
                  onSetType={onSetType}
                  onTextCommitStart={onTextCommitStart}
                  onTextChange={onTextChange}
                  onColumnResizeStart={onColumnResizeStart}
                  onContentHeightStart={onContentHeightStart}
                  onStackHeightStart={onStackHeightStart}
                  resizeLabel={resizeLabel}
                  heightLabelPx={heightLabelPx}
                />
              </div>
            );
          })}
        </div>
      ) : (
        node.children.map((child) => {
          const childContainsSelection = Boolean(
            selectedId && findEmailTile(child, selectedId)
          );
          // In a slot stack, size to content (don't stretch buttons/images).
          // In a row, fill the column height.
          const fillsColumn =
            !isRow &&
            !isSlotStack &&
            !isLayoutCol &&
            (child.kind === "split" ||
              (child.kind === "content" && child.type === "text"));
          return (
            <div
              key={child.id}
              className={`relative flex min-w-0 flex-col ${
                isBlockRow || stackRowEqualizes
                  ? "h-full min-h-0 self-stretch overflow-visible"
                  : isLayoutCol || isStackRowNode || isStackCol
                    ? "w-full shrink-0 self-start overflow-visible"
                    : fillsColumn
                      ? "w-full grow shrink-0 basis-auto overflow-visible"
                      : "w-full shrink-0 overflow-visible"
              } ${childContainsSelection ? "z-20" : ""}`}
            >
              <TileNodeView
                node={child}
                rootTree={rootTree}
                selectedId={selectedId}
                previewMode={previewMode}
                zoom={zoom}
                tileLayoutMode={tileLayoutMode}
                insertMenuOpen={insertMenuOpen}
                insertMenuAnchor={insertMenuAnchor}
                onInsertMenuOpenChange={onInsertMenuOpenChange}
                onInsertMenuAnchor={onInsertMenuAnchor}
                onSelect={onSelect}
                onSplit={onSplit}
                onFullWidthRow={onFullWidthRow}
                onStack={onStack}
                onStackSibling={onStackSibling}
                onOpenInsert={onOpenInsert}
                onDelete={onDelete}
                onDuplicate={onDuplicate}
                onSetType={onSetType}
                onTextCommitStart={onTextCommitStart}
                onTextChange={onTextChange}
                onColumnResizeStart={onColumnResizeStart}
                onContentHeightStart={onContentHeightStart}
                onStackHeightStart={onStackHeightStart}
                resizeLabel={resizeLabel}
                heightLabelPx={heightLabelPx}
              />
            </div>
          );
        })
      )}
      {/* After children so B/C/S badges stay clickable above nested content. */}
      <TileLayoutGuide
        show={showGuides && (isBlockRow || isLayoutCol || isSlotStack)}
        role={layoutRole}
        node={node}
        hideBadge={showLayoutNav}
        showBadge={showBadge}
        showGrid={showGrid}
        onSelect={() => onSelect(node.id)}
      />
    </div>
  );

  if (wrapOuterMargin) {
    return (
      <div
        className={`box-border w-full min-w-0 ${
          isLayoutCol || stretchWithSideStack ? "h-full min-h-0" : ""
        }`}
        style={{ padding: tileMarginCss(node) }}
      >
        {splitBody}
      </div>
    );
  }

  return splitBody;
}

function LayoutNavBar({
  role,
  zoom,
  columnEdges = [],
  showHeightHandle = false,
  resizeLabel = null,
  heightLabelPx = null,
  tileId,
  contentTile = null,
  onColumnResizeStart,
  onStackHeightStart,
  onOpenInsert,
  onSetType,
  onDelete,
  onDuplicate,
}: {
  role: "block" | "column" | "stack";
  zoom: number;
  columnEdges?: TileColumnResize[];
  showHeightHandle?: boolean;
  resizeLabel?: {
    parentId: string;
    leftPct: number;
    rightPct: number;
    tileId?: string;
    tilePct?: number;
  } | null;
  heightLabelPx?: { tileId: string; height: number } | null;
  tileId?: string;
  /** Stack content to change type for (image → text, etc.). */
  contentTile?: EmailTileContent | null;
  onColumnResizeStart?: (
    parent: EmailTileSplit,
    leftIndex: number,
    event: ReactPointerEvent
  ) => void;
  onStackHeightStart?: (event: ReactPointerEvent) => void;
  onOpenInsert?: () => void;
  onSetType?: (type: EmailTileContent["type"]) => void;
  onDelete: () => void;
  onDuplicate?: () => void;
}) {
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [moveMode, setMoveMode] = useState(false);
  const [barPos, setBarPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const [boundsRect, setBoundsRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const documentState = useBuilderStore((s) => s.document);
  const moveEmailTileSibling = useBuilderStore((s) => s.moveEmailTileSibling);
  const openSaveBlockTemplate = useSaveBlockTemplateUi((s) => s.openSave);
  const label =
    role === "block" ? "Block" : role === "column" ? "Column" : "Stack";
  const Icon = role === "block" ? Rows2 : role === "column" ? Columns2 : Layers;
  const ringClass =
    role === "block"
      ? "ring-app-accent"
      : role === "column"
        ? "ring-purple-500"
        : "ring-violet-300";
  const boundsRingClass =
    role === "block"
      ? "ring-app-accent/70"
      : role === "column"
        ? "ring-purple-500/70"
        : "ring-violet-400/70";
  const labelClass =
    role === "block"
      ? "text-app-accent"
      : role === "column"
        ? "text-purple-600"
        : "text-violet-500";
  const handleClass =
    role === "column"
      ? "bg-purple-500"
      : role === "stack"
        ? "bg-violet-400"
        : "bg-app-accent";
  const showPct =
    (role === "column" || role === "stack") &&
    resizeLabel != null &&
    resizeLabel.tilePct != null &&
    columnEdges.length > 0 &&
    columnEdges.some((e) => e.parent.id === resizeLabel.parentId);

  const choosingContent = contentTile
    ? isChooseContentTile(contentTile)
    : false;
  const typeLabel = contentTile
    ? choosingContent
      ? "Content"
      : (EMAIL_TILE_CONTENT_TYPES.find((entry) => entry.type === contentTile.type)
          ?.name ?? "Type")
    : null;
  const TypeIcon = contentTile
    ? choosingContent
      ? Type
      : (TILE_TYPE_ICON[contentTile.type] ?? Type)
    : Type;

  const tree = getActiveEmailTileTree(documentState);
  const moveParent =
    tileId && tree ? findEmailTileParent(tree, tileId) : null;
  const siblingCount = moveParent?.children.length ?? 0;
  const canMove = Boolean(tileId && moveParent && siblingCount >= 2);
  const moveHorizontal = Boolean(
    moveParent &&
      (moveParent.direction === "row" || Boolean(moveParent.stackRow))
  );
  const moveHint = moveHorizontal
    ? `Use ← → to move this ${label.toLowerCase()}. Click to enable.`
    : `Use ↑ ↓ to move this ${label.toLowerCase()}. Click to enable.`;
  const moveActiveHint = moveHorizontal
    ? `Move mode — use ← → to reposition this ${label.toLowerCase()}. Esc to exit.`
    : `Move mode — use ↑ ↓ to reposition this ${label.toLowerCase()}. Esc to exit.`;

  /** Parent container id for the movable region (page / block / column). */
  const boundsTargetId = moveParent?.id ?? null;

  useEffect(() => {
    setMoveMode(false);
  }, [tileId, role]);

  useLayoutEffect(() => {
    const update = () => {
      const split = overlayRef.current?.closest(
        "[data-email-tile-split]"
      ) as HTMLElement | null;
      if (!split) {
        setBarPos(null);
        return;
      }
      const rect = split.getBoundingClientRect();
      // Sit just above the tile in viewport space (escaped from grid overflow).
      setBarPos({ top: Math.max(8, rect.top - 6), left: rect.left });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const split = overlayRef.current?.closest(
      "[data-email-tile-split]"
    ) as HTMLElement | null;
    const ro =
      typeof ResizeObserver !== "undefined" && split
        ? new ResizeObserver(update)
        : null;
    if (split && ro) ro.observe(split);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      ro?.disconnect();
    };
  }, [tileId, zoom, role, contentTile?.id, contentTile?.type]);

  useLayoutEffect(() => {
    if (!moveMode || !boundsTargetId) {
      setBoundsRect(null);
      return;
    }
    const updateBounds = () => {
      const el =
        (window.document.querySelector(
          `[data-email-tile-split="${CSS.escape(boundsTargetId)}"]`
        ) as HTMLElement | null) ??
        (window.document.querySelector(
          "[data-export-root]"
        ) as HTMLElement | null);
      if (!el) {
        setBoundsRect(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      setBoundsRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
    };
    updateBounds();
    window.addEventListener("resize", updateBounds);
    window.addEventListener("scroll", updateBounds, true);
    const el = window.document.querySelector(
      `[data-email-tile-split="${CSS.escape(boundsTargetId)}"]`
    ) as HTMLElement | null;
    const ro =
      typeof ResizeObserver !== "undefined" && el
        ? new ResizeObserver(updateBounds)
        : null;
    if (el && ro) ro.observe(el);
    return () => {
      window.removeEventListener("resize", updateBounds);
      window.removeEventListener("scroll", updateBounds, true);
      ro?.disconnect();
    };
  }, [moveMode, boundsTargetId, zoom, documentState]);

  useEffect(() => {
    if (!typeMenuOpen) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-tile-quick-bar]")) return;
      setTypeMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [typeMenuOpen]);

  useEffect(() => {
    if (!moveMode) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-tile-quick-bar]")) return;
      setMoveMode(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [moveMode]);

  useEffect(() => {
    if (!moveMode || !tileId || !canMove) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setMoveMode(false);
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest?.("[contenteditable='true']") ||
          target.closest?.("[data-tile-rich-text]"))
      ) {
        return;
      }

      const map: Record<string, EmailTileMoveDirection> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
      };
      const direction = map[event.key];
      if (!direction) return;

      if (moveHorizontal) {
        if (direction !== "left" && direction !== "right") return;
      } else if (direction !== "up" && direction !== "down") {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      moveEmailTileSibling(direction, tileId);
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [moveMode, tileId, canMove, moveHorizontal, moveEmailTileSibling]);

  const btn =
    "flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40";

  const floatingBar =
    barPos &&
    createPortal(
      <div
        data-tile-quick-bar
        data-export-ignore="true"
        className="pointer-events-auto fixed z-[220]"
        style={{
          top: barPos.top,
          left: barPos.left,
          transform: "translateY(-100%)",
        }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-0.5 rounded-md border border-zinc-200 bg-white p-0.5 shadow-lg">
          <span
            className={`flex h-7 shrink-0 items-center gap-1 whitespace-nowrap px-1.5 text-[11px] font-semibold ${labelClass}`}
          >
            <Icon size={12} />
            {label}
          </span>
          <div className="mx-0.5 h-4 w-px shrink-0 bg-zinc-200" />

          {role === "stack" && contentTile && onSetType ? (
            <div className="relative">
              <button
                type="button"
                className={`${btn} ${typeMenuOpen ? "bg-zinc-100 text-zinc-900" : ""}`}
                aria-label="Change content type"
                title="Change content type"
                onClick={() => setTypeMenuOpen((open) => !open)}
              >
                <TypeIcon size={12} />
                {typeLabel}
              </button>
              {typeMenuOpen ? (
                <div className="absolute top-[calc(100%+4px)] left-0 z-50 min-w-[168px] overflow-hidden rounded-md border border-zinc-200 bg-white py-1 shadow-xl">
                  <div className="px-3 py-1.5 text-[10px] font-medium text-zinc-400">
                    Update content to…
                  </div>
                  {EMAIL_TILE_CONTENT_TYPES.map((entry) => {
                    const EntryIcon = TILE_TYPE_ICON[entry.type];
                    const active =
                      !choosingContent && contentTile.type === entry.type;
                    return (
                      <button
                        key={entry.type}
                        type="button"
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-zinc-50 ${
                          active
                            ? "font-semibold text-zinc-900"
                            : "text-zinc-700"
                        }`}
                        onClick={() => {
                          onSetType(entry.type);
                          setTypeMenuOpen(false);
                        }}
                      >
                        <EntryIcon size={13} className="text-zinc-500" />
                        {entry.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            className={btn}
            title={`Open the left panel to choose where to add a ${label.toLowerCase()}`}
            onClick={() => onOpenInsert?.()}
          >
            <Plus size={12} />
            Insert
          </button>

          {role === "block" && tileId ? (
            <button
              type="button"
              className={btn}
              title="Save this block as a reusable template"
              onClick={() => {
                const node = findEmailTile(tree, tileId);
                if (
                  !node ||
                  node.kind !== "split" ||
                  !isEmailTileBlockRow(node)
                ) {
                  return;
                }
                openSaveBlockTemplate(node);
              }}
            >
              <Save size={12} />
              Save
            </button>
          ) : null}

          {role === "column" && onDuplicate ? (
            <button
              type="button"
              className={btn}
              title="Duplicate this column"
              onClick={onDuplicate}
            >
              <Copy size={12} />
              Duplicate
            </button>
          ) : null}

          <div className="group relative">
            <button
              type="button"
              disabled={!canMove}
              className={`${btn} ${
                moveMode ? "bg-app-accent-soft text-app-accent-soft-fg ring-1 ring-app-accent/30" : ""
              }`}
              title={
                canMove
                  ? moveHint
                  : `Add another ${label.toLowerCase()} sibling to enable move`
              }
              aria-pressed={moveMode}
              onClick={() => {
                if (!canMove) return;
                setMoveMode((open) => !open);
                setTypeMenuOpen(false);
              }}
            >
              <Move size={12} />
              Move
            </button>
            {canMove && !moveMode ? (
              <div className="pointer-events-none absolute bottom-full left-1/2 z-[70] mb-1.5 hidden w-48 -translate-x-1/2 rounded-lg border border-zinc-200 bg-white px-3 py-2 shadow-xl group-hover:block">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                  Move {label}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-500">
                  {moveHint}
                </p>
              </div>
            ) : null}
            {moveMode ? (
              <div className="absolute bottom-full left-1/2 z-[70] mb-1.5 w-48 -translate-x-1/2 rounded-lg border border-app-accent/30 bg-white px-3 py-2 shadow-xl">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-app-accent">
                  Move mode
                </p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-500">
                  {moveActiveHint}
                </p>
              </div>
            ) : null}
          </div>

          <div className="mx-0.5 h-4 w-px shrink-0 bg-zinc-200" />
          <button
            type="button"
            aria-label={`Delete ${label.toLowerCase()}`}
            title={`Delete this ${label.toLowerCase()}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-red-500 hover:bg-red-50"
            onClick={onDelete}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>,
      document.body
    );

  const boundsOverlay =
    moveMode &&
    boundsRect &&
    createPortal(
      <div
        data-export-ignore="true"
        data-tile-move-bounds
        className={`pointer-events-none fixed z-[210] rounded-sm ring-2 ring-inset ${boundsRingClass}`}
        style={{
          top: boundsRect.top,
          left: boundsRect.left,
          width: boundsRect.width,
          height: boundsRect.height,
          boxShadow: "inset 0 0 0 9999px rgba(14, 165, 233, 0.06)",
        }}
        aria-hidden
      />,
      document.body
    );

  return (
    <div
      ref={overlayRef}
      data-export-ignore="true"
      className="pointer-events-none absolute inset-0 z-[120]"
    >
      <div
        className={`pointer-events-none absolute inset-0 ring-2 ${ringClass} ring-inset`}
      />
      {floatingBar}
      {boundsOverlay}

      {columnEdges.map(({ edge, parent, leftIndex }) => (
        <div
          key={edge}
          role="separator"
          data-resize-handle
          aria-label={
            role === "stack" ? "Resize stack width" : "Resize column width"
          }
          title={
            role === "stack"
              ? "Drag to resize stack width"
              : "Drag to resize column width"
          }
          className={`pointer-events-auto absolute z-20 touch-none ${
            edge === "left"
              ? "left-0 top-0 h-full w-3 -translate-x-1/2 cursor-col-resize"
              : "right-0 top-0 h-full w-3 translate-x-1/2 cursor-col-resize"
          }`}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
              /* ignore */
            }
            onColumnResizeStart?.(parent, leftIndex, event);
          }}
        >
          <span
            className={`pointer-events-none absolute left-1/2 top-1/2 h-8 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm shadow ${handleClass}`}
          />
        </div>
      ))}

      {showHeightHandle ? (
        <div
          role="separator"
          data-resize-handle
          aria-label="Resize height"
          title="Drag to resize height"
          className="pointer-events-auto absolute bottom-0 left-0 z-[130] h-4 w-full translate-y-1/2 cursor-row-resize touch-none"
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
              /* ignore */
            }
            onStackHeightStart?.(event);
          }}
        >
          <span
            className={`pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-8 -translate-x-1/2 -translate-y-1/2 rounded-sm shadow ${handleClass}`}
          />
        </div>
      ) : null}

      {showPct ? (
        <span className="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white shadow">
          {Math.round(resizeLabel!.tilePct!)}%
        </span>
      ) : null}

      {showHeightHandle &&
      heightLabelPx &&
      heightLabelPx.tileId === tileId ? (
        <span className="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white shadow">
          {Math.round(heightLabelPx.height)}px
        </span>
      ) : null}
    </div>
  );
}

function SelectedTileChrome({
  tile,
  zoom,
  structureBadge,
  columnEdges,
  showHeightHandle,
  showTilePct,
  showHeightPx,
  resizeLabel,
  heightLabelPx,
  insertMenuOpen,
  insertMenuAnchor,
  onInsertMenuOpenChange,
  onInsertMenuAnchor,
  onSplit,
  onFullWidthRow,
  onStack,
  onDelete,
  onSetType,
  onColumnResizeStart,
  onContentHeightStart,
  showRing = true,
  showBar = true,
  ringClassName = "ring-app-accent",
  barOffsetClassName = "left-0",
}: {
  tile: EmailTileContent;
  zoom: number;
  structureBadge: string | null;
  columnEdges: TileColumnResize[];
  showHeightHandle: boolean;
  showTilePct: boolean;
  showHeightPx: boolean;
  resizeLabel: {
    parentId: string;
    leftPct: number;
    rightPct: number;
    tileId?: string;
    tilePct?: number;
  } | null;
  heightLabelPx: { tileId: string; height: number } | null;
  insertMenuOpen?: boolean;
  insertMenuAnchor?: { top: number; left: number } | null;
  onInsertMenuOpenChange?: (open: boolean) => void;
  onInsertMenuAnchor?: (pos: { top: number; left: number }) => void;
  onSplit: (side: "left" | "right" | "above" | "below") => void;
  onFullWidthRow: (side: "above" | "below") => void;
  onStack: (side: "above" | "below") => void;
  onDelete: () => void;
  onSetType: (type: EmailTileContent["type"]) => void;
  onColumnResizeStart: (
    parent: EmailTileSplit,
    leftIndex: number,
    event: ReactPointerEvent
  ) => void;
  onContentHeightStart: (event: ReactPointerEvent) => void;
  showRing?: boolean;
  showBar?: boolean;
  ringClassName?: string;
  barOffsetClassName?: string;
}) {
  const scale = 1 / Math.max(zoom, 0.05);

  return (
    <div data-export-ignore="true" className="pointer-events-none absolute inset-0 z-30">
      {showRing ? (
        <div
          className={`pointer-events-none absolute inset-0 ring-2 ${ringClassName} ring-inset`}
        />
      ) : null}
      {showBar ? (
        <div
          className={`pointer-events-auto absolute bottom-full z-40 mb-1.5 origin-bottom-left ${barOffsetClassName}`}
          style={{ transform: `scale(${scale})`, transformOrigin: "bottom left" }}
        >
          <TileQuickBar
            tile={tile}
            zoom={1}
            insertMenuOpen={insertMenuOpen}
            insertMenuAnchor={insertMenuAnchor}
            onInsertMenuOpenChange={onInsertMenuOpenChange}
            onInsertMenuAnchor={onInsertMenuAnchor}
            onSplit={onSplit}
            onFullWidthRow={onFullWidthRow}
            onStack={onStack}
            onDelete={onDelete}
            onSetType={onSetType}
          />
        </div>
      ) : null}
      {columnEdges.map(({ edge, parent, leftIndex }) => (
        <div
          key={edge}
          role="separator"
          data-resize-handle
          aria-label="Resize column width"
          title={
            structureBadge?.startsWith("Block ·") &&
            !structureBadge.includes("100/100")
              ? "Resize tile width in this block"
              : "Resize column width"
          }
          className={`pointer-events-auto absolute z-20 touch-none ${
            edge === "left"
              ? "left-0 top-0 h-full w-3 -translate-x-1/2 cursor-col-resize"
              : "right-0 top-0 h-full w-3 translate-x-1/2 cursor-col-resize"
          }`}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
              /* ignore */
            }
            onColumnResizeStart(parent, leftIndex, event);
          }}
        >
          <span className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-app-accent shadow" />
        </div>
      ))}
      {showHeightHandle && (
        <div
          role="separator"
          data-resize-handle
          aria-label="Resize content height"
          title="Drag to set height (px)"
          className="pointer-events-auto absolute bottom-0 left-0 z-20 h-3 w-full translate-y-1/2 cursor-row-resize touch-none"
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
              /* ignore */
            }
            onContentHeightStart(event);
          }}
        >
          <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-8 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-app-accent shadow" />
        </div>
      )}
      {showTilePct && (
        <span className="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white shadow">
          {Math.round(resizeLabel!.tilePct!)}%
        </span>
      )}
      {showHeightPx && (
        <span className="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white shadow">
          {Math.round(heightLabelPx!.height)}px
        </span>
      )}
    </div>
  );
}

function TileQuickBar({
  tile,
  zoom: _zoom,
  insertMenuOpen = false,
  insertMenuAnchor: _insertMenuAnchor = null,
  onInsertMenuOpenChange,
  onInsertMenuAnchor,
  onSplit: _onSplit,
  onFullWidthRow: _onFullWidthRow,
  onStack: _onStack,
  onDelete,
  onSetType,
}: {
  tile: EmailTileContent;
  zoom: number;
  /** Controlled by canvas so preview remounts don't close the menu. */
  insertMenuOpen?: boolean;
  /** Locked viewport position — survives tile remounts during preview. */
  insertMenuAnchor?: { top: number; left: number } | null;
  onInsertMenuOpenChange?: (open: boolean) => void;
  onInsertMenuAnchor?: (pos: { top: number; left: number }) => void;
  onSplit: (side: "left" | "right" | "above" | "below") => void;
  onFullWidthRow: (side: "above" | "below") => void;
  onStack: (side: "above" | "below") => void;
  onDelete: () => void;
  onSetType: (type: EmailTileContent["type"]) => void;
}) {
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const insertBtnRef = useRef<HTMLButtonElement>(null);
  const typeLabel =
    EMAIL_TILE_CONTENT_TYPES.find((entry) => entry.type === tile.type)?.name ??
    "Type";
  const TypeIcon = TILE_TYPE_ICON[tile.type] ?? Type;
  const choosingContent = isChooseContentTile(tile);

  const closeInsertMenu = useCallback(() => {
    onInsertMenuOpenChange?.(false);
  }, [onInsertMenuOpenChange]);

  const openInsertMenu = useCallback(() => {
    const el = insertBtnRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      onInsertMenuAnchor?.({ top: rect.bottom + 4, left: rect.left });
    }
    onInsertMenuOpenChange?.(true);
    setTypeMenuOpen(false);
  }, [onInsertMenuAnchor, onInsertMenuOpenChange]);

  useEffect(() => {
    if (!insertMenuOpen && !typeMenuOpen) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-tile-quick-bar]")) return;
      if (target?.closest("[data-tile-insert-menu]")) return;
      closeInsertMenu();
      setTypeMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [insertMenuOpen, typeMenuOpen, closeInsertMenu]);

  useEffect(() => {
    if (choosingContent && typeMenuOpen) setTypeMenuOpen(false);
  }, [choosingContent, typeMenuOpen]);

  return (
    <div
      className="pointer-events-auto flex items-center gap-0.5 rounded-md border border-zinc-200 bg-white p-0.5 shadow-lg"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      data-tile-quick-bar
    >
      <div className="relative">
        <button
          ref={insertBtnRef}
          type="button"
          aria-label="Insert tile"
          title="Insert a tile"
          className={`flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium hover:bg-zinc-100 ${
            insertMenuOpen ? "bg-zinc-100 text-zinc-900" : "text-zinc-700"
          }`}
          onClick={() => {
            if (insertMenuOpen) closeInsertMenu();
            else openInsertMenu();
          }}
        >
          <Plus size={12} />
          Insert
        </button>
      </div>
      {!choosingContent && (
        <>
          <div className="mx-0.5 h-4 w-px bg-zinc-200" />
          <div className="relative">
            <button
              type="button"
              aria-label="Change content type"
              title="Change content type"
              className={`flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium hover:bg-zinc-100 ${
                typeMenuOpen ? "bg-zinc-100 text-zinc-900" : "text-zinc-700"
              }`}
              onClick={() => {
                setTypeMenuOpen((open) => !open);
                if (insertMenuOpen) closeInsertMenu();
              }}
            >
              <TypeIcon size={12} />
              {typeLabel}
            </button>
            {typeMenuOpen && (
              <div className="absolute top-[calc(100%+4px)] left-0 z-50 min-w-[168px] overflow-hidden rounded-md border border-zinc-200 bg-white py-1 shadow-xl">
                <div className="px-3 py-1.5 text-[10px] font-medium text-zinc-400">
                  Update content to…
                </div>
                {EMAIL_TILE_CONTENT_TYPES.map((entry) => {
                  const Icon = TILE_TYPE_ICON[entry.type];
                  return (
                    <button
                      key={entry.type}
                      type="button"
                      className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-zinc-50 ${
                        tile.type === entry.type
                          ? "font-semibold text-zinc-900"
                          : "text-zinc-700"
                      }`}
                      onClick={() => {
                        onSetType(entry.type);
                        setTypeMenuOpen(false);
                      }}
                    >
                      <Icon size={13} className="text-zinc-500" />
                      {entry.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
      <div className="mx-0.5 h-4 w-px bg-zinc-200" />
      <button
        type="button"
        title="Delete tile"
        className="flex h-7 w-7 items-center justify-center rounded text-app-danger hover:bg-app-danger-soft"
        onClick={onDelete}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}


function schematicCellClass(cell: {
  active?: boolean;
  isNew?: boolean;
  compact?: boolean;
}) {
  const height = cell.compact ? "h-3.5" : "h-6";
  return `flex min-w-0 items-center justify-center rounded-sm text-[9px] font-medium tabular-nums leading-none ${height} ${
    cell.isNew
      ? "border border-dashed border-zinc-400 bg-white text-zinc-700"
      : cell.active
        ? "bg-app-accent text-app-accent-fg"
        : "bg-zinc-200 text-zinc-500"
  }`;
}

function SchematicStrip({ row }: { row: InsertSchematicRow }) {
  const stacked = row.direction === "column";

  if (stacked) {
    return (
      <div className="flex w-full flex-col gap-0.5">
        {row.cells.map((cell, i) => (
          <div key={i} className={schematicCellClass({ ...cell, compact: true })}>
            {cell.pct}%
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex min-h-6 w-full gap-0.5">
      {row.cells.map((cell, i) => {
        if (cell.stack && cell.stack.length > 0) {
          return (
            <div
              key={i}
              className="flex min-w-0 flex-col gap-0.5"
              style={{ flex: `${Math.max(cell.pct, 8)} 1 0%` }}
            >
              {cell.stack.map((slot, j) => (
                <div
                  key={j}
                  className={schematicCellClass({ ...slot, compact: true })}
                >
                  {slot.pct}%
                </div>
              ))}
            </div>
          );
        }

        return (
          <div
            key={i}
            className={schematicCellClass(cell)}
            style={{ flex: `${Math.max(cell.pct, 8)} 1 0%` }}
          >
            {cell.pct}%
          </div>
        );
      })}
    </div>
  );
}

function InsertSchematicCard({
  schematic,
}: {
  schematic: InsertSchematic;
}) {
  return (
    <div className="w-[176px] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl">
      <div className="border-b border-zinc-100 bg-zinc-50/80 px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          Layout
        </span>
      </div>
      <div className="space-y-2.5 p-3">
        <div className="space-y-1 rounded-lg bg-zinc-50 p-1.5 ring-1 ring-zinc-100">
          {schematic.before.map((row, i) => (
            <SchematicStrip key={`b-${i}`} row={row} />
          ))}
        </div>
        <div className="flex justify-center text-zinc-300">
          <ArrowDown size={12} strokeWidth={2.25} />
        </div>
        <div className="space-y-1 rounded-lg bg-zinc-50 p-1.5 ring-1 ring-zinc-200">
          {schematic.after.map((row, i) => (
            <SchematicStrip key={`a-${i}`} row={row} />
          ))}
        </div>
        <div className="flex items-center gap-2 pt-0.5">
          <span className="inline-flex h-2 w-2 rounded-sm bg-zinc-900" />
          <span className="text-[10px] text-zinc-500">Selected</span>
          <span className="inline-flex h-2 w-2 rounded-sm border border-dashed border-zinc-400 bg-white" />
          <span className="text-[10px] text-zinc-500">New</span>
        </div>
      </div>
    </div>
  );
}

function InsertHoverMenu({
  anchor,
  schematic,
  insertRole,
  onHoverAction,
  onSplit,
  onStack,
  onStackSibling,
  onStackRow,
  onFullWidthRow,
  onClose,
}: {
  anchor: { top: number; left: number };
  schematic: InsertSchematic | null;
  insertRole: EmailTileLayoutRole;
  onHoverAction: (action: InsertPreviewAction | null) => void;
  onSplit: (side: "left" | "right") => void;
  onStack: (side: "above" | "below") => void;
  onStackSibling: (side: "above" | "below" | "left" | "right") => void;
  onStackRow: (side: "above" | "below") => void;
  onFullWidthRow: (side: "above" | "below") => void;
  onClose: () => void;
}) {
  const card =
    schematic != null ? (
      <div
        className="pointer-events-none absolute left-full top-0 z-[201] ml-2"
        data-tile-insert-schematic
      >
        <InsertSchematicCard schematic={schematic} />
      </div>
    ) : null;

  const sections: ReactNode[] = [];

  if (insertRole === "block" || insertRole === "blocksRoot") {
    sections.push(
      <div key="cols">
        <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
          Columns
        </div>
        {(
          [
            ["left", "Column left", "Add a column to the left"],
            ["right", "Column right", "Add a column to the right"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={side}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "split", side })}
            onClick={() => {
              onSplit(side);
              onClose();
            }}
          >
            <Columns2 size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
    sections.push(
      <div key="blocks">
        <div className="my-1 border-t border-zinc-100" />
        <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
          Blocks
        </div>
        {(
          [
            ["above", "Block above", "Full-width block above"],
            ["below", "Block below", "Full-width block below"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={side}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "section", side })}
            onClick={() => {
              onFullWidthRow(side);
              onClose();
            }}
          >
            <Rows2 size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
  } else if (insertRole === "column") {
    sections.push(
      <div key="stacks">
        <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
          In this column
        </div>
        {(
          [
            ["above", "Stack above", "Add a stack above"],
            ["below", "Stack below", "Add a stack below"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={side}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "stack", side })}
            onClick={() => {
              onStackSibling(side);
              onClose();
            }}
          >
            <Layers size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
        <button
          type="button"
          className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
          onMouseEnter={() => onHoverAction({ kind: "stack", side: "below" })}
          onClick={() => {
            onStackRow("below");
            onClose();
          }}
        >
          <Columns2 size={14} className="mt-0.5 shrink-0 text-zinc-400" />
          <span className="min-w-0">
            <span className="block text-[12px] font-medium text-zinc-800">
              Stack row
            </span>
            <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
              Two stacks side by side in this column
            </span>
          </span>
        </button>
      </div>
    );
  } else if (insertRole === "stackRow") {
    sections.push(
      <div key="stackrow">
        <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
          In this stack row
        </div>
        {(
          [
            ["above", "Stack left", "Add a stack to the left"],
            ["below", "Stack right", "Add a stack to the right"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={side}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "stack", side })}
            onClick={() => {
              onStackSibling(side);
              onClose();
            }}
          >
            <Layers size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
  } else {
    // stack or content → content in stack + escalate to column/block
    sections.push(
      <div key="content">
        <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
          In this stack
        </div>
        {(
          [
            ["above", "Content above", "Stack another item above"],
            ["below", "Content below", "Stack another item below"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={side}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "stack", side })}
            onClick={() => {
              onStack(side);
              onClose();
            }}
          >
            <Layers size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
    sections.push(
      <div key="more">
        <div className="my-1 border-t border-zinc-100" />
        <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
          Also
        </div>
        {(
          [
            ["left", "Column left", "Add a column beside this one"],
            ["right", "Column right", "Add a column beside this one"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={side}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "split", side })}
            onClick={() => {
              onSplit(side);
              onClose();
            }}
          >
            <Columns2 size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
        <button
          type="button"
          className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
          onMouseEnter={() => onHoverAction({ kind: "stack", side: "below" })}
          onClick={() => {
            onStackSibling("below");
            onClose();
          }}
        >
          <Layers size={14} className="mt-0.5 shrink-0 text-zinc-400" />
          <span className="min-w-0">
            <span className="block text-[12px] font-medium text-zinc-800">
              Stack below
            </span>
            <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
              Another card under this one in the column
            </span>
          </span>
        </button>
        {(
          [
            ["above", "Block above", "Full-width block above"],
            ["below", "Block below", "Full-width block below"],
          ] as const
        ).map(([side, label, description]) => (
          <button
            key={`b-${side}`}
            type="button"
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-zinc-50"
            onMouseEnter={() => onHoverAction({ kind: "section", side })}
            onClick={() => {
              onFullWidthRow(side);
              onClose();
            }}
          >
            <Rows2 size={14} className="mt-0.5 shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-800">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                {description}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return createPortal(
    <div
      data-tile-insert-menu
      data-tile-quick-bar
      className="fixed z-[200]"
      style={{ top: anchor.top, left: anchor.left }}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseLeave={() => onHoverAction(null)}
    >
      <div className="relative">
        <div className="w-[240px] overflow-hidden rounded-md border border-zinc-200 bg-white py-1 shadow-xl">
          {sections}
        </div>
        {card}
      </div>
    </div>,
    document.body
  );
}

export default function EmailTilesCanvas() {
  const document = useBuilderStore((s) => s.document);
  const previewMode = useBuilderStore((s) => s.previewMode);
  const commentMode = useBuilderStore((s) => s.commentMode);
  const commentPins = useCommentPinsOptional();
  const selectedId = useBuilderStore((s) => s.selectedComponentId);
  const zoom = useBuilderStore((s) => s.zoom);
  const applyFitZoom = useBuilderStore((s) => s.applyFitZoom);
  const designFitNonce = useBuilderStore((s) => s.designFitNonce);
  const selectComponent = useBuilderStore((s) => s.selectComponent);
  const splitSelectedEmailTile = useBuilderStore(
    (s) => s.splitSelectedEmailTile
  );
  const insertFullWidthEmailTileRow = useBuilderStore(
    (s) => s.insertFullWidthEmailTileRow
  );
  const insertEmailTileStack = useBuilderStore((s) => s.insertEmailTileStack);
  const insertEmailTileStackSibling = useBuilderStore(
    (s) => s.insertEmailTileStackSibling
  );
  const insertEmailTileStackRow = useBuilderStore(
    (s) => s.insertEmailTileStackRow
  );
  const openEmailTilesInsert = useBuilderStore((s) => s.openEmailTilesInsert);
  const hydrateEmailTileTree = useBuilderStore((s) => s.hydrateEmailTileTree);
  const hydrated = useBuilderStore((s) => s.hydrated);
  const removeEmailTile = useBuilderStore((s) => s.removeEmailTile);
  const duplicateEmailTileColumn = useBuilderStore(
    (s) => s.duplicateEmailTileColumn
  );
  const replaceEmailTileContentType = useBuilderStore(
    (s) => s.replaceEmailTileContentType
  );
  const resizeEmailTileDivider = useBuilderStore(
    (s) => s.resizeEmailTileDivider
  );
  const updateEmailTile = useBuilderStore((s) => s.updateEmailTile);
  const updateEmailTileSplitMeta = useBuilderStore(
    (s) => s.updateEmailTileSplitMeta
  );
  const checkpointHistory = useBuilderStore((s) => s.checkpointHistory);

  const chromeRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState(120);
  const [resizeLabel, setResizeLabel] = useState<{
    parentId: string;
    leftPct: number;
    rightPct: number;
    tileId?: string;
    tilePct?: number;
  } | null>(null);
  const [heightLabelPx, setHeightLabelPx] = useState<{
    tileId: string;
    height: number;
  } | null>(null);
  const [tileLayoutMode, setTileLayoutMode] =
    useState<TileLayoutMode>("off");
  const [insertHoverAction, setInsertHoverAction] =
    useState<InsertPreviewAction | null>(null);
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [insertMenuAnchor, setInsertMenuAnchor] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const dragRef = useRef<
    | {
        kind: "column";
        parentId: string;
        leftIndex: number;
        startPos: number;
        parentSize: number;
        minPct: number;
        focusTileId: string | null;
      }
    | {
        kind: "height";
        tileId: string;
        minHeight: number;
        startY: number;
        startHeight: number;
      }
    | {
        kind: "stackHeight";
        stackId: string;
        /** Image/spacer driven by this stack drag (merged blue→purple). */
        contentTileId: string | null;
        /** Text stacks hug content below this; clear stored height when clamped. */
        hugContent: boolean;
        minHeight: number;
        startY: number;
        startHeight: number;
      }
    | null
  >(null);

  const tree = getActiveEmailTileTree(document);
  const width = clampEmailTemplateWidth(document.theme.contentWidth);

  const insertSchematic = useMemo(() => {
    if (!insertHoverAction || !selectedId) return null;
    return getInsertLayoutSchematic(tree, selectedId, insertHoverAction);
  }, [insertHoverAction, selectedId, tree]);

  const insertContext = useMemo(() => {
    if (!selectedId) return { role: "content" as EmailTileLayoutRole, targetId: "" };
    return getEmailTileInsertContextRole(tree, selectedId);
  }, [selectedId, tree]);

  const onInsertMenuOpenChange = useCallback((open: boolean) => {
    setInsertMenuOpen(open);
    if (!open) {
      setInsertHoverAction(null);
      setInsertMenuAnchor(null);
    }
  }, []);

  const onInsertMenuAnchor = useCallback(
    (pos: { top: number; left: number }) => {
      setInsertMenuAnchor((prev) => prev ?? pos);
    },
    []
  );

  useEffect(() => {
    setInsertHoverAction(null);
    setInsertMenuOpen(false);
    setInsertMenuAnchor(null);
  }, [selectedId]);

  useEffect(() => {
    if (!hydrated) return;
    hydrateEmailTileTree();
  }, [hydrateEmailTileTree, document.id, document.activePageId, hydrated]);

  const {
    consumeDidPan,
    isPanning,
    spaceHeld,
    handToolActive,
    blockElementInteraction,
    toggleHandTool,
    setHandTool,
    panHandlers,
    contentStyle,
    cursorClass,
    resetPan,
  } = useZoomPan({
    variant: "builder",
  });
  useCommentHandExclusive(handToolActive, setHandTool);

  // Hand / pan mode: clear tile selection so chrome (ring + toolbar) doesn't linger.
  useEffect(() => {
    if (handToolActive || spaceHeld) {
      selectComponent(null);
    }
  }, [handToolActive, spaceHeld, selectComponent]);

  const measureArtboard = useCallback(() => {
    const el = artboardRef.current;
    if (!el) return;
    setContentHeight(Math.max(120, el.offsetHeight));
  }, []);

  useLayoutEffect(() => {
    measureArtboard();
  }, [tree, width, measureArtboard]);

  useEffect(() => {
    const el = artboardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureArtboard());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureArtboard]);

  const fitToScreen = useCallback(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const pad = 48;
    const dockReserve = 56;
    const availableW = Math.max(0, el.clientWidth - pad);
    const availableH = Math.max(0, el.clientHeight - pad - dockReserve);
    if (availableW <= 0 || availableH <= 0) return;
    const artboardH = Math.max(contentHeight, 120);
    const scale = Math.min(availableW / width, availableH / artboardH);
    applyFitZoom(scale);
    resetPan();
  }, [applyFitZoom, contentHeight, resetPan, width]);

  const fitToScreenRef = useRef(fitToScreen);
  fitToScreenRef.current = fitToScreen;

  // Fit when opening / switching documents only — not on every edit.
  useEffect(() => {
    const id = requestAnimationFrame(() => fitToScreenRef.current());
    return () => cancelAnimationFrame(id);
  }, [document.id]);

  // Entering Design mode: clear selection again (hydrate may have run first)
  // and Fit after layout from Code remount.
  useEffect(() => {
    if (designFitNonce === 0) return;
    selectComponent(null);
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (cancelled) return;
        fitToScreenRef.current();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [designFitNonce, selectComponent]);

  // Re-fit after artboard height/width changes only while still in Fit mode.
  // Skip while the user is resizing tiles — height changes would otherwise
  // look like zoom in/out on every pointer move.
  useEffect(() => {
    if (useBuilderStore.getState().zoomMode !== "fit") return;
    if (dragRef.current) return;
    const id = requestAnimationFrame(() => fitToScreenRef.current());
    return () => cancelAnimationFrame(id);
  }, [contentHeight, width]);

  useEffect(() => {
    const el = workspaceRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (useBuilderStore.getState().zoomMode !== "fit") return;
      if (dragRef.current) return;
      fitToScreenRef.current();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      // Don't zoom while resizing a tile (trackpads often emit wheel during drag).
      if (dragRef.current) {
        event.preventDefault();
        return;
      }
      if (event.target instanceof Element) {
        const dock = event.target.closest("[data-canvas-dock]");
        if (dock) return;
      }
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      const { zoom: current, setZoom: setZ } = useBuilderStore.getState();
      setZ(current * factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onColumnResizeStart = (
    parent: EmailTileSplit,
    leftIndex: number,
    event: ReactPointerEvent
  ) => {
    if (parent.direction !== "row") return;
    event.preventDefault();
    event.stopPropagation();
    const scope = artboardRef.current ?? globalThis.document;
    const parentEl = scope.querySelector(
      `[data-email-tile-split="${parent.id}"]`
    ) as HTMLElement | null;
    if (!parentEl) return;
    const rect = parentEl.getBoundingClientRect();
    const parentSize = rect.width;
    if (parentSize <= 0) return;
    checkpointHistory();
    const left = parent.children[leftIndex];
    const right = parent.children[leftIndex + 1];
    const focusUnit =
      selectedId && right && findEmailTile(right, selectedId)
        ? right
        : selectedId && left && findEmailTile(left, selectedId)
          ? left
          : left;
    const focusTileId = selectedId ?? focusUnit?.id ?? null;
    if (left && right && focusUnit) {
      setResizeLabel({
        parentId: parent.id,
        leftPct: left.weight,
        rightPct: right.weight,
        tileId: focusTileId ?? focusUnit.id,
        tilePct: focusUnit.weight,
      });
    }
    setHeightLabelPx(null);
    dragRef.current = {
      kind: "column",
      parentId: parent.id,
      leftIndex,
      startPos: event.clientX,
      parentSize,
      minPct: minWeightPct(
        parentSize / Math.max(zoom, 0.01),
        true,
        parent.children.length
      ),
      focusTileId,
    };
  };

  const onContentHeightStart = (
    tile: EmailTileContent,
    event: ReactPointerEvent
  ) => {
    if (!canDragContentHeight(tile)) return;
    event.preventDefault();
    event.stopPropagation();
    const tileEl = (event.currentTarget as HTMLElement).closest(
      "[data-email-tile-id]"
    ) as HTMLElement | null;
    const measured = tileEl
      ? tileEl.getBoundingClientRect().height / Math.max(zoom, 0.01)
      : 160;
    const minH = stackHeightMinPx(tile);
    const startHeight = contentHeightPx(
      tile,
      Math.max(minH, Math.round(measured))
    );
    checkpointHistory();
    setResizeLabel(null);
    setHeightLabelPx({ tileId: tile.id, height: startHeight });
    dragRef.current = {
      kind: "height",
      tileId: tile.id,
      minHeight: minH,
      startY: event.clientY,
      startHeight,
    };
  };

  const onStackHeightStart = (
    stackId: string,
    event: ReactPointerEvent
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const scope = artboardRef.current ?? globalThis.document;
    const stackEl = scope.querySelector(
      `[data-email-tile-split="${stackId}"]`
    ) as HTMLElement | null;
    const measured = stackEl
      ? stackEl.getBoundingClientRect().height / Math.max(zoom, 0.01)
      : 120;
    const stackNode = findEmailTile(tree, stackId);
    const isColumnChrome =
      stackNode != null &&
      (isEmailTileLayoutColumn(stackNode) ||
        (stackNode.kind === "split" && Boolean(stackNode.layoutColumn)));
    const isBlockChrome =
      stackNode != null &&
      stackNode.kind === "split" &&
      isEmailTileBlockRow(stackNode);
    // Block/column: only set chrome min-height (don't drive nested image/spacer).
    const chromeOnly = isColumnChrome || isBlockChrome;
    const contentTarget =
      !chromeOnly && stackNode != null
        ? stackHeightContentTarget(stackNode, selectedId)
        : null;
    // Text stacks: floor at measured content so the pill matches the box.
    const minSource =
      contentTarget ??
      (!chromeOnly && stackNode
        ? flattenEmailTileContents(stackNode)
            .map((e) => e.tile)
            .find((c) => !isChooseContentTile(c)) ?? null
        : null);
    const hugContent =
      chromeOnly || (minSource?.type === "text" && !contentTarget);
    // Floor = content height (no artificial 40px); no max on chrome height.
    const contentFloor =
      hugContent && stackEl && stackNode
        ? measureStackContentHeightPx(stackEl, stackNode, zoom)
        : 0;
    const minH = chromeOnly
      ? Math.max(1, contentFloor || Math.round(measured))
      : hugContent
        ? Math.max(stackHeightMinPx(minSource), contentFloor)
        : stackHeightMinPx(minSource);
    // Prefer image/spacer height so the purple handle drives the visible media.
    const contentStored = contentTarget
      ? contentHeightPx(contentTarget, 0)
      : 0;
    const stackStored =
      stackNode?.kind === "split" &&
      typeof stackNode.height === "number" &&
      stackNode.height > 0
        ? stackNode.height
        : null;
    // Text/column/block: start from visible height so the pill matches chrome.
    const startHeight =
      contentStored > 0
        ? contentStored
        : hugContent
          ? Math.max(minH, Math.round(measured))
          : (stackStored ?? Math.max(minH, Math.round(measured)));
    checkpointHistory();
    setResizeLabel(null);
    setHeightLabelPx({
      tileId: contentTarget?.id ?? stackId,
      height: startHeight,
    });
    dragRef.current = {
      kind: "stackHeight",
      stackId,
      contentTileId: contentTarget?.id ?? null,
      hugContent,
      minHeight: minH,
      startY: event.clientY,
      startHeight,
    };
  };

  useEffect(() => {
    const updateColumnLabel = (
      parentId: string,
      leftIndex: number,
      focusTileId: string | null
    ) => {
      const nextTree = getActiveEmailTileTree(
        useBuilderStore.getState().document
      );
      const parent = findEmailTile(nextTree, parentId);
      if (parent?.kind !== "split") return;
      const a = parent.children[leftIndex];
      const b = parent.children[leftIndex + 1];
      if (!a || !b) return;
      const focusUnit =
        focusTileId && findEmailTile(b, focusTileId)
          ? b
          : focusTileId && findEmailTile(a, focusTileId)
            ? a
            : a;
      setResizeLabel({
        parentId: parent.id,
        leftPct: a.weight,
        rightPct: b.weight,
        tileId: focusTileId ?? focusUnit.id,
        tilePct: focusUnit.weight,
      });
    };

    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.kind === "height") {
        const deltaLayout =
          (event.clientY - drag.startY) / Math.max(zoom, 0.01);
        const next = Math.max(
          drag.minHeight,
          Math.round(drag.startHeight + deltaLayout)
        );
        updateEmailTile(drag.tileId, { height: next }, { recordHistory: false });
        setHeightLabelPx({ tileId: drag.tileId, height: next });
        return;
      }

      if (drag.kind === "stackHeight") {
        const deltaLayout =
          (event.clientY - drag.startY) / Math.max(zoom, 0.01);
        // No max — min is content floor from drag start.
        const next = Math.max(
          drag.minHeight,
          Math.round(drag.startHeight + deltaLayout)
        );
        // Drive image/spacer height from the stack handle (single purple control).
        if (drag.contentTileId) {
          updateEmailTile(
            drag.contentTileId,
            { height: next },
            { recordHistory: false }
          );
        }
        // Text: at content floor, clear min-height so the card hugs copy
        // (pill still shows the visible content height).
        if (drag.hugContent && next <= drag.minHeight) {
          updateEmailTileSplitMeta(
            drag.stackId,
            { height: undefined },
            { recordHistory: false }
          );
        } else {
          updateEmailTileSplitMeta(
            drag.stackId,
            { height: next },
            { recordHistory: false }
          );
        }
        setHeightLabelPx({
          tileId: drag.contentTileId ?? drag.stackId,
          height: next,
        });
        return;
      }

      if (drag.parentSize <= 0) return;
      const deltaPx = event.clientX - drag.startPos;
      if (Math.abs(deltaPx) < 0.5) return;
      drag.startPos = event.clientX;
      const deltaPct = (deltaPx / drag.parentSize) * 100;
      resizeEmailTileDivider(drag.parentId, drag.leftIndex, deltaPct, {
        recordHistory: false,
        minPct: drag.minPct,
        snap: false,
      });
      updateColumnLabel(drag.parentId, drag.leftIndex, drag.focusTileId);
    };

    const onUp = () => {
      const drag = dragRef.current;
      if (drag?.kind === "column") {
        resizeEmailTileDivider(drag.parentId, drag.leftIndex, 0, {
          recordHistory: false,
          minPct: drag.minPct,
          snap: true,
        });
      }
      dragRef.current = null;
      setResizeLabel(null);
      setHeightLabelPx(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [resizeEmailTileDivider, updateEmailTile, updateEmailTileSplitMeta, zoom]);

  useEffect(() => {
    if (previewMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        selectComponent(null);
        return;
      }
      if (!selectedId) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest?.("[contenteditable='true']") ||
          target.closest?.("[data-tile-rich-text]"))
      ) {
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeEmailTile(selectedId);
        return;
      }

      const currentTree = getActiveEmailTileTree(
        useBuilderStore.getState().document
      );
      const selected = findEmailTile(currentTree, selectedId);

      // ArrowUp/Down: content height for image/spacer only
      if (
        selected?.kind === "content" &&
        canDragContentHeight(selected) &&
        (event.key === "ArrowUp" || event.key === "ArrowDown")
      ) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 4;
        const current = contentHeightPx(selected, 160);
        const next = Math.max(
          40,
          Math.min(
            900,
            current + (event.key === "ArrowDown" ? step : -step)
          )
        );
        updateEmailTile(
          selectedId,
          { height: next },
          { recordHistory: !event.repeat }
        );
        return;
      }

      // ArrowLeft/Right: column width % only
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
        return;
      }

      const parent = findEmailTileParent(currentTree, selectedId);
      if (!parent || parent.direction !== "row" || parent.children.length < 2) {
        return;
      }

      const idx = parent.children.findIndex((c) => c.id === selectedId);
      if (idx < 0) return;

      event.preventDefault();
      const step = event.shiftKey ? 5 : 2;
      const grow = event.key === "ArrowRight";

      let leftIndex: number;
      let deltaPct: number;
      if (idx < parent.children.length - 1) {
        leftIndex = idx;
        deltaPct = grow ? step : -step;
      } else {
        leftIndex = idx - 1;
        deltaPct = grow ? -step : step;
      }

      resizeEmailTileDivider(parent.id, leftIndex, deltaPct, {
        recordHistory: !event.repeat,
        snap: true,
        minPct: minWeightPct(width, true, parent.children.length),
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    previewMode,
    removeEmailTile,
    resizeEmailTileDivider,
    selectComponent,
    selectedId,
    updateEmailTile,
    width,
  ]);

  return (
    <div
      ref={chromeRef}
      className="relative h-full w-full min-h-0 overflow-hidden"
    >
      <div
        ref={workspaceRef}
        data-email-tiles-stage
        className={`builder-stage flex h-full w-full min-h-0 items-center justify-center overflow-hidden ${cursorClass}`}
        style={{ padding: 24 }}
        {...panHandlers}
        onClick={() => {
          if (consumeDidPan() || isPanning || handToolActive || spaceHeld) {
            return;
          }
          if (commentMode) {
            commentPins?.closePanel();
            return;
          }
          if (!previewMode) selectComponent(null);
        }}
      >
        <div
          className="relative flex-shrink-0"
          style={{
            width: width * zoom,
            height: contentHeight * zoom,
            ...contentStyle(),
          }}
        >
          {pageBackgroundCss(document.theme.backgroundColor) ===
          "transparent" ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: "#ffffff",
                backgroundImage:
                  "linear-gradient(45deg, #e4e4e7 25%, transparent 25%), linear-gradient(-45deg, #e4e4e7 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e4e4e7 75%), linear-gradient(-45deg, transparent 75%, #e4e4e7 75%)",
                backgroundSize: "16px 16px",
                backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
              }}
            />
          ) : null}
          <div
            ref={artboardRef}
            data-export-root
            data-export-page={document.activePageId}
            className="builder-artboard relative flex flex-col overflow-visible rounded-sm shadow-2xl shadow-black/40 ring-1 ring-black/10"
            style={{
              width,
              transform: `scale(${zoom})`,
              transformOrigin: "top left",
              pointerEvents: blockElementInteraction ? "none" : undefined,
              background: pageBackgroundCss(document.theme.backgroundColor),
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <TileNodeView
              node={tree}
              rootTree={tree}
              selectedId={selectedId}
              previewMode={previewMode}
              isRoot
              zoom={zoom}
              tileLayoutMode={tileLayoutMode}
              insertMenuOpen={insertMenuOpen}
              insertMenuAnchor={insertMenuAnchor}
              onInsertMenuOpenChange={onInsertMenuOpenChange}
              onInsertMenuAnchor={onInsertMenuAnchor}
              onSelect={selectComponent}
              onSplit={(side) => {
                setInsertHoverAction(null);
                setInsertMenuOpen(false);
                setInsertMenuAnchor(null);
                const id =
                  selectedId ??
                  (tree.kind === "content" ? tree.id : null);
                if (id) splitSelectedEmailTile(side, id);
              }}
              onFullWidthRow={(side) => {
                setInsertHoverAction(null);
                setInsertMenuOpen(false);
                setInsertMenuAnchor(null);
                const id =
                  selectedId ??
                  (tree.kind === "content" ? tree.id : null);
                if (id) insertFullWidthEmailTileRow(side, id);
              }}
              onStack={(side) => {
                setInsertHoverAction(null);
                setInsertMenuOpen(false);
                setInsertMenuAnchor(null);
                const id =
                  selectedId ??
                  (tree.kind === "content" ? tree.id : null);
                if (id) insertEmailTileStack(side, id);
              }}
              onStackSibling={(side) => {
                const id =
                  selectedId ??
                  (tree.kind === "content" ? tree.id : null);
                if (id) insertEmailTileStackSibling(side, id);
              }}
              onOpenInsert={(kind) => {
                setInsertHoverAction(null);
                setInsertMenuOpen(false);
                setInsertMenuAnchor(null);
                openEmailTilesInsert(kind);
              }}
              onDelete={(id) => removeEmailTile(id)}
              onDuplicate={(id) => duplicateEmailTileColumn(id)}
              onSetType={(id, type) => replaceEmailTileContentType(id, type)}
              onTextCommitStart={() => checkpointHistory()}
              onTextChange={(id, next) =>
                updateEmailTile(id, next, { recordHistory: false })
              }
              onColumnResizeStart={onColumnResizeStart}
              onContentHeightStart={onContentHeightStart}
              onStackHeightStart={onStackHeightStart}
              resizeLabel={resizeLabel}
              heightLabelPx={heightLabelPx}
            />
            <CommentPinLayer pageKey={document.activePageId} />
          </div>
        </div>
      </div>

      {insertMenuOpen && insertMenuAnchor && (
        <InsertHoverMenu
          anchor={insertMenuAnchor}
          schematic={insertSchematic}
          insertRole={insertContext.role}
          onHoverAction={setInsertHoverAction}
          onSplit={(side) => {
            setInsertHoverAction(null);
            setInsertMenuOpen(false);
            setInsertMenuAnchor(null);
            const id =
              selectedId ?? (tree.kind === "content" ? tree.id : null);
            if (id) splitSelectedEmailTile(side, id);
          }}
          onStack={(side) => {
            setInsertHoverAction(null);
            setInsertMenuOpen(false);
            setInsertMenuAnchor(null);
            const id =
              selectedId ?? (tree.kind === "content" ? tree.id : null);
            if (id) insertEmailTileStack(side, id);
          }}
          onStackSibling={(side) => {
            setInsertHoverAction(null);
            setInsertMenuOpen(false);
            setInsertMenuAnchor(null);
            const id =
              selectedId ?? (tree.kind === "content" ? tree.id : null);
            if (id) insertEmailTileStackSibling(side, id);
          }}
          onStackRow={(side) => {
            setInsertHoverAction(null);
            setInsertMenuOpen(false);
            setInsertMenuAnchor(null);
            const id =
              selectedId ?? (tree.kind === "content" ? tree.id : null);
            if (id) insertEmailTileStackRow(side, id);
          }}
          onFullWidthRow={(side) => {
            setInsertHoverAction(null);
            setInsertMenuOpen(false);
            setInsertMenuAnchor(null);
            const id =
              selectedId ?? (tree.kind === "content" ? tree.id : null);
            if (id) insertFullWidthEmailTileRow(side, id);
          }}
          onClose={() => {
            setInsertHoverAction(null);
            setInsertMenuOpen(false);
            setInsertMenuAnchor(null);
          }}
        />
      )}

      {!previewMode && <EmailTilesSidebar />}
      {!previewMode && <EmailTilesInspector />}

      <CanvasDock
        onFit={fitToScreen}
        handToolActive={handToolActive}
        onToggleHandTool={toggleHandTool}
        showPageControls={false}
        fullscreenTargetRef={chromeRef}
        tileLayoutMode={previewMode ? "off" : tileLayoutMode}
        onTileLayoutModeChange={setTileLayoutMode}
      />
    </div>
  );
}
