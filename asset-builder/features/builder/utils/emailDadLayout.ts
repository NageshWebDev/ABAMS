import type {
  DadContentNode,
  DadImageFit,
  EmailDadBox,
  EmailDadCard,
  EmailDadContentStyle,
} from "../types";

export const DAD_MIN_WIDTH = 140;
export const DAD_MIN_HEIGHT = 100;
export const DAD_NEW_CARD_WIDTH = 280;
export const DAD_NEW_CARD_HEIGHT = 220;

export function dadNewCardSize(boxWidth: number, boxHeight: number) {
  return {
    width: Math.min(DAD_NEW_CARD_WIDTH, Math.max(DAD_MIN_WIDTH, boxWidth)),
    height: Math.min(DAD_NEW_CARD_HEIGHT, Math.max(DAD_MIN_HEIGHT, boxHeight)),
  };
}
export const DAD_IMAGE_SHARE = 0.55;
export const DAD_SPACE_MAX = 80;
export const DAD_CARD_BACKGROUND = "#F2F2F2";
export const DAD_IMAGE_BACKGROUND = "#f4f4f5";
export const DAD_BUTTON_BACKGROUND = "#18181b";
export const DAD_BUTTON_TEXT = "#ffffff";
export const DAD_BUTTON_LABEL = "Shop now";
export const DAD_BUTTON_RADIUS = 8;
export const DAD_IMAGE_FITS = ["cover", "contain", "fill", "none", "scale-down"] as const;

export type DadTextAlign = "left" | "center" | "right";
export type DadTextVAlign = "top" | "middle" | "bottom";

export function dadTextAlign(value: string | undefined): DadTextAlign {
  if (value === "center" || value === "right") return value;
  return "left";
}

export function dadTextVAlign(value: string | undefined): DadTextVAlign {
  if (value === "middle" || value === "bottom") return value;
  return "top";
}

export function dadImageFit(value: string | undefined): DadImageFit {
  if (
    value === "contain" ||
    value === "fill" ||
    value === "none" ||
    value === "scale-down"
  ) {
    return value;
  }
  return "cover";
}
export const DAD_TEXT_PAD_X = 12;
export const DAD_TEXT_PAD_Y = 8;
export const DAD_BOX_PADDING = 10;
export const DAD_CARD_RADIUS = 8;
export const DAD_RADIUS_MAX = 48;

/** How much of the empty-slot prompt fits in the slot. */
export type DadEmptyPrompt = "full" | "title" | "row" | "icon";

export function dadEmptyPrompt(width: number, height: number): DadEmptyPrompt {
  if (width < 48 || height < 40) return "icon";
  if (width < 96) return "icon";
  if (height < 88 && width >= height) return "row";
  if (height < 72) return "icon";
  if (width < 160 || height < 140) return "title";
  return "full";
}

export function dadCardRadius(value: number | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.min(DAD_RADIUS_MAX, Math.round(value)));
  }
  return DAD_CARD_RADIUS;
}

export type DadCardMetrics = {
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  background: string;
  cardWidth: number;
  cardHeight: number;
  contentWidth: number;
  contentHeight: number;
  imageHeight: number;
  textHeight: number;
  border: number;
};

export function emptyDadCardStyle(): Pick<
  EmailDadCard,
  | "backgroundColor"
  | "marginTop"
  | "marginRight"
  | "marginBottom"
  | "marginLeft"
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft"
  | "borderRadius"
  | "imageContent"
  | "textContent"
> {
  return {
    backgroundColor: DAD_CARD_BACKGROUND,
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    paddingTop: DAD_BOX_PADDING,
    paddingRight: DAD_BOX_PADDING,
    paddingBottom: DAD_BOX_PADDING,
    paddingLeft: DAD_BOX_PADDING,
    borderRadius: DAD_CARD_RADIUS,
    imageContent: {
      backgroundColor: DAD_IMAGE_BACKGROUND,
      marginTop: 0,
      marginRight: 0,
      marginBottom: 0,
      marginLeft: 0,
      paddingTop: 0,
      paddingRight: 0,
      paddingBottom: 0,
      paddingLeft: 0,
      objectFit: "cover",
    },
    textContent: {
      backgroundColor: "",
      marginTop: 0,
      marginRight: 0,
      marginBottom: 0,
      marginLeft: 0,
      paddingTop: DAD_TEXT_PAD_Y,
      paddingRight: DAD_TEXT_PAD_X,
      paddingBottom: DAD_TEXT_PAD_Y,
      paddingLeft: DAD_TEXT_PAD_X,
    },
  };
}

function dadSpace(value: number | undefined, scale: number): number {
  const raw = typeof value === "number" && Number.isFinite(value) ? value : 0;
  const clamped = Math.max(0, Math.min(DAD_SPACE_MAX, Math.round(raw)));
  return Math.max(0, Math.round(clamped * scale));
}

function fitPair(a: number, b: number, maxSum: number): [number, number] {
  if (a + b <= maxSum) return [a, b];
  if (maxSum <= 0) return [0, 0];
  const nextA = Math.min(a, Math.floor((a / Math.max(1, a + b)) * maxSum));
  return [nextA, maxSum - nextA];
}

export function dadCardBackground(value: string | undefined): string {
  const color = (value || "").trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return color;
  if (/^(rgb|rgba|hsl)\([0-9.,%\s]+\)$/i.test(color)) return color;
  return DAD_CARD_BACKGROUND;
}

/** Margin and padding live inside the card box. Existing cards omit them and stay flush. */
export function dadCardMetrics(
  width: number,
  height: number,
  card: Pick<
    EmailDadCard,
    | "backgroundColor"
    | "marginTop"
    | "marginRight"
    | "marginBottom"
    | "marginLeft"
    | "paddingTop"
    | "paddingRight"
    | "paddingBottom"
    | "paddingLeft"
  >,
  scale = 1
): DadCardMetrics {
  const minCard = 2;
  const [marginTop, marginBottom] = fitPair(
    dadSpace(card.marginTop, scale),
    dadSpace(card.marginBottom, scale),
    Math.max(0, height - minCard)
  );
  const [marginLeft, marginRight] = fitPair(
    dadSpace(card.marginLeft, scale),
    dadSpace(card.marginRight, scale),
    Math.max(0, width - minCard)
  );
  const cardWidth = Math.max(minCard, width - marginLeft - marginRight);
  const cardHeight = Math.max(minCard, height - marginTop - marginBottom);
  const border = 0;
  const innerW = cardWidth - border * 2;
  const innerH = cardHeight - border * 2;
  const [paddingTop, paddingBottom] = fitPair(
    dadSpace(card.paddingTop, scale),
    dadSpace(card.paddingBottom, scale),
    Math.max(0, innerH - 2)
  );
  const [paddingLeft, paddingRight] = fitPair(
    dadSpace(card.paddingLeft, scale),
    dadSpace(card.paddingRight, scale),
    Math.max(0, innerW - 2)
  );
  const contentWidth = Math.max(1, innerW - paddingLeft - paddingRight);
  const contentHeight = Math.max(1, innerH - paddingTop - paddingBottom);
  const imageHeight = Math.max(
    1,
    Math.min(contentHeight - 1, Math.round(contentHeight * DAD_IMAGE_SHARE))
  );
  return {
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    paddingTop,
    paddingRight,
    paddingBottom,
    paddingLeft,
    background: dadCardBackground(card.backgroundColor),
    cardWidth,
    cardHeight,
    contentWidth,
    contentHeight,
    imageHeight,
    textHeight: contentHeight - imageHeight,
    border,
  };
}

export type DadContentMetrics = {
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  background: string;
  slotWidth: number;
  slotHeight: number;
  boxWidth: number;
  boxHeight: number;
  innerWidth: number;
  innerHeight: number;
};

export function contentFill(value: string | undefined, fallback: string): string {
  if (!value?.trim()) return fallback;
  return dadCardBackground(value);
}

function side(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function resolvedImageContent(card: EmailDadCard): EmailDadContentStyle {
  const style = card.imageContent ?? {};
  return {
    backgroundColor: style.backgroundColor ?? DAD_IMAGE_BACKGROUND,
    marginTop: side(style.marginTop, 0),
    marginRight: side(style.marginRight, 0),
    marginBottom: side(style.marginBottom, 0),
    marginLeft: side(style.marginLeft, 0),
    paddingTop: side(style.paddingTop, 0),
    paddingRight: side(style.paddingRight, 0),
    paddingBottom: side(style.paddingBottom, 0),
    paddingLeft: side(style.paddingLeft, 0),
  };
}

export function resolvedTextContent(card: EmailDadCard): EmailDadContentStyle {
  const style = card.textContent ?? {};
  return {
    backgroundColor: style.backgroundColor ?? "",
    marginTop: side(style.marginTop, 0),
    marginRight: side(style.marginRight, 0),
    marginBottom: side(style.marginBottom, 0),
    marginLeft: side(style.marginLeft, 0),
    paddingTop: side(style.paddingTop, DAD_TEXT_PAD_Y),
    paddingRight: side(style.paddingRight, DAD_TEXT_PAD_X),
    paddingBottom: side(style.paddingBottom, DAD_TEXT_PAD_Y),
    paddingLeft: side(style.paddingLeft, DAD_TEXT_PAD_X),
    textAlign: dadTextAlign(style.textAlign),
    verticalAlign: dadTextVAlign(style.verticalAlign),
  };
}

/** Margin and padding live inside one content's share of the card. */
export function dadContentMetrics(
  slotWidth: number,
  slotHeight: number,
  style: EmailDadContentStyle,
  scale = 1,
  background = DAD_CARD_BACKGROUND
): DadContentMetrics {
  const minBox = 1;
  const [marginTop, marginBottom] = fitPair(
    dadSpace(style.marginTop, scale),
    dadSpace(style.marginBottom, scale),
    Math.max(0, slotHeight - minBox)
  );
  const [marginLeft, marginRight] = fitPair(
    dadSpace(style.marginLeft, scale),
    dadSpace(style.marginRight, scale),
    Math.max(0, slotWidth - minBox)
  );
  const boxWidth = Math.max(minBox, slotWidth - marginLeft - marginRight);
  const boxHeight = Math.max(minBox, slotHeight - marginTop - marginBottom);
  const [paddingTop, paddingBottom] = fitPair(
    dadSpace(style.paddingTop, scale),
    dadSpace(style.paddingBottom, scale),
    Math.max(0, boxHeight - minBox)
  );
  const [paddingLeft, paddingRight] = fitPair(
    dadSpace(style.paddingLeft, scale),
    dadSpace(style.paddingRight, scale),
    Math.max(0, boxWidth - minBox)
  );
  return {
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    paddingTop,
    paddingRight,
    paddingBottom,
    paddingLeft,
    background,
    slotWidth,
    slotHeight,
    boxWidth,
    boxHeight,
    innerWidth: Math.max(1, boxWidth - paddingLeft - paddingRight),
    innerHeight: Math.max(1, boxHeight - paddingTop - paddingBottom),
  };
}

export const DAD_LOREM =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";

export type DadCardMode = "placeholder" | "image" | "text" | "split" | "button";

/** New cards stay empty. Older cards with real copy keep their image-and-text stack. */
export function dadCardMode(card: EmailDadCard): DadCardMode {
  if (
    card.contentType === "image" ||
    card.contentType === "text" ||
    card.contentType === "split" ||
    card.contentType === "button"
  ) {
    return card.contentType;
  }
  const src = (card.imageSrc || "").trim();
  const text = (card.text || "").trim();
  const hasText = Boolean(text) && text !== DAD_LOREM;
  if (src && hasText) return "split";
  if (src) return "image";
  if (hasText) return "text";
  return "placeholder";
}

export type DadRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DadHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export function createDadCardId(): string {
  return `dad-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultEmailDadCard(
  boxWidth = 600,
  boxHeight = 900
): EmailDadCard {
  const width = Math.max(DAD_MIN_WIDTH, Math.round(boxWidth));
  const height = Math.max(
    DAD_MIN_HEIGHT,
    Math.min(360, Math.round(boxHeight))
  );
  return {
    id: createDadCardId(),
    x: 0,
    y: 0,
    width: Math.min(width, Math.round(boxWidth)),
    height: Math.min(height, Math.round(boxHeight)),
    imageSrc: "",
    imageAlt: "",
    text: "",
    ...emptyDadCardStyle(),
  };
}

export function createDadBoxId(): string {
  return `box-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmailDadCard(width: number, height: number): EmailDadCard {
  return {
    id: createDadCardId(),
    x: 0,
    y: 0,
    width,
    height,
    imageSrc: "",
    imageAlt: "",
    text: "",
    ...emptyDadCardStyle(),
  };
}

/** Reads `cards`, or the older single `card` field. */
export function dadBoxCards(box: {
  cards?: EmailDadCard[];
  card?: EmailDadCard;
}): EmailDadCard[] {
  if (Array.isArray(box.cards)) return box.cards;
  if (box.card) return [box.card];
  return [];
}

/** One block: the box size, and the cards that live inside it. */
export function createEmailDadBox(width = 600, height = 600): EmailDadBox {
  const boxWidth = Math.max(DAD_MIN_WIDTH, Math.round(width));
  const boxHeight = Math.max(DAD_MIN_HEIGHT, Math.round(height));
  return {
    id: createDadBoxId(),
    width: boxWidth,
    height: boxHeight,
    cards: [],
  };
}

export function createDefaultEmailDadBoxes(width = 600): EmailDadBox[] {
  return [createEmailDadBox(Math.min(600, width), 600)];
}

export function boxesFromCards(cards: EmailDadCard[]): EmailDadBox[] {
  return [...cards]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((card) => ({
      id: createDadBoxId(),
      width: card.width,
      height: card.height,
      cards: [card],
    }));
}

export function ensureDadBoxes(page: {
  emailDadBoxes?: EmailDadBox[];
  emailDadCards?: EmailDadCard[];
}): EmailDadBox[] {
  if (Array.isArray(page.emailDadBoxes)) return page.emailDadBoxes;
  if (page.emailDadCards?.length) return boxesFromCards(page.emailDadCards);
  return createDefaultEmailDadBoxes();
}

function withDefaultBoxPadding(card: EmailDadCard): EmailDadCard {
  const fill = (value: number | undefined) =>
    typeof value === "number" && Number.isFinite(value) ? value : DAD_BOX_PADDING;
  return {
    ...card,
    paddingTop: fill(card.paddingTop),
    paddingRight: fill(card.paddingRight),
    paddingBottom: fill(card.paddingBottom),
    paddingLeft: fill(card.paddingLeft),
  };
}

/** Keep each card where the user placed it. Coordinates are inside the box. */
export function layoutDadBoxes(boxes: EmailDadBox[], mailWidth: number): EmailDadBox[] {
  const width = Math.max(DAD_MIN_WIDTH, Math.round(mailWidth));
  return boxes.map((box) => {
    const height = Math.max(DAD_MIN_HEIGHT, Math.min(1200, Math.round(box.height)));
    const source = localizeDadCards(dadBoxCards(box), width, height);
    const cards = source.map((card) => clampDadCard(withDefaultBoxPadding(card), width, height));
    const pieces = (box.pieces ?? [])
      .map((piece) => ({
        ...piece,
        x: Math.max(0, Math.min(piece.x ?? 0, Math.max(0, width - (piece.width ?? 48)))),
        y: Math.max(0, Math.min(piece.y ?? 0, Math.max(0, height - (piece.height ?? 40)))),
      }))
      .filter((piece) => (piece.width ?? 0) > 0 && (piece.height ?? 0) > 0);
    return {
      id: box.id || createDadBoxId(),
      width,
      height,
      cards,
      ...(pieces.length > 0 ? { pieces } : {}),
    };
  });
}

function localizeDadCards(
  cards: EmailDadCard[],
  _boxWidth: number,
  boxHeight: number
): EmailDadCard[] {
  if (!cards.length) return cards;
  const stacked =
    cards.every((card) => card.height === boxHeight && card.y === cards[0].y) &&
    cards[0].y > 0;
  const artboard = cards.some(
    (card) => card.y >= boxHeight || card.y + card.height > boxHeight + 2
  );
  if (!stacked && !artboard) return cards;
  const minY = Math.min(...cards.map((card) => card.y));
  return cards.map((card) => ({ ...card, y: card.y - minY }));
}

function clampDadCard(card: EmailDadCard, boxWidth: number, boxHeight: number): EmailDadCard {
  const width = Math.max(
    DAD_MIN_WIDTH,
    Math.min(boxWidth, Math.round(card.width || DAD_NEW_CARD_WIDTH))
  );
  const height = Math.max(
    DAD_MIN_HEIGHT,
    Math.min(boxHeight, Math.round(card.height || DAD_NEW_CARD_HEIGHT))
  );
  return {
    ...card,
    width,
    height,
    x: Math.max(0, Math.min(boxWidth - width, Math.round(card.x))),
    y: Math.max(0, Math.min(boxHeight - height, Math.round(card.y))),
  };
}

export function dadBoxAt(
  boxes: EmailDadBox[],
  y: number
): { box: EmailDadBox; top: number; localY: number } | null {
  let top = 0;
  for (const box of boxes) {
    if (y >= top && y < top + box.height) {
      return { box, top, localY: y - top };
    }
    top += box.height;
  }
  return null;
}

export function syncDadBoxes(boxes: EmailDadBox[], mailWidth: number): EmailDadBox[] {
  return layoutDadBoxes(boxes, mailWidth);
}

export function flattenDadCards(boxes: EmailDadBox[]): EmailDadCard[] {
  let top = 0;
  const cards: EmailDadCard[] = [];
  for (const box of boxes) {
    for (const card of dadBoxCards(box)) {
      cards.push({ ...card, y: top + card.y });
    }
    top += box.height;
  }
  return cards;
}

function rekeyStoredDadContent(node: DadContentNode): DadContentNode {
  const id = `dad-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  if (node.kind === "leaf") return { ...node, id };
  if (node.kind === "board") {
    return {
      ...node,
      id,
      children: node.children.map((child) => ({
        ...child,
        id: `dad-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      })),
    };
  }
  return {
    ...node,
    id,
    children: node.children.map((child) => rekeyStoredDadContent(child)),
  };
}

export function cloneDadBox(source: EmailDadBox): EmailDadBox {
  const cards = dadBoxCards(source).map((card) => {
    const copy = JSON.parse(JSON.stringify(card)) as EmailDadCard;
    return {
      ...copy,
      id: createDadCardId(),
      content: copy.content ? rekeyStoredDadContent(copy.content) : undefined,
    };
  });
  return {
    id: createDadBoxId(),
    width: source.width,
    height: source.height,
    cards,
    ...(source.pieces?.length
      ? {
          pieces: source.pieces.map((piece) => ({
            ...JSON.parse(JSON.stringify(piece)),
            id: `dad-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          })),
        }
      : {}),
  };
}

/** Where a dragged box lands in the vertical stack. */
export function dadDropTarget(
  cards: EmailDadCard[],
  y: number
): { anchorId: string | null; side: "above" | "below"; previewY: number } {
  const ordered = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
  if (!ordered.length) return { anchorId: null, side: "below", previewY: 0 };
  for (const card of ordered) {
    if (y <= card.y + card.height) {
      const above = y < card.y + card.height / 2;
      return {
        anchorId: card.id,
        side: above ? "above" : "below",
        previewY: above ? card.y : card.y + card.height,
      };
    }
  }
  const last = ordered[ordered.length - 1];
  return {
    anchorId: last.id,
    side: "below",
    previewY: last.y + last.height,
  };
}

export function cardRect(card: Pick<EmailDadCard, "x" | "y" | "width" | "height">): DadRect {
  return { x: card.x, y: card.y, width: card.width, height: card.height };
}

function overlaps(a: DadRect, b: DadRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function insideBox(rect: DadRect, boxWidth: number, boxHeight: number): boolean {
  return (
    rect.x >= 0 &&
    rect.y >= 0 &&
    rect.x + rect.width <= boxWidth &&
    rect.y + rect.height <= boxHeight
  );
}

export function cardFits(
  rect: DadRect,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): boolean {
  if (rect.width < DAD_MIN_WIDTH || rect.height < DAD_MIN_HEIGHT) return false;
  if (!insideBox(rect, boxWidth, boxHeight)) return false;
  return !others.some((other) => overlaps(rect, other));
}

export type DadSnapGuides = { v: number[]; h: number[] };

/** Pink alignment lines. Positions are inside the box. */
export function snapDadCard(
  rect: DadRect,
  boxWidth: number,
  boxHeight: number,
  others: DadRect[],
  threshold = 6
): { rect: DadRect; guides: DadSnapGuides } {
  const { x, y, width, height } = rect;
  const guides: DadSnapGuides = { v: [], h: [] };
  let nextX = x;
  let nextY = y;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const xTargets = [0, boxWidth / 2, boxWidth];
  const yTargets = [0, boxHeight / 2, boxHeight];
  for (const other of others) {
    xTargets.push(other.x, other.x + other.width / 2, other.x + other.width);
    yTargets.push(other.y, other.y + other.height / 2, other.y + other.height);
  }
  const selfX = [x, cx, x + width];
  const selfY = [y, cy, y + height];
  let bestDx = threshold + 1;
  let bestDy = threshold + 1;
  let snapVx: number | null = null;
  let snapHy: number | null = null;
  for (const sx of selfX) {
    for (const tx of xTargets) {
      const d = Math.abs(sx - tx);
      if (d < bestDx) {
        bestDx = d;
        nextX = x + (tx - sx);
        snapVx = tx;
      }
    }
  }
  for (const sy of selfY) {
    for (const ty of yTargets) {
      const d = Math.abs(sy - ty);
      if (d < bestDy) {
        bestDy = d;
        nextY = y + (ty - sy);
        snapHy = ty;
      }
    }
  }
  if (snapVx != null && bestDx <= threshold) guides.v.push(snapVx);
  if (snapHy != null && bestDy <= threshold) guides.h.push(snapHy);
  return {
    rect: {
      x: Math.round(Math.min(Math.max(0, nextX), Math.max(0, boxWidth - width))),
      y: Math.round(Math.min(Math.max(0, nextY), Math.max(0, boxHeight - height))),
      width,
      height,
    },
    guides,
  };
}

/** Snap the edges a resize handle is pulling. Positions are inside the box. */
export function snapDadResize(
  rect: DadRect,
  handle: DadHandle,
  boxWidth: number,
  boxHeight: number,
  others: DadRect[],
  threshold = 6
): { rect: DadRect; guides: DadSnapGuides } {
  const movesWest = handle.includes("w");
  const movesEast = handle.includes("e");
  const movesNorth = handle.includes("n");
  const movesSouth = handle.includes("s");
  let left = rect.x;
  let right = rect.x + rect.width;
  let top = rect.y;
  let bottom = rect.y + rect.height;
  const guides: DadSnapGuides = { v: [], h: [] };
  const xTargets = [0, boxWidth / 2, boxWidth];
  const yTargets = [0, boxHeight / 2, boxHeight];
  for (const other of others) {
    xTargets.push(other.x, other.x + other.width / 2, other.x + other.width);
    yTargets.push(other.y, other.y + other.height / 2, other.y + other.height);
  }
  const nearest = (value: number, targets: number[]) => {
    let best = threshold + 1;
    let guide: number | null = null;
    for (const target of targets) {
      const distance = Math.abs(value - target);
      if (distance < best) {
        best = distance;
        guide = target;
      }
    }
    return best <= threshold && guide != null ? guide : null;
  };
  if (movesEast || movesWest) {
    const edge = movesEast ? right : left;
    const guide = nearest(edge, xTargets);
    if (guide != null) {
      if (movesEast) right = guide;
      else left = guide;
      guides.v.push(guide);
    }
  }
  if (movesNorth || movesSouth) {
    const edge = movesSouth ? bottom : top;
    const guide = nearest(edge, yTargets);
    if (guide != null) {
      if (movesSouth) bottom = guide;
      else top = guide;
      guides.h.push(guide);
    }
  }
  if (right - left < DAD_MIN_WIDTH) {
    if (movesWest) left = right - DAD_MIN_WIDTH;
    else right = left + DAD_MIN_WIDTH;
    guides.v = [];
  }
  if (bottom - top < DAD_MIN_HEIGHT) {
    if (movesNorth) top = bottom - DAD_MIN_HEIGHT;
    else bottom = top + DAD_MIN_HEIGHT;
    guides.h = [];
  }
  left = Math.max(0, Math.min(left, boxWidth - DAD_MIN_WIDTH));
  right = Math.min(boxWidth, Math.max(right, left + DAD_MIN_WIDTH));
  top = Math.max(0, Math.min(top, boxHeight - DAD_MIN_HEIGHT));
  bottom = Math.min(boxHeight, Math.max(bottom, top + DAD_MIN_HEIGHT));
  return {
    rect: {
      x: Math.round(left),
      y: Math.round(top),
      width: Math.round(right - left),
      height: Math.round(bottom - top),
    },
    guides,
  };
}

function rangesOverlap(
  a0: number,
  a1: number,
  b0: number,
  b1: number
): boolean {
  return a0 < b1 && a1 > b0;
}

function scaleUntilFit(
  start: DadRect,
  build: (scale: number) => DadRect,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): DadRect {
  const full = build(1);
  if (cardFits(full, others, boxWidth, boxHeight)) return full;

  let lo = 0;
  let hi = 1;
  let best = start;
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) / 2;
    const next = build(mid);
    if (cardFits(next, others, boxWidth, boxHeight)) {
      best = next;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return best;
}

export function moveDadCard(
  start: DadRect,
  dx: number,
  dy: number,
  others: DadRect[],
  boxWidth: number,
  boxHeight: number
): DadRect {
  const moveBy = (mx: number, my: number): DadRect => ({
    ...start,
    x: Math.round(
      Math.min(Math.max(0, start.x + mx), Math.max(0, boxWidth - start.width))
    ),
    y: Math.round(
      Math.min(Math.max(0, start.y + my), Math.max(0, boxHeight - start.height))
    ),
  });

  const full = moveBy(dx, dy);
  if (cardFits(full, others, boxWidth, boxHeight)) return full;
  const xOnly = moveBy(dx, 0);
  if (cardFits(xOnly, others, boxWidth, boxHeight)) return xOnly;
  const yOnly = moveBy(0, dy);
  if (cardFits(yOnly, others, boxWidth, boxHeight)) return yOnly;

  return scaleUntilFit(
    start,
    (scale) => moveBy(dx * scale, dy * scale),
    others,
    boxWidth,
    boxHeight
  );
}

export function resizeDadCard(
  start: DadRect,
  handle: DadHandle,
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

  left = Math.max(0, Math.min(left, boxWidth - DAD_MIN_WIDTH));
  right = Math.min(boxWidth, Math.max(right, left + DAD_MIN_WIDTH));
  top = Math.max(0, Math.min(top, boxHeight - DAD_MIN_HEIGHT));
  bottom = Math.min(boxHeight, Math.max(bottom, top + DAD_MIN_HEIGHT));

  if (right - left < DAD_MIN_WIDTH) {
    if (movesWest) left = Math.max(0, right - DAD_MIN_WIDTH);
    else right = Math.min(boxWidth, left + DAD_MIN_WIDTH);
  }
  if (bottom - top < DAD_MIN_HEIGHT) {
    if (movesNorth) top = Math.max(0, bottom - DAD_MIN_HEIGHT);
    else bottom = Math.min(boxHeight, top + DAD_MIN_HEIGHT);
  }

  const y0 = top;
  const y1 = bottom;
  if (movesEast) {
    let maxRight = boxWidth;
    for (const other of others) {
      if (!rangesOverlap(y0, y1, other.y, other.y + other.height)) continue;
      if (other.x >= start.x + start.width - 0.5) {
        maxRight = Math.min(maxRight, other.x);
      }
    }
    right = Math.min(right, maxRight);
  }
  if (movesWest) {
    let minLeft = 0;
    for (const other of others) {
      if (!rangesOverlap(y0, y1, other.y, other.y + other.height)) continue;
      if (other.x + other.width <= start.x + 0.5) {
        minLeft = Math.max(minLeft, other.x + other.width);
      }
    }
    left = Math.max(left, minLeft);
  }

  const x0 = left;
  const x1 = right;
  if (movesSouth) {
    let maxBottom = boxHeight;
    for (const other of others) {
      if (!rangesOverlap(x0, x1, other.x, other.x + other.width)) continue;
      if (other.y >= start.y + start.height - 0.5) {
        maxBottom = Math.min(maxBottom, other.y);
      }
    }
    bottom = Math.min(bottom, maxBottom);
  }
  if (movesNorth) {
    let minTop = 0;
    for (const other of others) {
      if (!rangesOverlap(x0, x1, other.x, other.x + other.width)) continue;
      if (other.y + other.height <= start.y + 0.5) {
        minTop = Math.max(minTop, other.y + other.height);
      }
    }
    top = Math.max(top, minTop);
  }

  if (right - left < DAD_MIN_WIDTH) {
    if (movesWest) left = start.x;
    else right = start.x + start.width;
  }
  if (bottom - top < DAD_MIN_HEIGHT) {
    if (movesNorth) top = start.y;
    else bottom = start.y + start.height;
  }

  const next: DadRect = {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
  if (!cardFits(next, others, boxWidth, boxHeight)) return start;
  return next;
}

export function findDadCardSlot(
  cards: DadRect[],
  boxWidth: number,
  boxHeight: number,
  width: number,
  height: number,
  prefer?: { x: number; y: number }
): { x: number; y: number } | null {
  const w = Math.min(Math.round(width), boxWidth);
  const h = Math.min(Math.round(height), boxHeight);
  if (w < DAD_MIN_WIDTH || h < DAD_MIN_HEIGHT) return null;
  if (w > boxWidth || h > boxHeight) return null;

  const spots: { x: number; y: number }[] = [];
  if (prefer) {
    spots.push({
      x: Math.round(Math.min(Math.max(0, prefer.x), boxWidth - w)),
      y: Math.round(Math.min(Math.max(0, prefer.y), boxHeight - h)),
    });
  }

  const step = 20;
  for (let y = 0; y <= boxHeight - h; y += step) {
    for (let x = 0; x <= boxWidth - w; x += step) {
      spots.push({ x, y });
    }
  }

  for (const spot of spots) {
    if (cardFits({ ...spot, width: w, height: h }, cards, boxWidth, boxHeight)) {
      return spot;
    }
  }
  return null;
}
