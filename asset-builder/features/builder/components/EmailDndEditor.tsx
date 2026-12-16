"use client";

import { Fragment, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  GripVertical,
  Image as ImageIcon,
  Minus,
  MousePointerClick,
  Smile,
  Space,
  Trash2,
  Type,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import CommentPinLayer from "../comments/CommentPinLayer";
import { useCommentPinsOptional } from "../comments/CommentPinsProvider";
import type { EmailTileContent, EmailTileContentType, EmailTileNode } from "../types";
import {
  dropContentIntoColumn,
  isDndPlaceholder,
  moveContentBeside,
  moveContentToColumn,
  placeContentAt,
  realDndContents,
  removeDndContent,
  type DndSide,
} from "../utils/emailDnd";
import {
  findEmailTile,
  getActiveEmailTileTree,
  setEmailTileWeight,
} from "../utils/emailTiles";

type PaletteDrag =
  | { source: "content"; type: EmailTileContentType }
  | { source: "placed-content"; contentId: string };

const SIDES: DndSide[] = ["top", "right", "bottom", "left"];

const CONTENT_CHOICES: {
  type: EmailTileContentType;
  label: string;
  Icon: typeof Type;
}[] = [
  { type: "text", label: "Text", Icon: Type },
  { type: "image", label: "Image", Icon: ImageIcon },
  { type: "button", label: "Button", Icon: MousePointerClick },
  { type: "spacer", label: "Spacer", Icon: Space },
  { type: "divider", label: "Divider", Icon: Minus },
  { type: "icon", label: "Icon", Icon: Smile },
];

function paletteLabel(drag: PaletteDrag) {
  if (drag.source === "content") {
    return CONTENT_CHOICES.find((item) => item.type === drag.type)?.label ?? "Content";
  }
  return "Content";
}

function contentAlign(tile: EmailTileContent): "left" | "center" | "right" {
  return "align" in tile ? tile.align : "left";
}

export default function EmailDndEditor() {
  const document = useBuilderStore((state) => state.document);
  const previewMode = useBuilderStore((state) => state.previewMode);
  const commentMode = useBuilderStore((state) => state.commentMode);
  const commentPins = useCommentPinsOptional();
  const zoom = useBuilderStore((state) => state.zoom);
  const selectedId = useBuilderStore((state) => state.selectedComponentId);
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const setEmailTileTree = useBuilderStore((state) => state.setEmailTileTree);
  const updateEmailTile = useBuilderStore((state) => state.updateEmailTile);
  const tree = getActiveEmailTileTree(document);
  const [activeDrag, setActiveDrag] = useState<PaletteDrag | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const commit = (
    next: EmailTileNode,
    selectId?: string | null,
    recordHistory = true
  ) => {
    setEmailTileTree(next, { selectId, recordHistory });
  };

  const onDragStart = (event: DragStartEvent) => {
    setActiveDrag((event.active.data.current as PaletteDrag | undefined) ?? null);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setActiveDrag(null);
    const drag = event.active.data.current as PaletteDrag | undefined;
    const overId = event.over?.id ? String(event.over.id) : "";
    if (!drag || !overId) return;

    if (overId.startsWith("col:")) {
      const columnId = overId.slice(4);
      if (drag.source === "content") {
        const result = dropContentIntoColumn(tree, columnId, drag.type);
        commit(result.tree, result.selectId);
      } else {
        commit(moveContentToColumn(tree, drag.contentId, columnId), drag.contentId);
      }
      return;
    }

    if (overId.startsWith("rel:")) {
      const splitAt = overId.lastIndexOf(":");
      const anchorId = overId.slice(4, splitAt);
      const side = overId.slice(splitAt + 1) as DndSide;
      if (!SIDES.includes(side)) return;
      if (drag.source === "content") {
        const result = placeContentAt(tree, anchorId, side, drag.type);
        commit(result.tree, result.selectId);
      } else if (drag.contentId !== anchorId) {
        const result = moveContentBeside(tree, drag.contentId, anchorId, side);
        commit(result.tree, result.selectId);
      }
    }
  };

  const selected = selectedId ? findEmailTile(tree, selectedId) : null;
  const width = document.theme.contentWidth || 600;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveDrag(null)}
    >
      <div className="flex h-full min-h-0 w-full">
        {!previewMode ? <EmailDndPalette /> : null}
        <div
          className="builder-stage relative min-h-0 min-w-0 flex-1 overflow-auto"
          onClick={() => {
            if (commentMode) {
              commentPins?.closePanel();
              return;
            }
            selectComponent(null);
          }}
        >
          <div className="flex min-h-full justify-center px-8 py-10">
            <div
              className="builder-artboard bg-white shadow-2xl shadow-black/40 ring-1 ring-black/10"
              style={{
                width: width * zoom,
                minHeight: (document.theme.contentHeight || 900) * zoom,
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div
                className="relative"
                style={{
                  width,
                  transform: `scale(${zoom})`,
                  transformOrigin: "top left",
                }}
              >
                <DndNode
                  node={tree}
                  previewMode={previewMode}
                  selectedId={selectedId}
                  draggingId={
                    activeDrag?.source === "placed-content" ? activeDrag.contentId : null
                  }
                  showEdges={Boolean(activeDrag)}
                  onSelect={selectComponent}
                  onRemoveContent={(contentId) => {
                    const result = removeDndContent(tree, contentId);
                    commit(result.tree, result.selectId);
                  }}
                  onText={(id, text) => updateEmailTile(id, { text })}
                  onResizeWidth={(leftId, nextWeight, recordHistory) =>
                    commit(
                      setEmailTileWeight(tree, leftId, nextWeight),
                      undefined,
                      recordHistory
                    )
                  }
                  onResizeHeight={(id, height, recordHistory) =>
                    updateEmailTile(id, { height }, { recordHistory })
                  }
                />
                <CommentPinLayer pageKey={document.activePageId} />
              </div>
            </div>
          </div>
          {!previewMode && selected?.kind === "content" ? (
            <ContentInspector tile={selected} />
          ) : null}
        </div>
      </div>
      <DragOverlay>
        {activeDrag ? (
          <div className="rounded-md bg-white px-3 py-2 text-sm font-medium text-zinc-800 shadow-lg">
            {paletteLabel(activeDrag)}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function EmailDndPalette() {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-zinc-200 bg-white">
      <div className="border-b border-zinc-200 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
          Content
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-zinc-500">
          Drop into the column. Drop on an edge to place it left, right, above, or below.
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className="space-y-1.5">
          {CONTENT_CHOICES.map((item) => (
            <PaletteItem
              key={item.type}
              id={`palette-${item.type}`}
              label={item.label}
              data={{ source: "content", type: item.type }}
              icon={<item.Icon size={15} />}
            />
          ))}
        </div>
      </div>
    </aside>
  );
}

function PaletteItem({
  id,
  label,
  data,
  icon,
}: {
  id: string;
  label: string;
  data: PaletteDrag;
  icon: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id,
    data,
  });
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`flex w-full cursor-grab items-center gap-2 rounded-lg border border-zinc-200 px-2.5 py-2 text-left text-sm text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50 active:cursor-grabbing ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <span className="text-zinc-500">{icon}</span>
      {label}
    </button>
  );
}

function DndNode({
  node,
  previewMode,
  selectedId,
  draggingId,
  showEdges,
  onSelect,
  onRemoveContent,
  onText,
  onResizeWidth,
  onResizeHeight,
}: {
  node: EmailTileNode;
  previewMode: boolean;
  selectedId: string | null;
  draggingId: string | null;
  showEdges: boolean;
  onSelect: (id: string | null) => void;
  onRemoveContent: (contentId: string) => void;
  onText: (id: string, text: string) => void;
  onResizeWidth: (leftId: string, nextWeight: number, recordHistory: boolean) => void;
  onResizeHeight: (id: string, height: number, recordHistory: boolean) => void;
}) {
  if (node.kind === "content") {
    if (isDndPlaceholder(node)) return null;
    return (
      <ContentBlock
        tile={node}
        selected={selectedId === node.id}
        previewMode={previewMode}
        showEdges={showEdges && draggingId !== node.id}
        onSelect={() => onSelect(node.id)}
        onRemove={() => onRemoveContent(node.id)}
        onText={onText}
        onResizeHeight={(height, recordHistory) =>
          onResizeHeight(node.id, height, recordHistory)
        }
      />
    );
  }

  const emptyColumn = Boolean(node.layoutColumn) && realDndContents(node).length === 0;
  if (emptyColumn) {
    return <EmptyColumn columnId={node.id} previewMode={previewMode} />;
  }

  const horizontal = node.direction === "row" && node.children.length > 1;
  return (
    <div className={horizontal ? "flex w-full items-stretch" : "flex w-full flex-col"}>
      {node.children.map((child, index) => (
        <Fragment key={child.id}>
          <div
            className={horizontal ? "min-w-0" : "w-full"}
            style={horizontal ? { width: `${child.weight}%` } : undefined}
          >
            <DndNode
              node={child}
              previewMode={previewMode}
              selectedId={selectedId}
              draggingId={draggingId}
              showEdges={showEdges}
              onSelect={onSelect}
              onRemoveContent={onRemoveContent}
              onText={onText}
              onResizeWidth={onResizeWidth}
              onResizeHeight={onResizeHeight}
            />
          </div>
          {horizontal && index < node.children.length - 1 && !previewMode ? (
            <WidthHandle
              leftId={child.id}
              leftWeight={child.weight}
              onResize={onResizeWidth}
            />
          ) : null}
        </Fragment>
      ))}
    </div>
  );
}

function EmptyColumn({
  columnId,
  previewMode,
}: {
  columnId: string;
  previewMode: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${columnId}`,
    disabled: previewMode,
  });
  return (
    <div
      ref={setNodeRef}
      data-dnd-column={columnId}
      className={`m-3 flex min-h-[420px] items-center justify-center rounded-md border border-dashed ${
        isOver ? "border-app-accent bg-app-accent-soft" : "border-zinc-300"
      }`}
    >
      <p className="text-[13px] text-zinc-400">Drop content here</p>
    </div>
  );
}

function WidthHandle({
  leftId,
  leftWeight,
  onResize,
}: {
  leftId: string;
  leftWeight: number;
  onResize: (leftId: string, nextWeight: number, recordHistory: boolean) => void;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize cells"
      className="relative z-20 w-3 shrink-0 cursor-col-resize"
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const parent = event.currentTarget.parentElement;
        if (!parent) return;
        const width = parent.getBoundingClientRect().width || 1;
        const startX = event.clientX;
        const startWeight = leftWeight;
        let latest = startWeight;
        const onMove = (ev: PointerEvent) => {
          const delta = ((ev.clientX - startX) / width) * 100;
          latest = Math.round((startWeight + delta) * 10) / 10;
          onResize(leftId, latest, false);
        };
        const onUp = () => {
          onResize(leftId, latest, true);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      }}
    >
      <div className="absolute inset-y-2 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-app-accent" />
    </div>
  );
}

const EDGE_CLASS: Record<DndSide, string> = {
  top: "inset-x-0 top-0 h-[28%]",
  bottom: "inset-x-0 bottom-0 h-[28%]",
  left: "bottom-[28%] left-0 top-[28%] w-[28%]",
  right: "bottom-[28%] right-0 top-[28%] w-[28%]",
};

function ContentBlock({
  tile,
  selected,
  previewMode,
  showEdges,
  onSelect,
  onRemove,
  onText,
  onResizeHeight,
}: {
  tile: EmailTileContent;
  selected: boolean;
  previewMode: boolean;
  showEdges: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onText: (id: string, text: string) => void;
  onResizeHeight: (height: number, recordHistory: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `content-${tile.id}`,
    data: { source: "placed-content", contentId: tile.id } satisfies PaletteDrag,
    disabled: previewMode,
  });
  const align = contentAlign(tile);
  return (
    <div
      className={`group/item relative m-2 rounded-sm border border-zinc-200 ${
        selected ? "ring-2 ring-app-accent" : ""
      } ${isDragging ? "opacity-40" : ""}`}
      style={{
        minHeight: tile.height && tile.height > 0 ? tile.height : undefined,
        display: "flex",
        justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
        alignItems: "flex-start",
      }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      {!previewMode ? (
        <div className="absolute right-1 top-1 z-20 flex gap-0.5 opacity-0 group-hover/item:opacity-100">
          <button
            type="button"
            ref={setNodeRef}
            {...listeners}
            {...attributes}
            aria-label="Drag content"
            className="flex h-6 w-6 cursor-grab items-center justify-center rounded bg-zinc-900 text-white"
          >
            <GripVertical size={12} />
          </button>
          <button
            type="button"
            aria-label="Remove content"
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            className="flex h-6 w-6 items-center justify-center rounded bg-white text-zinc-600 ring-1 ring-zinc-200 hover:text-app-danger"
          >
            <Trash2 size={12} />
          </button>
        </div>
      ) : null}
      <div className="min-w-0 max-w-full p-3">
        <ContentBody tile={tile} previewMode={previewMode} onText={onText} />
      </div>
      {SIDES.map((side) => (
        <EdgeDrop key={side} contentId={tile.id} side={side} active={showEdges} />
      ))}
      {selected && !previewMode ? (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize cell height"
          className="absolute inset-x-3 bottom-0 z-20 h-2 cursor-ns-resize"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const cell = event.currentTarget.parentElement;
            if (!cell) return;
            const startY = event.clientY;
            const startHeight = cell.getBoundingClientRect().height;
            let latest = startHeight;
            const onMove = (ev: PointerEvent) => {
              latest = Math.max(36, Math.round(startHeight + (ev.clientY - startY)));
              onResizeHeight(latest, false);
            };
            const onUp = () => {
              onResizeHeight(latest, true);
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
          }}
        >
          <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-app-accent" />
        </div>
      ) : null}
    </div>
  );
}

function EdgeDrop({
  contentId,
  side,
  active,
}: {
  contentId: string;
  side: DndSide;
  active: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `rel:${contentId}:${side}`,
  });
  const label = side === "top" ? "Above" : side === "bottom" ? "Below" : side === "left" ? "Left" : "Right";
  return (
    <div
      ref={setNodeRef}
      data-dnd-side={side}
      data-dnd-anchor={contentId}
      className={`absolute z-10 flex items-center justify-center ${EDGE_CLASS[side]} ${
        active ? "" : "pointer-events-none"
      } ${isOver ? "bg-app-accent/20" : "bg-transparent"}`}
    >
      {isOver ? (
        <span className="rounded bg-app-accent px-1.5 py-0.5 text-[10px] font-medium text-white">
          {label}
        </span>
      ) : null}
    </div>
  );
}

function ContentBody({
  tile,
  previewMode,
  onText,
}: {
  tile: EmailTileContent;
  previewMode: boolean;
  onText: (id: string, text: string) => void;
}) {
  if (tile.type === "text") {
    return (
      <div
        contentEditable={!previewMode}
        suppressContentEditableWarning
        className="min-h-6 text-[16px] leading-normal text-zinc-900 outline-none"
        onBlur={(event) => onText(tile.id, event.currentTarget.textContent ?? "")}
      >
        {tile.text || "Text"}
      </div>
    );
  }
  if (tile.type === "image") {
    if (!tile.src) {
      return (
        <div className="flex h-24 w-40 items-center justify-center rounded bg-zinc-100 text-[12px] text-zinc-500">
          Add an image URL
        </div>
      );
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={tile.src} alt={tile.alt || ""} className="max-w-full" />
    );
  }
  if (tile.type === "button") {
    return (
      <span
        className="inline-block rounded px-4 py-2 text-sm font-semibold"
        style={{ background: tile.buttonColor, color: tile.textColor }}
      >
        {tile.label || "Button"}
      </span>
    );
  }
  if (tile.type === "spacer") {
    return <div style={{ height: tile.height || 24 }} />;
  }
  if (tile.type === "divider") {
    return (
      <div
        className="my-2 w-full"
        style={{
          borderTop: `${tile.thickness || 1}px solid ${tile.color || "#e4e4e7"}`,
        }}
      />
    );
  }
  return (
    <div className="py-2 text-[12px] text-zinc-600">{tile.iconName || "Icon"}</div>
  );
}

function ContentInspector({ tile }: { tile: EmailTileContent }) {
  const updateEmailTile = useBuilderStore((state) => state.updateEmailTile);
  const align = contentAlign(tile);
  return (
    <aside
      className="absolute bottom-3 right-3 top-3 z-20 flex w-64 flex-col overflow-y-auto rounded-xl border border-zinc-200 bg-white p-3 shadow-xl"
      onClick={(event) => event.stopPropagation()}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
        {tile.type}
      </p>
      {"align" in tile ? (
        <div className="mt-3">
          <p className="text-sm text-zinc-700">Align</p>
          <div className="mt-1 flex gap-1">
            {(
              [
                ["left", AlignLeft],
                ["center", AlignCenter],
                ["right", AlignRight],
              ] as const
            ).map(([value, Icon]) => (
              <button
                key={value}
                type="button"
                aria-label={`Align ${value}`}
                aria-pressed={align === value}
                onClick={() => updateEmailTile(tile.id, { align: value })}
                className={`flex h-8 w-8 items-center justify-center rounded-md border ${
                  align === value
                    ? "border-app-accent bg-app-accent-soft text-app-accent-soft-fg"
                    : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {tile.type === "image" ? (
        <label className="mt-3 block text-sm text-zinc-700">
          Image URL
          <input
            value={tile.src}
            onChange={(event) => updateEmailTile(tile.id, { src: event.target.value })}
            className="mt-1 h-9 w-full rounded-md border border-zinc-200 px-2 text-sm"
            placeholder="https://"
          />
        </label>
      ) : null}
      {tile.type === "button" ? (
        <div className="mt-3 space-y-3">
          <label className="block text-sm text-zinc-700">
            Label
            <input
              value={tile.label}
              onChange={(event) =>
                updateEmailTile(tile.id, { label: event.target.value })
              }
              className="mt-1 h-9 w-full rounded-md border border-zinc-200 px-2 text-sm"
            />
          </label>
          <label className="block text-sm text-zinc-700">
            Link
            <input
              value={tile.href}
              onChange={(event) =>
                updateEmailTile(tile.id, { href: event.target.value })
              }
              className="mt-1 h-9 w-full rounded-md border border-zinc-200 px-2 text-sm"
            />
          </label>
        </div>
      ) : null}
      {tile.type === "text" ? (
        <p className="mt-3 text-sm leading-relaxed text-zinc-500">
          Click the text on the canvas to edit it. Drag the bottom edge to change the cell height.
        </p>
      ) : null}
    </aside>
  );
}
