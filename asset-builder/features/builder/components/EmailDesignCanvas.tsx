"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  LayoutGrid,
  Move,
  Plus,
  Trash2,
  Type,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import type {
  EmailBlock,
  EmailCellContent,
  EmailStructureBlock,
  EmailStructureColumn,
} from "../types";
import {
  applyBlockLayout,
  applySectionLayout,
  clampEmailTemplateWidth,
  createCellContent,
  getActiveEmailBlocks,
  insertIntoStructureSelection,
  isStructureEmpty,
  moveStructureSection,
  normalizeColumnWidths,
  normalizeStructureColumns,
  replaceStructureCellType,
  resizeAdjacentColumns,
  STRUCTURE_PRESETS,
  NESTED_STRUCTURE_PRESETS,
  type StructureMoveDirection,
  type StructurePresetId,
} from "../utils/emailBlocks";
import { useZoomPan } from "../hooks/useZoomPan";
import CanvasDock from "./CanvasDock";
import CommentPinLayer from "../comments/CommentPinLayer";
import { useCommentPinsOptional } from "../comments/CommentPinsProvider";
import { useCommentHandExclusive } from "../comments/useCommentHandExclusive";

function layoutBox(block: EmailBlock): CSSProperties {
  return {
    paddingTop: block.paddingTop ?? 0,
    paddingRight: block.paddingRight ?? 0,
    paddingBottom: block.paddingBottom ?? 0,
    paddingLeft: block.paddingLeft ?? 0,
    marginTop: block.marginTop ?? 0,
    marginRight: block.marginRight ?? 0,
    marginBottom: block.marginBottom ?? 0,
    marginLeft: block.marginLeft ?? 0,
    borderRadius: block.borderRadius ?? 0,
    overflow: (block.borderRadius ?? 0) > 0 ? "hidden" : undefined,
  };
}

function ImagePlaceholder({
  label = "Add image",
  height,
}: {
  label?: string;
  height?: number;
}) {
  return (
    <div
      className="flex w-full flex-col items-center justify-center gap-1 border border-dashed border-zinc-300 bg-zinc-100 text-center"
      style={{
        minHeight: height && height > 0 ? height : 120,
        height: height && height > 0 ? height : undefined,
      }}
    >
      <span className="text-[12px] font-medium text-zinc-500">{label}</span>
      <span className="text-[10px] text-zinc-400">
        Upload or paste a CDN link in the inspector
      </span>
    </div>
  );
}

function sizedImageStyle(
  width: number | undefined,
  height: number | undefined,
  fallbackWidth: number,
  radius: number
): CSSProperties {
  const w = Math.max(40, width || fallbackWidth);
  return {
    width: "100%",
    maxWidth: w,
    height: height && height > 0 ? height : "auto",
    objectFit: height && height > 0 ? "cover" : "contain",
    borderRadius: radius > 0 ? radius : undefined,
    display: "block",
  };
}

function BlockPreview({ block }: { block: EmailBlock }) {
  const box = layoutBox(block);
  const gap = block.gap ?? 0;
  const radius = block.borderRadius ?? 0;

  switch (block.type) {
    case "header":
      return (
        <div
          className="text-sm font-bold"
          style={{
            ...box,
            background: block.backgroundColor,
            color: block.textColor,
          }}
        >
          {block.logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={block.logoSrc} alt="" className="h-7 object-contain" />
          ) : (
            block.logoText
          )}
        </div>
      );
    case "hero":
      return (
        <div
          style={{
            marginTop: box.marginTop,
            marginRight: box.marginRight,
            marginBottom: box.marginBottom,
            marginLeft: box.marginLeft,
            background: block.backgroundColor,
            color: block.textColor,
            borderRadius: radius,
            overflow: radius > 0 ? "hidden" : undefined,
          }}
        >
          {block.imageSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={block.imageSrc}
              alt={block.imageAlt}
              style={sizedImageStyle(block.width, block.height, 600, radius)}
            />
          ) : (
            <ImagePlaceholder
              label="Hero image"
              height={block.height}
            />
          )}
          <div
            className="space-y-1"
            style={{
              paddingTop: box.paddingTop,
              paddingRight: box.paddingRight,
              paddingBottom: box.paddingBottom,
              paddingLeft: box.paddingLeft,
            }}
          >
            <div className="text-lg font-bold leading-snug">{block.headline}</div>
            <div className="text-sm opacity-80">{block.support}</div>
          </div>
        </div>
      );
    case "text":
      return (
        <div
          className="whitespace-pre-wrap text-sm leading-relaxed"
          style={{
            ...box,
            background: block.backgroundColor,
            color: block.color,
            textAlign: block.align,
            fontSize: block.fontSize,
          }}
        >
          {block.text}
        </div>
      );
    case "image":
      return (
        <div
          style={{
            ...box,
            background: block.backgroundColor,
          }}
        >
          {block.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={block.src}
              alt={block.alt}
              style={sizedImageStyle(block.width, block.height, 600, radius)}
            />
          ) : (
            <ImagePlaceholder label="Image" height={block.height} />
          )}
        </div>
      );
    case "button":
      return (
        <div
          style={{
            ...box,
            background: block.backgroundColor,
            textAlign: block.align,
          }}
        >
          <span
            className="inline-block px-5 py-2.5 text-sm font-bold"
            style={{
              background: block.buttonColor,
              color: block.textColor,
              borderRadius: radius,
            }}
          >
            {block.label}
          </span>
        </div>
      );
    case "divider":
      return (
        <div style={{ ...box, background: block.backgroundColor }}>
          <div className="h-px w-full" style={{ background: block.color }} />
        </div>
      );
    case "spacer":
      return (
        <div
          style={{
            marginTop: box.marginTop,
            marginRight: box.marginRight,
            marginBottom: box.marginBottom,
            marginLeft: box.marginLeft,
            background: block.backgroundColor,
            height: Math.max(8, block.height),
          }}
        />
      );
    case "footer":
      return (
        <div
          className="text-center text-xs leading-relaxed"
          style={{
            ...box,
            background: block.backgroundColor,
            color: block.textColor,
          }}
        >
          {block.text}
        </div>
      );
    case "columns":
      return (
        <div
          className="grid grid-cols-2"
          style={{
            ...box,
            gap,
            background: block.backgroundColor,
            color: block.textColor,
          }}
        >
          <div>
            <div className="mb-1 text-sm font-bold">{block.leftTitle}</div>
            <div className="text-xs leading-relaxed opacity-80">
              {block.leftBody}
            </div>
          </div>
          <div>
            <div className="mb-1 text-sm font-bold">{block.rightTitle}</div>
            <div className="text-xs leading-relaxed opacity-80">
              {block.rightBody}
            </div>
          </div>
        </div>
      );
    case "productRow": {
      const text = (
        <div style={{ padding: Math.max(12, Number(box.paddingTop) || 16) }}>
          <div className="mb-2 text-base font-bold leading-snug">
            {block.title}
          </div>
          <div className="whitespace-pre-wrap text-xs leading-relaxed opacity-90">
            {block.body}
          </div>
        </div>
      );
      const image = block.imageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={block.imageSrc}
          alt={block.imageAlt}
          className="h-full w-full"
          style={sizedImageStyle(block.width, block.height, 300, radius)}
        />
      ) : (
        <ImagePlaceholder label="Product image" height={block.height || 128} />
      );
      return (
        <div
          className="grid grid-cols-2 items-stretch"
          style={{
            marginTop: box.marginTop,
            marginRight: box.marginRight,
            marginBottom: box.marginBottom,
            marginLeft: box.marginLeft,
            paddingTop: box.paddingTop,
            paddingRight: box.paddingRight,
            paddingBottom: box.paddingBottom,
            paddingLeft: box.paddingLeft,
            gap,
            background: block.backgroundColor,
            color: block.textColor,
            borderRadius: radius,
            overflow: radius > 0 ? "hidden" : undefined,
          }}
        >
          {block.imageSide === "left" ? (
            <>
              {image}
              {text}
            </>
          ) : (
            <>
              {text}
              {image}
            </>
          )}
        </div>
      );
    }
    case "accent":
      return (
        <div
          className="text-center text-sm font-bold leading-snug"
          style={{
            ...box,
            background: block.backgroundColor,
            color: block.textColor,
          }}
        >
          {block.text}
        </div>
      );
    case "featureRow2":
      return (
        <FeatureRowPreview
          columns={2}
          cells={block.cells}
          textColor={block.textColor}
          gapColor={block.gapColor}
          gap={gap}
          padding={box}
          borderRadius={radius}
        />
      );
    case "featureRow3":
      return (
        <FeatureRowPreview
          columns={3}
          cells={block.cells}
          textColor={block.textColor}
          gapColor={block.gapColor}
          gap={gap}
          padding={box}
          borderRadius={radius}
        />
      );
    case "featureRow4":
      return (
        <FeatureRowPreview
          columns={4}
          cells={block.cells}
          textColor={block.textColor}
          gapColor={block.gapColor}
          gap={gap}
          padding={box}
          borderRadius={radius}
        />
      );
    case "structure":
      return (
        <StructurePreview
          block={block}
          interactive={false}
          allowResize={false}
          selectedColumnId={null}
          selectedContentId={null}
          selectedNestedColumnId={null}
          onColumnsChange={() => undefined}
          onSelectContent={() => undefined}
          onSelectColumn={() => undefined}
          onSelectNestedColumn={() => undefined}
          onSelectStructure={() => undefined}
        />
      );
  }
}

function CellContentPreview({ content }: { content: EmailCellContent }) {
  switch (content.type) {
    case "text":
      return (
        <div
          className="text-[12px] leading-relaxed"
          style={{
            color: content.color,
            fontSize: content.fontSize,
            textAlign: content.align,
          }}
        >
          {content.text}
        </div>
      );
    case "image":
      return content.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={content.src}
          alt={content.alt}
          className="max-w-full object-cover"
          style={{
            width: content.width || "100%",
            height: content.height && content.height > 0 ? content.height : "auto",
          }}
        />
      ) : (
        <div className="rounded border border-dashed border-zinc-300 bg-zinc-50 px-2 py-4 text-center text-[10px] text-zinc-400">
          Add an image
        </div>
      );
    case "button":
      return (
        <div style={{ textAlign: content.align }}>
          <span
            className="inline-block rounded px-3 py-1.5 text-[11px] font-semibold"
            style={{
              background: content.buttonColor,
              color: content.textColor,
            }}
          >
            {content.label}
          </span>
        </div>
      );
    case "spacer":
      return (
        <div
          className="w-full bg-zinc-100/80"
          style={{ height: Math.max(4, content.height) }}
        />
      );
    case "structure":
      return (
        <NestedStructurePreview
          content={content}
          interactive={false}
          selectedNestedColumnId={null}
          selectedContentId={null}
          onSelectNestedColumn={() => undefined}
        />
      );
  }
}

function EmptySectionPlaceholder({
  interactive,
  showSectionLayout,
  onSelect,
  onOpenContent,
  onOpenSectionLayout,
}: {
  interactive: boolean;
  showSectionLayout: boolean;
  onSelect: () => void;
  onOpenContent: () => void;
  onOpenSectionLayout?: () => void;
}) {
  return (
    <div
      data-email-structure-empty=""
      role="presentation"
      onClick={(event) => {
        if (!interactive) return;
        event.stopPropagation();
        onSelect();
      }}
      className={`flex min-h-[7.5rem] w-full flex-col items-center justify-center gap-3 rounded-md border border-dashed px-3 py-8 text-center transition ${
        interactive
          ? "border-zinc-300 bg-transparent hover:border-zinc-400"
          : "cursor-default border-zinc-300 bg-transparent opacity-80"
      }`}
    >
      <div>
        <p className="text-[13px] font-medium text-zinc-800">
          {showSectionLayout ? "Empty section" : "Empty nested section"}
        </p>
        <p className="mt-1 text-[11px] leading-snug text-zinc-500">
          {showSectionLayout
            ? "Set this section’s content, or nest to split it"
            : "Set this nested section’s content"}
        </p>
      </div>
      {interactive ? (
        <div
          className="flex flex-wrap items-center justify-center gap-2"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            data-email-section-action="content"
            title="Set content"
            onClick={(event) => {
              event.stopPropagation();
              onOpenContent();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-[12px] font-medium text-zinc-800 shadow-sm hover:bg-zinc-50"
          >
            <Type size={13} className="text-zinc-500" />
            Content
          </button>
          {showSectionLayout && onOpenSectionLayout ? (
            <button
              type="button"
              data-email-section-action="layout"
              title="Add nested sections"
              onClick={(event) => {
                event.stopPropagation();
                onOpenSectionLayout();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-[12px] font-medium text-zinc-800 shadow-sm hover:bg-zinc-50"
            >
              <LayoutGrid size={13} className="text-zinc-500" />
              Nested
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NestedStructurePreview({
  content,
  interactive,
  selectedNestedColumnId,
  selectedContentId,
  hoveredNestedColumnId,
  onSelectNestedColumn,
  onSelectNestedContent,
  onSelectParentSection,
  onOpenNestedContent,
  onHoverNestedColumn,
}: {
  content: Extract<EmailCellContent, { type: "structure" }>;
  interactive: boolean;
  selectedNestedColumnId: string | null;
  selectedContentId?: string | null;
  hoveredNestedColumnId?: string | null;
  onSelectNestedColumn: (nestedColumnId: string) => void;
  onSelectNestedContent?: (
    nestedColumnId: string,
    contentId: string
  ) => void;
  onSelectParentSection?: () => void;
  onOpenNestedContent?: (nestedColumnId: string) => void;
  onHoverNestedColumn?: (nestedColumnId: string | null) => void;
}) {
  const stacked = content.direction === "stack";
  const gap = 8;
  return (
    <div
      className={`flex w-full overflow-visible ${
        stacked ? "flex-col" : "items-start"
      }`}
      style={{ background: content.backgroundColor, gap }}
      onClick={(event) => {
        event.stopPropagation();
        if (!interactive) return;
        onSelectParentSection?.();
      }}
    >
      {content.columns.length === 0 ? (
        <div className="w-full px-2 py-4 text-center text-[10px] text-zinc-400">
          Nested layout
        </div>
      ) : (
        content.columns.map((col) => {
          const contentInThisColumn = Boolean(
            selectedContentId &&
              col.contents.some((item) => item.id === selectedContentId)
          );
          const selected =
            selectedNestedColumnId === col.id && !contentInThisColumn;
          const hovered =
            hoveredNestedColumnId === col.id &&
            !selected &&
            !contentInThisColumn;
          const empty = col.contents.length === 0;
          const showWash = selected || hovered;
          return (
            <div
              key={col.id}
              data-email-nested-column-id={col.id}
              role="button"
              tabIndex={interactive ? 0 : -1}
              onMouseEnter={() => {
                if (!interactive) return;
                onHoverNestedColumn?.(col.id);
              }}
              onMouseLeave={() => {
                if (!interactive) return;
                onHoverNestedColumn?.(null);
              }}
              onClick={(event) => {
                if (!interactive) return;
                event.stopPropagation();
                if (selectedNestedColumnId === col.id) {
                  if (contentInThisColumn) {
                    onSelectNestedColumn(col.id);
                    return;
                  }
                  onSelectParentSection?.();
                  return;
                }
                onSelectNestedColumn(col.id);
              }}
              onKeyDown={(event) => {
                if (!interactive) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  onSelectNestedColumn(col.id);
                }
              }}
              className={`relative flex min-w-0 cursor-pointer flex-col text-left outline-none transition-[transform,box-shadow,colors] duration-200 ease-out origin-center ${
                selected ? "ring-2 ring-inset ring-violet-600" : ""
              } ${
                interactive && !selected && hovered
                  ? "ring-1 ring-inset ring-violet-400"
                  : ""
              } ${
                showWash
                  ? "z-[3] scale-[1.012] shadow-[0_8px_24px_rgba(15,23,42,0.14)]"
                  : "z-0 scale-100 shadow-none"
              } ${stacked ? "w-full" : ""}`}
              style={{
                // Width share for row layouts; height always hugs content.
                flex: stacked ? undefined : `${col.widthPct} 1 0%`,
                alignSelf: "flex-start",
                background: col.backgroundColor,
              }}
            >
              {interactive ? (
                <span
                  aria-hidden
                  data-export-ignore="true"
                  className={`pointer-events-none absolute inset-0 z-[1] transition-colors ${
                    showWash ? "bg-violet-100" : "bg-transparent"
                  }`}
                />
              ) : null}
              {empty ? (
                <div className="relative z-[2] flex w-full flex-col p-1">
                  <EmptySectionPlaceholder
                    interactive={interactive}
                    showSectionLayout={false}
                    onSelect={() => onSelectNestedColumn(col.id)}
                    onOpenContent={() => {
                      onSelectNestedColumn(col.id);
                      onOpenNestedContent?.(col.id);
                    }}
                  />
                </div>
              ) : (
                <span className="relative z-[2] block w-full space-y-2 p-2">
                  {col.contents.map((item) => {
                    const contentSelected =
                      selectedNestedColumnId === col.id &&
                      selectedContentId === item.id;
                    return (
                      <span
                        key={item.id}
                        data-email-content-id={item.id}
                        role="button"
                        tabIndex={interactive ? 0 : -1}
                        onClick={(event) => {
                          if (!interactive) return;
                          event.stopPropagation();
                          if (
                            contentSelected &&
                            onSelectNestedColumn
                          ) {
                            onSelectNestedColumn(col.id);
                            return;
                          }
                          onSelectNestedContent?.(col.id, item.id);
                        }}
                        onKeyDown={(event) => {
                          if (!interactive) return;
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            event.stopPropagation();
                            onSelectNestedContent?.(col.id, item.id);
                          }
                        }}
                        className={`block rounded-md text-left outline-none transition-colors ${
                          contentSelected
                            ? "bg-emerald-50 ring-2 ring-emerald-600 ring-offset-1"
                            : interactive
                              ? "hover:bg-emerald-50/90 hover:ring-1 hover:ring-emerald-400"
                              : ""
                        }`}
                      >
                        <CellContentPreview content={item} />
                      </span>
                    );
                  })}
                </span>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function StructurePreview({
  block,
  interactive,
  allowResize,
  selectedColumnId,
  selectedContentId,
  selectedNestedColumnId,
  hoveredColumnId = null,
  hoveredNestedColumnId = null,
  onColumnsChange,
  onSelectContent,
  onSelectColumn,
  onSelectNestedColumn,
  onSelectNestedContent,
  onSelectStructure,
  onOpenAddMenu,
  onOpenSectionContent,
  onOpenSectionLayout,
  onOpenNestedContent,
  onHoverColumn,
  onHoverNestedColumn,
}: {
  block: EmailStructureBlock;
  interactive: boolean;
  allowResize: boolean;
  selectedColumnId: string | null;
  selectedContentId: string | null;
  selectedNestedColumnId: string | null;
  hoveredColumnId?: string | null;
  hoveredNestedColumnId?: string | null;
  onColumnsChange: (columns: EmailStructureColumn[]) => void;
  onSelectContent: (columnId: string, contentId: string) => void;
  onSelectColumn: (columnId: string) => void;
  onSelectNestedColumn: (
    columnId: string,
    structureContentId: string,
    nestedColumnId: string
  ) => void;
  onSelectNestedContent?: (
    columnId: string,
    structureContentId: string,
    nestedColumnId: string,
    contentId: string
  ) => void;
  onSelectStructure: () => void;
  onOpenAddMenu?: () => void;
  onOpenSectionContent?: (columnId: string) => void;
  onOpenSectionLayout?: (columnId: string) => void;
  onOpenNestedContent?: (
    columnId: string,
    structureContentId: string,
    nestedColumnId: string
  ) => void;
  onHoverColumn?: (columnId: string | null) => void;
  onHoverNestedColumn?: (nestedColumnId: string | null) => void;
}) {
  const box = layoutBox(block);
  const gap = block.gap ?? 8;
  const stacked = block.direction === "stack";
  const canResize = allowResize && !stacked;
  const rowRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    leftIndex: number;
    startX: number;
    startColumns: EmailStructureColumn[];
  } | null>(null);
  const emptyShell = isStructureEmpty(block);

  const onDividerPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    leftIndex: number
  ) => {
    if (!canResize) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      leftIndex,
      startX: event.clientX,
      startColumns: block.columns.map((col) => ({ ...col })),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onDividerPointerMove = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    const drag = dragRef.current;
    const row = rowRef.current;
    if (!drag || !row) return;
    const width = row.getBoundingClientRect().width || 1;
    const deltaPct = ((event.clientX - drag.startX) / width) * 100;
    onColumnsChange(
      resizeAdjacentColumns(drag.startColumns, drag.leftIndex, deltaPct)
    );
  };

  const onDividerPointerUp = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
  };

  const openShellLayoutMenu = (event: { stopPropagation: () => void }) => {
    if (!interactive) return;
    event.stopPropagation();
    onSelectStructure();
    onOpenAddMenu?.();
  };

  if (emptyShell) {
    return (
      <div
        style={{
          ...box,
          background: block.backgroundColor,
        }}
        onClick={openShellLayoutMenu}
      >
        <button
          type="button"
          data-email-structure-empty=""
          disabled={!interactive}
          onClick={openShellLayoutMenu}
          className="flex w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-zinc-300 bg-zinc-50/80 px-6 py-10 text-center transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-default disabled:opacity-80"
        >
          <span className="text-[13px] font-medium text-zinc-800">
            Choose a layout
          </span>
          <span className="text-[11px] leading-snug text-zinc-500">
            Click to add sections to this block
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        ...box,
        background: block.backgroundColor,
      }}
      onClick={(event) => {
        if (!interactive) return;
        event.stopPropagation();
        onSelectStructure();
      }}
    >
      <div
        ref={rowRef}
        className={`relative flex w-full overflow-visible ${
          stacked ? "flex-col" : "items-start"
        }`}
        style={{ gap: canResize ? 0 : gap }}
      >
        {block.columns.map((col, index) => {
          const columnSelected =
            selectedColumnId === col.id &&
            !selectedContentId &&
            !selectedNestedColumnId;
          const columnHovered =
            hoveredColumnId === col.id && !hoveredNestedColumnId;
          const showSectionWash = columnSelected || columnHovered;
          return (
            <Fragment key={col.id}>
              <div
                data-email-column-id={col.id}
                role="presentation"
                onMouseEnter={() => {
                  if (!interactive) return;
                  onHoverColumn?.(col.id);
                }}
                onMouseLeave={() => {
                  if (!interactive) return;
                  onHoverColumn?.(null);
                }}
                onClick={(event) => {
                  if (!interactive) return;
                  event.stopPropagation();
                  onSelectColumn(col.id);
                }}
                className={`relative flex min-w-0 cursor-pointer flex-col transition-[transform,box-shadow,colors] duration-200 ease-out origin-center ${
                  columnSelected ? "ring-2 ring-inset ring-violet-600" : ""
                } ${
                  interactive && !columnSelected && columnHovered
                    ? "ring-1 ring-inset ring-violet-400"
                    : ""
                } ${
                  showSectionWash
                    ? "z-[3] scale-[1.012] shadow-[0_8px_24px_rgba(15,23,42,0.14)]"
                    : "z-0 scale-100 shadow-none"
                }`}
                style={{
                  flex: stacked ? undefined : `${col.widthPct} 1 0%`,
                  width: stacked ? "100%" : undefined,
                  alignSelf: stacked ? undefined : "flex-start",
                  background: col.backgroundColor,
                }}
              >
                {interactive ? (
                  <span
                    aria-hidden
                    data-export-ignore="true"
                    className={`pointer-events-none absolute inset-0 z-[1] transition-colors ${
                      showSectionWash ? "bg-violet-100" : "bg-transparent"
                    }`}
                  />
                ) : null}
                <div className="relative z-[2] flex w-full flex-col gap-2 p-2">
                  {col.contents.length === 0 ? (
                    <EmptySectionPlaceholder
                      interactive={interactive}
                      showSectionLayout={interactive}
                      onSelect={() => onSelectColumn(col.id)}
                      onOpenContent={() => {
                        onSelectColumn(col.id);
                        onOpenSectionContent?.(col.id);
                      }}
                      onOpenSectionLayout={() => {
                        onSelectColumn(col.id);
                        onOpenSectionLayout?.(col.id);
                      }}
                    />
                  ) : (
                    col.contents.map((item) => {
                      const contentSelected =
                        selectedContentId === item.id &&
                        !selectedNestedColumnId;
                      return (
                        <div
                          key={item.id}
                          data-email-content-id={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={(event) => {
                            if (!interactive) return;
                            event.stopPropagation();
                            // Second click on an already-selected cell focuses the parent section.
                            if (
                              selectedContentId === item.id &&
                              !selectedNestedColumnId
                            ) {
                              onSelectColumn(col.id);
                              return;
                            }
                            onSelectContent(col.id, item.id);
                          }}
                          onKeyDown={(event) => {
                            if (!interactive) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              event.stopPropagation();
                              onSelectContent(col.id, item.id);
                            }
                          }}
                          className={`rounded-md text-left outline-none transition-colors ${
                            contentSelected
                              ? "bg-emerald-50 ring-2 ring-emerald-600 ring-offset-1"
                              : interactive && item.type !== "structure"
                                ? "hover:bg-emerald-50/90 hover:ring-1 hover:ring-emerald-400"
                                : ""
                          }`}
                        >
                          {item.type === "structure" ? (
                            <NestedStructurePreview
                              content={item}
                              interactive={interactive}
                              selectedNestedColumnId={
                                selectedContentId === item.id ||
                                (selectedNestedColumnId != null &&
                                  item.columns.some(
                                    (nc) => nc.id === selectedNestedColumnId
                                  ))
                                  ? selectedNestedColumnId
                                  : null
                              }
                              selectedContentId={
                                selectedNestedColumnId &&
                                item.columns.some(
                                  (nc) => nc.id === selectedNestedColumnId
                                )
                                  ? selectedContentId
                                  : null
                              }
                              hoveredNestedColumnId={
                                selectedContentId === item.id ||
                                hoveredColumnId === col.id
                                  ? hoveredNestedColumnId
                                  : null
                              }
                              onSelectNestedColumn={(nestedColumnId) =>
                                onSelectNestedColumn(
                                  col.id,
                                  item.id,
                                  nestedColumnId
                                )
                              }
                              onSelectNestedContent={(
                                nestedColumnId,
                                contentId
                              ) =>
                                onSelectNestedContent?.(
                                  col.id,
                                  item.id,
                                  nestedColumnId,
                                  contentId
                                )
                              }
                              onSelectParentSection={() =>
                                onSelectColumn(col.id)
                              }
                              onOpenNestedContent={(nestedColumnId) =>
                                onOpenNestedContent?.(
                                  col.id,
                                  item.id,
                                  nestedColumnId
                                )
                              }
                              onHoverNestedColumn={onHoverNestedColumn}
                            />
                          ) : (
                            <CellContentPreview content={item} />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {canResize ? (
                  <span className="pointer-events-none absolute bottom-1 right-1 z-[3] rounded bg-zinc-900/70 px-1 py-0.5 text-[9px] font-medium tabular-nums text-white">
                    {Math.round(col.widthPct)}%
                  </span>
                ) : null}
              </div>
              {index < block.columns.length - 1 ? (
                canResize ? (
                  <button
                    type="button"
                    title="Drag to resize columns"
                    aria-label="Resize columns"
                    onPointerDown={(event) => {
                      useBuilderStore.getState().checkpointHistory();
                      onDividerPointerDown(event, index);
                    }}
                    onPointerMove={onDividerPointerMove}
                    onPointerUp={onDividerPointerUp}
                    onPointerCancel={onDividerPointerUp}
                    onClick={(event) => event.stopPropagation()}
                    className="relative z-20 shrink-0 cursor-col-resize self-stretch"
                    style={{ width: Math.max(8, gap) }}
                  >
                    <span className="absolute inset-y-2 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-violet-500" />
                  </button>
                ) : (
                  <div
                    className={stacked ? "w-full shrink-0" : "shrink-0 self-stretch"}
                    style={stacked ? { height: gap } : { width: gap }}
                    aria-hidden
                  />
                )
              ) : null}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function FeatureRowPreview({
  columns,
  cells,
  textColor,
  gapColor,
  gap,
  padding,
  borderRadius,
}: {
  columns: 2 | 3 | 4;
  cells: { title: string; body: string; backgroundColor: string }[];
  textColor: string;
  gapColor: string;
  gap: number;
  padding: CSSProperties;
  borderRadius: number;
}) {
  const list = [...cells];
  while (list.length < columns) {
    list.push({
      title: `Feature ${list.length + 1}`,
      body: "",
      backgroundColor: "#334155",
    });
  }

  return (
    <div
      className="grid"
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap,
        background: gapColor,
        paddingTop: padding.paddingTop,
        paddingRight: padding.paddingRight,
        paddingBottom: padding.paddingBottom,
        paddingLeft: padding.paddingLeft,
        marginTop: padding.marginTop,
        marginRight: padding.marginRight,
        marginBottom: padding.marginBottom,
        marginLeft: padding.marginLeft,
      }}
    >
      {list.slice(0, columns).map((cell, index) => (
        <div
          key={index}
          className="min-h-[88px] px-3 py-3"
          style={{
            background: cell.backgroundColor,
            color: textColor,
            borderRadius: borderRadius > 0 ? borderRadius : undefined,
            overflow: borderRadius > 0 ? "hidden" : undefined,
          }}
        >
          <div className="mb-1 text-[12px] font-bold leading-snug">
            {cell.title}
          </div>
          <div className="whitespace-pre-wrap text-[10px] leading-relaxed opacity-90">
            {cell.body}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Fixed outside the scaled artboard so overflow:hidden cannot clip it. */
function EmailBlockQuickMenu({
  blockId,
  index,
  total,
  layoutVersion,
  addPickerOpen,
  layoutPickerOpen,
  onAddPickerOpenChange,
  onLayoutPickerOpenChange,
  onMoveUp,
  onMoveDown,
  onInsertStructureBelow,
  onApplyBlockLayout,
  onDuplicate,
  onDelete,
}: {
  blockId: string;
  index: number;
  total: number;
  layoutVersion: string;
  addPickerOpen: boolean;
  layoutPickerOpen: boolean;
  onAddPickerOpenChange: (open: boolean) => void;
  onLayoutPickerOpenChange: (open: boolean) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onInsertStructureBelow: (presetId: StructurePresetId) => void;
  onApplyBlockLayout: (presetId: StructurePresetId) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    place: "above" | "below";
  } | null>(null);

  useLayoutEffect(() => {
    const update = () => {
      const el = window.document.querySelector(
        `[data-email-block-id="${blockId}"]`
      ) as HTMLElement | null;
      if (!el) {
        setPos(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      const menuHeight = 40;
      const gap = 8;
      const place: "above" | "below" =
        rect.top >= menuHeight + gap + 8 ? "above" : "below";
      setPos({
        left: Math.min(rect.right - 4, window.innerWidth - 12),
        top: place === "above" ? rect.top - gap : rect.bottom + gap,
        place,
      });
    };

    update();
    window.addEventListener("resize", update);
    const workspace = window.document.querySelector("[data-email-stage]");
    workspace?.addEventListener("pointermove", update, { passive: true });
    return () => {
      window.removeEventListener("resize", update);
      workspace?.removeEventListener("pointermove", update);
    };
  }, [blockId, layoutVersion]);

  const anyPickerOpen = addPickerOpen || layoutPickerOpen;

  useEffect(() => {
    if (!anyPickerOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-email-structure-empty]")
      ) {
        return;
      }
      onAddPickerOpenChange(false);
      onLayoutPickerOpenChange(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onAddPickerOpenChange(false);
        onLayoutPickerOpenChange(false);
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    anyPickerOpen,
    onAddPickerOpenChange,
    onLayoutPickerOpenChange,
  ]);

  if (!pos) return null;

  const pickerOpensDown = pos.place === "above";

  const presetMenu = (
    title: string,
    onPick: (presetId: StructurePresetId) => void
  ) => (
    <div
      className={`absolute right-0 z-[70] w-56 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl ${
        pickerOpensDown ? "top-full mt-1.5" : "bottom-full mb-1.5"
      }`}
    >
      <div className="border-b border-zinc-100 px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          {title}
        </p>
      </div>
      <div className="max-h-64 overflow-y-auto py-1">
        {STRUCTURE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              onPick(preset.id);
              onAddPickerOpenChange(false);
              onLayoutPickerOpenChange(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-zinc-50"
          >
            <LayoutGrid size={14} className="shrink-0 text-zinc-400" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-zinc-900">
                {preset.name}
              </span>
              <span className="block text-[10px] text-zinc-400">
                {preset.description}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div
      ref={menuRef}
      className="pointer-events-auto fixed z-[60]"
      style={{
        left: pos.left,
        top: pos.top,
        transform:
          pos.place === "above"
            ? "translate(-100%, -100%)"
            : "translate(-100%, 0)",
      }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="relative flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 shadow-lg">
        <button
          type="button"
          title="Move block up"
          disabled={index === 0}
          onClick={onMoveUp}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
        >
          <ArrowUp size={14} />
        </button>
        <button
          type="button"
          title="Move block down"
          disabled={index === total - 1}
          onClick={onMoveDown}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
        >
          <ArrowDown size={14} />
        </button>
        <button
          type="button"
          title="Add block below"
          aria-expanded={addPickerOpen}
          onClick={() => {
            onLayoutPickerOpenChange(false);
            onAddPickerOpenChange(!addPickerOpen);
          }}
          className={`flex h-7 w-7 items-center justify-center rounded-md hover:bg-zinc-100 ${
            addPickerOpen
              ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
              : "text-zinc-600"
          }`}
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          title="Block layout"
          aria-expanded={layoutPickerOpen}
          onClick={() => {
            onAddPickerOpenChange(false);
            onLayoutPickerOpenChange(!layoutPickerOpen);
          }}
          className={`flex h-7 w-7 items-center justify-center rounded-md hover:bg-zinc-100 ${
            layoutPickerOpen
              ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
              : "text-zinc-600"
          }`}
        >
          <LayoutGrid size={14} />
        </button>
        <button
          type="button"
          title="Duplicate block"
          onClick={onDuplicate}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100"
        >
          <Copy size={14} />
        </button>
        <button
          type="button"
          title="Delete block"
          onClick={onDelete}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={14} />
        </button>

        {addPickerOpen
          ? presetMenu("Add block below", onInsertStructureBelow)
          : null}
        {layoutPickerOpen
          ? presetMenu("Block layout", onApplyBlockLayout)
          : null}
      </div>
    </div>
  );
}

const CONTENT_CELL_OPTIONS = [
  {
    type: "text" as const,
    name: "Text",
    description: "Paragraph or headline",
  },
  {
    type: "image" as const,
    name: "Image",
    description: "Photo or logo",
  },
  {
    type: "button" as const,
    name: "Button",
    description: "Call to action",
  },
  {
    type: "spacer" as const,
    name: "Spacer",
    description: "Vertical space",
  },
] as const;

function useFloatingMenuPosition(
  anchorSelector: string,
  layoutVersion: string
) {
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    place: "above" | "below";
  } | null>(null);

  useLayoutEffect(() => {
    const update = () => {
      const el = window.document.querySelector(
        anchorSelector
      ) as HTMLElement | null;
      if (!el) {
        setPos(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      const menuHeight = 40;
      const gap = 8;
      const place: "above" | "below" =
        rect.top >= menuHeight + gap + 8 ? "above" : "below";
      setPos({
        left: Math.min(rect.right - 4, window.innerWidth - 12),
        top: place === "above" ? rect.top - gap : rect.bottom + gap,
        place,
      });
    };

    update();
    window.addEventListener("resize", update);
    const workspace = window.document.querySelector("[data-email-stage]");
    workspace?.addEventListener("pointermove", update, { passive: true });
    return () => {
      window.removeEventListener("resize", update);
      workspace?.removeEventListener("pointermove", update);
    };
  }, [anchorSelector, layoutVersion]);

  return pos;
}

function MoveModeTip() {
  return (
    <div className="absolute bottom-full right-0 z-[70] mb-1.5 w-44 rounded-lg border border-app-accent/30 bg-white px-3 py-2 shadow-xl">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-app-accent">
        Move mode
      </p>
      <p className="mt-1 text-[11px] leading-snug text-zinc-500">
        Use ↑ ↓ ← → to reposition. Press Esc when done.
      </p>
    </div>
  );
}

function ContentCellPicker({
  opensDown,
  title = "Set content",
  onPick,
}: {
  opensDown: boolean;
  title?: string;
  onPick: (type: Exclude<EmailCellContent["type"], "structure">) => void;
}) {
  return (
    <div
      className={`absolute right-0 z-[70] w-52 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl ${
        opensDown ? "top-full mt-1.5" : "bottom-full mb-1.5"
      }`}
    >
      <div className="border-b border-zinc-100 px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          {title}
        </p>
      </div>
      <div className="max-h-64 overflow-y-auto py-1">
        {CONTENT_CELL_OPTIONS.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => onPick(item.type)}
            className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-zinc-50"
          >
            <span className="text-[12px] font-medium text-zinc-900">
              {item.name}
            </span>
            <span className="mt-0.5 text-[10px] leading-snug text-zinc-400">
              {item.description}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Section bar: Move · Delete · Nested (Content picker from empty-section buttons) */
function EmailSectionQuickMenu({
  anchorSelector,
  layoutVersion,
  canApplySectionLayout,
  layoutPickerOpen,
  contentPickerOpen,
  onLayoutPickerOpenChange,
  onContentPickerOpenChange,
  onMoveSection,
  onApplySectionLayout,
  onInsertCell,
  onDelete,
}: {
  anchorSelector: string;
  layoutVersion: string;
  canApplySectionLayout: boolean;
  layoutPickerOpen: boolean;
  contentPickerOpen: boolean;
  onLayoutPickerOpenChange: (open: boolean) => void;
  onContentPickerOpenChange: (open: boolean) => void;
  onMoveSection: (direction: StructureMoveDirection) => void;
  onApplySectionLayout: (presetId: StructurePresetId) => void;
  onInsertCell: (
    type: Exclude<EmailCellContent["type"], "structure">
  ) => void;
  onDelete: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [moveMode, setMoveMode] = useState(false);
  const pos = useFloatingMenuPosition(anchorSelector, layoutVersion);
  const anyPickerOpen = layoutPickerOpen || contentPickerOpen;

  useEffect(() => {
    setMoveMode(false);
  }, [anchorSelector]);

  useEffect(() => {
    if (!anyPickerOpen && !moveMode) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-email-section-action]")
      ) {
        return;
      }
      onLayoutPickerOpenChange(false);
      onContentPickerOpenChange(false);
      setMoveMode(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onLayoutPickerOpenChange(false);
        onContentPickerOpenChange(false);
        setMoveMode(false);
        return;
      }

      if (!moveMode) return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.tagName === "INPUT" ||
          event.target.tagName === "TEXTAREA" ||
          event.target.isContentEditable)
      ) {
        return;
      }

      const map: Record<string, StructureMoveDirection> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
      };
      const direction = map[event.key];
      if (!direction) return;
      event.preventDefault();
      event.stopPropagation();
      onMoveSection(direction);
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    anyPickerOpen,
    moveMode,
    onLayoutPickerOpenChange,
    onContentPickerOpenChange,
    onMoveSection,
  ]);

  if (!pos) return null;

  const pickerOpensDown = pos.place === "above";

  return (
    <div
      ref={menuRef}
      className="pointer-events-auto fixed z-[60]"
      style={{
        left: pos.left,
        top: pos.top,
        transform:
          pos.place === "above"
            ? "translate(-100%, -100%)"
            : "translate(-100%, 0)",
      }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="relative flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 shadow-lg">
        <button
          type="button"
          title={
            moveMode
              ? "Move mode on — use arrow keys (Esc to exit)"
              : "Move section with arrow keys"
          }
          aria-pressed={moveMode}
          onClick={() => {
            onLayoutPickerOpenChange(false);
            onContentPickerOpenChange(false);
            setMoveMode((open) => !open);
          }}
          className={`flex h-7 w-7 items-center justify-center rounded-md hover:bg-zinc-100 ${
            moveMode
              ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
              : "text-zinc-600"
          }`}
        >
          <Move size={14} />
        </button>
        <button
          type="button"
          title="Delete section"
          onClick={onDelete}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={14} />
        </button>
        {canApplySectionLayout ? (
          <button
            type="button"
            title="Nested sections"
            aria-expanded={layoutPickerOpen}
            onClick={() => {
              setMoveMode(false);
              onContentPickerOpenChange(false);
              onLayoutPickerOpenChange(!layoutPickerOpen);
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-md hover:bg-zinc-100 ${
              layoutPickerOpen
                ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
                : "text-zinc-600"
            }`}
          >
            <LayoutGrid size={14} />
          </button>
        ) : null}

        {moveMode ? <MoveModeTip /> : null}

        {layoutPickerOpen && canApplySectionLayout ? (
          <div
            className={`absolute right-0 z-[70] w-56 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl ${
              pickerOpensDown ? "top-full mt-1.5" : "bottom-full mb-1.5"
            }`}
          >
            <div className="border-b border-zinc-100 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                Nested sections
              </p>
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
              {NESTED_STRUCTURE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onApplySectionLayout(preset.id);
                    onLayoutPickerOpenChange(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-zinc-50"
                >
                  <LayoutGrid size={14} className="shrink-0 text-zinc-400" />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium text-zinc-900">
                      {preset.name}
                    </span>
                    <span className="block text-[10px] text-zinc-400">
                      {preset.description}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {contentPickerOpen ? (
          <ContentCellPicker
            opensDown={pickerOpensDown}
            onPick={(type) => {
              onInsertCell(type);
              onContentPickerOpenChange(false);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** Content-cell bar: Delete · Change type (one cell per section — no move) */
function EmailContentCellQuickMenu({
  anchorSelector,
  layoutVersion,
  typePickerOpen,
  onTypePickerOpenChange,
  onChangeType,
  onDelete,
}: {
  anchorSelector: string;
  layoutVersion: string;
  typePickerOpen: boolean;
  onTypePickerOpenChange: (open: boolean) => void;
  onChangeType: (
    type: Exclude<EmailCellContent["type"], "structure">
  ) => void;
  onDelete: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const pos = useFloatingMenuPosition(anchorSelector, layoutVersion);

  useEffect(() => {
    if (!typePickerOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      onTypePickerOpenChange(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onTypePickerOpenChange(false);
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [typePickerOpen, onTypePickerOpenChange]);

  if (!pos) return null;

  const pickerOpensDown = pos.place === "above";

  return (
    <div
      ref={menuRef}
      className="pointer-events-auto fixed z-[60]"
      style={{
        left: pos.left,
        top: pos.top,
        transform:
          pos.place === "above"
            ? "translate(-100%, -100%)"
            : "translate(-100%, 0)",
      }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="relative flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 shadow-lg">
        <button
          type="button"
          title="Delete content"
          onClick={onDelete}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={14} />
        </button>
        <button
          type="button"
          title="Change content type"
          aria-expanded={typePickerOpen}
          onClick={() => onTypePickerOpenChange(!typePickerOpen)}
          className={`flex h-7 w-7 items-center justify-center rounded-md hover:bg-zinc-100 ${
            typePickerOpen
              ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
              : "text-zinc-600"
          }`}
        >
          <Type size={14} />
        </button>

        {typePickerOpen ? (
          <ContentCellPicker
            opensDown={pickerOpensDown}
            title="Change type"
            onPick={(type) => {
              onChangeType(type);
              onTypePickerOpenChange(false);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

export default function EmailDesignCanvas() {
  const document = useBuilderStore((state) => state.document);
  const previewMode = useBuilderStore((state) => state.previewMode);
  const commentMode = useBuilderStore((state) => state.commentMode);
  const commentPins = useCommentPinsOptional();
  const zoom = useBuilderStore((state) => state.zoom);
  const applyFitZoom = useBuilderStore((state) => state.applyFitZoom);
  const designFitNonce = useBuilderStore((state) => state.designFitNonce);
  const selectedId = useBuilderStore((state) => state.selectedComponentId);
  const selectedEmailContentId = useBuilderStore(
    (state) => state.selectedEmailContentId
  );
  const selectedEmailColumnId = useBuilderStore(
    (state) => state.selectedEmailColumnId
  );
  const selectedEmailNestedColumnId = useBuilderStore(
    (state) => state.selectedEmailNestedColumnId
  );
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const selectEmailContent = useBuilderStore(
    (state) => state.selectEmailContent
  );
  const selectEmailColumn = useBuilderStore(
    (state) => state.selectEmailColumn
  );
  const selectEmailNestedColumn = useBuilderStore(
    (state) => state.selectEmailNestedColumn
  );
  const clearEmailContentSelection = useBuilderStore(
    (state) => state.clearEmailContentSelection
  );
  const checkpointHistory = useBuilderStore((state) => state.checkpointHistory);
  const removeEmailBlock = useBuilderStore((state) => state.removeEmailBlock);
  const moveEmailBlock = useBuilderStore((state) => state.moveEmailBlock);
  const addEmailStructure = useBuilderStore((state) => state.addEmailStructure);
  const updateEmailBlock = useBuilderStore((state) => state.updateEmailBlock);
  const duplicateEmailBlock = useBuilderStore(
    (state) => state.duplicateEmailBlock
  );

  const workspaceRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState(400);
  const [addPickerOpen, setAddPickerOpen] = useState(false);
  const [blockLayoutPickerOpen, setBlockLayoutPickerOpen] = useState(false);
  const [sectionLayoutPickerOpen, setSectionLayoutPickerOpen] = useState(false);
  const [sectionContentPickerOpen, setSectionContentPickerOpen] =
    useState(false);
  const [cellTypePickerOpen, setCellTypePickerOpen] = useState(false);
  const [hoveredColumnId, setHoveredColumnId] = useState<string | null>(null);
  const [hoveredNestedColumnId, setHoveredNestedColumnId] = useState<
    string | null
  >(null);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);

  const nestedSelected = Boolean(selectedEmailColumnId);

  useEffect(() => {
    if (nestedSelected) {
      setAddPickerOpen(false);
      setBlockLayoutPickerOpen(false);
    } else {
      setSectionLayoutPickerOpen(false);
      setSectionContentPickerOpen(false);
      setCellTypePickerOpen(false);
    }
  }, [
    nestedSelected,
    selectedEmailColumnId,
    selectedEmailContentId,
    selectedEmailNestedColumnId,
  ]);

  // Esc walks up: nested content → nested section → parent section → block → clear.
  useEffect(() => {
    if (previewMode || !selectedId) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.tagName === "INPUT" ||
          event.target.tagName === "TEXTAREA" ||
          event.target.isContentEditable)
      ) {
        return;
      }

      if (
        selectedEmailNestedColumnId &&
        selectedEmailColumnId &&
        selectedEmailContentId
      ) {
        const emailBlocks = getActiveEmailBlocks(
          useBuilderStore.getState().document
        );
        const block = emailBlocks.find((item) => item.id === selectedId);
        if (block?.type === "structure") {
          const parent = block.columns.find(
            (col) => col.id === selectedEmailColumnId
          );
          const host = parent?.contents.find(
            (item) =>
              item.type === "structure" &&
              item.columns.some((nc) => nc.id === selectedEmailNestedColumnId)
          );
          const nestedCol =
            host?.type === "structure"
              ? host.columns.find((nc) => nc.id === selectedEmailNestedColumnId)
              : undefined;
          const isNestedCell = Boolean(
            nestedCol?.contents.some(
              (item) => item.id === selectedEmailContentId
            )
          );
          if (isNestedCell && host && host.type === "structure") {
            event.preventDefault();
            selectEmailNestedColumn(
              selectedId,
              selectedEmailColumnId,
              host.id,
              selectedEmailNestedColumnId
            );
            return;
          }
        }
      }

      if (selectedEmailNestedColumnId && selectedEmailColumnId) {
        event.preventDefault();
        selectEmailColumn(selectedId, selectedEmailColumnId);
        return;
      }
      if (selectedEmailContentId && selectedEmailColumnId) {
        event.preventDefault();
        selectEmailColumn(selectedId, selectedEmailColumnId);
        return;
      }
      if (selectedEmailColumnId) {
        event.preventDefault();
        selectComponent(selectedId);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    previewMode,
    selectedId,
    selectedEmailColumnId,
    selectedEmailContentId,
    selectedEmailNestedColumnId,
    selectEmailColumn,
    selectEmailNestedColumn,
    selectComponent,
  ]);

  const {
    pan,
    resetPan,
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
  } = useZoomPan({
    variant: "builder",
  });
  useCommentHandExclusive(handToolActive, setHandTool);

  const blocks = getActiveEmailBlocks(document);
  const width = clampEmailTemplateWidth(document.theme.contentWidth);

  // One content cell per section; unwrap leftover 1-column nests.
  useEffect(() => {
    if (previewMode) return;
    for (const block of blocks) {
      if (block.type !== "structure") continue;
      const { columns, changed } = normalizeStructureColumns(block.columns);
      if (!changed) continue;
      updateEmailBlock(block.id, { columns }, { recordHistory: false });
      if (selectedId === block.id && selectedEmailNestedColumnId) {
        clearEmailContentSelection();
        selectComponent(block.id);
      }
    }
  }, [
    blocks,
    previewMode,
    selectedId,
    selectedEmailNestedColumnId,
    updateEmailBlock,
    clearEmailContentSelection,
    selectComponent,
  ]);

  const measureArtboard = useCallback(() => {
    const el = artboardRef.current;
    if (!el) return;
    setContentHeight(Math.max(120, el.offsetHeight));
  }, []);

  useLayoutEffect(() => {
    measureArtboard();
  }, [blocks, width, measureArtboard]);

  useEffect(() => {
    const el = artboardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureArtboard());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureArtboard]);

  /** Fit the full email (width + height) into the workspace. */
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

  // Fit when opening / switching documents only — not when content height changes.
  useEffect(() => {
    const id = requestAnimationFrame(() => fitToScreenRef.current());
    return () => cancelAnimationFrame(id);
  }, [document.id]);

  // Entering Design mode: Fit after layout from Code remount.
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

  // Re-fit after artboard height is measured / content changes while in Fit mode.
  useEffect(() => {
    if (useBuilderStore.getState().zoomMode !== "fit") return;
    const id = requestAnimationFrame(() => fitToScreenRef.current());
    return () => cancelAnimationFrame(id);
  }, [contentHeight, blocks.length, width]);

  useEffect(() => {
    const el = workspaceRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (useBuilderStore.getState().zoomMode !== "fit") return;
      fitToScreenRef.current();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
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

  return (
    <div
      ref={chromeRef}
      className="relative h-full w-full min-h-0 overflow-hidden"
    >
      <div
        ref={workspaceRef}
        data-email-stage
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
        onContextMenu={(event) => {
          if (spaceHeld || handToolActive || isPanning) event.preventDefault();
        }}
      >
        <div
          className="flex-shrink-0"
          style={{
            width: width * zoom,
            height: contentHeight * zoom,
            ...contentStyle(),
          }}
        >
          <div
            ref={artboardRef}
            data-export-root
            data-export-page={document.activePageId}
            className={`builder-artboard relative rounded-sm bg-white shadow-2xl shadow-black/40 ring-1 ring-black/10 ${
              commentMode ? "overflow-visible" : "overflow-hidden"
            }`}
            style={{
              width,
              transform: `scale(${zoom})`,
              transformOrigin: "top left",
              pointerEvents: blockElementInteraction ? "none" : undefined,
            }}
            onClick={(event) => event.stopPropagation()}
          >
            {blocks.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <p className="text-sm font-medium text-zinc-700">
                  Start building your email
                </p>
                <p className="mt-2 text-sm leading-relaxed text-zinc-500">
                  Add Header, Hero, Product row, Accent band, and more from the
                  left panel. No HTML required.
                </p>
              </div>
            ) : (
              blocks.map((block) => {
                const selected = selectedId === block.id;
                const blockChromeSelected =
                  selected && !previewMode && !selectedEmailColumnId;
                const showBlockHover =
                  !previewMode &&
                  !blockChromeSelected &&
                  hoveredBlockId === block.id &&
                  !hoveredColumnId &&
                  !hoveredNestedColumnId;
                return (
                  <div
                    key={block.id}
                    data-email-block-id={block.id}
                    className={`relative ${
                      !previewMode ? "cursor-pointer" : ""
                    }`}
                    onMouseEnter={() => {
                      if (previewMode) return;
                      setHoveredBlockId(block.id);
                    }}
                    onMouseLeave={() => {
                      setHoveredBlockId((id) =>
                        id === block.id ? null : id
                      );
                      setHoveredColumnId(null);
                      setHoveredNestedColumnId(null);
                    }}
                  >
                    {showBlockHover ? (
                      <span
                        aria-hidden
                        data-export-ignore="true"
                        className="pointer-events-none absolute inset-0 z-[1] ring-2 ring-inset ring-app-accent"
                      />
                    ) : null}
                    {blockChromeSelected ? (
                      <span
                        aria-hidden
                        data-export-ignore="true"
                        className="pointer-events-none absolute inset-0 z-[1] bg-app-accent-soft ring-2 ring-inset ring-app-accent"
                      />
                    ) : null}
                    {block.type === "structure" ? (
                      <div className="block w-full text-left">
                        <StructurePreview
                          block={block}
                          interactive={Boolean(
                            !previewMode && !blockElementInteraction
                          )}
                          allowResize={Boolean(
                            selected &&
                              !previewMode &&
                              !isStructureEmpty(block)
                          )}
                          selectedColumnId={
                            selected && !previewMode
                              ? selectedEmailColumnId
                              : null
                          }
                          selectedContentId={
                            selected && !previewMode
                              ? selectedEmailContentId
                              : null
                          }
                          selectedNestedColumnId={
                            selected && !previewMode
                              ? selectedEmailNestedColumnId
                              : null
                          }
                          hoveredColumnId={
                            hoveredBlockId === block.id ? hoveredColumnId : null
                          }
                          hoveredNestedColumnId={
                            hoveredBlockId === block.id
                              ? hoveredNestedColumnId
                              : null
                          }
                          onColumnsChange={(columns) =>
                            updateEmailBlock(
                              block.id,
                              { columns },
                              { recordHistory: false }
                            )
                          }
                          onSelectContent={(columnId, contentId) => {
                            if (blockElementInteraction || previewMode) return;
                            const col = block.columns.find(
                              (c) => c.id === columnId
                            );
                            const item = col?.contents.find(
                              (c) => c.id === contentId
                            );
                            if (
                              item?.type === "structure" &&
                              item.columns[0]
                            ) {
                              selectEmailNestedColumn(
                                block.id,
                                columnId,
                                contentId,
                                item.columns[0].id
                              );
                              return;
                            }
                            selectEmailContent(block.id, columnId, contentId);
                          }}
                          onSelectColumn={(columnId) => {
                            if (blockElementInteraction || previewMode) return;
                            selectEmailColumn(block.id, columnId);
                          }}
                          onSelectNestedColumn={(
                            columnId,
                            structureContentId,
                            nestedColumnId
                          ) => {
                            if (blockElementInteraction || previewMode) return;
                            selectEmailNestedColumn(
                              block.id,
                              columnId,
                              structureContentId,
                              nestedColumnId
                            );
                          }}
                          onSelectNestedContent={(
                            columnId,
                            _structureContentId,
                            nestedColumnId,
                            contentId
                          ) => {
                            if (blockElementInteraction || previewMode) return;
                            selectEmailContent(
                              block.id,
                              columnId,
                              contentId,
                              nestedColumnId
                            );
                          }}
                          onSelectStructure={() => {
                            if (blockElementInteraction || previewMode) return;
                            if (selectedId !== block.id) {
                              selectComponent(block.id);
                            } else {
                              clearEmailContentSelection();
                            }
                          }}
                          onOpenAddMenu={() => {
                            if (blockElementInteraction || previewMode) return;
                            requestAnimationFrame(() =>
                              setBlockLayoutPickerOpen(true)
                            );
                          }}
                          onOpenSectionContent={() => {
                            if (blockElementInteraction || previewMode) return;
                            setSectionLayoutPickerOpen(false);
                            requestAnimationFrame(() =>
                              setSectionContentPickerOpen(true)
                            );
                          }}
                          onOpenSectionLayout={() => {
                            if (blockElementInteraction || previewMode) return;
                            setSectionContentPickerOpen(false);
                            requestAnimationFrame(() =>
                              setSectionLayoutPickerOpen(true)
                            );
                          }}
                          onOpenNestedContent={(
                            columnId,
                            structureContentId,
                            nestedColumnId
                          ) => {
                            if (blockElementInteraction || previewMode) return;
                            selectEmailNestedColumn(
                              block.id,
                              columnId,
                              structureContentId,
                              nestedColumnId
                            );
                            setSectionLayoutPickerOpen(false);
                            requestAnimationFrame(() =>
                              setSectionContentPickerOpen(true)
                            );
                          }}
                          onHoverColumn={setHoveredColumnId}
                          onHoverNestedColumn={setHoveredNestedColumnId}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="block w-full cursor-pointer text-left"
                        onClick={() => {
                          if (blockElementInteraction) return;
                          if (!previewMode) selectComponent(block.id);
                        }}
                      >
                        <BlockPreview block={block} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
            <CommentPinLayer pageKey={document.activePageId} />
          </div>
        </div>
      </div>

      {!previewMode &&
        selectedId &&
        !selectedEmailColumnId &&
        !blockElementInteraction &&
        (() => {
          const index = blocks.findIndex((block) => block.id === selectedId);
          if (index < 0) return null;
          const selectedBlock = blocks[index];
          return (
            <EmailBlockQuickMenu
              blockId={selectedId}
              index={index}
              total={blocks.length}
              layoutVersion={`${selectedId}:${index}:${zoom}:${pan.x}:${pan.y}:${contentHeight}:${blocks.length}`}
              addPickerOpen={addPickerOpen}
              layoutPickerOpen={blockLayoutPickerOpen}
              onAddPickerOpenChange={setAddPickerOpen}
              onLayoutPickerOpenChange={setBlockLayoutPickerOpen}
              onMoveUp={() => moveEmailBlock(selectedId, "up")}
              onMoveDown={() => moveEmailBlock(selectedId, "down")}
              onInsertStructureBelow={(presetId) => {
                addEmailStructure(presetId, index + 1);
              }}
              onApplyBlockLayout={(presetId) => {
                if (selectedBlock?.type !== "structure") return;
                checkpointHistory();
                const next = applyBlockLayout(selectedBlock.columns, presetId);
                updateEmailBlock(selectedId, {
                  columns: next.columns,
                  direction: next.direction,
                });
              }}
              onDuplicate={() => duplicateEmailBlock(selectedId)}
              onDelete={() => removeEmailBlock(selectedId)}
            />
          );
        })()}

      {!previewMode &&
        selectedId &&
        selectedEmailColumnId &&
        !blockElementInteraction &&
        (() => {
          const index = blocks.findIndex((block) => block.id === selectedId);
          if (index < 0) return null;
          const selectedBlock = blocks[index];
          if (!selectedBlock || selectedBlock.type !== "structure") return null;

          const parentSection = selectedBlock.columns.find(
            (col) => col.id === selectedEmailColumnId
          );
          if (!parentSection) return null;

          const nestedHost = parentSection.contents.find(
            (item) =>
              item.type === "structure" &&
              (item.id === selectedEmailContentId ||
                (selectedEmailNestedColumnId != null &&
                  item.columns.some(
                    (nc) => nc.id === selectedEmailNestedColumnId
                  )))
          );
          const nestedColumn =
            nestedHost?.type === "structure" && selectedEmailNestedColumnId
              ? nestedHost.columns.find(
                  (nc) => nc.id === selectedEmailNestedColumnId
                )
              : undefined;
          const isNestedContentCell = Boolean(
            nestedColumn &&
              selectedEmailContentId &&
              nestedColumn.contents.some(
                (item) =>
                  item.id === selectedEmailContentId &&
                  item.type !== "structure"
              )
          );
          const isTopLevelContentCell = Boolean(
            selectedEmailContentId &&
              !selectedEmailNestedColumnId &&
              parentSection.contents.some(
                (item) =>
                  item.id === selectedEmailContentId &&
                  item.type !== "structure"
              )
          );
          const isContentCell = isTopLevelContentCell || isNestedContentCell;
          const isNestedSection =
            Boolean(selectedEmailNestedColumnId) && !isNestedContentCell;

          const layoutVersion = `${selectedId}:${selectedEmailColumnId}:${selectedEmailContentId ?? ""}:${selectedEmailNestedColumnId ?? ""}:${zoom}:${pan.x}:${pan.y}:${contentHeight}`;

          const insertCell = (
            type: Exclude<EmailCellContent["type"], "structure">
          ) => {
            checkpointHistory();
            const item = createCellContent(type);
            // Nested insert only when a nested section is selected — never
            // rewrite contentId to a structure host (that forced structure→cell).
            const columns = insertIntoStructureSelection(
              selectedBlock.columns,
              {
                columnId: selectedEmailColumnId,
                contentId: selectedEmailContentId,
                nestedColumnId: selectedEmailNestedColumnId,
                item,
              }
            );
            updateEmailBlock(selectedId, { columns });

            const stillInNested = Boolean(
              selectedEmailNestedColumnId &&
                columns.some(
                  (col) =>
                    col.id === selectedEmailColumnId &&
                    col.contents.some(
                      (entry) =>
                        entry.type === "structure" &&
                        entry.columns.some(
                          (nc) => nc.id === selectedEmailNestedColumnId
                        )
                    )
                )
            );

            if (stillInNested && selectedEmailNestedColumnId) {
              selectEmailContent(
                selectedId,
                selectedEmailColumnId,
                item.id,
                selectedEmailNestedColumnId
              );
              return;
            }

            selectEmailContent(selectedId, selectedEmailColumnId, item.id);
          };

          if (isContentCell && selectedEmailContentId) {
            const anchorSelector = `[data-email-content-id="${selectedEmailContentId}"]`;

            const deleteContentCell = () => {
              checkpointHistory();

              if (
                isNestedContentCell &&
                nestedHost &&
                nestedHost.type === "structure" &&
                selectedEmailNestedColumnId
              ) {
                const columns = selectedBlock.columns.map((col) => {
                  if (col.id !== selectedEmailColumnId) return col;
                  return {
                    ...col,
                    contents: col.contents.map((entry) => {
                      if (
                        entry.id !== nestedHost.id ||
                        entry.type !== "structure"
                      ) {
                        return entry;
                      }
                      return {
                        ...entry,
                        columns: entry.columns.map((nc) => {
                          if (nc.id !== selectedEmailNestedColumnId) return nc;
                          return {
                            ...nc,
                            contents: nc.contents.filter(
                              (c) => c.id !== selectedEmailContentId
                            ),
                          };
                        }),
                      };
                    }),
                  };
                });
                updateEmailBlock(selectedId, { columns });
                selectEmailNestedColumn(
                  selectedId,
                  selectedEmailColumnId,
                  nestedHost.id,
                  selectedEmailNestedColumnId
                );
                return;
              }

              const columns = selectedBlock.columns.map((col) => ({
                ...col,
                contents: col.contents.filter(
                  (item) => item.id !== selectedEmailContentId
                ),
              }));
              updateEmailBlock(selectedId, { columns });
              selectEmailColumn(selectedId, selectedEmailColumnId);
            };

            const changeContentCellType = (
              type: Exclude<EmailCellContent["type"], "structure">
            ) => {
              checkpointHistory();
              const next = replaceStructureCellType(selectedBlock.columns, {
                columnId: selectedEmailColumnId,
                contentId: selectedEmailContentId,
                nestedColumnId: selectedEmailNestedColumnId,
                type,
              });
              if (!next) return;
              updateEmailBlock(selectedId, { columns: next });
              if (selectedEmailNestedColumnId) {
                selectEmailContent(
                  selectedId,
                  selectedEmailColumnId,
                  selectedEmailContentId,
                  selectedEmailNestedColumnId
                );
                return;
              }
              selectEmailContent(
                selectedId,
                selectedEmailColumnId,
                selectedEmailContentId
              );
            };

            return (
              <EmailContentCellQuickMenu
                anchorSelector={anchorSelector}
                layoutVersion={layoutVersion}
                typePickerOpen={cellTypePickerOpen}
                onTypePickerOpenChange={setCellTypePickerOpen}
                onChangeType={changeContentCellType}
                onDelete={deleteContentCell}
              />
            );
          }

          // Section selection (top-level or nested).
          // Nested sections live one level deep — only top-level sections can nest.
          const canApplySectionLayout = !isNestedSection;

          const anchorSelector = isNestedSection
            ? `[data-email-nested-column-id="${selectedEmailNestedColumnId}"]`
            : `[data-email-column-id="${selectedEmailColumnId}"]`;

          const moveSection = (direction: StructureMoveDirection) => {
            checkpointHistory();

            if (
              isNestedSection &&
              nestedHost &&
              nestedHost.type === "structure" &&
              selectedEmailNestedColumnId
            ) {
              const moved = moveStructureSection(
                nestedHost.columns,
                selectedEmailNestedColumnId,
                direction
              );
              if (!moved) return;
              const columns = selectedBlock.columns.map((col) => {
                if (col.id !== selectedEmailColumnId) return col;
                return {
                  ...col,
                  contents: col.contents.map((item) =>
                    item.id === nestedHost.id && item.type === "structure"
                      ? { ...item, columns: moved }
                      : item
                  ),
                };
              });
              updateEmailBlock(selectedId, { columns });
              return;
            }

            const moved = moveStructureSection(
              selectedBlock.columns,
              selectedEmailColumnId,
              direction
            );
            if (!moved) return;
            updateEmailBlock(selectedId, { columns: moved });
          };

          const deleteSection = () => {
            checkpointHistory();

            if (
              isNestedSection &&
              nestedHost &&
              nestedHost.type === "structure" &&
              selectedEmailNestedColumnId
            ) {
              const remaining = nestedHost.columns.filter(
                (nc) => nc.id !== selectedEmailNestedColumnId
              );

              if (remaining.length === 0) {
                const columns = selectedBlock.columns.map((col) =>
                  col.id === selectedEmailColumnId
                    ? {
                        ...col,
                        contents: col.contents.filter(
                          (item) => item.id !== nestedHost.id
                        ),
                      }
                    : col
                );
                updateEmailBlock(selectedId, { columns });
                selectEmailColumn(selectedId, selectedEmailColumnId);
                return;
              }

              const widths = normalizeColumnWidths(
                remaining.map((col) => col.widthPct || 1)
              );
              const columns = selectedBlock.columns.map((col) => {
                if (col.id !== selectedEmailColumnId) return col;
                return {
                  ...col,
                  contents: col.contents.map((item) =>
                    item.id === nestedHost.id && item.type === "structure"
                      ? {
                          ...item,
                          columns: remaining.map((nc, i) => ({
                            ...nc,
                            widthPct: widths[i] ?? nc.widthPct,
                          })),
                        }
                      : item
                  ),
                };
              });
              updateEmailBlock(selectedId, { columns });
              selectEmailNestedColumn(
                selectedId,
                selectedEmailColumnId,
                nestedHost.id,
                remaining[0].id
              );
              return;
            }

            const remaining = selectedBlock.columns.filter(
              (col) => col.id !== selectedEmailColumnId
            );
            if (remaining.length === 0) {
              updateEmailBlock(selectedId, { columns: [] });
              clearEmailContentSelection();
              return;
            }
            const widths = normalizeColumnWidths(
              remaining.map((col) => col.widthPct || 1)
            );
            updateEmailBlock(selectedId, {
              columns: remaining.map((col, i) => ({
                ...col,
                widthPct: widths[i] ?? col.widthPct,
              })),
            });
            clearEmailContentSelection();
          };

          const onApplySectionLayout = (presetId: StructurePresetId) => {
            if (!canApplySectionLayout) return;
            checkpointHistory();
            const next = applySectionLayout(
              selectedBlock.columns,
              selectedEmailColumnId,
              presetId
            );
            if (!next) return;
            updateEmailBlock(selectedId, { columns: next });

            const section = next.find(
              (col) => col.id === selectedEmailColumnId
            );
            const host = section?.contents.find(
              (item) => item.type === "structure"
            );
            if (host && host.type === "structure" && host.columns[0]) {
              selectEmailNestedColumn(
                selectedId,
                selectedEmailColumnId,
                host.id,
                host.columns[0].id
              );
            }
          };

          return (
            <EmailSectionQuickMenu
              anchorSelector={anchorSelector}
              layoutVersion={layoutVersion}
              canApplySectionLayout={canApplySectionLayout}
              layoutPickerOpen={sectionLayoutPickerOpen}
              contentPickerOpen={sectionContentPickerOpen}
              onLayoutPickerOpenChange={setSectionLayoutPickerOpen}
              onContentPickerOpenChange={setSectionContentPickerOpen}
              onMoveSection={moveSection}
              onApplySectionLayout={onApplySectionLayout}
              onInsertCell={insertCell}
              onDelete={deleteSection}
            />
          );
        })()}

      <CanvasDock
        onFit={fitToScreen}
        handToolActive={handToolActive}
        onToggleHandTool={toggleHandTool}
        showPageControls={false}
        fullscreenTargetRef={chromeRef}
      />
    </div>
  );
}
