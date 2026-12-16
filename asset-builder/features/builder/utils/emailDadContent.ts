import type { DadContentBoard, DadContentLeaf, DadContentNode, EmailDadCard } from "../types";
import { dadCardMode, type DadRect } from "./emailDadLayout";

export const DAD_CONTENT_MIN_WIDTH = 48;
export const DAD_CONTENT_MIN_HEIGHT = 40;

export type DadContentSide = "above" | "below" | "left" | "right";

export type DadContentPlace =
  | DadContentSide
  | "full-above"
  | "full-below"
  | "full-left"
  | "full-right";

function contentId(): string {
  return `dad-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function leaf(partial: Omit<DadContentLeaf, "kind">): DadContentLeaf {
  return { kind: "leaf", ...partial };
}

/** The content tree for a card. Cards without `content` become one leaf, or the older image-and-text stack. */
export function dadContentRoot(card: EmailDadCard): DadContentNode {
  if (card.content) return card.content;
  if (dadCardMode(card) === "split") {
    return {
      kind: "split",
      id: `${card.id}:split`,
      axis: "column",
      children: [
        leaf({
          id: `${card.id}:image`,
          type: "image",
          imageSrc: card.imageSrc,
          imageAlt: card.imageAlt,
          text: "",
          imageContent: card.imageContent,
        }),
        leaf({
          id: `${card.id}:text`,
          type: "text",
          imageSrc: "",
          imageAlt: "",
          text: card.text,
          textContent: card.textContent,
        }),
      ],
    };
  }
  const mode = dadCardMode(card);
  return leaf({
    id: `${card.id}:content`,
    type: mode === "image" || mode === "text" ? mode : "placeholder",
    imageSrc: card.imageSrc,
    imageAlt: card.imageAlt,
    text: card.text,
    imageContent: card.imageContent,
    textContent: card.textContent,
  });
}

export function findDadContentLeaf(
  node: DadContentNode,
  id: string
): DadContentLeaf | null {
  if (node.kind === "leaf") return node.id === id ? node : null;
  for (const child of node.children) {
    const found = findDadContentLeaf(child, id);
    if (found) return found;
  }
  return null;
}

export function replaceDadContentLeaf(
  node: DadContentNode,
  next: DadContentLeaf
): DadContentNode {
  if (node.kind === "leaf") return node.id === next.id ? next : node;
  if (node.kind === "board") {
    return {
      ...node,
      children: node.children.map((child) => (child.id === next.id ? next : child)),
    };
  }
  return {
    ...node,
    children: node.children.map((child) => replaceDadContentLeaf(child, next)),
  };
}

function placeholderLeaf(): DadContentLeaf {
  return leaf({
    id: contentId(),
    type: "placeholder",
    imageSrc: "",
    imageAlt: "",
    text: "",
  });
}

/**
 * Place a new empty content piece in open space on `side`, or by splitting the selected piece.
 */
export function insertDadContent(
  root: DadContentNode,
  leafId: string,
  side: DadContentSide,
  bounds: { width: number; height: number }
): { root: DadContentNode; leafId: string } | null {
  return placeFreeContent(root, leafId, side, bounds);
}

function placeBeside(
  node: DadContentNode,
  leafId: string,
  axis: "row" | "column",
  before: boolean,
  created: DadContentLeaf
): DadContentNode | null {
  if (node.kind === "leaf") {
    if (node.id !== leafId) return null;
    const children = before ? [created, node] : [node, created];
    return { kind: "split", id: contentId(), axis, children };
  }
  if (node.kind === "board") return null;

  const index = node.children.findIndex(
    (child) => child.id === leafId || containsLeaf(child, leafId)
  );
  if (index < 0) return null;
  const child = node.children[index];
  if (child.kind === "leaf" && child.id === leafId && node.axis === axis) {
    const children = [...node.children];
    children.splice(before ? index : index + 1, 0, created);
    return { ...node, children };
  }
  const nested = placeBeside(child, leafId, axis, before, created);
  if (!nested) return null;
  const children = [...node.children];
  children[index] = nested;
  return { ...node, children };
}

function containsLeaf(node: DadContentNode, leafId: string): boolean {
  return findDadContentLeaf(node, leafId) != null;
}

function firstLeafId(node: DadContentNode): string {
  if (node.kind === "leaf") return node.id;
  return firstLeafId(node.children[0]);
}

/** A side-by-side row can take a full-width band. A stacked column can take a full-height band. */
export function dadContentBands(
  root: DadContentNode,
  leafId: string
): { fullWidth: boolean; fullHeight: boolean } {
  if (root.kind === "board") {
    const self = root.children.find((child) => child.id === leafId);
    if (!self || !leafHasRect(self)) return { fullWidth: false, fullHeight: false };
    const selfRect = leafRect(self);
    const others = root.children
      .filter((child) => child.id !== leafId && leafHasRect(child))
      .map(leafRect);
    return {
      fullWidth: others.some((other) =>
        rangesOverlap(selfRect.y, selfRect.y + selfRect.height, other.y, other.y + other.height)
      ),
      fullHeight: others.some((other) =>
        rangesOverlap(selfRect.x, selfRect.x + selfRect.width, other.x, other.x + other.width)
      ),
    };
  }
  const axes = new Set<"row" | "column">();
  collectSplitAxes(root, leafId, axes);
  return { fullWidth: axes.has("row"), fullHeight: axes.has("column") };
}

function collectSplitAxes(
  node: DadContentNode,
  leafId: string,
  axes: Set<"row" | "column">
): boolean {
  if (node.kind === "leaf") return node.id === leafId;
  if (node.kind === "board") return node.children.some((child) => child.id === leafId);
  let found = false;
  for (const child of node.children) {
    if (collectSplitAxes(child, leafId, axes)) found = true;
  }
  if (found && node.children.length > 1) axes.add(node.axis);
  return found;
}

/**
 * A full-width piece spans the side-by-side row. A full-height piece spans the stacked column.
 */
export function insertDadContentBand(
  root: DadContentNode,
  leafId: string,
  place: "full-above" | "full-below" | "full-left" | "full-right",
  bounds: { width: number; height: number }
): { root: DadContentNode; leafId: string } | null {
  const board = contentBoard(root, bounds.width, bounds.height);
  const self = board.children.find((child) => child.id === leafId);
  if (!self) return null;
  const created = placeholderLeaf();
  const horizontal = place === "full-above" || place === "full-below";
  const bandHeight = Math.max(
    DAD_CONTENT_MIN_HEIGHT,
    Math.min(80, Math.round(bounds.height / 3))
  );
  const bandWidth = Math.max(
    DAD_CONTENT_MIN_WIDTH,
    Math.min(120, Math.round(bounds.width / 3))
  );
  const rect: DadRect = horizontal
    ? { x: 0, y: 0, width: bounds.width, height: bandHeight }
    : { x: 0, y: 0, width: bandWidth, height: bounds.height };
  const others = board.children
    .filter((child) => child.id !== leafId)
    .map(leafRect);
  const selfRect = leafRect(self);
  const spot = findBandSpot(rect, selfRect, place, others, bounds.width, bounds.height);
  if (!spot) return null;
  created.x = spot.x;
  created.y = spot.y;
  created.width = spot.width;
  created.height = spot.height;
  return {
    root: { ...board, children: [...board.children, created] },
    leafId: created.id,
  };
}

function nearestSplit(
  node: DadContentNode,
  leafId: string,
  axis: "row" | "column"
): DadContentNode | null {
  if (node.kind !== "split") return null;
  for (const child of node.children) {
    const deeper = nearestSplit(child, leafId, axis);
    if (deeper) return deeper;
  }
  if (
    node.axis === axis &&
    node.children.length > 1 &&
    containsLeaf(node, leafId)
  ) {
    return node;
  }
  return null;
}

function insertAround(
  node: DadContentNode,
  targetId: string,
  axis: "row" | "column",
  before: boolean,
  created: DadContentLeaf
): DadContentNode | null {
  if (node.id === targetId) {
    const children = before ? [created, node] : [node, created];
    return { kind: "split", id: contentId(), axis, children };
  }
  if (node.kind !== "split") return null;
  const index = node.children.findIndex(
    (child) => child.id === targetId || containsNode(child, targetId)
  );
  if (index < 0) return null;
  const child = node.children[index];
  if (child.id === targetId && node.axis === axis) {
    const children = [...node.children];
    children.splice(before ? index : index + 1, 0, created);
    return { ...node, children };
  }
  const nested = insertAround(child, targetId, axis, before, created);
  if (!nested) return null;
  const children = [...node.children];
  children[index] = nested;
  return { ...node, children };
}

function containsNode(node: DadContentNode, id: string): boolean {
  if (node.id === id) return true;
  if (node.kind === "leaf") return false;
  return node.children.some((child) => containsNode(child, id));
}

/** Drop one piece. A card with nothing left becomes an empty Select content piece. */
export function removeDadContent(
  root: DadContentNode,
  leafId: string
): { root: DadContentNode; focusId: string } | null {
  if (!findDadContentLeaf(root, leafId)) return null;
  if (root.kind === "leaf") {
    const empty = placeholderLeaf();
    return { root: empty, focusId: empty.id };
  }
  const stripped = stripLeaf(root, leafId);
  if (!stripped) {
    const empty = placeholderLeaf();
    return { root: empty, focusId: empty.id };
  }
  const collapsed = collapseSplit(stripped.node);
  const focusId = findDadContentLeaf(collapsed, stripped.focusId)
    ? stripped.focusId
    : firstLeafId(collapsed);
  return { root: collapsed, focusId };
}

function stripLeaf(
  node: DadContentNode,
  leafId: string
): { node: DadContentNode; focusId: string } | null {
  if (node.kind === "leaf") return null;
  if (node.kind === "board") {
    const index = node.children.findIndex((child) => child.id === leafId);
    if (index < 0) return null;
    const children = node.children.filter((child) => child.id !== leafId);
    if (children.length === 0) return null;
    const neighbor = children[Math.min(index, children.length - 1)];
    return { node: { ...node, children }, focusId: neighbor.id };
  }
  const index = node.children.findIndex(
    (child) => child.id === leafId || containsLeaf(child, leafId)
  );
  if (index < 0) return null;
  const child = node.children[index];
  if (child.kind === "leaf" && child.id === leafId) {
    const children = node.children.filter((_, item) => item !== index);
    if (children.length === 0) return null;
    const neighbor = children[Math.min(index, children.length - 1)];
    return {
      node: { ...node, children },
      focusId: firstLeafId(neighbor),
    };
  }
  const nested = stripLeaf(child, leafId);
  if (!nested) return null;
  const children = [...node.children];
  children[index] = nested.node;
  return { node: { ...node, children }, focusId: nested.focusId };
}

function collapseSplit(node: DadContentNode): DadContentNode {
  if (node.kind === "leaf" || node.kind === "board") return node;
  const children = node.children.map((child) => collapseSplit(child));
  if (children.length === 1) return children[0];
  return { ...node, children };
}

function leafHasRect(leaf: DadContentLeaf): boolean {
  return [leaf.x, leaf.y, leaf.width, leaf.height].every(
    (value) => typeof value === "number" && Number.isFinite(value)
  );
}

/** A single filling piece stays on the card fields. A placed rectangle is stored on `content`. */
export function dadContentPatch(
  root: DadContentNode
): Partial<EmailDadCard> {
  if (root.kind === "leaf") {
    if (leafHasRect(root) || root.type === "button") {
      return {
        content: { kind: "board", id: contentId(), children: [root] },
      };
    }
    return {
      content: undefined,
      contentType: root.type === "image" || root.type === "text" ? root.type : undefined,
      imageSrc: root.imageSrc,
      imageAlt: root.imageAlt,
      text: root.text,
      href: root.href,
      buttonColor: root.buttonColor,
      textColor: root.textColor,
      imageContent: root.imageContent,
      textContent: root.textContent,
    };
  }
  return { content: root };
}

export function leafAsCard(card: EmailDadCard, node: DadContentLeaf): EmailDadCard {
  return {
    ...card,
    content: undefined,
    contentType: node.type === "placeholder" ? undefined : node.type,
    imageSrc: node.imageSrc,
    imageAlt: node.imageAlt,
    text: node.text,
    href: node.href,
    buttonColor: node.buttonColor,
    textColor: node.textColor,
    imageContent: node.imageContent,
    textContent: node.textContent,
  };
}

export type PlacedDadContent = { leaf: DadContentLeaf; rect: DadRect };

export function leafRect(leaf: DadContentLeaf): DadRect {
  return {
    x: leaf.x ?? 0,
    y: leaf.y ?? 0,
    width: leaf.width ?? 0,
    height: leaf.height ?? 0,
  };
}

function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0;
}

function contentOverlaps(a: DadRect, b: DadRect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function contentFits(
  rect: DadRect,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): boolean {
  if (rect.width < DAD_CONTENT_MIN_WIDTH || rect.height < DAD_CONTENT_MIN_HEIGHT) return false;
  if (rect.x < 0 || rect.y < 0) return false;
  if (rect.x + rect.width > boxWidth + 0.5 || rect.y + rect.height > boxHeight + 0.5) return false;
  return !others.some((other) => contentOverlaps(rect, other));
}

/** Rectangles for every piece. A lone piece with no position fills the area. */
export function layoutDadContent(
  node: DadContentNode,
  width: number,
  height: number
): PlacedDadContent[] {
  if (node.kind === "leaf") {
    return [{ leaf: node, rect: explicitOrFill(node, 0, 0, width, height) }];
  }
  if (node.kind === "board") {
    return node.children.map((child) => ({
      leaf: child,
      rect: clampContentRect(explicitOrFill(child, 0, 0, width, height), width, height),
    }));
  }
  return layoutSplit(node, 0, 0, width, height);
}

function explicitOrFill(
  leaf: DadContentLeaf,
  x: number,
  y: number,
  width: number,
  height: number
): DadRect {
  if (leafHasRect(leaf)) return leafRect(leaf);
  return { x, y, width, height };
}

function clampContentRect(rect: DadRect, boxWidth: number, boxHeight: number): DadRect {
  const width = Math.max(1, Math.min(rect.width, boxWidth));
  const height = Math.max(1, Math.min(rect.height, boxHeight));
  return {
    x: Math.max(0, Math.min(rect.x, Math.max(0, boxWidth - width))),
    y: Math.max(0, Math.min(rect.y, Math.max(0, boxHeight - height))),
    width,
    height,
  };
}

function layoutSplit(
  node: DadContentNode,
  x: number,
  y: number,
  width: number,
  height: number
): PlacedDadContent[] {
  if (node.kind === "leaf") {
    return [{ leaf: node, rect: explicitOrFill(node, x, y, width, height) }];
  }
  if (node.kind === "board") {
    return node.children.map((child) => ({
      leaf: child,
      rect: {
        x: x + (child.x ?? 0),
        y: y + (child.y ?? 0),
        width: child.width ?? width,
        height: child.height ?? height,
      },
    }));
  }
  const along = node.axis === "row" ? width : height;
  const count = Math.max(1, node.children.length);
  const base = Math.floor(along / count);
  let used = 0;
  const sizes = node.children.map((_, index) => {
    const size = index === count - 1 ? along - used : base;
    used += size;
    return size;
  });
  const placed: PlacedDadContent[] = [];
  let cursor = 0;
  node.children.forEach((child, index) => {
    const size = sizes[index];
    const childWidth = node.axis === "row" ? size : width;
    const childHeight = node.axis === "row" ? height : size;
    const childX = node.axis === "row" ? x + cursor : x;
    const childY = node.axis === "row" ? y : y + cursor;
    placed.push(...layoutSplit(child, childX, childY, childWidth, childHeight));
    cursor += size;
  });
  return placed;
}

export function contentBoard(
  node: DadContentNode,
  width: number,
  height: number
): DadContentBoard {
  const placed = layoutDadContent(node, width, height);
  return {
    kind: "board",
    id: node.kind === "board" ? node.id : contentId(),
    children: placed.map(({ leaf, rect }) => ({
      ...leaf,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    })),
  };
}

export function moveContentPiece(
  start: DadRect,
  dx: number,
  dy: number,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): DadRect {
  const moveBy = (mx: number, my: number): DadRect => ({
    ...start,
    x: Math.round(Math.min(Math.max(0, start.x + mx), Math.max(0, boxWidth - start.width))),
    y: Math.round(Math.min(Math.max(0, start.y + my), Math.max(0, boxHeight - start.height))),
  });
  const full = moveBy(dx, dy);
  if (contentFits(full, others, boxWidth, boxHeight)) return full;
  const xOnly = moveBy(dx, 0);
  if (contentFits(xOnly, others, boxWidth, boxHeight)) return xOnly;
  const yOnly = moveBy(0, dy);
  if (contentFits(yOnly, others, boxWidth, boxHeight)) return yOnly;
  return start;
}

export function resizeContentPiece(
  start: DadRect,
  handle: string,
  dx: number,
  dy: number,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): DadRect {
  const movesWest = handle.includes("w");
  const movesEast = handle.includes("e");
  const movesNorth = handle.includes("n");
  const movesSouth = handle.includes("s");
  let left = start.x;
  let right = start.x + start.width;
  let top = start.y;
  let bottom = start.y + start.height;
  if (movesEast) right += dx;
  if (movesWest) left += dx;
  if (movesSouth) bottom += dy;
  if (movesNorth) top += dy;
  left = Math.max(0, Math.min(left, boxWidth - DAD_CONTENT_MIN_WIDTH));
  right = Math.min(boxWidth, Math.max(right, left + DAD_CONTENT_MIN_WIDTH));
  top = Math.max(0, Math.min(top, boxHeight - DAD_CONTENT_MIN_HEIGHT));
  bottom = Math.min(boxHeight, Math.max(bottom, top + DAD_CONTENT_MIN_HEIGHT));
  const next: DadRect = {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
  if (!contentFits(next, others, boxWidth, boxHeight)) return start;
  return next;
}

export function findContentSlot(
  others: DadRect[],
  boxWidth: number,
  boxHeight: number,
  width: number,
  height: number,
  prefer?: { x: number; y: number }
): DadRect | null {
  const w = Math.min(Math.round(width), boxWidth);
  const h = Math.min(Math.round(height), boxHeight);
  if (w < DAD_CONTENT_MIN_WIDTH || h < DAD_CONTENT_MIN_HEIGHT) return null;
  if (w > boxWidth || h > boxHeight) return null;
  const spots: { x: number; y: number }[] = [];
  if (prefer) {
    spots.push({
      x: Math.round(Math.min(Math.max(0, prefer.x), boxWidth - w)),
      y: Math.round(Math.min(Math.max(0, prefer.y), boxHeight - h)),
    });
  }
  const step = 12;
  for (let y = 0; y <= boxHeight - h; y += step) {
    for (let x = 0; x <= boxWidth - w; x += step) {
      spots.push({ x, y });
    }
  }
  for (const spot of spots) {
    const rect = { ...spot, width: w, height: h };
    if (contentFits(rect, others, boxWidth, boxHeight)) return rect;
  }
  return null;
}

function placeFreeContent(
  root: DadContentNode,
  leafId: string,
  side: DadContentSide,
  bounds: { width: number; height: number }
): { root: DadContentBoard; leafId: string } | null {
  const board = contentBoard(root, bounds.width, bounds.height);
  const index = board.children.findIndex((child) => child.id === leafId);
  if (index < 0) return null;
  const self = board.children[index];
  const selfRect = leafRect(self);
  const others = board.children.filter((child) => child.id !== leafId).map(leafRect);
  const created = placeholderLeaf();
  const slot = openSlotBeside(selfRect, side, others, bounds.width, bounds.height);
  const carved = slot ? null : carveBeside(selfRect, side, others, bounds.width, bounds.height);
  const nextSelf = carved?.self ?? selfRect;
  const nextRect = slot ?? carved?.created ?? null;
  if (!nextRect) return null;
  created.x = nextRect.x;
  created.y = nextRect.y;
  created.width = nextRect.width;
  created.height = nextRect.height;
  const children = board.children.map((child) =>
    child.id === leafId ? { ...child, ...nextSelf } : child
  );
  children.push(created);
  return { root: { ...board, children }, leafId: created.id };
}

function openSlotBeside(
  self: DadRect,
  side: DadContentSide,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): DadRect | null {
  const width = Math.max(DAD_CONTENT_MIN_WIDTH, Math.min(self.width, Math.round(boxWidth / 2)));
  const height = Math.max(DAD_CONTENT_MIN_HEIGHT, Math.min(self.height, Math.round(boxHeight / 2)));
  const prefer =
    side === "left"
      ? { x: self.x - width, y: self.y }
      : side === "right"
        ? { x: self.x + self.width, y: self.y }
        : side === "above"
          ? { x: self.x, y: self.y - height }
          : { x: self.x, y: self.y + self.height };
  const size =
    side === "left" || side === "right"
      ? { width, height: self.height }
      : { width: self.width, height };
  return findContentSlot(others.concat(self), boxWidth, boxHeight, size.width, size.height, prefer);
}

function carveBeside(
  self: DadRect,
  side: DadContentSide,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): { self: DadRect; created: DadRect } | null {
  if (side === "left" || side === "right") {
    const half = Math.floor(self.width / 2);
    if (half < DAD_CONTENT_MIN_WIDTH || self.width - half < DAD_CONTENT_MIN_WIDTH) return null;
    const created: DadRect =
      side === "left"
        ? { x: self.x, y: self.y, width: half, height: self.height }
        : { x: self.x + self.width - (self.width - half), y: self.y, width: self.width - half, height: self.height };
    const kept: DadRect =
      side === "left"
        ? { x: self.x + half, y: self.y, width: self.width - half, height: self.height }
        : { x: self.x, y: self.y, width: half, height: self.height };
    if (!contentFits(created, others, boxWidth, boxHeight)) return null;
    if (!contentFits(kept, others.concat(created), boxWidth, boxHeight)) return null;
    return { self: kept, created };
  }
  const half = Math.floor(self.height / 2);
  if (half < DAD_CONTENT_MIN_HEIGHT || self.height - half < DAD_CONTENT_MIN_HEIGHT) return null;
  const created: DadRect =
    side === "above"
      ? { x: self.x, y: self.y, width: self.width, height: half }
      : { x: self.x, y: self.y + half, width: self.width, height: self.height - half };
  const kept: DadRect =
    side === "above"
      ? { x: self.x, y: self.y + half, width: self.width, height: self.height - half }
      : { x: self.x, y: self.y, width: self.width, height: half };
  if (!contentFits(created, others, boxWidth, boxHeight)) return null;
  if (!contentFits(kept, others.concat(created), boxWidth, boxHeight)) return null;
  return { self: kept, created };
}

function findBandSpot(
  size: DadRect,
  self: DadRect,
  place: "full-above" | "full-below" | "full-left" | "full-right",
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): DadRect | null {
  const obstacles = others.concat(self);
  if (place === "full-above" || place === "full-below") {
    const height = Math.min(size.height, boxHeight);
    const yStart = place === "full-above" ? self.y - height : self.y + self.height;
    const candidates = [yStart, place === "full-above" ? 0 : boxHeight - height];
    for (let y = 0; y <= boxHeight - height; y += 8) candidates.push(y);
    for (const y of candidates) {
      const rect = { x: 0, y: Math.max(0, Math.min(y, boxHeight - height)), width: boxWidth, height };
      if (contentFits(rect, obstacles, boxWidth, boxHeight)) return rect;
    }
    return null;
  }
  const width = Math.min(size.width, boxWidth);
  const xStart = place === "full-left" ? self.x - width : self.x + self.width;
  const candidates = [xStart, place === "full-left" ? 0 : boxWidth - width];
  for (let x = 0; x <= boxWidth - width; x += 8) candidates.push(x);
  for (const x of candidates) {
    const rect = { x: Math.max(0, Math.min(x, boxWidth - width)), y: 0, width, height: boxHeight };
    if (contentFits(rect, obstacles, boxWidth, boxHeight)) return rect;
  }
  return null;
}

export function withContentRect(leaf: DadContentLeaf, rect: DadRect): DadContentLeaf {
  return { ...leaf, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}
