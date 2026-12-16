"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Box, Image as ImageIcon, LayoutTemplate, MousePointerClick, PanelRightClose, PanelRightOpen, Plus, RectangleHorizontal, Trash2, Type, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
  type ReactNode,
} from "react";

import { createPortal } from "react-dom";
import { useBuilderStore } from "../store/builderStore";
import type {
  DadContentLeaf,
  DadContentNode,
  DadImageFit,
  EmailDadBox,
  EmailDadCard,
  EmailDadContentStyle,
} from "../types";
import {
  DAD_BUTTON_BACKGROUND,
  DAD_BUTTON_LABEL,
  DAD_BUTTON_RADIUS,
  DAD_BUTTON_TEXT,
  DAD_CARD_BACKGROUND,
  DAD_IMAGE_BACKGROUND,
  DAD_IMAGE_FITS,
  DAD_BOX_PADDING,
  DAD_MIN_HEIGHT,
  DAD_RADIUS_MAX,
  DAD_SPACE_MAX,
  cardFits,
  contentFill,
  dadCardBackground,
  dadCardMetrics,
  dadBoxAt,
  dadCardMode,
  dadCardRadius,
  dadContentMetrics,
  dadImageFit,
  dadTextAlign,
  dadTextVAlign,
  dadNewCardSize,
  ensureDadBoxes,
  findDadCardSlot,
  moveDadCard,
  resizeDadCard,
  resolvedImageContent,
  resolvedTextContent,
  snapDadCard,
  snapDadResize,
  syncDadBoxes,
  type DadContentMetrics,
  type DadHandle,
  type DadRect,
  type DadTextAlign,
  type DadTextVAlign,
} from "../utils/emailDadLayout";
import {
  deleteDadBoxTemplate,
  loadDadBoxTemplates,
  saveDadBoxTemplate,
  type DadBoxTemplate,
} from "../utils/dadBoxTemplates";
import CommentPinLayer from "../comments/CommentPinLayer";
import { useCommentHandExclusive } from "../comments/useCommentHandExclusive";
import { useZoomPan } from "../hooks/useZoomPan";
import CanvasDock, {
  layoutShowsBadges,
  layoutShowsGrid,
  layoutTracksHover,
  type TileLayoutMode,
} from "./CanvasDock";
import { rememberDadImagePixels } from "../utils/emailDad";
import {
  contentBoard,
  contentFits,
  dadContentBands,
  dadContentPatch,
  dadContentRoot,
  findContentSlot,
  findDadContentLeaf,
  insertDadContent,
  insertDadContentBand,
  layoutDadContent,
  leafAsCard,
  leafRect,
  moveContentPiece,
  removeDadContent,
  replaceDadContentLeaf,
  resizeContentPiece,
  withContentRect,
  DAD_CONTENT_MIN_HEIGHT,
  DAD_CONTENT_MIN_WIDTH,
  type DadContentPlace,
} from "../utils/emailDadContent";
import SourceColorSwatches, { NamedHexInput, normalizeHex } from "./SourceColorSwatches";

const BOX_HANDLES: { id: "n" | "s"; edge: "n" | "s" }[] = [
  { id: "n", edge: "n" },
  { id: "s", edge: "s" },
];

const CARD_HANDLES: DadHandle[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

type MoveGesture = {
  kind: "move";
  id: string;
  boxId: string;
  boxWidth: number;
  boxHeight: number;
  pointerId: number;
  originX: number;
  originY: number;
  start: DadRect;
  applied: DadRect;
  recorded: boolean;
};

type ResizeGesture = {
  kind: "resize";
  id: string;
  boxId: string;
  boxWidth: number;
  boxHeight: number;
  handle: DadHandle;
  pointerId: number;
  originX: number;
  originY: number;
  start: DadRect;
  applied: DadRect;
  recorded: boolean;
};

type BoxResizeGesture = {
  kind: "boxResize";
  boxId: string;
  handle: "n" | "s";
  pointerId: number;
  originX: number;
  originY: number;
  startHeight: number;
  appliedHeight: number;
  recorded: boolean;
};

type DadInsertContent = "text" | "image" | "button";

type InsertGesture = {
  kind: "insert";
  pointerId: number;
  originX: number;
  originY: number;
  active: boolean;
  content: DadInsertContent | null;
};

type ContentGesture = {
  kind: "contentMove" | "contentResize";
  cardId: string | null;
  boxId: string;
  leafId: string;
  pointerId: number;
  originX: number;
  originY: number;
  start: DadRect;
  applied: DadRect;
  recorded: boolean;
  handle?: DadHandle;
  boundsWidth: number;
  boundsHeight: number;
  originLeft: number;
  originTop: number;
};

type Gesture = MoveGesture | ResizeGesture | BoxResizeGesture | InsertGesture | ContentGesture;

type CardDrop = {
  boxId: string;
  rect: DadRect;
  cardId?: string;
  local?: DadRect;
  content?: DadInsertContent;
};

function dadImageFitLabel(fit: DadImageFit): string {
  if (fit === "scale-down") return "Scale down";
  if (fit === "none") return "None";
  return fit.charAt(0).toUpperCase() + fit.slice(1);
}

function dadImageFitClass(fit: DadImageFit): string {
  if (fit === "contain") return "object-contain";
  if (fit === "fill") return "object-fill";
  if (fit === "none") return "object-none";
  if (fit === "scale-down") return "object-scale-down";
  return "object-cover";
}

function firstContentLeafId(node: DadContentNode, type: "image" | "text" | "button"): string | null {
  if (node.kind === "leaf") return node.type === type ? node.id : null;
  for (const child of node.children) {
    const id = firstContentLeafId(child, type);
    if (id) return id;
  }
  return null;
}

function contentAreaOf(card: EmailDadCard) {
  const metrics = dadCardMetrics(card.width, card.height, card);
  return {
    x: card.x + metrics.marginLeft + metrics.paddingLeft,
    y: card.y + metrics.marginTop + metrics.paddingTop,
    width: metrics.contentWidth,
    height: metrics.contentHeight,
  };
}

function cardAtPoint(box: EmailDadBox, x: number, y: number) {
  return [...box.cards]
    .reverse()
    .find(
      (card) =>
        x >= card.x &&
        y >= card.y &&
        x < card.x + card.width &&
        y < card.y + card.height
    );
}

function newContentId() {
  return `dad-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeContentLeaf(
  type: "text" | "image" | "button" | "placeholder",
  rect: DadRect
): DadContentLeaf {
  return {
    kind: "leaf",
    id: newContentId(),
    type,
    imageSrc: "",
    imageAlt: "",
    text: type === "button" ? DAD_BUTTON_LABEL : "",
    href: type === "button" ? "" : undefined,
    buttonColor: type === "button" ? DAD_BUTTON_BACKGROUND : undefined,
    textColor: type === "button" ? DAD_BUTTON_TEXT : undefined,
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  };
}

function contentPieceSize(width: number, height: number, kind: DadInsertContent = "text") {
  if (kind === "button") {
    return {
      width: Math.min(168, Math.max(DAD_CONTENT_MIN_WIDTH, Math.round(width * 0.42))),
      height: Math.min(44, Math.max(DAD_CONTENT_MIN_HEIGHT, Math.round(height * 0.16))),
    };
  }
  return {
    width: Math.min(140, Math.max(DAD_CONTENT_MIN_WIDTH, Math.round(width * 0.28))),
    height: Math.min(100, Math.max(DAD_CONTENT_MIN_HEIGHT, Math.round(height * 0.22))),
  };
}

function fillsBounds(rect: DadRect, width: number, height: number) {
  return rect.x <= 1 && rect.y <= 1 && rect.width >= width - 1 && rect.height >= height - 1;
}

function placedObstacles(node: DadContentNode, width: number, height: number, ignoreId?: string) {
  return layoutDadContent(node, width, height)
    .filter(
      (piece) =>
        piece.leaf.id !== ignoreId &&
        !(piece.leaf.type === "placeholder" && fillsBounds(piece.rect, width, height))
    )
    .map((piece) => piece.rect);
}

function obstacleRects(box: EmailDadBox, ignoreCardId?: string): DadRect[] {
  return [
    ...box.cards.filter((card) => card.id !== ignoreCardId).map(rectOf),
    ...(box.pieces ?? []).map((piece) => leafRect(piece)),
  ];
}

function previewContentDrop(
  box: EmailDadBox,
  x: number,
  y: number,
  content: DadInsertContent
): CardDrop | null {
  const card = cardAtPoint(box, x, y);
  if (card) {
    const area = contentAreaOf(card);
    const size = contentPieceSize(area.width, area.height, content);
    const local = findContentSlot(
      placedObstacles(dadContentRoot(card), area.width, area.height),
      area.width,
      area.height,
      size.width,
      size.height,
      { x: x - area.x - size.width / 2, y: y - area.y - size.height / 2 }
    );
    if (!local) return null;
    return {
      boxId: box.id,
      rect: {
        x: area.x + local.x,
        y: area.y + local.y,
        width: local.width,
        height: local.height,
      },
      cardId: card.id,
      local,
      content,
    };
  }
  const size = contentPieceSize(box.width, box.height, content);
  const local = findContentSlot(
    obstacleRects(box),
    box.width,
    box.height,
    size.width,
    size.height,
    { x: x - size.width / 2, y: y - size.height / 2 }
  );
  if (!local) return null;
  return { boxId: box.id, rect: local, content };
}

function cardIsEmptyPrompt(card: EmailDadCard): boolean {
  if (!card.content) return dadCardMode(card) === "placeholder";
  if (card.content.kind === "leaf") return card.content.type === "placeholder";
  if (card.content.kind === "board") {
    return (
      card.content.children.length === 1 &&
      card.content.children[0].type === "placeholder"
    );
  }
  return false;
}

function pieceViewCard(leaf: DadContentLeaf, background: string): EmailDadCard {
  return leafAsCard(
    {
      id: leaf.id,
      x: leaf.x ?? 0,
      y: leaf.y ?? 0,
      width: leaf.width ?? 0,
      height: leaf.height ?? 0,
      imageSrc: "",
      imageAlt: "",
      text: "",
      backgroundColor: background,
    },
    leaf
  );
}

function rectOf(card: EmailDadCard): DadRect {
  return { x: card.x, y: card.y, width: card.width, height: card.height };
}

function sizeLabelPlacement(boxes: EmailDadBox[], boxId: string, rect: DadRect) {
  let boxTop = 0;
  for (const item of boxes) {
    if (item.id === boxId) break;
    boxTop += item.height;
  }
  const y = boxTop + rect.y;
  return {
    left: rect.x + rect.width / 2,
    top: y >= 28 ? y - 24 : y + 8,
    width: rect.width,
    height: rect.height,
  };
}

function edgeStyle(edge: "n" | "s", grip: number): CSSProperties {
  const half = grip / 2;
  return {
    left: grip,
    right: grip,
    height: grip,
    [edge === "n" ? "top" : "bottom"]: -half,
    cursor: "ns-resize",
  };
}

function cardHandleStyle(handle: DadHandle, grip: number): CSSProperties {
  const half = -grip / 2;
  const horizontal = handle === "n" || handle === "s";
  const vertical = handle === "e" || handle === "w";
  const cursor =
    handle === "n" || handle === "s"
      ? "ns-resize"
      : handle === "e" || handle === "w"
        ? "ew-resize"
        : handle === "ne" || handle === "sw"
          ? "nesw-resize"
          : "nwse-resize";
  const style: CSSProperties = { cursor };
  if (handle.includes("n")) style.top = half;
  if (handle.includes("s")) style.bottom = half;
  if (handle.includes("w")) style.left = half;
  if (handle.includes("e")) style.right = half;
  if (horizontal) {
    style.left = grip;
    style.right = grip;
    style.height = grip;
  } else if (vertical) {
    style.top = grip;
    style.bottom = grip;
    style.width = grip;
  } else {
    style.width = grip;
    style.height = grip;
  }
  return style;
}

function BoxResizeHandles({
  zoom,
  onResize,
}: {
  zoom: number;
  onResize: (event: ReactPointerEvent, handle: "n" | "s") => void;
}) {
  const grip = 16 / Math.max(zoom, 0.2);
  return (
    <>
      {BOX_HANDLES.map((handle) => (
        <button
          key={handle.id}
          type="button"
          aria-label={handle.id === "n" ? "Decrease box height" : "Increase box height"}
          className="pointer-events-auto absolute z-30 touch-none"
          style={edgeStyle(handle.edge, grip)}
          onPointerDown={(event) => onResize(event, handle.id)}
        >
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-white bg-blue-500"
            style={{ width: 28 / Math.max(zoom, 0.2), height: 6 / Math.max(zoom, 0.2) }}
          />
        </button>
      ))}
    </>
  );
}

function CardResizeHandles({
  zoom,
  onResize,
}: {
  zoom: number;
  onResize: (event: ReactPointerEvent, handle: DadHandle) => void;
}) {
  const grip = 12 / Math.max(zoom, 0.2);
  const mark = 8 / Math.max(zoom, 0.2);
  return (
    <>
      {CARD_HANDLES.map((handle) => (
        <button
          key={handle}
          type="button"
          aria-label={`Resize ${handle}`}
          className="pointer-events-auto absolute z-30 touch-none"
          style={cardHandleStyle(handle, grip)}
          onPointerDown={(event) => onResize(event, handle)}
        >
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-white bg-blue-500"
            style={{ width: mark, height: mark }}
          />
        </button>
      ))}
    </>
  );
}

export default function EmailDadCanvas() {
  const document = useBuilderStore((state) => state.document);
  const previewMode = useBuilderStore((state) => state.previewMode);
  const zoom = useBuilderStore((state) => state.zoom);
  const zoomMode = useBuilderStore((state) => state.zoomMode);
  const designFitNonce = useBuilderStore((state) => state.designFitNonce);
  const selectedId = useBuilderStore((state) => state.selectedComponentId);
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const updateEmailDadCard = useBuilderStore((state) => state.updateEmailDadCard);
  const updateEmailDadBox = useBuilderStore((state) => state.updateEmailDadBox);
  const addEmailDadBox = useBuilderStore((state) => state.addEmailDadBox);
  const addEmailDadCardInBox = useBuilderStore((state) => state.addEmailDadCardInBox);
  const placeEmailDadCard = useBuilderStore((state) => state.placeEmailDadCard);
  const removeEmailDadCard = useBuilderStore((state) => state.removeEmailDadCard);
  const removeEmailDadBox = useBuilderStore((state) => state.removeEmailDadBox);
  const applyFitZoom = useBuilderStore((state) => state.applyFitZoom);
  const undo = useBuilderStore((state) => state.undo);
  const redo = useBuilderStore((state) => state.redo);

  const page =
    document.pages.find((item) => item.id === document.activePageId) ??
    document.pages[0];
  const mailWidth = Math.max(1, Math.round(document.theme.contentWidth || 600));
  const layoutKey = JSON.stringify({
    boxes: page?.emailDadBoxes ?? null,
    cards: page?.emailDadBoxes?.length ? null : (page?.emailDadCards ?? null),
  });
  const pageRef = useRef(page);
  pageRef.current = page;
  const laidOut = useMemo(
    () => syncDadBoxes(ensureDadBoxes(pageRef.current ?? {}), mailWidth),
    [layoutKey, mailWidth]
  );
  const cards = laidOut.flatMap((box) => box.cards);
  const boxWidth = mailWidth;
  const stackHeight = laidOut.reduce((sum, box) => sum + box.height, 0);
  const boxHeight = laidOut.length === 0 ? 240 : Math.max(DAD_MIN_HEIGHT, stackHeight);
  const background = document.theme.backgroundColor || "#ffffff";

  const selected = cards.find((card) => card.id === selectedId) ?? null;
  const workspaceRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const boxesRef = useRef(laidOut);
  const boxSizeRef = useRef({ boxWidth, boxHeight });
  const dropTargetRef = useRef<CardDrop | null>(null);
  const dropFailRef = useRef<"outside" | "space" | "card" | null>(null);
  const deleteContentRef = useRef<() => void>(() => {});
  const nudgeContentRef = useRef<(dx: number, dy: number) => void>(() => {});
  const fieldHistory = useRef(false);
  boxesRef.current = laidOut;
  boxSizeRef.current = { boxWidth, boxHeight };

  const [notice, setNotice] = useState<string | null>(null);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [contentKind, setContentKind] = useState<"box" | "card" | "image" | "text" | "button">("box");
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [boxPiece, setBoxPiece] = useState<{ boxId: string; leafId: string } | null>(null);
  const [contentInsertOpen, setContentInsertOpen] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [insertKind, setInsertKind] = useState<"card" | DadInsertContent | null>(null);
  const [draggingCard, setDraggingCard] = useState(false);
  const [dropPreview, setDropPreview] = useState<DadRect | null>(null);
  const [layoutMode, setLayoutMode] = useState<TileLayoutMode>("all");
  const [guideHoverId, setGuideHoverId] = useState<string | null>(null);
  const [hoveredContentId, setHoveredContentId] = useState<string | null>(null);
  const [hoveredBoxId, setHoveredBoxId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<{
    top: number;
    left?: number;
    width?: number;
    height: number;
    v: number[];
    h: number[];
  } | null>(null);
  const [sizeLabel, setSizeLabel] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [templates, setTemplates] = useState<DadBoxTemplate[]>([]);
  const [templateName, setTemplateName] = useState("");
  const selectedBox =
    laidOut.find((box) => box.cards.some((card) => card.id === selectedId)) ??
    laidOut.find((box) => box.id === selectedBoxId) ??
    null;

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
  } = useZoomPan({ variant: "builder" });
  useCommentHandExclusive(handToolActive, setHandTool);

  useEffect(() => {
    if (handToolActive || spaceHeld) selectComponent(null);
  }, [handToolActive, spaceHeld, selectComponent]);

  useEffect(() => {
    setTemplates(loadDadBoxTemplates());
  }, [document.id]);

  const fitToScreen = useCallback(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const availableW = Math.max(0, el.clientWidth - 96);
    const availableH = Math.max(0, el.clientHeight - 96);
    if (availableW <= 0 || availableH <= 0) return;
    applyFitZoom(Math.min(availableW / boxWidth, availableH / boxHeight));
    resetPan();
  }, [applyFitZoom, boxHeight, boxWidth, resetPan]);

  useEffect(() => {
    if (zoomMode !== "fit") return;
    const id = requestAnimationFrame(() => fitToScreen());
    return () => cancelAnimationFrame(id);
  }, [
    fitToScreen,
    zoomMode,
    designFitNonce,
    document.id,
    document.activePageId,
    boxWidth,
    boxHeight,
  ]);

  const docDelta = useCallback((clientDx: number, clientDy: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    const { boxWidth: width, boxHeight: height } = boxSizeRef.current;
    const sx = rect && rect.width > 0 ? rect.width / width : 1;
    const sy = rect && rect.height > 0 ? rect.height / height : 1;
    return {
      dx: Math.round(clientDx / sx),
      dy: Math.round(clientDy / sy),
    };
  }, []);

  const pointInBox = useCallback((clientX: number, clientY: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return null;
    if (
      clientX < rect.left ||
      clientY < rect.top ||
      clientX > rect.right ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const { boxWidth: width, boxHeight: height } = boxSizeRef.current;
    return {
      x: ((clientX - rect.left) / rect.width) * width,
      y: ((clientY - rect.top) / rect.height) * height,
    };
  }, []);

  useEffect(() => {
    if (!draggingCard) return;
    const body = window.document.body;
    const previous = body.style.cursor;
    body.style.cursor = "move";
    return () => {
      body.style.cursor = previous;
    };
  }, [draggingCard]);

  const previewCardDrop = useCallback(
    (
      at: { x: number; y: number },
      size: { width: number; height: number },
      ignoreCardId?: string
    ): CardDrop | null => {
      const hit = dadBoxAt(boxesRef.current, at.y);
      if (!hit) return null;
      const others = obstacleRects(hit.box, ignoreCardId);
      const slot = findDadCardSlot(
        others,
        hit.box.width,
        hit.box.height,
        size.width,
        size.height,
        { x: at.x - size.width / 2, y: hit.localY - size.height / 2 }
      );
      if (!slot) return null;
      return {
        boxId: hit.box.id,
        rect: { x: slot.x, y: slot.y, width: size.width, height: size.height },
      };
    },
    []
  );

  const applyContentGeometry = useCallback(
    (gesture: ContentGesture, next: DadRect, recordHistory: boolean) => {
      const box = boxesRef.current.find((item) => item.id === gesture.boxId);
      if (!box) return;
      if (gesture.cardId) {
        const card = box.cards.find((item) => item.id === gesture.cardId);
        if (!card) return;
        const area = contentAreaOf(card);
        const board = contentBoard(dadContentRoot(card), area.width, area.height);
        updateEmailDadCard(
          card.id,
          dadContentPatch({
            ...board,
            children: board.children.map((child) =>
              child.id === gesture.leafId ? withContentRect(child, next) : child
            ),
          }),
          { recordHistory }
        );
        return;
      }
      updateEmailDadBox(
        box.id,
        {
          pieces: (box.pieces ?? []).map((piece) =>
            piece.id === gesture.leafId ? withContentRect(piece, next) : piece
          ),
        },
        { recordHistory }
      );
    },
    [updateEmailDadBox, updateEmailDadCard]
  );

  const relocateContent = useCallback(
    (
      gesture: ContentGesture,
      dest: { boxId: string; cardId: string | null; rect: DadRect }
    ) => {
      const sourceBox = boxesRef.current.find((item) => item.id === gesture.boxId);
      if (!sourceBox) return;
      let leaf: DadContentLeaf | undefined;
      const recordHistory = !gesture.recorded;
      if (gesture.cardId) {
        const card = sourceBox.cards.find((item) => item.id === gesture.cardId);
        if (!card) return;
        const area = contentAreaOf(card);
        const board = contentBoard(dadContentRoot(card), area.width, area.height);
        leaf = board.children.find((child) => child.id === gesture.leafId);
        if (!leaf) return;
        const remaining = board.children.filter((child) => child.id !== gesture.leafId);
        const nextRoot: DadContentNode =
          remaining.length === 0
            ? {
                kind: "leaf",
                id: newContentId(),
                type: "placeholder",
                imageSrc: "",
                imageAlt: "",
                text: "",
              }
            : { ...board, children: remaining };
        updateEmailDadCard(card.id, dadContentPatch(nextRoot), { recordHistory });
      } else {
        leaf = sourceBox.pieces?.find((piece) => piece.id === gesture.leafId);
        if (!leaf) return;
        updateEmailDadBox(
          sourceBox.id,
          { pieces: (sourceBox.pieces ?? []).filter((piece) => piece.id !== gesture.leafId) },
          { recordHistory }
        );
      }
      const moved = withContentRect(leaf, dest.rect);
      if (dest.cardId) {
        const destBox = boxesRef.current.find((item) => item.id === dest.boxId);
        const card = destBox?.cards.find((item) => item.id === dest.cardId);
        if (!destBox || !card) return;
        const area = contentAreaOf(card);
        const board = contentBoard(dadContentRoot(card), area.width, area.height);
        const children = board.children.filter(
          (child) =>
            child.id !== moved.id &&
            !(child.type === "placeholder" && fillsBounds(leafRect(child), area.width, area.height))
        );
        updateEmailDadCard(
          card.id,
          dadContentPatch({ ...board, children: [...children, moved] }),
          { recordHistory: false }
        );
        selectComponent(card.id);
        setBoxPiece(null);
      } else {
        const destBox = boxesRef.current.find((item) => item.id === dest.boxId);
        const pieces = (destBox?.pieces ?? []).filter((piece) => piece.id !== moved.id);
        updateEmailDadBox(dest.boxId, { pieces: [...pieces, moved] }, { recordHistory: false });
        selectComponent(null);
        setBoxPiece({ boxId: dest.boxId, leafId: moved.id });
      }
      setSelectedContentId(moved.id);
      setContentKind(contentKindFor(moved.type));
    },
    [selectComponent, updateEmailDadBox, updateEmailDadCard]
  );

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (gesture.kind === "insert") {
        const moved =
          Math.hypot(
            event.clientX - gesture.originX,
            event.clientY - gesture.originY
          ) > 6;
        if (!gesture.active && !moved) return;
        gesture.active = true;
        const at = pointInBox(event.clientX, event.clientY);
        setInserting(true);
        if (!at) {
          dropTargetRef.current = null;
          dropFailRef.current = "outside";
          setDropPreview(null);
          return;
        }
        const hit = dadBoxAt(boxesRef.current, at.y);
        if (!hit) {
          dropTargetRef.current = null;
          dropFailRef.current = "outside";
          setDropPreview(null);
          return;
        }
        const overCard = gesture.content ? cardAtPoint(hit.box, at.x, hit.localY) : null;
        const drop = gesture.content
          ? previewContentDrop(hit.box, at.x, hit.localY, gesture.content)
          : previewCardDrop(at, dadNewCardSize(hit.box.width, hit.box.height));
        dropTargetRef.current = drop;
        dropFailRef.current = drop ? null : overCard ? "card" : "space";
        if (!drop) {
          setDropPreview(null);
          return;
        }
        setDropPreview({
          x: drop.rect.x,
          y: hit.top + drop.rect.y,
          width: drop.rect.width,
          height: drop.rect.height,
        });
        return;
      }

      const { dx, dy } = docDelta(
        event.clientX - gesture.originX,
        event.clientY - gesture.originY
      );

      if (gesture.kind === "boxResize") {
        const height = Math.max(
          DAD_MIN_HEIGHT,
          Math.min(
            1200,
            Math.round(
              gesture.handle === "n"
                ? gesture.startHeight - dy
                : gesture.startHeight + dy
            )
          )
        );
        if (height === gesture.appliedHeight) return;
        updateEmailDadBox(
          gesture.boxId,
          { height },
          { recordHistory: !gesture.recorded }
        );
        gesture.recorded = true;
        gesture.appliedHeight = height;
        return;
      }

      if (gesture.kind === "contentMove" || gesture.kind === "contentResize") {
        const box = boxesRef.current.find((item) => item.id === gesture.boxId);
        const card = gesture.cardId
          ? box?.cards.find((item) => item.id === gesture.cardId)
          : null;
        if (!box || (gesture.cardId && !card)) return;
        const others = card
          ? layoutDadContent(dadContentRoot(card), gesture.boundsWidth, gesture.boundsHeight)
              .filter((piece) => piece.leaf.id !== gesture.leafId)
              .map((piece) => piece.rect)
          : [
              ...box.cards.map(rectOf),
              ...(box.pieces ?? [])
                .filter((piece) => piece.id !== gesture.leafId)
                .map((piece) => leafRect(piece)),
            ];
        const resized =
          gesture.kind === "contentResize" && gesture.handle
            ? resizeContentPiece(
                gesture.start,
                gesture.handle,
                dx,
                dy,
                others,
                gesture.boundsWidth,
                gesture.boundsHeight
              )
            : null;
        const desired = resized ?? {
          x: gesture.start.x + dx,
          y: gesture.start.y + dy,
          width: gesture.start.width,
          height: gesture.start.height,
        };
        const snapped =
          gesture.kind === "contentResize" && gesture.handle
            ? snapDadResize(
                desired,
                gesture.handle,
                gesture.boundsWidth,
                gesture.boundsHeight,
                others
              )
            : snapDadCard(desired, gesture.boundsWidth, gesture.boundsHeight, others);
        const snappedFits = contentFits(
          snapped.rect,
          others,
          gesture.boundsWidth,
          gesture.boundsHeight
        );
        const next = snappedFits
          ? snapped.rect
          : resized ??
            moveContentPiece(
              gesture.start,
              dx,
              dy,
              others,
              gesture.boundsWidth,
              gesture.boundsHeight
            );
        let boxTop = 0;
        for (const item of boxesRef.current) {
          if (item.id === gesture.boxId) break;
          boxTop += item.height;
        }
        setSnapGuides(
          snappedFits && (snapped.guides.v.length > 0 || snapped.guides.h.length > 0)
            ? {
                top: boxTop + gesture.originTop,
                left: gesture.originLeft,
                width: gesture.boundsWidth,
                height: gesture.boundsHeight,
                v: snapped.guides.v,
                h: snapped.guides.h,
              }
            : null
        );
        if (
          next.x !== gesture.applied.x ||
          next.y !== gesture.applied.y ||
          next.width !== gesture.applied.width ||
          next.height !== gesture.applied.height
        ) {
          applyContentGeometry(gesture, next, !gesture.recorded);
          gesture.recorded = true;
          gesture.applied = next;
        }
        if (gesture.kind === "contentResize") {
          const artboardY = boxTop + gesture.originTop + next.y;
          setSizeLabel({
            left: gesture.originLeft + next.x + next.width / 2,
            top: artboardY >= 28 ? artboardY - 24 : artboardY + 8,
            width: next.width,
            height: next.height,
          });
          return;
        }
        const at = pointInBox(event.clientX, event.clientY);
        const hit = at ? dadBoxAt(boxesRef.current, at.y) : null;
        const targetCard = at && hit ? cardAtPoint(hit.box, at.x, hit.localY) : null;
        const staying =
          !at ||
          !hit ||
          (targetCard && targetCard.id === gesture.cardId) ||
          (!targetCard && gesture.cardId === null && hit.box.id === gesture.boxId);
        if (staying || !at || !hit) {
          setDropPreview(null);
          return;
        }
        const size = gesture.applied;
        if (targetCard) {
          const area = contentAreaOf(targetCard);
          const slot = findContentSlot(
            placedObstacles(dadContentRoot(targetCard), area.width, area.height),
            area.width,
            area.height,
            size.width,
            size.height,
            {
              x: at.x - area.x - size.width / 2,
              y: hit.localY - area.y - size.height / 2,
            }
          );
          setDropPreview(
            slot
              ? {
                  x: area.x + slot.x,
                  y: hit.top + area.y + slot.y,
                  width: slot.width,
                  height: slot.height,
                }
              : null
          );
          return;
        }
        const slot = findContentSlot(
          [
            ...hit.box.cards.map(rectOf),
            ...(hit.box.pieces ?? [])
              .filter(
                (piece) =>
                  !(
                    gesture.cardId === null &&
                    hit.box.id === gesture.boxId &&
                    piece.id === gesture.leafId
                  )
              )
              .map((piece) => leafRect(piece)),
          ],
          hit.box.width,
          hit.box.height,
          size.width,
          size.height,
          { x: at.x - size.width / 2, y: hit.localY - size.height / 2 }
        );
        setDropPreview(
          slot
            ? {
                x: slot.x,
                y: hit.top + slot.y,
                width: slot.width,
                height: slot.height,
              }
            : null
        );
        return;
      }

      if (gesture.kind === "move") {
        const box = boxesRef.current.find((item) => item.id === gesture.boxId);
        const others = box ? obstacleRects(box, gesture.id) : [];
        const desired = {
          x: gesture.start.x + dx,
          y: gesture.start.y + dy,
          width: gesture.start.width,
          height: gesture.start.height,
        };
        const snapped = snapDadCard(
          desired,
          gesture.boxWidth,
          gesture.boxHeight,
          others
        );
        const snappedFits = cardFits(
          snapped.rect,
          others,
          gesture.boxWidth,
          gesture.boxHeight
        );
        const next = snappedFits
          ? snapped.rect
          : moveDadCard(
              gesture.start,
              dx,
              dy,
              others,
              gesture.boxWidth,
              gesture.boxHeight
            );
        let boxTop = 0;
        for (const item of boxesRef.current) {
          if (item.id === gesture.boxId) break;
          boxTop += item.height;
        }
        setSnapGuides(
          snappedFits && (snapped.guides.v.length > 0 || snapped.guides.h.length > 0)
            ? {
                top: boxTop,
                height: gesture.boxHeight,
                v: snapped.guides.v,
                h: snapped.guides.h,
              }
            : null
        );
        if (
          next.x !== gesture.applied.x ||
          next.y !== gesture.applied.y ||
          next.width !== gesture.applied.width ||
          next.height !== gesture.applied.height
        ) {
          updateEmailDadCard(gesture.id, next, {
            recordHistory: !gesture.recorded,
          });
          gesture.recorded = true;
          gesture.applied = next;
        }
        const at = pointInBox(event.clientX, event.clientY);
        const hit = at ? dadBoxAt(boxesRef.current, at.y) : null;
        if (!at || !hit || hit.box.id === gesture.boxId) {
          dropTargetRef.current = null;
          setDropPreview(null);
          return;
        }
        setSnapGuides(null);
        const drop = previewCardDrop(
          at,
          { width: gesture.applied.width, height: gesture.applied.height },
          gesture.id
        );
        dropTargetRef.current = drop;
        setDropPreview(
          drop
            ? {
                x: drop.rect.x,
                y: hit.top + drop.rect.y,
                width: drop.rect.width,
                height: drop.rect.height,
              }
            : null
        );
        return;
      }

      if (gesture.kind !== "resize") return;
      const box = boxesRef.current.find((item) => item.id === gesture.boxId);
      const others = box ? obstacleRects(box, gesture.id) : [];
      const resized = resizeDadCard(
        gesture.start,
        gesture.handle,
        dx,
        dy,
        others,
        gesture.boxWidth,
        gesture.boxHeight
      );
      const snapped = snapDadResize(
        resized,
        gesture.handle,
        gesture.boxWidth,
        gesture.boxHeight,
        others
      );
      const snappedFits = cardFits(
        snapped.rect,
        others,
        gesture.boxWidth,
        gesture.boxHeight
      );
      const next = snappedFits ? snapped.rect : resized;
      let boxTop = 0;
      for (const item of boxesRef.current) {
        if (item.id === gesture.boxId) break;
        boxTop += item.height;
      }
      setSnapGuides(
        snappedFits && (snapped.guides.v.length > 0 || snapped.guides.h.length > 0)
          ? {
              top: boxTop,
              height: gesture.boxHeight,
              v: snapped.guides.v,
              h: snapped.guides.h,
            }
          : null
      );
      if (
        next.x === gesture.applied.x &&
        next.y === gesture.applied.y &&
        next.width === gesture.applied.width &&
        next.height === gesture.applied.height
      ) {
        return;
      }
      updateEmailDadCard(gesture.id, next, { recordHistory: !gesture.recorded });
      gesture.recorded = true;
      gesture.applied = next;
      setSizeLabel(sizeLabelPlacement(boxesRef.current, gesture.boxId, next));
    };

    const onUp = (event: PointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      gestureRef.current = null;
      setDraggingCard(false);
      setSnapGuides(null);
      setSizeLabel(null);
      if (gesture.kind === "insert") {
        const shouldDrop = gesture.active;
        const target = dropTargetRef.current;
        const fail = dropFailRef.current;
        dropTargetRef.current = null;
        dropFailRef.current = null;
        setInserting(false);
        setInsertKind(null);
        setDropPreview(null);
        if (!shouldDrop || !target) {
          if (shouldDrop) {
            setNotice(
              gesture.content
                ? fail === "card"
                  ? "No open space in this card"
                  : fail === "space"
                    ? "No open space in this box"
                    : "Drop the content on a box"
                : fail === "space"
                  ? "No open space in this box"
                  : "Drop the card on a box"
            );
          }
          return;
        }
        if (target.content) {
          const box = boxesRef.current.find((item) => item.id === target.boxId);
          if (!box) return;
          const leaf = makeContentLeaf(target.content, target.local ?? target.rect);
          if (target.cardId && target.local) {
            const card = box.cards.find((item) => item.id === target.cardId);
            if (!card) return;
            const area = contentAreaOf(card);
            const board = contentBoard(dadContentRoot(card), area.width, area.height);
            const children = board.children.filter(
              (child) =>
                !(child.type === "placeholder" && fillsBounds(leafRect(child), area.width, area.height))
            );
            updateEmailDadCard(
              card.id,
              dadContentPatch({ ...board, children: [...children, leaf] })
            );
            selectComponent(card.id);
            setBoxPiece(null);
          } else {
            updateEmailDadBox(box.id, { pieces: [...(box.pieces ?? []), leaf] });
            selectComponent(null);
            setBoxPiece({ boxId: box.id, leafId: leaf.id });
          }
          setSelectedContentId(leaf.id);
          setContentKind(target.content);
          return;
        }
        addEmailDadCardInBox(target.boxId, target.rect);
        setContentKind("card");
        setBoxPiece(null);
        return;
      }
      if (gesture.kind === "contentMove" || gesture.kind === "contentResize") {
        setDropPreview(null);
        if (gesture.kind === "contentResize") return;
        const at = pointInBox(event.clientX, event.clientY);
        const hit = at ? dadBoxAt(boxesRef.current, at.y) : null;
        if (!at || !hit) return;
        const card = cardAtPoint(hit.box, at.x, hit.localY);
        const staying =
          (card && card.id === gesture.cardId) ||
          (!card && gesture.cardId === null && hit.box.id === gesture.boxId);
        if (staying) return;
        const size = gesture.applied;
        if (card) {
          const area = contentAreaOf(card);
          const local = findContentSlot(
            placedObstacles(dadContentRoot(card), area.width, area.height),
            area.width,
            area.height,
            size.width,
            size.height,
            {
              x: at.x - area.x - size.width / 2,
              y: hit.localY - area.y - size.height / 2,
            }
          );
          if (!local) {
            setNotice("No open space in this card");
            return;
          }
          relocateContent(gesture, { boxId: hit.box.id, cardId: card.id, rect: local });
          return;
        }
        const local = findContentSlot(
          [
            ...hit.box.cards.map(rectOf),
            ...(hit.box.pieces ?? [])
              .filter(
                (piece) =>
                  !(
                    gesture.cardId === null &&
                    hit.box.id === gesture.boxId &&
                    piece.id === gesture.leafId
                  )
              )
              .map((piece) => leafRect(piece)),
          ],
          hit.box.width,
          hit.box.height,
          size.width,
          size.height,
          { x: at.x - size.width / 2, y: hit.localY - size.height / 2 }
        );
        if (!local) {
          setNotice("No open space in this box");
          return;
        }
        relocateContent(gesture, { boxId: hit.box.id, cardId: null, rect: local });
        return;
      }
      if (gesture.kind === "move") {
        const target = dropTargetRef.current;
        dropTargetRef.current = null;
        setDropPreview(null);
        const at = pointInBox(event.clientX, event.clientY);
        const hit = at ? dadBoxAt(boxesRef.current, at.y) : null;
        if (hit && hit.box.id !== gesture.boxId && !target) {
          setNotice("No open space in this box");
          return;
        }
        if (!target || !hit || hit.box.id !== target.boxId || target.boxId === gesture.boxId) {
          return;
        }
        placeEmailDadCard(gesture.id, target.boxId, target.rect);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [
    addEmailDadCardInBox,
    applyContentGeometry,
    docDelta,
    placeEmailDadCard,
    pointInBox,
    previewCardDrop,
    relocateContent,
    selectComponent,
    updateEmailDadBox,
    updateEmailDadCard,
  ]);

  useEffect(() => {
    if (!selectedId) setInspectorCollapsed(false);
  }, [selectedId]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 1800);
    return () => window.clearTimeout(id);
  }, [notice]);

  const deleteBox = useCallback(
    (boxId: string) => {
      const boxes = boxesRef.current;
      const index = boxes.findIndex((box) => box.id === boxId);
      if (index < 0) return;
      removeEmailDadBox(boxId);
      const neighbor = boxes[index + 1] ?? boxes[index - 1] ?? null;
      setSelectedBoxId(neighbor?.id ?? null);
      setContentKind(neighbor ? "box" : "card");
      selectComponent(null);
      setSelectedContentId(null);
      setBoxPiece(null);
      setContentInsertOpen(false);
    },
    [removeEmailDadBox, selectComponent]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (typing) return;

      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (previewMode) return;
      if (event.key === "Escape") {
        selectComponent(null);
        setSelectedContentId(null);
        setSelectedBoxId(null);
        setBoxPiece(null);
        setContentInsertOpen(false);
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedContentId || boxPiece) {
          event.preventDefault();
          deleteContentRef.current();
          return;
        }
        if (contentKind === "box" && selectedBox) {
          event.preventDefault();
          deleteBox(selectedBox.id);
          return;
        }
      }
      if (!selected || !selectedBox) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        const boxId = selectedBox.id;
        removeEmailDadCard(selected.id);
        setSelectedBoxId(boxId);
        setContentKind("box");
        setSelectedContentId(null);
        setBoxPiece(null);
        return;
      }
      const step = event.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;
      if (event.key === "ArrowLeft") dx = -step;
      if (event.key === "ArrowRight") dx = step;
      if (event.key === "ArrowUp") dy = -step;
      if (event.key === "ArrowDown") dy = step;
      if (dx === 0 && dy === 0) return;
      event.preventDefault();
      if (selectedContentId || boxPiece) {
        nudgeContentRef.current(dx, dy);
        return;
      }
      const others = obstacleRects(selectedBox, selected.id);
      const next = moveDadCard(
        rectOf(selected),
        dx,
        dy,
        others,
        selectedBox.width,
        selectedBox.height
      );
      if (next.x === selected.x && next.y === selected.y) return;
      updateEmailDadCard(selected.id, {
        x: next.x,
        y: next.y,
        width: next.width,
        height: next.height,
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    cards,
    boxPiece,
    contentKind,
    deleteBox,
    previewMode,
    redo,
    removeEmailDadCard,
    selectComponent,
    selected,
    selectedBox,
    selectedContentId,
    undo,
    updateEmailDadCard,
  ]);

  const beginMove = (event: ReactPointerEvent, card: EmailDadCard, box: EmailDadBox) => {
    if (previewMode || blockElementInteraction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    selectComponent(card.id);
    setBoxPiece(null);
    setDraggingCard(true);
    gestureRef.current = {
      kind: "move",
      id: card.id,
      boxId: box.id,
      boxWidth: box.width,
      boxHeight: box.height,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      start: rectOf(card),
      applied: rectOf(card),
      recorded: false,
    };
  };

  const beginResize = (
    event: ReactPointerEvent,
    card: EmailDadCard,
    box: EmailDadBox,
    handle: DadHandle
  ) => {
    if (previewMode || blockElementInteraction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    selectComponent(card.id);
    setBoxPiece(null);
    setSizeLabel(sizeLabelPlacement(boxesRef.current, box.id, rectOf(card)));
    gestureRef.current = {
      kind: "resize",
      id: card.id,
      boxId: box.id,
      boxWidth: box.width,
      boxHeight: box.height,
      handle,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      start: rectOf(card),
      applied: rectOf(card),
      recorded: false,
    };
  };

  const beginBoxResize = (
    event: ReactPointerEvent,
    box: EmailDadBox,
    handle: "n" | "s"
  ) => {
    if (previewMode || blockElementInteraction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setContentKind("box");
    setSelectedContentId(null);
    setContentInsertOpen(false);
    gestureRef.current = {
      kind: "boxResize",
      boxId: box.id,
      handle,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      startHeight: box.height,
      appliedHeight: box.height,
      recorded: false,
    };
  };

  const selectBox = (boxId: string) => {
    const box = boxesRef.current.find((item) => item.id === boxId);
    setSelectedBoxId(boxId);
    setContentKind("box");
    setSelectedContentId(null);
    setBoxPiece(null);
    setContentInsertOpen(false);
    selectComponent(box?.cards[0]?.id ?? null);
  };

  const beginInsert = (event: ReactPointerEvent, content: DadInsertContent | null = null) => {
    if (previewMode || blockElementInteraction || event.button !== 0) return;
    event.preventDefault();
    dropFailRef.current = null;
    setInsertKind(content ?? "card");
    gestureRef.current = {
      kind: "insert",
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      active: false,
      content,
    };
  };

  const contentKindFor = (type: DadContentLeaf["type"]): "card" | "image" | "text" | "button" =>
    type === "image" || type === "text" || type === "button" ? type : "card";

  const beginContentMove = (
    event: ReactPointerEvent,
    box: EmailDadBox,
    card: EmailDadCard | null,
    leafId: string,
    rect: DadRect
  ) => {
    if (previewMode || blockElementInteraction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const area = card
      ? contentAreaOf(card)
      : { x: 0, y: 0, width: box.width, height: box.height };
    if (card) {
      selectComponent(card.id);
      setBoxPiece(null);
    } else {
      selectComponent(null);
      setBoxPiece({ boxId: box.id, leafId });
    }
    const leaf = card
      ? contentBoard(dadContentRoot(card), area.width, area.height).children.find(
          (child) => child.id === leafId
        )
      : box.pieces?.find((piece) => piece.id === leafId);
    setSelectedContentId(leafId);
    setContentKind(contentKindFor(leaf?.type ?? "placeholder"));
    setContentInsertOpen(false);
    setDraggingCard(true);
    gestureRef.current = {
      kind: "contentMove",
      cardId: card?.id ?? null,
      boxId: box.id,
      leafId,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      start: rect,
      applied: rect,
      recorded: false,
      boundsWidth: area.width,
      boundsHeight: area.height,
      originLeft: area.x,
      originTop: area.y,
    };
  };

  const beginContentResize = (
    event: ReactPointerEvent,
    box: EmailDadBox,
    card: EmailDadCard | null,
    leafId: string,
    rect: DadRect,
    handle: DadHandle
  ) => {
    if (previewMode || blockElementInteraction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const area = card
      ? contentAreaOf(card)
      : { x: 0, y: 0, width: box.width, height: box.height };
    setSizeLabel(
      sizeLabelPlacement(boxesRef.current, box.id, {
        x: area.x + rect.x,
        y: area.y + rect.y,
        width: rect.width,
        height: rect.height,
      })
    );
    gestureRef.current = {
      kind: "contentResize",
      cardId: card?.id ?? null,
      boxId: box.id,
      leafId,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      start: rect,
      applied: rect,
      recorded: false,
      handle,
      boundsWidth: area.width,
      boundsHeight: area.height,
      originLeft: area.x,
      originTop: area.y,
    };
  };

  const patchField = (id: string, patch: Partial<EmailDadCard>) => {
    updateEmailDadCard(id, patch, { recordHistory: !fieldHistory.current });
    fieldHistory.current = true;
  };

  const looseBox = boxPiece ? laidOut.find((box) => box.id === boxPiece.boxId) ?? null : null;
  const looseLeaf = looseBox?.pieces?.find((piece) => piece.id === boxPiece?.leafId) ?? null;
  const contentRoot = selected ? dadContentRoot(selected) : null;
  const selectedLeaf = looseLeaf
    ? looseLeaf
    : selected && selectedContentId && contentRoot
      ? findDadContentLeaf(contentRoot, selectedContentId)
      : null;
  const contentView = looseLeaf
    ? pieceViewCard(looseLeaf, background)
    : selected && selectedLeaf
      ? leafAsCard(selected, selectedLeaf)
      : selected;

  const patchContent = (patch: Partial<EmailDadCard>) => {
    if (looseLeaf && looseBox) {
      const nextLeaf: DadContentLeaf = {
        ...looseLeaf,
        type:
          patch.contentType === "image" ||
          patch.contentType === "text" ||
          patch.contentType === "button"
            ? patch.contentType
            : looseLeaf.type,
        imageSrc: patch.imageSrc !== undefined ? patch.imageSrc : looseLeaf.imageSrc,
        imageAlt: patch.imageAlt !== undefined ? patch.imageAlt : looseLeaf.imageAlt,
        text: patch.text !== undefined ? patch.text : looseLeaf.text,
        href: patch.href !== undefined ? patch.href : looseLeaf.href,
        buttonColor: patch.buttonColor !== undefined ? patch.buttonColor : looseLeaf.buttonColor,
        textColor: patch.textColor !== undefined ? patch.textColor : looseLeaf.textColor,
        imageContent:
          patch.imageContent !== undefined ? patch.imageContent : looseLeaf.imageContent,
        textContent:
          patch.textContent !== undefined ? patch.textContent : looseLeaf.textContent,
      };
      updateEmailDadBox(
        looseBox.id,
        {
          pieces: (looseBox.pieces ?? []).map((piece) =>
            piece.id === nextLeaf.id ? nextLeaf : piece
          ),
        },
        { recordHistory: !fieldHistory.current }
      );
      fieldHistory.current = true;
      setContentKind(contentKindFor(nextLeaf.type));
      return;
    }
    if (!selected) return;
    if (!selected.content || !selectedLeaf || !contentRoot) {
      patchField(selected.id, patch);
      return;
    }
    const nextLeaf: DadContentLeaf = {
      ...selectedLeaf,
      type:
        patch.contentType === "image" ||
        patch.contentType === "text" ||
        patch.contentType === "button"
          ? patch.contentType
          : selectedLeaf.type,
      imageSrc: patch.imageSrc !== undefined ? patch.imageSrc : selectedLeaf.imageSrc,
      imageAlt: patch.imageAlt !== undefined ? patch.imageAlt : selectedLeaf.imageAlt,
      text: patch.text !== undefined ? patch.text : selectedLeaf.text,
      href: patch.href !== undefined ? patch.href : selectedLeaf.href,
      buttonColor: patch.buttonColor !== undefined ? patch.buttonColor : selectedLeaf.buttonColor,
      textColor: patch.textColor !== undefined ? patch.textColor : selectedLeaf.textColor,
      imageContent:
        patch.imageContent !== undefined ? patch.imageContent : selectedLeaf.imageContent,
      textContent:
        patch.textContent !== undefined ? patch.textContent : selectedLeaf.textContent,
    };
    patchField(selected.id, dadContentPatch(replaceDadContentLeaf(contentRoot, nextLeaf)));
  };

  const focusContent = (root: DadContentNode, focusId: string) => {
    if (!selected) return;
    const patch = dadContentPatch(root);
    fieldHistory.current = false;
    patchField(selected.id, patch);
    if (patch.content) {
      const leaf = findDadContentLeaf(patch.content, focusId);
      setSelectedContentId(focusId);
      setContentKind(contentKindFor(leaf?.type ?? "placeholder"));
      return;
    }
    setSelectedContentId(`${selected.id}:content`);
    setContentKind(
      patch.contentType === "image" ? "image" : patch.contentType === "text" ? "text" : "card"
    );
  };

  const placeContent = (place: DadContentPlace) => {
    if (looseLeaf && looseBox && boxPiece) {
      const bounds = { width: looseBox.width, height: looseBox.height };
      const root: DadContentNode = {
        kind: "board",
        id: looseBox.id,
        children: looseBox.pieces ?? [],
      };
      const placed =
        place === "full-above" ||
        place === "full-below" ||
        place === "full-left" ||
        place === "full-right"
          ? insertDadContentBand(root, looseLeaf.id, place, bounds)
          : insertDadContent(root, looseLeaf.id, place, bounds);
      const pieces = placed?.root.kind === "board" ? placed.root.children : null;
      const cards = looseBox.cards.map(rectOf);
      const fits =
        pieces?.every((piece) =>
          contentFits(
            leafRect(piece),
            [
              ...cards,
              ...pieces.filter((item) => item.id !== piece.id).map((item) => leafRect(item)),
            ],
            bounds.width,
            bounds.height
          )
        ) ?? false;
      if (!placed || !pieces || !fits) {
        setNotice("No open space for this content");
        return;
      }
      updateEmailDadBox(looseBox.id, { pieces });
      setBoxPiece({ boxId: looseBox.id, leafId: placed.leafId });
      setSelectedContentId(placed.leafId);
      setContentKind("card");
      setContentInsertOpen(false);
      return;
    }
    if (!selected || !selectedContentId) return;
    const metrics = dadCardMetrics(selected.width, selected.height, selected);
    const bounds = { width: metrics.contentWidth, height: metrics.contentHeight };
    const root = dadContentRoot(selected);
    const placed =
      place === "full-above" ||
      place === "full-below" ||
      place === "full-left" ||
      place === "full-right"
        ? insertDadContentBand(root, selectedContentId, place, bounds)
        : insertDadContent(root, selectedContentId, place, bounds);
    if (!placed) {
      setNotice("No open space for this content");
      return;
    }
    focusContent(placed.root, placed.leafId);
    setContentInsertOpen(false);
  };

  const deleteContent = () => {
    if (looseLeaf && looseBox && boxPiece) {
      updateEmailDadBox(looseBox.id, {
        pieces: (looseBox.pieces ?? []).filter((piece) => piece.id !== boxPiece.leafId),
      });
      setBoxPiece(null);
      setSelectedContentId(null);
      setContentInsertOpen(false);
      return;
    }
    if (selected && selectedBox && cardIsEmptyPrompt(selected)) {
      const boxId = selectedBox.id;
      removeEmailDadCard(selected.id);
      setSelectedBoxId(boxId);
      setContentKind("box");
      setSelectedContentId(null);
      setBoxPiece(null);
      setContentInsertOpen(false);
      return;
    }
    if (!selected || !selectedContentId) return;
    const removed = removeDadContent(dadContentRoot(selected), selectedContentId);
    if (!removed) return;
    focusContent(removed.root, removed.focusId);
    setContentInsertOpen(false);
  };

  const setContentType = (type: "image" | "text" | "button") => {
    const apply = (piece: DadContentLeaf): DadContentLeaf => {
      if (type !== "button") return { ...piece, type };
      return {
        ...piece,
        type,
        text: piece.type === "text" && piece.text.trim() ? piece.text : piece.text.trim() || DAD_BUTTON_LABEL,
        buttonColor: piece.buttonColor || DAD_BUTTON_BACKGROUND,
        textColor: piece.textColor || DAD_BUTTON_TEXT,
        href: piece.href ?? "",
      };
    };
    if (looseLeaf && looseBox) {
      const pieces = (looseBox.pieces ?? []).map((piece) =>
        piece.id === looseLeaf.id ? apply(piece) : piece
      );
      updateEmailDadBox(looseBox.id, { pieces });
      setContentKind(type);
      return;
    }
    if (!selected || !selectedLeaf) return;
    const root = dadContentRoot(selected);
    const next = replaceDadContentLeaf(root, apply(selectedLeaf));
    focusContent(next, selectedLeaf.id);
  };

  const contentBands =
    looseLeaf && looseBox
      ? dadContentBands(
          { kind: "board", id: looseBox.id, children: looseBox.pieces ?? [] },
          looseLeaf.id
        )
      : selected && selectedContentId && contentRoot
        ? dadContentBands(contentRoot, selectedContentId)
        : { fullWidth: false, fullHeight: false };

  deleteContentRef.current = deleteContent;
  nudgeContentRef.current = (dx, dy) => {
    if (looseLeaf && looseBox) {
      const others = [
        ...looseBox.cards.map(rectOf),
        ...(looseBox.pieces ?? [])
          .filter((piece) => piece.id !== looseLeaf.id)
          .map((piece) => leafRect(piece)),
      ];
      const next = moveContentPiece(
        leafRect(looseLeaf),
        dx,
        dy,
        others,
        looseBox.width,
        looseBox.height
      );
      if (next.x === (looseLeaf.x ?? 0) && next.y === (looseLeaf.y ?? 0)) return;
      updateEmailDadBox(looseBox.id, {
        pieces: (looseBox.pieces ?? []).map((piece) =>
          piece.id === looseLeaf.id ? withContentRect(piece, next) : piece
        ),
      });
      return;
    }
    if (!selected || !selectedContentId) return;
    const area = contentAreaOf(selected);
    const board = contentBoard(dadContentRoot(selected), area.width, area.height);
    const self = board.children.find((child) => child.id === selectedContentId);
    if (!self) return;
    const others = board.children
      .filter((child) => child.id !== self.id)
      .map((child) => leafRect(child));
    const next = moveContentPiece(leafRect(self), dx, dy, others, area.width, area.height);
    if (next.x === self.x && next.y === self.y) return;
    updateEmailDadCard(
      selected.id,
      dadContentPatch({
        ...board,
        children: board.children.map((child) =>
          child.id === self.id ? withContentRect(child, next) : child
        ),
      })
    );
  };

  useEffect(() => {
    if (!selectedContentId) setContentInsertOpen(false);
  }, [selectedContentId]);

  useEffect(() => {
    if (!contentInsertOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContentInsertOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contentInsertOpen]);

  const panelKind: "box" | "placeholder" | "image" | "text" | "button" | "card" =
    contentKind === "box"
      ? "box"
      : selectedLeaf
        ? selectedLeaf.type === "placeholder"
          ? "placeholder"
          : selectedLeaf.type
        : contentKind === "image"
          ? "image"
          : contentKind === "text"
            ? "text"
            : contentKind === "button"
              ? "button"
              : selected && dadCardMode(selected) === "placeholder"
                ? "placeholder"
                : "card";

  const showInspector = Boolean(selected || looseLeaf || (panelKind === "box" && selectedBox));

  return (
    <div ref={chromeRef} className="relative flex h-full min-h-0 min-w-0 flex-1">
      <div
        ref={workspaceRef}
        className={`builder-stage relative min-h-0 min-w-0 flex-1 overflow-hidden ${cursorClass} ${
          handToolActive || spaceHeld || isPanning ? "**:cursor-grab!" : ""
        } ${isPanning ? "**:cursor-grabbing!" : ""}`}
        {...panHandlers}
        onPointerDownCapture={panHandlers.onPointerDown}
        onClick={() => {
          if (consumeDidPan() || isPanning || handToolActive || spaceHeld) return;
          if (!previewMode) {
            selectComponent(null);
            setSelectedContentId(null);
            setSelectedBoxId(null);
            setBoxPiece(null);
            setContentInsertOpen(false);
          }
        }}
        onContextMenu={(event) => {
          if (spaceHeld || handToolActive || isPanning) event.preventDefault();
        }}
      >
        {!previewMode && contentInsertOpen && selectedLeaf && (
          <ContentInsertPanel
            fullWidth={contentBands.fullWidth}
            fullHeight={contentBands.fullHeight}
            onClose={() => setContentInsertOpen(false)}
            onPlace={placeContent}
          />
        )}

        {!previewMode && selectedLeaf && contentKind !== "box" && (
          <ContentNavBar
            leaf={selectedLeaf}
            zoom={zoom}
            onInsert={() => setContentInsertOpen(true)}
            onDelete={deleteContent}
            onSetType={setContentType}
          />
        )}

        {!previewMode && !contentInsertOpen && (
          <div className="absolute left-4 top-4 z-30 flex w-[200px] flex-col gap-3">
          <button
            type="button"
            className={`w-full shrink-0 cursor-move overflow-hidden rounded-lg border bg-white text-left shadow-md ${
              blockElementInteraction ? "pointer-events-none" : ""
            } ${
              inserting && insertKind === "card"
                ? "border-blue-400 ring-2 ring-blue-400/40"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
            onPointerDown={(event) => {
              event.stopPropagation();
              beginInsert(event);
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-center bg-zinc-100 px-2 text-center text-[11px] text-zinc-500">
              Card
            </div>
            <div className="px-2.5 py-2">
              <p className="text-[12px] font-medium text-zinc-900">Card</p>
              <p className="text-[11px] text-zinc-500">Drag into a box</p>
            </div>
          </button>
          <button
            type="button"
            className={`w-full shrink-0 cursor-move overflow-hidden rounded-lg border bg-white text-left shadow-md ${
              blockElementInteraction ? "pointer-events-none" : ""
            } ${
              inserting && insertKind === "text"
                ? "border-blue-400 ring-2 ring-blue-400/40"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
            onPointerDown={(event) => {
              event.stopPropagation();
              beginInsert(event, "text");
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-10 items-center justify-center gap-1.5 bg-zinc-100 px-2 text-[11px] text-zinc-500">
              <Type size={13} />
              Text
            </div>
            <div className="px-2.5 py-2">
              <p className="text-[12px] font-medium text-zinc-900">Text</p>
              <p className="text-[11px] text-zinc-500">Drag onto a card or box</p>
            </div>
          </button>
          <button
            type="button"
            className={`w-full shrink-0 cursor-move overflow-hidden rounded-lg border bg-white text-left shadow-md ${
              blockElementInteraction ? "pointer-events-none" : ""
            } ${
              inserting && insertKind === "image"
                ? "border-blue-400 ring-2 ring-blue-400/40"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
            onPointerDown={(event) => {
              event.stopPropagation();
              beginInsert(event, "image");
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-10 items-center justify-center gap-1.5 bg-zinc-100 px-2 text-[11px] text-zinc-500">
              <ImageIcon size={13} />
              Image
            </div>
            <div className="px-2.5 py-2">
              <p className="text-[12px] font-medium text-zinc-900">Image</p>
              <p className="text-[11px] text-zinc-500">Drag onto a card or box</p>
            </div>
          </button>
          <button
            type="button"
            className={`w-full shrink-0 cursor-move overflow-hidden rounded-lg border bg-white text-left shadow-md ${
              blockElementInteraction ? "pointer-events-none" : ""
            } ${
              inserting && insertKind === "button"
                ? "border-blue-400 ring-2 ring-blue-400/40"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
            onPointerDown={(event) => {
              event.stopPropagation();
              beginInsert(event, "button");
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-10 items-center justify-center bg-zinc-100 px-2">
              <span className="rounded-md bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-white">
                {DAD_BUTTON_LABEL}
              </span>
            </div>
            <div className="px-2.5 py-2">
              <p className="text-[12px] font-medium text-zinc-900">CTA</p>
              <p className="text-[11px] text-zinc-500">Drag onto a card or box</p>
            </div>
          </button>
          <div className="flex max-h-64 flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-md">
            <div className="flex items-center gap-1.5 border-b border-zinc-100 px-2.5 py-2">
              <LayoutTemplate size={13} className="text-zinc-400" />
              <span className="text-[12px] font-medium text-zinc-900">Templates</span>
            </div>
            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-2">
              {templates.length === 0 ? (
                <p className="px-1 py-2 text-[11px] leading-snug text-zinc-500">
                  Select B on a box, then save it here to reuse.
                </p>
              ) : (
                <ul className="space-y-1">
                  {templates.map((template) => (
                    <li
                      key={template.id}
                      className="flex items-center gap-1 rounded-md px-1 py-1 hover:bg-zinc-50"
                    >
                      <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-800">
                        {template.name}
                      </span>
                      <button
                        type="button"
                        className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                        onClick={() => {
                          addEmailDadBox(selected?.id ?? null, "below", template.box);
                          setContentKind("box");
                          setSelectedContentId(null);
                          setContentInsertOpen(false);
                        }}
                      >
                        Insert
                      </button>
                      <button
                        type="button"
                        title="Delete template"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        onClick={() => setTemplates(deleteDadBoxTemplate(template.id))}
                      >
                        <Trash2 size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          </div>
        )}

        {notice && (
          <p className="absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-full bg-zinc-900 px-3 py-1 text-xs text-white">
            {notice}
          </p>
        )}

        <div className="flex h-full w-full items-center justify-center">
          <div
            className="flex-shrink-0"
            style={{
              width: boxWidth * zoom,
              height: boxHeight * zoom,
              ...contentStyle(),
            }}
          >
            <div
              ref={boxRef}
              className={`relative origin-top-left shadow-md ${
                inserting ? "ring-2 ring-blue-400 ring-offset-2" : ""
              }`}
              style={{
                width: boxWidth,
                height: boxHeight,
                transform: `scale(${zoom})`,
                background,
                pointerEvents: blockElementInteraction ? "none" : undefined,
              }}
              onPointerDown={(event) => {
                if (blockElementInteraction) return;
                event.stopPropagation();
                if (event.target === event.currentTarget && !previewMode) {
                  selectComponent(null);
                }
              }}
              onClick={(event) => event.stopPropagation()}
            >
              {laidOut.length === 0 ? (
                <button
                  type="button"
                  onClick={() => addEmailDadBox(null, "below")}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 border border-dashed border-zinc-300 bg-white text-[13px] font-medium text-zinc-600 hover:bg-zinc-50"
                >
                  <Plus size={16} />
                  Add box
                </button>
              ) : null}
              {(() => {
                let stackTop = 0;
                return laidOut.map((box) => {
                const boxTop = stackTop;
                stackTop += box.height;
                const boxActive =
                  !previewMode &&
                  (box.cards.some((card) => card.id === selectedId) ||
                    (!selectedId && selectedBoxId === box.id));
                const showGrid = layoutShowsGrid(layoutMode);
                const showBoxBadge = layoutShowsBadges(
                  layoutMode,
                  hoveredBoxId === box.id
                );
                const guideCard = box.cards[0];
                return (
                  <div
                    key={box.id}
                    className={`absolute pointer-events-auto ${
                      boxActive && contentKind === "box" ? "ring-2 ring-blue-500" : ""
                    }`}
                    style={{ left: 0, top: boxTop, width: boxWidth, height: box.height }}
                    onMouseEnter={() => {
                      if (layoutTracksHover(layoutMode)) setHoveredBoxId(box.id);
                    }}
                    onMouseLeave={() => {
                      setHoveredBoxId((current) => (current === box.id ? null : current));
                    }}
                    onPointerDown={(event) => {
                      if (previewMode || blockElementInteraction) return;
                      if (event.target !== event.currentTarget) return;
                      event.stopPropagation();
                      selectBox(box.id);
                    }}
                  >
                    {boxActive && contentKind === "box" ? (
                      <BoxResizeHandles
                        zoom={zoom}
                        onResize={(event, handle) => beginBoxResize(event, box, handle)}
                      />
                    ) : null}
                    {!previewMode && guideCard && (showGrid || showBoxBadge) ? (
                      <DadLayoutGuides
                        card={guideCard}
                        metrics={dadCardMetrics(box.width, box.height, guideCard)}
                        imageMetrics={dadContentMetrics(1, 1, resolvedImageContent(guideCard), 1, DAD_IMAGE_BACKGROUND)}
                        textMetrics={dadContentMetrics(1, 1, resolvedTextContent(guideCard), 1, "#ffffff")}
                        onlyBox
                        boxSize={{ width: boxWidth, height: box.height }}
                        showGrid={showGrid}
                        showBadges={showBoxBadge}
                        onSelect={() => selectBox(box.id)}
                      />
                    ) : !previewMode && (showGrid || showBoxBadge) ? (
                      <>
                        {showGrid ? (
                          <div className="pointer-events-none absolute inset-0 box-border border border-dashed border-zinc-600" />
                        ) : null}
                        {showBoxBadge ? (
                          <button
                            type="button"
                            title="Box"
                            className={`absolute top-0 right-0 z-[100] flex h-5 w-5 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-[4px] text-[10px] font-bold leading-none ${GUIDE_BADGE.box.badge}`}
                            onPointerDown={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              selectBox(box.id);
                            }}
                          >
                            B
                          </button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                );
                });
              })()}
              {laidOut.flatMap((box) => {
                let stackTop = 0;
                for (const item of laidOut) {
                  if (item.id === box.id) break;
                  stackTop += item.height;
                }
                return box.cards.map((card) => {
                const active = card.id === selectedId && !previewMode;
                const metrics = dadCardMetrics(card.width, card.height, card);
                const mode = dadCardMode(card);
                const imageMetrics = dadContentMetrics(
                  metrics.contentWidth,
                  mode === "split" ? metrics.imageHeight : metrics.contentHeight,
                  resolvedImageContent(card),
                  1,
                  contentFill(resolvedImageContent(card).backgroundColor, DAD_IMAGE_BACKGROUND)
                );
                const textMetrics = dadContentMetrics(
                  metrics.contentWidth,
                  mode === "split" ? metrics.textHeight : metrics.contentHeight,
                  resolvedTextContent(card),
                  1,
                  contentFill(resolvedTextContent(card).backgroundColor, metrics.background)
                );
                const selectContent = (
                  event: ReactPointerEvent,
                  kind: "card" | "image" | "text" | "button",
                  contentId: string | null
                ) => {
                  if (!previewMode) {
                    setBoxPiece(null);
                    setContentKind(kind);
                    setSelectedContentId(contentId);
                    if (!contentId) setContentInsertOpen(false);
                  }
                  beginMove(event, card, box);
                };
                const freeNode =
                  card.content?.kind === "board" || card.content?.kind === "split"
                    ? card.content
                    : null;
                const freePieces = freeNode
                  ? layoutDadContent(freeNode, metrics.contentWidth, metrics.contentHeight)
                  : null;
                return (
                  <div
                    key={card.id}
                    className={`absolute ${active ? "z-20" : "z-10"} ${
                      previewMode || blockElementInteraction ? "" : "cursor-move"
                    }`}
                    style={{
                      left: card.x,
                      top: stackTop + card.y,
                      width: card.width,
                      height: card.height,
                    }}
                    onPointerDown={(event) => selectContent(event, "card", null)}
                    onMouseEnter={() => {
                      if (layoutTracksHover(layoutMode)) setGuideHoverId(card.id);
                    }}
                    onMouseLeave={() => {
                      setGuideHoverId((current) => (current === card.id ? null : current));
                    }}
                  >
                    <div
                      className={`absolute overflow-hidden ${
                        mode === "placeholder" && !freeNode ? "border border-dashed border-zinc-300" : ""
                      } ${
                        active && contentKind === "card" && !selectedContentId ? "ring-2 ring-blue-500" : ""
                      }`}
                      style={{
                        left: metrics.marginLeft,
                        top: metrics.marginTop,
                        width: metrics.cardWidth,
                        height: metrics.cardHeight,
                        background: metrics.background,
                        borderRadius: dadCardRadius(card.borderRadius),
                      }}
                    >
                      {freePieces ? (
                        <div
                          className="absolute overflow-hidden"
                          style={{
                            left: metrics.paddingLeft,
                            top: metrics.paddingTop,
                            width: metrics.contentWidth,
                            height: metrics.contentHeight,
                          }}
                        >
                          {freePieces.map(({ leaf, rect }) => (
                            <div
                              key={leaf.id}
                              className="absolute"
                              style={{
                                left: rect.x,
                                top: rect.y,
                                width: rect.width,
                                height: rect.height,
                              }}
                              data-dad-content={leaf.id}
                              onMouseEnter={() => {
                                if (layoutMode !== "off") setHoveredContentId(leaf.id);
                              }}
                              onMouseLeave={(event) => {
                                const next = event.relatedTarget;
                                if (
                                  next instanceof Element &&
                                  next.closest(`[data-dad-piece-guide="${leaf.id}"]`)
                                ) {
                                  return;
                                }
                                setHoveredContentId((current) =>
                                  current === leaf.id ? null : current
                                );
                              }}
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                if (
                                  fillsBounds(rect, metrics.contentWidth, metrics.contentHeight)
                                ) {
                                  selectContent(event, contentKindFor(leaf.type), leaf.id);
                                  return;
                                }
                                beginContentMove(event, box, card, leaf.id, rect);
                              }}
                            >
                              <div className="pointer-events-none h-full w-full overflow-hidden">
                                <DadLeafView
                                  leaf={leaf}
                                  card={card}
                                  width={rect.width}
                                  height={rect.height}
                                  selected={active && selectedContentId === leaf.id}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : mode === "placeholder" ? null : (
                      <div
                        className="absolute overflow-hidden"
                        style={{
                          left: metrics.paddingLeft,
                          top: metrics.paddingTop,
                          width: metrics.contentWidth,
                          height: metrics.contentHeight,
                        }}
                      >
                        {mode === "image" ? (
                          <DadContentBlock
                            metrics={imageMetrics}
                            selected={active && contentKind === "image"}
                            center
                            contentId={`${card.id}:content`}
                            onPointerDown={(event) => {
                              event.stopPropagation();
                              selectContent(event, "image", `${card.id}:content`);
                            }}
                          >
                            {card.imageSrc ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={card.imageSrc}
                                alt={card.imageAlt || ""}
                                className={`h-full w-full ${dadImageFitClass(dadImageFit(card.imageContent?.objectFit))}`}
                                draggable={false}
                                onLoad={(event) => {
                                  rememberDadImagePixels(
                                    card.imageSrc,
                                    event.currentTarget.naturalWidth,
                                    event.currentTarget.naturalHeight
                                  );
                                }}
                              />
                            ) : (
                              <span className="text-xs text-zinc-500">Image</span>
                            )}
                          </DadContentBlock>
                        ) : mode === "text" ? (
                          <DadContentBlock
                            metrics={textMetrics}
                            selected={active && contentKind === "text"}
                            contentId={`${card.id}:content`}
                            onPointerDown={(event) => {
                              event.stopPropagation();
                              selectContent(event, "text", `${card.id}:content`);
                            }}
                          >
                            <DadTextFrame text={card.text} content={card.textContent} placeholder />
                          </DadContentBlock>
                        ) : (
                          <>
                            <DadContentBlock
                              metrics={imageMetrics}
                              selected={active && contentKind === "image"}
                              center
                              contentId={`${card.id}:image`}
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                selectContent(event, "image", `${card.id}:image`);
                              }}
                            >
                              {card.imageSrc ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={card.imageSrc}
                                  alt={card.imageAlt || ""}
                                  className={`h-full w-full ${dadImageFitClass(dadImageFit(card.imageContent?.objectFit))}`}
                                  draggable={false}
                                  onLoad={(event) => {
                                    rememberDadImagePixels(
                                      card.imageSrc,
                                      event.currentTarget.naturalWidth,
                                      event.currentTarget.naturalHeight
                                    );
                                  }}
                                />
                              ) : (
                                <span className="text-xs text-zinc-500">Image</span>
                              )}
                            </DadContentBlock>
                            <DadContentBlock
                              metrics={textMetrics}
                              selected={active && contentKind === "text"}
                              contentId={`${card.id}:text`}
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                selectContent(event, "text", `${card.id}:text`);
                              }}
                            >
                              <DadTextFrame text={card.text} content={card.textContent} />
                            </DadContentBlock>
                          </>
                        )}
                      </div>
                      )}
                    </div>
                    {!previewMode &&
                    (layoutShowsGrid(layoutMode) ||
                      layoutShowsBadges(layoutMode, guideHoverId === card.id)) && (
                      <DadLayoutGuides
                        card={card}
                        metrics={metrics}
                        imageMetrics={imageMetrics}
                        textMetrics={textMetrics}
                        includeBox={false}
                        showGrid={layoutShowsGrid(layoutMode)}
                        showBadges={layoutShowsBadges(layoutMode, guideHoverId === card.id)}
                        onSelect={(kind) => {
                          setBoxPiece(null);
                          setContentKind(kind);
                          setSelectedContentId(
                            kind === "image" || kind === "text" || kind === "button"
                              ? firstContentLeafId(dadContentRoot(card), kind)
                              : null
                          );
                          if (kind !== "image" && kind !== "text" && kind !== "button") setContentInsertOpen(false);
                          selectComponent(card.id);
                        }}
                      />
                    )}
                    {!previewMode && layoutMode !== "off"
                      ? freePieces?.map(({ leaf, rect }) =>
                          leaf.type === "image" || leaf.type === "text" || leaf.type === "button" ? (
                            <DadPieceGuide
                              key={`${leaf.id}-guide`}
                              leaf={leaf}
                              card={card}
                              width={rect.width}
                              height={rect.height}
                              left={metrics.marginLeft + metrics.paddingLeft + rect.x}
                              top={metrics.marginTop + metrics.paddingTop + rect.y}
                              showGrid={layoutShowsGrid(layoutMode)}
                              showBadge={layoutShowsBadges(
                                layoutMode,
                                hoveredContentId === leaf.id
                              )}
                              onHover={(hover) =>
                                setHoveredContentId((current) =>
                                  hover ? leaf.id : current === leaf.id ? null : current
                                )
                              }
                              onSelect={() => {
                                setBoxPiece(null);
                                setContentKind(contentKindFor(leaf.type));
                                setSelectedContentId(leaf.id);
                                setContentInsertOpen(false);
                                selectComponent(card.id);
                              }}
                            />
                          ) : null
                        )
                      : null}
                    {active && selectedContentId && contentKind !== "box"
                      ? layoutDadContent(
                          dadContentRoot(card),
                          metrics.contentWidth,
                          metrics.contentHeight
                        )
                          .filter((piece) => piece.leaf.id === selectedContentId)
                          .map((piece) => (
                            <div
                              key={`${piece.leaf.id}-handles`}
                              className="pointer-events-none absolute"
                              style={{
                                left: metrics.marginLeft + metrics.paddingLeft + piece.rect.x,
                                top: metrics.marginTop + metrics.paddingTop + piece.rect.y,
                                width: piece.rect.width,
                                height: piece.rect.height,
                              }}
                            >
                              <CardResizeHandles
                                zoom={zoom}
                                onResize={(event, handle) =>
                                  beginContentResize(
                                    event,
                                    box,
                                    card,
                                    piece.leaf.id,
                                    piece.rect,
                                    handle
                                  )
                                }
                              />
                            </div>
                          ))
                      : null}
                    {active && !selectedContentId && contentKind !== "box" ? (
                      <CardResizeHandles
                        zoom={zoom}
                        onResize={(event, handle) => beginResize(event, card, box, handle)}
                      />
                    ) : null}
                  </div>
                );
                });
              })}
              {laidOut.flatMap((box) => {
                let stackTop = 0;
                for (const item of laidOut) {
                  if (item.id === box.id) break;
                  stackTop += item.height;
                }
                return (box.pieces ?? []).map((piece) => {
                  const rect = leafRect(piece);
                  const pieceActive =
                    !previewMode && boxPiece?.boxId === box.id && boxPiece.leafId === piece.id;
                  return (
                    <div
                      key={piece.id}
                      className={`absolute ${pieceActive ? "z-20" : "z-10"} ${
                        previewMode || blockElementInteraction ? "" : "cursor-move"
                      }`}
                      style={{
                        left: rect.x,
                        top: stackTop + rect.y,
                        width: rect.width,
                        height: rect.height,
                      }}
                      data-dad-content={piece.id}
                      onMouseEnter={() => {
                        if (layoutMode !== "off") setHoveredContentId(piece.id);
                      }}
                      onMouseLeave={(event) => {
                        const next = event.relatedTarget;
                        if (
                          next instanceof Element &&
                          next.closest(`[data-dad-piece-guide="${piece.id}"]`)
                        ) {
                          return;
                        }
                        setHoveredContentId((current) =>
                          current === piece.id ? null : current
                        );
                      }}
                      onPointerDown={(event) => beginContentMove(event, box, null, piece.id, rect)}
                    >
                      <div className="pointer-events-none h-full w-full overflow-hidden">
                        <DadLeafView
                          leaf={piece}
                          card={pieceViewCard(piece, background)}
                          width={rect.width}
                          height={rect.height}
                          selected={pieceActive}
                        />
                      </div>
                      {!previewMode &&
                      layoutMode !== "off" &&
                      (piece.type === "image" || piece.type === "text" || piece.type === "button") ? (
                        <DadPieceGuide
                          leaf={piece}
                          card={pieceViewCard(piece, background)}
                          width={rect.width}
                          height={rect.height}
                          left={0}
                          top={0}
                          showGrid={layoutShowsGrid(layoutMode)}
                          showBadge={layoutShowsBadges(
                            layoutMode,
                            hoveredContentId === piece.id
                          )}
                          onHover={(hover) =>
                            setHoveredContentId((current) =>
                              hover ? piece.id : current === piece.id ? null : current
                            )
                          }
                          onSelect={() => {
                            selectComponent(null);
                            setSelectedBoxId(box.id);
                            setBoxPiece({ boxId: box.id, leafId: piece.id });
                            setContentKind(contentKindFor(piece.type));
                            setSelectedContentId(piece.id);
                            setContentInsertOpen(false);
                          }}
                        />
                      ) : null}
                      {pieceActive ? (
                        <CardResizeHandles
                          zoom={zoom}
                          onResize={(event, handle) =>
                            beginContentResize(event, box, null, piece.id, rect, handle)
                          }
                        />
                      ) : null}
                    </div>
                  );
                });
              })}
              {(inserting || draggingCard) && dropPreview && (
                <div
                  className="pointer-events-none absolute z-30 border-2 border-dashed border-blue-500 bg-blue-500/10"
                  style={{
                    left: dropPreview.x,
                    top: dropPreview.y,
                    width: dropPreview.width,
                    height: dropPreview.height,
                  }}
                />
              )}
              {snapGuides?.v.map((x) => (
                <div
                  key={`snap-v-${x}`}
                  className="pointer-events-none absolute z-50 w-px bg-pink-500"
                  style={{
                    left: (snapGuides.left ?? 0) + x,
                    top: snapGuides.top,
                    height: snapGuides.height,
                  }}
                />
              ))}
              {snapGuides?.h.map((y) => (
                <div
                  key={`snap-h-${y}`}
                  className="pointer-events-none absolute z-50 h-px bg-pink-500"
                  style={{
                    top: snapGuides.top + y,
                    left: snapGuides.left ?? 0,
                    width: snapGuides.width ?? boxWidth,
                  }}
                />
              ))}
              {sizeLabel && (
                <div
                  className="pointer-events-none absolute z-50 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white"
                  style={{ left: sizeLabel.left, top: sizeLabel.top }}
                >
                  {sizeLabel.width} × {sizeLabel.height}
                </div>
              )}
              <CommentPinLayer pageKey={page?.id ?? document.activePageId} />
            </div>
          </div>
        </div>
      </div>

      <CanvasDock
        onFit={fitToScreen}
        handToolActive={handToolActive}
        onToggleHandTool={toggleHandTool}
        showPageControls={!previewMode}
        fullscreenTargetRef={chromeRef}
        tileLayoutMode={previewMode ? "off" : layoutMode}
        onTileLayoutModeChange={setLayoutMode}
        layoutBadgeLabel="B / C / I / T / CTA"
      />

      {!previewMode && showInspector && inspectorCollapsed && (
        <aside className="pointer-events-auto absolute right-3 top-3 z-40">
          <button
            type="button"
            title="Expand inspector"
            onClick={() => setInspectorCollapsed(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 shadow-xl hover:bg-zinc-50 hover:text-zinc-900"
          >
            <PanelRightOpen size={15} />
          </button>
        </aside>
      )}

      {!previewMode && showInspector && !inspectorCollapsed && (
        <aside
          className="pointer-events-auto absolute right-2 top-2 bottom-2 z-40 flex w-[min(330px,calc(100%-1rem))] max-h-[calc(100%-1rem)] max-w-[330px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-xl lg:w-[310px] xl:w-[330px]"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-zinc-100 px-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 px-1">
              {panelKind === "box" ? (
                <Box size={14} className="shrink-0 text-zinc-400" />
              ) : panelKind === "placeholder" ? (
                <RectangleHorizontal size={14} className="shrink-0 text-zinc-400" />
              ) : panelKind === "image" ? (
                <ImageIcon size={14} className="shrink-0 text-zinc-400" />
              ) : panelKind === "text" ? (
                <Type size={14} className="shrink-0 text-zinc-400" />
              ) : panelKind === "button" ? (
                <MousePointerClick size={14} className="shrink-0 text-zinc-400" />
              ) : (
                <RectangleHorizontal size={14} className="shrink-0 text-zinc-400" />
              )}
              <span className="truncate text-[12px] font-medium text-zinc-900">
                {panelKind === "box"
                  ? "Box"
                  : panelKind === "placeholder"
                    ? "Empty"
                    : panelKind === "image"
                      ? "Image"
                      : panelKind === "text"
                        ? "Text"
                        : panelKind === "button"
                          ? "CTA"
                          : "Card"}
              </span>
            </div>
            <button
              type="button"
              title="Collapse inspector"
              onClick={() => setInspectorCollapsed(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100"
            >
              <PanelRightClose size={15} />
            </button>
          </div>
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-3">
            {panelKind === "box" && selectedBox ? (
              <DadBoxFields
                box={selectedBox}
                templateName={templateName}
                onTemplateName={setTemplateName}
                onSize={(patch) => {
                  if (typeof patch.height !== "number") return;
                  updateEmailDadBox(
                    selectedBox.id,
                    { height: patch.height },
                    { recordHistory: true }
                  );
                }}
                onAdd={(side) => {
                  addEmailDadBox(selected?.id ?? selectedBox.id, side);
                  setContentKind("box");
                  setSelectedContentId(null);
                  setContentInsertOpen(false);
                }}
                onAddCard={() => {
                  const size = dadNewCardSize(selectedBox.width, selectedBox.height);
                  const slot = findDadCardSlot(
                    obstacleRects(selectedBox),
                    selectedBox.width,
                    selectedBox.height,
                    size.width,
                    size.height
                  );
                  if (!slot) {
                    setNotice("No open space in this box");
                    return;
                  }
                  addEmailDadCardInBox(selectedBox.id, {
                    x: slot.x,
                    y: slot.y,
                    width: size.width,
                    height: size.height,
                  });
                  setContentKind("card");
                }}
                onSave={() => {
                  setTemplates(saveDadBoxTemplate(templateName, selectedBox));
                  setTemplateName("");
                }}
                onDelete={() => deleteBox(selectedBox.id)}
              />
            ) : panelKind === "placeholder" ? (
              <p className="text-[11px] text-zinc-500">
                Drag Text, Image, or CTA from the left onto this card.
              </p>
            ) : panelKind === "image" && contentView ? (
              <>
                <label className="mb-3 block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                    Image link
                  </span>
                  <input
                    value={contentView.imageSrc}
                    onChange={(event) =>
                      patchContent({ imageSrc: event.target.value })
                    }
                    onBlur={() => {
                      fieldHistory.current = false;
                    }}
                    placeholder="https://"
                    className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
                  />
                </label>
                <label className="mb-3 block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                    Image description
                  </span>
                  <input
                    value={contentView.imageAlt}
                    onChange={(event) =>
                      patchContent({ imageAlt: event.target.value })
                    }
                    onBlur={() => {
                      fieldHistory.current = false;
                    }}
                    className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
                  />
                </label>
                <label className="mb-3 block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                    Fit
                  </span>
                  <select
                    value={dadImageFit(contentView.imageContent?.objectFit)}
                    onChange={(event) =>
                      patchContent({
                        imageContent: {
                          ...contentView.imageContent,
                          objectFit: event.target.value as DadImageFit,
                        },
                      })
                    }
                    className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
                  >
                    {DAD_IMAGE_FITS.map((fit) => (
                      <option key={fit} value={fit}>
                        {dadImageFitLabel(fit)}
                      </option>
                    ))}
                  </select>
                </label>
                <ChromeFields
                  key={`${selected?.id ?? looseLeaf?.id ?? "piece"}-${selectedLeaf?.id ?? "image"}-image`}
                  storedBackground={
                    contentView.imageContent?.backgroundColor ?? DAD_IMAGE_BACKGROUND
                  }
                  swatch={contentFill(
                    resolvedImageContent(contentView).backgroundColor,
                    DAD_IMAGE_BACKGROUND
                  )}
                  margin={sides(resolvedImageContent(contentView), "margin")}
                  padding={sides(resolvedImageContent(contentView), "padding")}
                  onPatch={(patch) =>
                    patchContent({
                      imageContent: { ...contentView.imageContent, ...patch },
                    })
                  }
                  onDone={() => {
                    fieldHistory.current = false;
                  }}
                />
              </>
            ) : panelKind === "text" && contentView ? (
              <>
                <label className="mb-3 block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                    Text
                  </span>
                  <textarea
                    value={contentView.text}
                    onChange={(event) =>
                      patchContent({ text: event.target.value })
                    }
                    onBlur={() => {
                      fieldHistory.current = false;
                    }}
                    rows={6}
                    className="w-full resize-y rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
                  />
                </label>
                <TextAlignFields
                  align={dadTextAlign(contentView.textContent?.textAlign)}
                  vertical={dadTextVAlign(contentView.textContent?.verticalAlign)}
                  onChange={(patch) =>
                    patchContent({
                      textContent: { ...contentView.textContent, ...patch },
                    })
                  }
                />
                <ChromeFields
                  key={`${selected?.id ?? looseLeaf?.id ?? "piece"}-${selectedLeaf?.id ?? "text"}-text`}
                  storedBackground={contentView.textContent?.backgroundColor ?? ""}
                  swatch={contentFill(
                    resolvedTextContent(contentView).backgroundColor,
                    dadCardBackground(contentView.backgroundColor)
                  )}
                  margin={sides(resolvedTextContent(contentView), "margin")}
                  padding={sides(resolvedTextContent(contentView), "padding")}
                  backgroundPlaceholder="Card color"
                  onPatch={(patch) =>
                    patchContent({
                      textContent: { ...contentView.textContent, ...patch },
                    })
                  }
                  onDone={() => {
                    fieldHistory.current = false;
                  }}
                />
              </>
            ) : panelKind === "button" && contentView ? (
              <>
                <label className="mb-3 block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                    Label
                  </span>
                  <input
                    value={contentView.text}
                    onChange={(event) => patchContent({ text: event.target.value })}
                    onBlur={() => {
                      fieldHistory.current = false;
                    }}
                    placeholder={DAD_BUTTON_LABEL}
                    className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
                  />
                </label>
                <label className="mb-3 block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                    Link
                  </span>
                  <input
                    value={contentView.href ?? ""}
                    onChange={(event) => patchContent({ href: event.target.value })}
                    onBlur={() => {
                      fieldHistory.current = false;
                    }}
                    placeholder="https://"
                    className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
                  />
                </label>
                <DadColorRow
                  label="Button color"
                  value={contentView.buttonColor ?? DAD_BUTTON_BACKGROUND}
                  swatch={contentView.buttonColor?.trim() || DAD_BUTTON_BACKGROUND}
                  onChange={(value) => patchContent({ buttonColor: value })}
                  onDone={() => {
                    fieldHistory.current = false;
                  }}
                />
                <DadColorRow
                  label="Text color"
                  value={contentView.textColor ?? DAD_BUTTON_TEXT}
                  swatch={contentView.textColor?.trim() || DAD_BUTTON_TEXT}
                  onChange={(value) => patchContent({ textColor: value })}
                  onDone={() => {
                    fieldHistory.current = false;
                  }}
                />
              </>
            ) : selected ? (
              <>
                <ChromeFields
                  key={`${selected.id}-card`}
                  storedBackground={selected.backgroundColor ?? DAD_CARD_BACKGROUND}
                  swatch={dadCardBackground(selected.backgroundColor)}
                  margin={[
                    selected.marginTop ?? 0,
                    selected.marginRight ?? 0,
                    selected.marginBottom ?? 0,
                    selected.marginLeft ?? 0,
                  ]}
                  padding={[
                    selected.paddingTop ?? 0,
                    selected.paddingRight ?? 0,
                    selected.paddingBottom ?? 0,
                    selected.paddingLeft ?? 0,
                  ]}
                  onPatch={(patch) => patchField(selected.id, patch)}
                  onDone={() => {
                    fieldHistory.current = false;
                  }}
                />
                <CardRadiusField
                  value={dadCardRadius(selected.borderRadius)}
                  onChange={(value) => patchField(selected.id, { borderRadius: value })}
                  onDone={() => {
                    fieldHistory.current = false;
                  }}
                />
                <p className="text-[11px] text-zinc-500">
                  Drag the card inside the box, or pull an edge to resize it.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const boxId = selectedBox?.id;
                    removeEmailDadCard(selected.id);
                    if (boxId) setSelectedBoxId(boxId);
                    setContentKind("box");
                    setSelectedContentId(null);
                    setBoxPiece(null);
                  }}
                  className="flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  <Trash2 size={13} />
                  Delete card
                </button>
              </>
            ) : null}
          </div>
        </aside>
      )}
    </div>
  );
}

const GUIDE_TIP_DELAY_MS = 300;

type GuideKind = "box" | "card" | "image" | "text" | "button";

const GUIDE_BADGE: Record<
  GuideKind,
  { letter: string; label: string; badge: string; tip: string; place: string }
> = {
  box: {
    letter: "B",
    label: "Box",
    badge: "bg-blue-500 text-white hover:bg-blue-600",
    tip: "bg-blue-500 text-white",
    place: "top-0 right-0 z-[100] -translate-y-1/2 translate-x-1/2",
  },
  card: {
    letter: "C",
    label: "Card",
    badge: "bg-sky-500 text-white hover:bg-sky-600",
    tip: "bg-sky-500 text-white",
    place: "top-0 left-0 z-[90] -translate-x-1/2 -translate-y-1/2",
  },
  image: {
    letter: "I",
    label: "Image",
    badge: "bg-purple-500 text-white hover:bg-purple-600",
    tip: "bg-fuchsia-500 text-white",
    place: "top-3 left-0 z-[80] -translate-x-1/2",
  },
  text: {
    letter: "T",
    label: "Text",
    badge: "bg-violet-300 text-violet-950 hover:bg-violet-400",
    tip: "bg-violet-400 text-violet-950",
    place: "bottom-1 right-1 z-[70]",
  },
  button: {
    letter: "CTA",
    label: "CTA",
    badge: "bg-zinc-900 text-white hover:bg-zinc-800",
    tip: "bg-zinc-900 text-white",
    place: "top-0 left-0 z-[75] -translate-x-1/2 -translate-y-1/2",
  },
};

function DadBoxFields({
  box,
  templateName,
  onTemplateName,
  onSize,
  onAdd,
  onAddCard,
  onSave,
  onDelete,
}: {
  box: EmailDadBox;
  templateName: string;
  onTemplateName: (value: string) => void;
  onSize: (patch: { height?: number }) => void;
  onAdd: (side: "above" | "below") => void;
  onAddCard: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const [height, setHeight] = useState(String(box.height));
  useEffect(() => {
    setHeight(String(box.height));
  }, [box.id, box.height]);

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
          Height
        </span>
        <input
          type="number"
          min={DAD_MIN_HEIGHT}
          max={1200}
          value={height}
          onChange={(event) => setHeight(event.target.value)}
          onBlur={() => {
            const value = Number(height);
            if (!Number.isFinite(value)) return;
            onSize({ height: value });
          }}
          className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
        />
      </label>
      <p className="text-[11px] text-zinc-500">
        Drag the top or bottom edge to change the height. Cards stay where you place them inside the box. Padding is {DAD_BOX_PADDING}px.
      </p>
      <button
        type="button"
        onClick={onAddCard}
        className="flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-800 hover:bg-zinc-50"
      >
        <Plus size={13} />
        Add card ({box.cards.length})
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onAdd("above")}
          className="flex h-8 items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-800 hover:bg-zinc-50"
        >
          <Plus size={13} />
          Add above
        </button>
        <button
          type="button"
          onClick={() => onAdd("below")}
          className="flex h-8 items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-800 hover:bg-zinc-50"
        >
          <Plus size={13} />
          Add below
        </button>
      </div>
      <button
        type="button"
        onClick={onDelete}
        className="flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-800 hover:bg-zinc-50"
      >
        <Trash2 size={13} />
        Delete box
      </button>
      <div className="border-t border-zinc-100 pt-3">
        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
          Save as template
        </span>
        <div className="flex gap-2">
          <input
            value={templateName}
            onChange={(event) => onTemplateName(event.target.value)}
            placeholder="Template name"
            className="h-7 min-w-0 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
          />
          <button
            type="button"
            onClick={onSave}
            className="h-7 shrink-0 rounded-md bg-zinc-900 px-2 text-[11px] font-medium text-white hover:bg-zinc-800"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function DadLayoutGuides({
  card,
  metrics,
  imageMetrics,
  textMetrics,
  showBadges,
  showGrid = true,
  onSelect,
  includeBox = true,
  onlyBox = false,
  boxSize,
}: {
  card: EmailDadCard;
  metrics: ReturnType<typeof dadCardMetrics>;
  imageMetrics: DadContentMetrics;
  textMetrics: DadContentMetrics;
  showBadges: boolean;
  showGrid?: boolean;
  onSelect: (kind: GuideKind) => void;
  includeBox?: boolean;
  onlyBox?: boolean;
  boxSize?: { width: number; height: number };
}) {
  const mode = dadCardMode(card);
  const originLeft = metrics.marginLeft + metrics.border + metrics.paddingLeft;
  const originTop = metrics.marginTop + metrics.border + metrics.paddingTop;
  const regions: Array<{
    kind: GuideKind;
    left: number;
    top: number;
    width: number;
    height: number;
  }> = [];
  if (includeBox) {
    regions.push({
      kind: "box",
      left: 0,
      top: 0,
      width: boxSize?.width ?? card.width,
      height: boxSize?.height ?? card.height,
    });
  }
  if (!onlyBox) {
    regions.push({
      kind: "card",
      left: metrics.marginLeft,
      top: metrics.marginTop,
      width: metrics.cardWidth,
      height: metrics.cardHeight,
    });
  }
  if (!onlyBox && !card.content && (mode === "image" || mode === "split")) {
    regions.push({
      kind: "image",
      left: originLeft + imageMetrics.marginLeft,
      top: originTop + imageMetrics.marginTop,
      width: imageMetrics.boxWidth,
      height: imageMetrics.boxHeight,
    });
  }
  if (!onlyBox && !card.content && (mode === "text" || mode === "split")) {
    regions.push({
      kind: "text",
      left: originLeft + textMetrics.marginLeft,
      top: originTop + (mode === "split" ? metrics.imageHeight : 0) + textMetrics.marginTop,
      width: textMetrics.boxWidth,
      height: textMetrics.boxHeight,
    });
  }

  return (
    <>
      {regions.map((region) =>
        region.width > 0 && region.height > 0 ? (
          <DadGuideRegion
            key={region.kind}
            region={region}
            card={card}
            showGrid={showGrid}
            showBadge={showBadges}
            onSelect={onSelect}
          />
        ) : null
      )}
    </>
  );
}

function DadGuideRegion({
  region,
  card,
  showGrid,
  showBadge,
  onSelect,
  guideId,
  onGuideHover,
}: {
  region: {
    kind: GuideKind;
    left: number;
    top: number;
    width: number;
    height: number;
  };
  card: EmailDadCard;
  showGrid: boolean;
  showBadge: boolean;
  onSelect: (kind: GuideKind) => void;
  guideId?: string;
  onGuideHover?: (hover: boolean) => void;
}) {
  const badgeRef = useRef<HTMLButtonElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const tipCardRef = useRef<HTMLDivElement>(null);
  const [badgeHover, setBadgeHover] = useState(false);
  const [tipPos, setTipPos] = useState<{ top: number; left: number; flip: boolean; nib: number } | null>(null);
  const meta = GUIDE_BADGE[region.kind];
  const tip = guideTip(card, region.kind, region.width, region.height);
  const tipOpen = badgeHover;

  useEffect(() => {
    if (!tipOpen) {
      setTipPos(null);
      return;
    }
    const timer = setTimeout(() => {
      const anchor = badgeRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = 240;
      const gap = 12;
      const flip = rect.right + gap + width > window.innerWidth - 8;
      setTipPos({
        top: Math.max(8, rect.top),
        left: flip ? Math.max(8, rect.left - width - gap) : rect.right + gap,
        flip,
        nib: Math.max(8, rect.height / 2 - 5),
      });
    }, GUIDE_TIP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [tipOpen, region.left, region.top, region.width, region.height]);

  useLayoutEffect(() => {
    const card = tipCardRef.current;
    const badge = badgeRef.current;
    if (!tipPos || !card || !badge) return;
    const cardRect = card.getBoundingClientRect();
    const badgeRect = badge.getBoundingClientRect();
    const top = Math.max(8, Math.min(badgeRect.top, window.innerHeight - cardRect.height - 8));
    const nib = Math.max(
      12,
      Math.min(badgeRect.top + badgeRect.height / 2 - top - 5, cardRect.height - 22)
    );
    if (Math.abs(top - tipPos.top) > 1 || Math.abs(nib - tipPos.nib) > 1) {
      setTipPos((current) => (current ? { ...current, top, nib } : current));
    }
  }, [tipPos]);

  const tipCard =
    tipPos &&
    createPortal(
      <div
        ref={tipCardRef}
        data-export-ignore="true"
        className="pointer-events-none fixed z-[320] rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.28),0_2px_8px_rgba(0,0,0,0.12)]"
        style={{ top: tipPos.top, left: tipPos.left, width: 240 }}
      >
        <span
          aria-hidden
          className={`absolute h-2.5 w-2.5 rotate-45 border-zinc-200 bg-white ${
            tipPos.flip
              ? "right-0 translate-x-1/2 border-r border-t"
              : "left-0 -translate-x-1/2 border-b border-l"
          }`}
          style={{ top: tipPos.nib }}
        />
        <div className="relative mb-1 flex items-center gap-2 border-b border-zinc-400 pb-2.5">
          <span
            className={`flex h-5 shrink-0 items-center justify-center rounded-[4px] font-bold leading-none ${
              meta.letter.length > 1 ? "w-auto px-1 text-[8px]" : "h-5 w-5 text-[10px]"
            } ${meta.tip}`}
          >
            {meta.letter}
          </span>
          <span className="text-[13px] font-semibold tracking-tight text-zinc-900">
            {meta.label}
          </span>
          <span className="ml-auto text-[11px] font-medium text-zinc-500">
            {tip.size}
          </span>
        </div>
        <div className="relative divide-y divide-zinc-400">
          {region.kind === "box" ? (
            <>
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">Width</span>
                <span className="text-[12px] font-medium text-zinc-800">
                  {Math.round(region.width)}px
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2 last:pb-0">
                <span className="text-[11px] font-medium text-zinc-500">Height</span>
                <span className="text-[12px] font-medium text-zinc-800">
                  {Math.round(region.height)}px
                </span>
              </div>
            </>
          ) : region.kind === "button" ? (
            <>
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">Label</span>
                <span className="truncate text-[12px] font-medium text-zinc-800">{tip.labelText}</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">Link</span>
                <span className="truncate text-[12px] font-medium text-zinc-800">{tip.link}</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-[11px] font-medium text-zinc-500">Button</span>
                <span className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-800">
                  <GuideBgSwatch value={tip.background.color} />
                  {tip.background.label}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2 last:pb-0">
                <span className="text-[11px] font-medium text-zinc-500">Text</span>
                <span className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-800">
                  <GuideBgSwatch value={tip.foreground?.color ?? DAD_BUTTON_TEXT} />
                  {tip.foreground?.label}
                </span>
              </div>
            </>
          ) : (
            <>
          <div className="flex items-center justify-between gap-3 py-2">
            <span className="text-[11px] font-medium text-zinc-500">Padding</span>
            <GuideBoxModel box={tip.padding} />
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <span className="text-[11px] font-medium text-zinc-500">Margin</span>
            <GuideBoxModel box={tip.margin} />
          </div>
          {tip.fit ? (
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-[11px] font-medium text-zinc-500">Fit</span>
              <span className="text-[12px] font-medium text-zinc-800">{tip.fit}</span>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3 py-2 last:pb-0">
            <span className="text-[11px] font-medium text-zinc-500">Background</span>
            <span className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-800">
              <GuideBgSwatch value={tip.background.color} />
              {tip.background.label}
            </span>
          </div>
            </>
          )}
        </div>
      </div>,
      window.document.body
    );

  return (
    <div
      ref={regionRef}
      data-dad-piece-guide={guideId}
      className={`pointer-events-none absolute box-border ${
        showGrid ? "border border-dashed border-zinc-600" : ""
      }`}
      style={{ left: region.left, top: region.top, width: region.width, height: region.height }}
    >
      {showBadge ? (
        <button
          ref={badgeRef}
          type="button"
          className={`pointer-events-auto absolute flex h-5 cursor-pointer items-center justify-center rounded-[3px] font-bold leading-none shadow-sm outline-none ring-offset-1 focus-visible:ring-2 focus-visible:ring-zinc-400 ${
            meta.letter.length > 1 ? "w-auto px-1 text-[8px]" : "w-5 text-[10px]"
          } ${meta.place} ${meta.badge}`}
          aria-label={`Select ${meta.label}`}
          onMouseEnter={() => {
            setBadgeHover(true);
            onGuideHover?.(true);
          }}
          onMouseLeave={(event) => {
            setBadgeHover(false);
            const next = event.relatedTarget;
            if (
              guideId &&
              next instanceof Element &&
              next.closest(`[data-dad-content="${guideId}"]`)
            ) {
              return;
            }
            onGuideHover?.(false);
          }}
          onClick={(event) => {
            setBadgeHover(false);
            event.stopPropagation();
            event.preventDefault();
            onSelect(region.kind);
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
          }}
        >
          {meta.letter}
        </button>
      ) : null}
      {tipCard}
    </div>
  );
}

function DadPieceGuide({
  leaf,
  card,
  width,
  height,
  left,
  top,
  showGrid,
  showBadge,
  onHover,
  onSelect,
}: {
  leaf: DadContentLeaf;
  card: EmailDadCard;
  width: number;
  height: number;
  left: number;
  top: number;
  showGrid: boolean;
  showBadge: boolean;
  onHover: (hover: boolean) => void;
  onSelect: () => void;
}) {
  if (leaf.type !== "image" && leaf.type !== "text" && leaf.type !== "button") return null;
  if (!showGrid && !showBadge) return null;
  const view = leafAsCard(card, leaf);
  return (
    <div
      className="pointer-events-none absolute z-[60]"
      style={{ left, top, width, height }}
    >
      <DadGuideRegion
        region={{ kind: leaf.type, left: 0, top: 0, width, height }}
        card={view}
        showGrid={showGrid}
        showBadge={showBadge}
        guideId={leaf.id}
        onGuideHover={onHover}
        onSelect={onSelect}
      />
    </div>
  );
}

function guideTip(
  card: EmailDadCard,
  kind: GuideKind,
  width: number,
  height: number
) {
  const style =
    kind === "image"
      ? resolvedImageContent(card)
      : kind === "text"
        ? resolvedTextContent(card)
        : card;
  const [marginTop, marginRight, marginBottom, marginLeft] = sides(style, "margin");
  const [paddingTop, paddingRight, paddingBottom, paddingLeft] = sides(style, "padding");
  const background =
    kind === "button"
      ? card.buttonColor?.trim() || DAD_BUTTON_BACKGROUND
      : kind === "image"
      ? contentFill(style.backgroundColor, DAD_IMAGE_BACKGROUND)
      : kind === "text"
        ? contentFill(style.backgroundColor, dadCardBackground(card.backgroundColor))
        : dadCardBackground(card.backgroundColor);
  return {
    size: `${Math.round(width)}×${Math.round(height)}`,
    padding: { top: paddingTop, right: paddingRight, bottom: paddingBottom, left: paddingLeft },
    margin: { top: marginTop, right: marginRight, bottom: marginBottom, left: marginLeft },
    fit: kind === "image" ? dadImageFitLabel(dadImageFit(card.imageContent?.objectFit)) : null,
    background: background.trim()
      ? { label: background, color: background }
      : { label: "None", color: "transparent" },
    labelText: kind === "button" ? card.text.trim() || DAD_BUTTON_LABEL : null,
    link: kind === "button" ? card.href?.trim() || "No link" : null,
    foreground:
      kind === "button"
        ? { label: card.textColor?.trim() || DAD_BUTTON_TEXT, color: card.textColor?.trim() || DAD_BUTTON_TEXT }
        : null,
  };
}

function GuideBoxModel({
  box,
}: {
  box: { top: number; right: number; bottom: number; left: number };
}) {
  const width = 112;
  const height = 64;
  const insetX = 26;
  const insetY = 18;
  const sideColor = (value: number) => (value > 0 ? "#0284c7" : "#a1a1aa");
  const textStyle = {
    fontSize: 10,
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums" as const,
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
  };
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0"
      aria-label={`Top ${box.top}, right ${box.right}, bottom ${box.bottom}, left ${box.left}`}
    >
      <rect x={1} y={1} width={width - 2} height={height - 2} rx={4} fill="#f4f4f5" stroke="#a1a1aa" strokeWidth={1} strokeDasharray="3.5 2.5" />
      <rect x={insetX} y={insetY} width={width - insetX * 2} height={height - insetY * 2} rx={2} fill="#e4e4e7" stroke="#d4d4d8" strokeWidth={1} />
      <text x={width / 2} y={12} textAnchor="middle" fill={sideColor(box.top)} style={textStyle}>{box.top}</text>
      <text x={width - 6} y={height / 2 + 3.5} textAnchor="end" fill={sideColor(box.right)} style={textStyle}>{box.right}</text>
      <text x={width / 2} y={height - 4} textAnchor="middle" fill={sideColor(box.bottom)} style={textStyle}>{box.bottom}</text>
      <text x={6} y={height / 2 + 3.5} textAnchor="start" fill={sideColor(box.left)} style={textStyle}>{box.left}</text>
    </svg>
  );
}

function GuideBgSwatch({ value }: { value: string }) {
  const none = value === "transparent" || value === "";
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

function sides(
  style: EmailDadContentStyle,
  kind: "margin" | "padding"
): [number, number, number, number] {
  return kind === "margin"
    ? [style.marginTop ?? 0, style.marginRight ?? 0, style.marginBottom ?? 0, style.marginLeft ?? 0]
    : [style.paddingTop ?? 0, style.paddingRight ?? 0, style.paddingBottom ?? 0, style.paddingLeft ?? 0];
}

function DadContentBlock({
  metrics,
  selected,
  center,
  contentId,
  onPointerDown,
  children,
}: {
  metrics: DadContentMetrics;
  selected: boolean;
  center?: boolean;
  contentId?: string;
  onPointerDown: (event: ReactPointerEvent) => void;
  children: ReactNode;
}) {
  return (
    <div
      className="relative overflow-hidden"
      style={{ height: metrics.slotHeight }}
      data-dad-content={contentId}
      onPointerDown={onPointerDown}
    >
      <div
        className={`absolute overflow-hidden ${selected ? "ring-2 ring-inset ring-blue-500" : ""}`}
        style={{
          left: metrics.marginLeft,
          top: metrics.marginTop,
          width: metrics.boxWidth,
          height: metrics.boxHeight,
          background: metrics.background,
        }}
      >
        <div
          className={`absolute overflow-hidden ${center ? "flex items-center justify-center" : ""}`}
          style={{
            left: metrics.paddingLeft,
            top: metrics.paddingTop,
            width: metrics.innerWidth,
            height: metrics.innerHeight,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function DadLeafView({
  leaf,
  card,
  width,
  height,
  selected,
}: {
  leaf: DadContentLeaf;
  card: EmailDadCard;
  width: number;
  height: number;
  selected: boolean;
}) {
  const view = leafAsCard(card, leaf);
  if (leaf.type === "placeholder") {
    return (
      <div
        className={`h-full w-full border border-dashed border-zinc-300 ${
          selected ? "ring-2 ring-inset ring-blue-500" : ""
        }`}
      />
    );
  }
  if (leaf.type === "button") {
    const label = view.text.trim() || DAD_BUTTON_LABEL;
    const fill = view.buttonColor?.trim() || DAD_BUTTON_BACKGROUND;
    const color = view.textColor?.trim() || DAD_BUTTON_TEXT;
    return (
      <div
        className={`flex h-full w-full items-center justify-center overflow-hidden px-3 ${
          selected ? "ring-2 ring-inset ring-blue-500" : ""
        }`}
        style={{ background: fill, color, borderRadius: DAD_BUTTON_RADIUS }}
      >
        <span className="truncate text-sm font-semibold leading-none">{label}</span>
      </div>
    );
  }
  const style = leaf.type === "image" ? resolvedImageContent(view) : resolvedTextContent(view);
  const fill = contentFill(
    style.backgroundColor,
    leaf.type === "image" ? DAD_IMAGE_BACKGROUND : dadCardBackground(card.backgroundColor)
  );
  const metrics = dadContentMetrics(Math.max(1, width), Math.max(1, height), style, 1, fill);
  return (
    <DadContentBlock
      metrics={metrics}
      selected={selected}
      center={leaf.type === "image"}
      contentId={leaf.id}
      onPointerDown={() => {}}
    >
      {leaf.type === "image" ? (
        view.imageSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={view.imageSrc}
            alt={view.imageAlt || ""}
            className={`h-full w-full ${dadImageFitClass(dadImageFit(view.imageContent?.objectFit))}`}
            draggable={false}
            onLoad={(event) => {
              rememberDadImagePixels(
                view.imageSrc,
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight
              );
            }}
          />
        ) : (
          <span className="text-xs text-zinc-500">Image</span>
        )
      ) : (
        <DadTextFrame text={view.text} content={view.textContent} placeholder />
      )}
    </DadContentBlock>
  );
}

function ContentNavBar({
  leaf,
  zoom,
  onInsert,
  onDelete,
  onSetType,
}: {
  leaf: DadContentLeaf;
  zoom: number;
  onInsert: () => void;
  onDelete: () => void;
  onSetType: (type: "image" | "text" | "button") => void;
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  useEffect(() => {
    setTypeMenuOpen(false);
  }, [leaf.id]);
  useEffect(() => {
    if (!typeMenuOpen) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-dad-content-nav]")) return;
      setTypeMenuOpen(false);
    };
    window.document.addEventListener("mousedown", onDoc);
    return () => window.document.removeEventListener("mousedown", onDoc);
  }, [typeMenuOpen]);
  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      const el = window.document.querySelector(
        `[data-dad-content="${CSS.escape(leaf.id)}"]`
      );
      if (!el) {
        setPos((current) => (current == null ? current : null));
        return;
      }
      const rect = el.getBoundingClientRect();
      const next = { top: Math.max(8, rect.top - 6), left: rect.left };
      setPos((current) =>
        current && current.top === next.top && current.left === next.left ? current : next
      );
    };
    const loop = () => {
      update();
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, [leaf.id, zoom]);

  if (!pos) return null;
  const label =
    leaf.type === "image" ? "Image" : leaf.type === "text" ? "Text" : leaf.type === "button" ? "CTA" : "Content";
  const Icon = leaf.type === "image" ? ImageIcon : leaf.type === "button" ? MousePointerClick : Type;
  return createPortal(
    <div
      data-dad-content-nav
      className="pointer-events-auto fixed z-[220]"
      style={{ top: pos.top, left: pos.left, transform: "translateY(-100%)" }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-1 shadow-xl">
        <div className="relative">
          <button
            type="button"
            className={`flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 ${
              typeMenuOpen ? "bg-zinc-100 text-zinc-900" : ""
            }`}
            aria-label="Change content type"
            title="Change content type"
            onClick={() => setTypeMenuOpen((open) => !open)}
          >
            <Icon size={12} />
            {label}
          </button>
          {typeMenuOpen ? (
            <div className="absolute top-[calc(100%+4px)] left-0 z-50 min-w-[168px] overflow-hidden rounded-md border border-zinc-200 bg-white py-1 shadow-xl">
              <div className="px-3 py-1.5 text-[10px] font-medium text-zinc-400">
                Update content to…
              </div>
              {(
                [
                  { type: "text" as const, name: "Text", EntryIcon: Type },
                  { type: "image" as const, name: "Image", EntryIcon: ImageIcon },
                  { type: "button" as const, name: "CTA", EntryIcon: MousePointerClick },
                ]
              ).map((entry) => (
                <button
                  key={entry.type}
                  type="button"
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-zinc-50 ${
                    leaf.type === entry.type ? "font-semibold text-zinc-900" : "text-zinc-700"
                  }`}
                  onClick={() => {
                    onSetType(entry.type);
                    setTypeMenuOpen(false);
                  }}
                >
                  <entry.EntryIcon size={13} className="text-zinc-500" />
                  {entry.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
          title="Open the left panel to choose where to add content"
          onClick={onInsert}
        >
          <Plus size={12} />
          Insert
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
          title="Delete this content"
          onClick={onDelete}
        >
          <Trash2 size={12} />
          Delete
        </button>
      </div>
    </div>,
    window.document.body
  );
}

function ContentInsertPanel({
  fullWidth,
  fullHeight,
  onClose,
  onPlace,
}: {
  fullWidth: boolean;
  fullHeight: boolean;
  onClose: () => void;
  onPlace: (place: DadContentPlace) => void;
}) {
  const items: {
    key: DadContentPlace;
    label: string;
    description: string;
    Icon: typeof ArrowUp;
  }[] = [
    {
      key: "above",
      label: "Above",
      description: "Add content above this one",
      Icon: ArrowUp,
    },
    {
      key: "below",
      label: "Below",
      description: "Add content below this one",
      Icon: ArrowDown,
    },
  ];
  if (fullWidth) {
    items.push(
      {
        key: "full-above",
        label: "Full width above",
        description: "Spans the whole card width, above this side-by-side row",
        Icon: ArrowUp,
      },
      {
        key: "full-below",
        label: "Full width below",
        description: "Spans the whole card width, below this side-by-side row",
        Icon: ArrowDown,
      }
    );
  }
  items.push(
    {
      key: "left",
      label: "Left",
      description: "Add content to the left of this one",
      Icon: ArrowLeft,
    },
    {
      key: "right",
      label: "Right",
      description: "Add content to the right of this one",
      Icon: ArrowRight,
    }
  );
  if (fullHeight) {
    items.push(
      {
        key: "full-left",
        label: "Full height left",
        description: "Spans the whole card height, to the left of this stacked column",
        Icon: ArrowLeft,
      },
      {
        key: "full-right",
        label: "Full height right",
        description: "Spans the whole card height, to the right of this stacked column",
        Icon: ArrowRight,
      }
    );
  }

  return (
    <aside
      className="pointer-events-auto absolute left-4 top-4 bottom-4 z-40 flex w-[250px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl sm:w-[270px]"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          Insert content
        </span>
        <button
          type="button"
          aria-label="Close insert"
          title="Close insert"
          className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-1 px-2 py-2">
          <p className="px-2 pb-2 text-[11px] leading-snug text-zinc-400">
            Choose where the new content should go relative to the selected content.
          </p>
          {items.map(({ key, label, description, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onPlace(key)}
              className="flex w-full items-start gap-2.5 rounded-lg px-2 py-2.5 text-left hover:bg-violet-50"
            >
              <Icon size={14} className="mt-0.5 shrink-0 text-violet-500" />
              <span className="min-w-0">
                <span className="block text-[12px] font-medium text-zinc-800">{label}</span>
                <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                  {description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

function readSpace(value: string): number {
  const next = Math.round(Number(value));
  if (!Number.isFinite(next)) return 0;
  return Math.max(0, Math.min(DAD_SPACE_MAX, next));
}

function CardRadiusField({
  value,
  onChange,
  onDone,
}: {
  value: number;
  onChange: (value: number) => void;
  onDone: () => void;
}) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        Border radius
      </span>
      <input
        type="number"
        min={0}
        max={DAD_RADIUS_MAX}
        value={value}
        onChange={(event) => {
          const next = Math.round(Number(event.target.value));
          onChange(
            Number.isFinite(next) ? Math.max(0, Math.min(DAD_RADIUS_MAX, next)) : 0
          );
        }}
        onBlur={onDone}
        className="h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
      />
    </label>
  );
}

function DadColorRow({
  label,
  value,
  swatch,
  onChange,
  onDone,
}: {
  label: string;
  value: string;
  swatch: string;
  onChange: (value: string) => void;
  onDone: () => void;
}) {
  return (
    <div className="mb-3">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </span>
      <div className="flex items-center gap-2">
        <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-200">
          <span className="absolute inset-0" style={{ background: swatch || "#ffffff" }} />
          <input
            type="color"
            aria-label={label}
            value={normalizeHex(swatch) ?? "#ffffff"}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onDone}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <NamedHexInput
          value={value}
          onChange={onChange}
          onBlur={onDone}
          className="h-7 min-w-0 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
        />
      </div>
    </div>
  );
}

function DadTextFrame({
  text,
  content,
  placeholder,
}: {
  text: string;
  content: EmailDadContentStyle | undefined;
  placeholder?: boolean;
}) {
  const align = dadTextAlign(content?.textAlign);
  const vertical = dadTextVAlign(content?.verticalAlign);
  const copy = text.trim();
  return (
    <span
      className={`flex h-full w-full flex-col overflow-hidden text-sm leading-snug ${
        copy ? "text-zinc-900" : "text-zinc-400"
      }`}
      style={{
        textAlign: align,
        justifyContent:
          vertical === "middle" ? "center" : vertical === "bottom" ? "flex-end" : "flex-start",
      }}
    >
      {copy || !placeholder ? text : "Text"}
    </span>
  );
}

function AlignChoices<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </span>
      <div className="flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
        {options.map(([option, name]) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={`h-6 flex-1 rounded-[5px] text-[10px] font-medium ${
              value === option ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

function TextAlignFields({
  align,
  vertical,
  onChange,
}: {
  align: DadTextAlign;
  vertical: DadTextVAlign;
  onChange: (patch: Pick<EmailDadContentStyle, "textAlign" | "verticalAlign">) => void;
}) {
  return (
    <div className="mb-3 grid grid-cols-1 gap-2">
      <AlignChoices
        label="Horizontal"
        value={align}
        options={[
          ["left", "Left"],
          ["center", "Center"],
          ["right", "Right"],
        ]}
        onChange={(textAlign) => onChange({ textAlign })}
      />
      <AlignChoices
        label="Vertical"
        value={vertical}
        options={[
          ["top", "Top"],
          ["middle", "Middle"],
          ["bottom", "Bottom"],
        ]}
        onChange={(verticalAlign) => onChange({ verticalAlign })}
      />
    </div>
  );
}

function ChromeFields({
  storedBackground,
  swatch,
  margin,
  padding,
  onPatch,
  onDone,
  backgroundPlaceholder,
}: {
  storedBackground: string;
  swatch: string;
  margin: [number, number, number, number];
  padding: [number, number, number, number];
  onPatch: (patch: EmailDadContentStyle) => void;
  onDone: () => void;
  backgroundPlaceholder?: string;
}) {
  return (
    <>
      <div className="mb-3">
        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
          Background
        </span>
        <div className="mb-2 flex items-center gap-2">
          <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-200">
            <span className="absolute inset-0" style={{ background: swatch || "#ffffff" }} />
            <input
              type="color"
              aria-label="Background"
              value={normalizeHex(swatch) ?? "#ffffff"}
              onChange={(event) => onPatch({ backgroundColor: event.target.value })}
              onBlur={onDone}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
          <NamedHexInput
            value={storedBackground}
            placeholder={backgroundPlaceholder}
            onChange={(value) => onPatch({ backgroundColor: value })}
            onBlur={onDone}
            className="h-7 min-w-0 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
          />
        </div>
        <SourceColorSwatches
          value={swatch}
          onPick={(hex) => {
            onPatch({ backgroundColor: hex });
            onDone();
          }}
        />
      </div>
      <CardSpacingField
        label="Margin"
        values={margin}
        onChange={([top, right, bottom, left]) =>
          onPatch({
            marginTop: top,
            marginRight: right,
            marginBottom: bottom,
            marginLeft: left,
          })
        }
        onDone={onDone}
      />
      <CardSpacingField
        label="Padding"
        values={padding}
        onChange={([top, right, bottom, left]) =>
          onPatch({
            paddingTop: top,
            paddingRight: right,
            paddingBottom: bottom,
            paddingLeft: left,
          })
        }
        onDone={onDone}
      />
    </>
  );
}

function CardSpacingField({
  label,
  values,
  onChange,
  onDone,
}: {
  label: string;
  values: [number, number, number, number];
  onChange: (next: [number, number, number, number]) => void;
  onDone: () => void;
}) {
  const equal = values.every((value) => value === values[0]);
  const [mode, setMode] = useState<"all" | "each">(equal ? "all" : "each");
  const inputClass =
    "h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";

  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
          {label}
        </span>
        <button
          type="button"
          className="text-[10px] font-medium text-zinc-500 hover:text-zinc-800"
          onClick={() => {
            if (mode === "all") {
              setMode("each");
              return;
            }
            onChange([values[0], values[0], values[0], values[0]]);
            setMode("all");
          }}
        >
          {mode === "all" ? "Each side" : "All sides"}
        </button>
      </div>
      {mode === "all" ? (
        <input
          type="number"
          min={0}
          max={DAD_SPACE_MAX}
          aria-label={label}
          value={values[0]}
          onChange={(event) => {
            const next = readSpace(event.target.value);
            onChange([next, next, next, next]);
          }}
          onBlur={onDone}
          className={inputClass}
        />
      ) : (
        <div className="grid grid-cols-4 gap-1">
          {(["Top", "Right", "Bottom", "Left"] as const).map((side, index) => (
            <label key={side} className="block">
              <span className="mb-0.5 block text-[10px] text-zinc-400">{side}</span>
              <input
                type="number"
                min={0}
                max={DAD_SPACE_MAX}
                aria-label={`${label} ${side}`}
                value={values[index]}
                onChange={(event) => {
                  const next = [...values] as [number, number, number, number];
                  next[index] = readSpace(event.target.value);
                  onChange(next);
                }}
                onBlur={onDone}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
