import type {
  BuilderDocument,
  BuilderPage,
  EmailTileContent,
  EmailTileContentType,
  EmailTileNode,
  EmailTileNodeBase,
  EmailTileSplit,
  EmailTileSplitSide,
} from "../types";
import {
  clampEmailTemplateWidth,
  EMAIL_TEMPLATE_WIDTH_DEFAULT,
} from "./emailBlocks";
import {
  effectiveRichHtml,
  sanitizeEmailTileHtml,
} from "./emailTileRichText";
import { formatHtmlForEditor } from "./formatHtml";
import { renderEmailIconSvgHtml } from "./emailIconSvg";

export function createEmailTileId(prefix = "et") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Default inner padding for Block and Column chrome (px). */
export const EMAIL_TILE_BLOCK_COLUMN_PADDING_PX = 12;
/** Default inner padding for Stack chrome (px). */
export const EMAIL_TILE_STACK_PADDING_PX = 10;

export function createDefaultEmailTileContent(
  type: EmailTileContentType = "text",
  weight = 100,
  options?: { emptyText?: boolean }
): EmailTileContent {
  const id = createEmailTileId(type);
  const base = {
    id,
    kind: "content" as const,
    weight,
    backgroundColor: "#ffffff",
  };

  switch (type) {
    case "image":
      return {
        ...base,
        type: "image",
        src: "",
        alt: "",
        align: "center",
        verticalAlign: "middle",
        padding: 0,
        borderRadius: 8,
      };
    case "button":
      return {
        ...base,
        type: "button",
        label: "Shop now",
        href: "https://",
        align: "center",
        verticalAlign: "middle",
        buttonColor: "#18181b",
        textColor: "#ffffff",
        outlookVml: true,
        padding: 16,
        borderRadius: 8,
      };
    case "spacer":
      return {
        ...base,
        type: "spacer",
        height: 24,
        backgroundColor: "transparent",
        padding: 0,
        borderRadius: 0,
      };
    case "divider":
      return {
        ...base,
        type: "divider",
        color: "#e4e4e7",
        thickness: 1,
        inset: 0,
        padding: 16,
        borderRadius: 8,
      };
    case "icon":
      return {
        ...base,
        type: "icon",
        iconName: "Heart",
        iconStyle: "outline",
        size: 32,
        color: "#18181b",
        align: "center",
        verticalAlign: "middle",
        padding: 0,
        borderRadius: 8,
      };
    case "text":
    default:
      return {
        ...base,
        type: "text",
        text: options?.emptyText ? "" : "Add your copy",
        // emptyText → Choose content placeholder; otherwise migrate
        // may still convert the "Add your copy" starter.
        awaitingContent: options?.emptyText ? true : undefined,
        align: "left",
        verticalAlign: "top",
        fontFamily: "Arial",
        fontSize: 16,
        lineHeight: 1.5,
        color: "#18181b",
        bold: false,
        italic: false,
        underline: false,
        padding: 16,
        borderRadius: 8,
      };
  }
}

/** Stack (card): always contains content only. */
export function createDefaultStack(
  weight = 100,
  content?: EmailTileContent
): EmailTileSplit {
  const child =
    content ??
    createDefaultEmailTileContent("text", 100, { emptyText: true });
  const kept: EmailTileContent = {
    ...child,
    weight: 100,
    padding: 0,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    backgroundColor: "transparent",
  };
  return {
    id: createEmailTileId("stack"),
    kind: "split",
    direction: "column",
    weight,
    slotStack: true,
    backgroundColor: "transparent",
    borderRadius: 0,
    padding: EMAIL_TILE_STACK_PADDING_PX,
    children: [kept],
  };
}

/** Column: always contains ≥1 stack (or stack rows). Never bare content. */
export function createDefaultColumn(
  weight = 100,
  stack?: EmailTileSplit
): EmailTileSplit {
  return {
    id: createEmailTileId("col"),
    kind: "split",
    direction: "column",
    weight,
    layoutColumn: true,
    backgroundColor: undefined,
    borderRadius: 0,
    padding: EMAIL_TILE_BLOCK_COLUMN_PADDING_PX,
    children: [stack ?? createDefaultStack(100)],
  };
}

/** Block: horizontal row of columns (always ≥1 column). */
export function createDefaultBlock(
  weight = 100,
  columns?: EmailTileSplit[]
): EmailTileSplit {
  const cols =
    columns && columns.length > 0 ? columns : [createDefaultColumn(100)];
  return {
    id: createEmailTileId("block"),
    kind: "split",
    direction: "row",
    weight,
    stackOnMobile: true,
    backgroundColor: "#ffffff",
    borderRadius: 0,
    padding: EMAIL_TILE_BLOCK_COLUMN_PADDING_PX,
    margin: 0,
    children: normalizeWeights(cols),
  };
}

/** Default email: Block → 1 Column → 1 Stack → text. */
export function createDefaultEmailTileTree(): EmailTileNode {
  return createDefaultBlock(100);
}

export function pageUsesEmailTiles(page: BuilderPage | undefined | null) {
  return page?.emailTileTree != null;
}

export function documentUsesEmailTiles(doc: BuilderDocument) {
  if (doc.assetType !== "email-tiles") return false;
  const page =
    doc.pages?.find((p) => p.id === doc.activePageId) ?? doc.pages?.[0];
  return pageUsesEmailTiles(page);
}

export function getActiveEmailTileTree(doc: BuilderDocument): EmailTileNode {
  const page =
    doc.pages?.find((p) => p.id === doc.activePageId) ?? doc.pages?.[0];
  return normalizeEmailTileTree(
    page?.emailTileTree ?? createDefaultEmailTileTree()
  );
}

export const EMAIL_TILE_SNAP_POINTS = [25, 33.333, 50, 66.667, 75] as const;
export const EMAIL_TILE_SNAP_THRESHOLD = 2.25;
export const EMAIL_TILE_MIN_WIDTH_PX = 80;
export const EMAIL_TILE_MIN_HEIGHT_PX = 40;
/** Structural floor for sibling weights (not 1%). Pixel mins may raise this further while resizing. */
export const EMAIL_TILE_MIN_WEIGHT_PCT = 8;

/** Min % each sibling may hold so N children still fit in 100%. */
export function siblingMinPct(siblingCount: number): number {
  if (siblingCount <= 1) return EMAIL_TILE_MIN_WEIGHT_PCT;
  return Math.min(EMAIL_TILE_MIN_WEIGHT_PCT, 100 / siblingCount);
}

export function minWeightPct(
  parentSizePx: number,
  isRow: boolean,
  siblingCount = 2
): number {
  const floor = siblingMinPct(siblingCount);
  const minPx = isRow ? EMAIL_TILE_MIN_WIDTH_PX : EMAIL_TILE_MIN_HEIGHT_PX;
  if (parentSizePx <= 0) return floor;
  const fromPx = (minPx / parentSizePx) * 100;
  // Never demand more than an even share (avoids deadlock with many siblings).
  const maxAllowed = 100 / Math.max(2, siblingCount);
  return Math.min(maxAllowed, Math.max(floor, fromPx));
}

export function snapWeightPct(value: number): number {
  for (const point of EMAIL_TILE_SNAP_POINTS) {
    if (Math.abs(value - point) <= EMAIL_TILE_SNAP_THRESHOLD) {
      return point;
    }
  }
  return value;
}

/**
 * Normalize sibling weights to ~100 while respecting the min-size floor.
 * Replaces the old 1% floor that let tiles collapse to unusable widths.
 */
function normalizeWeights(nodes: EmailTileNode[]): EmailTileNode[] {
  const n = nodes.length;
  if (n === 0) return nodes;

  const floor = siblingMinPct(n);
  if (floor * n >= 100 - 0.01) {
    const even = 100 / n;
    return nodes.map((node) => ({ ...node, weight: even }));
  }

  let weights = nodes.map((node) =>
    Math.max(floor, node.weight > 0 ? node.weight : floor)
  );
  let total = weights.reduce((sum, w) => sum + w, 0);
  weights = weights.map((w) => (w / total) * 100);

  // Pull anyone who fell under the floor back up from larger siblings.
  for (let pass = 0; pass < n; pass++) {
    let deficit = 0;
    for (let i = 0; i < n; i++) {
      if (weights[i] + 0.001 < floor) {
        deficit += floor - weights[i];
        weights[i] = floor;
      }
    }
    if (deficit < 0.001) break;

    const donors = weights
      .map((w, i) => ({ w, i }))
      .filter((d) => d.w > floor + 0.01);
    const spare = donors.reduce((sum, d) => sum + (d.w - floor), 0);
    if (spare < deficit) {
      const even = 100 / n;
      return nodes.map((node) => ({ ...node, weight: even }));
    }
    for (const d of donors) {
      weights[d.i] -= ((d.w - floor) / spare) * deficit;
    }
  }

  total = weights.reduce((sum, w) => sum + w, 0) || 1;
  weights = weights.map((w) => (w / total) * 100);

  return nodes.map((node, i) => ({ ...node, weight: weights[i] }));
}

export function normalizeEmailTileTree(node: EmailTileNode): EmailTileNode {
  return migrateEmailTileStartersToChooseContent(
    constrainToBlockTileModel(normalizeEmailTileTreeShallow(node))
  );
}

/**
 * Legacy placeholder "Add your copy" → empty Choose content tile
 * (right panel content picker).
 */
export function migrateEmailTileStartersToChooseContent(
  node: EmailTileNode
): EmailTileNode {
  if (node.kind === "content") {
    if (node.type !== "text") return node;
    // User explicitly chose Text — keep an editable (possibly empty) tile.
    if (node.awaitingContent === false) return node;
    const plain = node.text.trim();
    const rich = node.richHtml?.replace(/<[^>]+>/g, "").trim() ?? "";
    const isStarter =
      plain === "Add your copy" ||
      (!plain && rich === "Add your copy") ||
      (plain === "Add your copy" && (!rich || rich === "Add your copy"));
    if (!isStarter) return node;
    return {
      ...node,
      text: "",
      richHtml: undefined,
      awaitingContent: true,
      backgroundColor: "transparent",
      padding: 0,
      paddingTop: 0,
      paddingRight: 0,
      paddingBottom: 0,
      paddingLeft: 0,
    };
  }
  return {
    ...node,
    children: node.children.map(migrateEmailTileStartersToChooseContent),
  };
}

export function emailTileTreeHasStarterCopy(node: EmailTileNode): boolean {
  if (node.kind === "content") {
    if (node.type !== "text") return false;
    const plain = node.text.trim();
    const rich = node.richHtml?.replace(/<[^>]+>/g, "").trim() ?? "";
    return (
      plain === "Add your copy" ||
      (!plain && rich === "Add your copy") ||
      (plain === "Add your copy" && (!rich || rich === "Add your copy"))
    );
  }
  return node.children.some(emailTileTreeHasStarterCopy);
}

/** First empty Choose-content tile id, if any. */
export function findFirstChooseContentTileId(
  root: EmailTileNode
): string | null {
  for (const { tile } of flattenEmailTileContents(root)) {
    if (isChooseContentTile(tile)) return tile.id;
  }
  return null;
}

/** Structural normalize only (weights; keep Block / Column / Stack shape). */
function normalizeEmailTileTreeShallow(node: EmailTileNode): EmailTileNode {
  if (node.kind === "content") {
    return {
      ...createDefaultEmailTileContent(node.type, node.weight || 100, {
        emptyText: true,
      }),
      ...node,
      kind: "content",
      weight: Math.max(EMAIL_TILE_MIN_WEIGHT_PCT, node.weight || 100),
      backgroundColor: node.backgroundColor ?? "#ffffff",
    };
  }

  const children = normalizeWeights(
    (node.children?.length
      ? node.children
      : [
          createDefaultEmailTileContent("text", 100, {
            emptyText: true,
          }),
        ]
    ).map(normalizeEmailTileTreeShallow)
  );

  const isStack = Boolean(node.slotStack);
  const isColumn = Boolean(node.layoutColumn);
  const isStackRow = Boolean(node.stackRow);
  const isBlock = node.direction === "row" && !isStackRow;

  // Never unwrap structural layout nodes — even with a single child.
  const keepStructure = isStack || isColumn || isStackRow || isBlock;

  if (children.length === 1 && !keepStructure) {
    return {
      ...children[0],
      weight: Math.max(EMAIL_TILE_MIN_WEIGHT_PCT, node.weight || 100),
    };
  }

  const chromePadding = isStack
    ? migrateChromePadding(node, EMAIL_TILE_STACK_PADDING_PX)
    : isBlock || isColumn
      ? migrateChromePadding(node, EMAIL_TILE_BLOCK_COLUMN_PADDING_PX)
      : {
          padding: node.padding,
          paddingTop: node.paddingTop,
          paddingRight: node.paddingRight,
          paddingBottom: node.paddingBottom,
          paddingLeft: node.paddingLeft,
        };

  return {
    id: node.id || createEmailTileId("split"),
    kind: "split",
    direction: node.direction === "column" ? "column" : "row",
    weight: Math.max(EMAIL_TILE_MIN_WEIGHT_PCT, node.weight || 100),
    backgroundColor: node.backgroundColor,
    stackOnMobile: node.stackOnMobile,
    slotStack: node.slotStack,
    layoutColumn: node.layoutColumn,
    stackRow: node.stackRow,
    stackColumn: node.stackColumn,
    ...chromePadding,
    margin: node.margin,
    marginTop: node.marginTop,
    marginRight: node.marginRight,
    marginBottom: node.marginBottom,
    marginLeft: node.marginLeft,
    borderRadius: node.borderRadius,
    height: node.height,
    gap: node.gap,
    children,
  };
}

/**
 * Old factories wrote `padding: 0` with no per-side fields. Upgrade those to
 * the chrome default. Explicit All/Each edits set per-side values and are
 * left alone (including intentional 0).
 */
function migrateChromePadding(
  node: EmailTileSplit,
  defaultPx: number
): Pick<
  EmailTileSplit,
  "padding" | "paddingTop" | "paddingRight" | "paddingBottom" | "paddingLeft"
> {
  const sidesUnset =
    node.paddingTop === undefined &&
    node.paddingRight === undefined &&
    node.paddingBottom === undefined &&
    node.paddingLeft === undefined;
  if (sidesUnset && (node.padding === undefined || node.padding === 0)) {
    return {
      padding: defaultPx,
      paddingTop: undefined,
      paddingRight: undefined,
      paddingBottom: undefined,
      paddingLeft: undefined,
    };
  }
  return {
    padding: node.padding,
    paddingTop: node.paddingTop,
    paddingRight: node.paddingRight,
    paddingBottom: node.paddingBottom,
    paddingLeft: node.paddingLeft,
  };
}

/**
 * Block + column + stack model:
 * - Root vertical list of **blocks**
 * - Each **block** is a horizontal row of **columns** (or one full-width unit)
 * - Each **column** holds **stacks** and optional **stack rows** (no nested columns)
 * - Each **stack** (`slotStack`) holds content only
 * - A **stack row** is stacks side-by-side inside a column
 */
export function isEmailTileSlotStack(node: EmailTileNode): boolean {
  return (
    node.kind === "split" &&
    node.direction === "column" &&
    Boolean(node.slotStack) &&
    !node.layoutColumn &&
    !node.stackColumn &&
    node.children.length > 0 &&
    node.children.every((c) => c.kind === "content")
  );
}

/** Vertical band of stacks inside a stack-row cell. */
export function isEmailTileStackColumn(node: EmailTileNode): boolean {
  return (
    node.kind === "split" &&
    node.direction === "column" &&
    Boolean(node.stackColumn) &&
    !node.slotStack &&
    !node.layoutColumn &&
    node.children.length > 0 &&
    node.children.every(
      (c) => isEmailTileSlotStack(c) || (c.kind === "split" && c.slotStack)
    )
  );
}

export function isEmailTileStackRow(node: EmailTileNode): boolean {
  return (
    node.kind === "split" &&
    node.direction === "row" &&
    Boolean(node.stackRow) &&
    node.children.length > 0 &&
    node.children.every(
      (c) =>
        isEmailTileSlotStack(c) ||
        isEmailTileStackColumn(c) ||
        (c.kind === "split" && (c.slotStack || c.stackColumn))
    )
  );
}

export function isEmailTileLayoutColumn(node: EmailTileNode): boolean {
  if (
    node.kind !== "split" ||
    node.direction !== "column" ||
    node.slotStack ||
    node.stackColumn
  ) {
    return false;
  }
  if (node.layoutColumn) return true;
  // Inferred: vertical container of stacks / stack rows under a block row
  return (
    node.children.length > 0 &&
    node.children.every(
      (c) =>
        isEmailTileSlotStack(c) ||
        isEmailTileStackRow(c) ||
        isEmailTileStackColumn(c) ||
        (c.kind === "split" && (c.slotStack || c.stackRow || c.stackColumn))
    )
  );
}

export type EmailTileLayoutRole =
  | "blocksRoot"
  | "block"
  | "column"
  | "stack"
  | "stackRow"
  | "content";

export function isEmailTileBlocksRoot(node: EmailTileNode): boolean {
  return (
    node.kind === "split" &&
    node.direction === "column" &&
    !node.slotStack &&
    !node.layoutColumn &&
    !node.stackColumn &&
    node.children.length >= 2 &&
    !isEmailTileLayoutColumn(node)
  );
}

function firstContentLeaf(node: EmailTileNode): EmailTileContent {
  if (node.kind === "content") return node;
  for (const child of node.children) {
    return firstContentLeaf(child);
  }
  return createDefaultEmailTileContent("text", node.weight || 100);
}

function zeroContentPadding(tile: EmailTileContent): EmailTileContent {
  return {
    ...tile,
    padding: 0,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
  };
}

function normalizeSlotStack(node: EmailTileSplit): EmailTileSplit {
  const children = node.children
    .map((child) => {
      const content =
        child.kind === "content"
          ? child
          : { ...firstContentLeaf(child), weight: child.weight || 100 };
      // Stack owns spacing — keep leaf content flush inside the card.
      return zeroContentPadding({
        ...content,
        weight: content.weight || 100,
      });
    })
    .filter(Boolean);
  if (children.length === 0) {
    return {
      ...node,
      kind: "split",
      direction: "column",
      slotStack: true,
      layoutColumn: undefined,
      stackRow: undefined,
      stackColumn: undefined,
      children: [zeroContentPadding(createDefaultEmailTileContent("text", 100))],
    };
  }
  return {
    ...node,
    kind: "split",
    direction: "column",
    slotStack: true,
    layoutColumn: undefined,
    stackRow: undefined,
    stackColumn: undefined,
    children,
  };
}

function normalizeStackColumn(node: EmailTileSplit): EmailTileSplit {
  const children = node.children.map((child) => {
    if (child.kind === "split" && (isEmailTileSlotStack(child) || child.slotStack)) {
      return {
        ...normalizeSlotStack({ ...child, slotStack: true }),
        weight: child.weight || 100,
      };
    }
    if (child.kind === "content") {
      return createDefaultStack(100, child);
    }
    return createDefaultStack(100, firstContentLeaf(child));
  });
  return {
    ...node,
    kind: "split",
    direction: "column",
    stackColumn: true,
    slotStack: undefined,
    layoutColumn: undefined,
    stackRow: undefined,
    children: children.length > 0 ? children : [createDefaultStack(100)],
  };
}

function createStackColumn(
  weight: number,
  stacks: EmailTileSplit[]
): EmailTileSplit {
  return normalizeStackColumn({
    id: createEmailTileId("stackcol"),
    kind: "split",
    direction: "column",
    weight,
    stackColumn: true,
    children: stacks,
  });
}

function normalizeStackRow(node: EmailTileSplit): EmailTileSplit {
  const children = node.children.map((child) => {
    if (
      child.kind === "split" &&
      (isEmailTileStackColumn(child) || child.stackColumn)
    ) {
      return {
        ...normalizeStackColumn({ ...child, stackColumn: true }),
        weight: child.weight || 100,
      };
    }
    if (child.kind === "split" && (isEmailTileSlotStack(child) || child.slotStack)) {
      return {
        ...normalizeSlotStack({ ...child, slotStack: true }),
        weight: child.weight || 100,
      };
    }
    const leaf = firstContentLeaf(child);
    return normalizeSlotStack({
      id: createEmailTileId("stack"),
      kind: "split",
      direction: "column",
      weight: child.weight || 100,
      slotStack: true,
      backgroundColor: leaf.backgroundColor || "#f4f4f4",
      borderRadius: leaf.borderRadius ?? 12,
      children: [{ ...leaf, weight: 100, padding: 0 }],
    });
  });
  const weights = normalizeWeights(children);
  return {
    ...node,
    kind: "split",
    direction: "row",
    stackRow: true,
    slotStack: undefined,
    layoutColumn: undefined,
    stackColumn: undefined,
    children: weights,
  };
}

function normalizeLayoutColumn(node: EmailTileSplit): EmailTileSplit {
  const children = node.children.map((child) => {
    if (child.kind === "split" && (isEmailTileStackRow(child) || child.stackRow)) {
      return normalizeStackRow({ ...child, stackRow: true });
    }
    if (child.kind === "split" && (isEmailTileSlotStack(child) || child.slotStack)) {
      return {
        ...normalizeSlotStack({ ...child, slotStack: true }),
        weight: child.weight || 100,
      };
    }
    if (child.kind === "content") {
      return createDefaultStack(100, child);
    }
    return createDefaultStack(100, firstContentLeaf(child));
  });
  return {
    ...node,
    kind: "split",
    direction: "column",
    layoutColumn: true,
    slotStack: undefined,
    stackRow: undefined,
    children: children.length > 0 ? children : [createDefaultStack(100)],
  };
}

function ensureStack(node: EmailTileNode): EmailTileSplit {
  if (node.kind === "split" && (isEmailTileSlotStack(node) || node.slotStack)) {
    return {
      ...normalizeSlotStack({ ...node, slotStack: true }),
      weight: node.weight || 100,
    };
  }
  if (node.kind === "content") {
    return createDefaultStack(node.weight || 100, node);
  }
  // Fallback: wrap first content leaf
  return createDefaultStack(node.weight || 100, firstContentLeaf(node));
}

function ensureColumn(node: EmailTileNode): EmailTileSplit {
  if (node.kind === "split" && (isEmailTileLayoutColumn(node) || node.layoutColumn)) {
    return {
      ...normalizeLayoutColumn({ ...node, layoutColumn: true }),
      weight: node.weight || 100,
    };
  }
  if (node.kind === "split" && (isEmailTileStackRow(node) || node.stackRow)) {
    return {
      ...normalizeLayoutColumn({
        id: createEmailTileId("col"),
        kind: "split",
        direction: "column",
        weight: node.weight || 100,
        layoutColumn: true,
        children: [node],
      }),
    };
  }
  if (node.kind === "split" && (isEmailTileSlotStack(node) || node.slotStack)) {
    return createDefaultColumn(node.weight || 100, ensureStack(node));
  }
  if (node.kind === "content") {
    return createDefaultColumn(node.weight || 100, ensureStack(node));
  }
  // Legacy vertical of content → stack then column
  if (
    node.kind === "split" &&
    node.direction === "column" &&
    node.children.every((c) => c.kind === "content")
  ) {
    return createDefaultColumn(
      node.weight || 100,
      normalizeSlotStack({ ...node, slotStack: true })
    );
  }
  return createDefaultColumn(node.weight || 100, ensureStack(node));
}

/**
 * Every block is a row of columns. Columns always hold stacks.
 * Content / stack / column inputs are wrapped up to a block.
 */
function asBlockNode(node: EmailTileNode): EmailTileNode {
  if (
    node.kind === "split" &&
    node.direction === "row" &&
    !node.stackRow
  ) {
    const cols = node.children.map((child) => ensureColumn(child));
    if (cols.length === 0) {
      return createDefaultBlock(node.weight || 100);
    }
    return {
      ...node,
      kind: "split",
      direction: "row",
      stackRow: undefined,
      slotStack: undefined,
      layoutColumn: undefined,
      stackOnMobile: node.stackOnMobile ?? true,
      children: normalizeWeights(cols),
      weight: node.weight || 100,
    };
  }

  // Full-width stack / column / content → single-column block
  return createDefaultBlock(node.weight || 100, [
    ensureColumn(node),
  ]);
}

function extractBlocks(node: EmailTileNode): EmailTileNode[] {
  if (node.kind === "content") return [node];
  if (node.direction === "row" && !node.stackRow) return [node];
  if (isEmailTileSlotStack(node) || node.slotStack) return [node];
  if (isEmailTileLayoutColumn(node) || node.layoutColumn) return [node];
  if (isEmailTileStackRow(node) || node.stackRow) return [node];
  // blocksRoot or other vertical list
  return node.children.flatMap(extractBlocks);
}

export function constrainToBlockTileModel(node: EmailTileNode): EmailTileNode {
  const blocks = extractBlocks(node).map((block) => asBlockNode(block));
  if (blocks.length === 0) return createDefaultEmailTileTree();
  if (blocks.length === 1) {
    return {
      ...blocks[0],
      weight: 100,
    };
  }
  const even = 100 / blocks.length;
  return {
    id:
      node.kind === "split" && node.direction === "column"
        ? node.id
        : createEmailTileId("blocks"),
    kind: "split",
    direction: "column",
    weight: 100,
    backgroundColor: node.kind === "split" ? node.backgroundColor : undefined,
    children: blocks.map((block) => ({
      ...block,
      weight: even,
    })),
  };
}

/** True when this node is a block (row of columns). */
export function isEmailTileBlockRow(node: EmailTileNode): node is EmailTileSplit {
  return (
    node.kind === "split" &&
    node.direction === "row" &&
    !node.stackRow
  );
}

/**
 * The block that contains `tileId`: a row-split, a full-width slot stack,
 * or the tile itself when it is a full-width content block.
 */
export function findContainingEmailTileBlock(
  root: EmailTileNode,
  tileId: string
): EmailTileNode | null {
  const path = findPathToTile(root, tileId);
  if (!path || path.length === 0) return null;
  let slotStack: EmailTileSplit | null = null;
  for (let i = path.length - 1; i >= 0; i--) {
    const node = path[i];
    if (node.kind === "split" && node.direction === "row" && !node.stackRow) {
      return node;
    }
    if (node.kind === "split" && (node.slotStack || isEmailTileSlotStack(node))) {
      slotStack = node;
    }
  }
  if (slotStack) return slotStack;
  const tile = findEmailTile(root, tileId);
  return tile?.kind === "content" ? tile : null;
}

/** Classify a node in the Block → Column → Stack hierarchy. */
export function getEmailTileLayoutRole(
  root: EmailTileNode,
  nodeId: string
): EmailTileLayoutRole | null {
  const node = findEmailTile(root, nodeId);
  if (!node) return null;
  if (node.kind === "content") return "content";

  if (isEmailTileBlocksRoot(node) || node.id === root.id && isEmailTileBlocksRoot(root)) {
    if (isEmailTileBlocksRoot(node)) return "blocksRoot";
  }
  if (root.id === node.id && isEmailTileBlocksRoot(root)) return "blocksRoot";

  if (isEmailTileStackRow(node) || node.stackRow) return "stackRow";
  if (isEmailTileSlotStack(node) || node.slotStack) return "stack";
  if (isEmailTileLayoutColumn(node) || node.layoutColumn) return "column";

  const parent = findEmailTileParent(root, nodeId);
  if (node.direction === "row" && !node.stackRow) {
    // Row under blocks root / as root block
    if (
      !parent ||
      isEmailTileBlocksRoot(parent) ||
      (parent.kind === "split" &&
        parent.direction === "column" &&
        !parent.slotStack &&
        !parent.layoutColumn)
    ) {
      return "block";
    }
  }
  if (
    parent &&
    parent.kind === "split" &&
    parent.direction === "row" &&
    !parent.stackRow
  ) {
    // Direct child of a block row → column (content or stack standing in)
    return "column";
  }
  if (node.direction === "row") return "block";
  if (isEmailTileBlocksRoot(node)) return "blocksRoot";
  return "column";
}

/**
 * Role used for Insert / chrome when a content tile is selected:
 * prefer its enclosing stack, else column, else block.
 */
export function getEmailTileInsertContextRole(
  root: EmailTileNode,
  selectedId: string
): { role: EmailTileLayoutRole; targetId: string } {
  const selected = findEmailTile(root, selectedId);
  if (!selected) return { role: "content", targetId: selectedId };

  if (selected.kind === "split") {
    const role = getEmailTileLayoutRole(root, selectedId) ?? "block";
    return { role, targetId: selectedId };
  }

  const parent = findEmailTileParent(root, selectedId);
  if (parent && (isEmailTileSlotStack(parent) || parent.slotStack)) {
    return { role: "stack", targetId: parent.id };
  }
  if (parent && (isEmailTileLayoutColumn(parent) || parent.layoutColumn)) {
    return { role: "column", targetId: parent.id };
  }
  if (
    parent &&
    parent.kind === "split" &&
    parent.direction === "row" &&
    !parent.stackRow
  ) {
    // Content is a direct column in a block
    return { role: "column", targetId: selectedId };
  }
  return { role: "content", targetId: selectedId };
}

export type EmailTileMoveDirection = "up" | "down" | "left" | "right";

/** Reorder a node among its siblings (columns in a block, stacks in a column). */
export function reorderEmailTileSibling(
  root: EmailTileNode,
  nodeId: string,
  direction: EmailTileMoveDirection
): { tree: EmailTileNode; moved: boolean } {
  const parent = findEmailTileParent(root, nodeId);
  if (!parent || parent.kind !== "split" || parent.children.length < 2) {
    return { tree: root, moved: false };
  }

  const index = parent.children.findIndex((c) => c.id === nodeId);
  if (index < 0) return { tree: root, moved: false };

  const horizontal =
    parent.direction === "row" || Boolean(parent.stackRow);
  let nextIndex = index;
  if (horizontal) {
    if (direction === "left") nextIndex = index - 1;
    else if (direction === "right") nextIndex = index + 1;
    else return { tree: root, moved: false };
  } else {
    if (direction === "up") nextIndex = index - 1;
    else if (direction === "down") nextIndex = index + 1;
    else return { tree: root, moved: false };
  }

  if (nextIndex < 0 || nextIndex >= parent.children.length) {
    return { tree: root, moved: false };
  }

  const children = [...parent.children];
  const [item] = children.splice(index, 1);
  children.splice(nextIndex, 0, item);

  return {
    tree: normalizeEmailTileTree(
      mapTile(root, parent.id, (node) =>
        node.kind === "split" ? { ...node, children } : node
      )
    ),
    moved: true,
  };
}

function emptyStack(weight = 100): EmailTileSplit {
  return createDefaultStack(
    weight,
    createDefaultEmailTileContent("text", 100, { emptyText: true })
  );
}

function firstContentId(node: EmailTileNode): string {
  if (node.kind === "content") return node.id;
  for (const child of node.children) {
    return firstContentId(child);
  }
  return node.id;
}

/** Deepest-first content id (for selecting after create/insert). */
export function findFirstEmailTileContentId(node: EmailTileNode): string {
  return firstContentId(node);
}

/**
 * Insert a column left/right inside the current block.
 * Vertical above/below still adds a **block**.
 */
export function splitEmailTile(
  root: EmailTileNode,
  tileId: string,
  side: EmailTileSplitSide
): { tree: EmailTileNode; newTileId: string | null } {
  if (side === "above" || side === "below") {
    return insertEmailTileBlock(root, tileId, side);
  }

  const target = findEmailTile(root, tileId);
  if (!target) return { tree: root, newTileId: null };

  const block = findContainingEmailTileBlock(root, tileId);
  if (
    !block ||
    block.kind !== "split" ||
    block.direction !== "row" ||
    block.stackRow
  ) {
    // No block yet — normalize path will wrap; build a 2-column block here.
    const left = createDefaultColumn(50);
    const right = createDefaultColumn(50);
    const row = createDefaultBlock(target.weight || 100, [
      side === "left" ? left : ensureColumn(target),
      side === "left" ? ensureColumn(target) : right,
    ]);
    // If target was content deep inside, replace nearest wrap point
    return {
      tree: normalizeEmailTileTree(mapTile(root, tileId, () => row)),
      newTileId: firstContentId(side === "left" ? left : right),
    };
  }

  // Which column (block child) contains the selection?
  const colIndex = block.children.findIndex((c) =>
    Boolean(findEmailTile(c, tileId) || c.id === tileId)
  );
  if (colIndex < 0) return { tree: root, newTileId: null };

  const insertAt = side === "left" ? colIndex : colIndex + 1;
  const n = block.children.length + 1;
  const even = 100 / n;
  const newCol = createDefaultColumn(even);
  const children = block.children.map((c) => ({ ...c, weight: even }));
  children.splice(insertAt, 0, newCol);

  return {
    tree: normalizeEmailTileTree(
      mapTile(root, block.id, (node) =>
        node.kind === "split" ? { ...node, children } : node
      )
    ),
    newTileId: firstContentId(newCol),
  };
}

/**
 * Add a stack beside the selected stack (or content inside a stack).
 * Supports above / below / left / right.
 */
export function insertEmailTileStackSibling(
  root: EmailTileNode,
  tileId: string,
  side: "above" | "below" | "left" | "right"
): { tree: EmailTileNode; newTileId: string | null } {
  const node = findEmailTile(root, tileId);
  if (!node) return { tree: root, newTileId: null };

  let stackId = tileId;
  let stackNode: EmailTileNode | null = node;
  if (node.kind === "content") {
    const parent = findEmailTileParent(root, tileId);
    if (parent && (isEmailTileSlotStack(parent) || parent.slotStack)) {
      stackId = parent.id;
      stackNode = parent;
    } else if (side === "above" || side === "below") {
      return insertEmailTileStack(root, tileId, side);
    } else {
      return { tree: root, newTileId: null };
    }
  } else if (!isEmailTileSlotStack(node) && !node.slotStack) {
    return { tree: root, newTileId: null };
  }

  const parent = findEmailTileParent(root, stackId);
  const sibling = emptyStack(100);
  const newId = firstContentId(sibling);
  const horizontal = side === "left" || side === "right";

  // Inside a stack column (vertical stacks in one stack-row cell)
  if (parent && (isEmailTileStackColumn(parent) || parent.stackColumn)) {
    const index = parent.children.findIndex((c) => c.id === stackId);
    if (index < 0) return { tree: root, newTileId: null };

    if (!horizontal) {
      const insertAt = side === "above" ? index : index + 1;
      const children = [...parent.children];
      children.splice(insertAt, 0, sibling);
      return {
        tree: normalizeEmailTileTree(
          mapTile(root, parent.id, (n) =>
            n.kind === "split"
              ? { ...n, stackColumn: true, children }
              : n
          )
        ),
        newTileId: newId,
      };
    }

    // left/right from inside a stack column → promote to stack row beside the column
    const rowParent = findEmailTileParent(root, parent.id);
    if (rowParent && (isEmailTileStackRow(rowParent) || rowParent.stackRow)) {
      const colIndex = rowParent.children.findIndex((c) => c.id === parent.id);
      if (colIndex < 0) return { tree: root, newTileId: null };
      const at = side === "left" ? colIndex : colIndex + 1;
      const children = [...rowParent.children];
      sibling.weight = 100 / (children.length + 1);
      children.splice(at, 0, sibling);
      return {
        tree: normalizeEmailTileTree(
          mapTile(root, rowParent.id, (n) =>
            n.kind === "split"
              ? { ...n, stackRow: true, children: normalizeWeights(children) }
              : n
          )
        ),
        newTileId: newId,
      };
    }
  }

  // Inside a stack row
  if (parent && (isEmailTileStackRow(parent) || parent.stackRow)) {
    const index = parent.children.findIndex((c) => c.id === stackId);
    if (index < 0) return { tree: root, newTileId: null };

    // Left / right — add beside this stack in the row
    if (horizontal) {
      const at = side === "left" ? index : index + 1;
      const children = [...parent.children];
      sibling.weight = 100 / (children.length + 1);
      children.splice(at, 0, sibling);
      return {
        tree: normalizeEmailTileTree(
          mapTile(root, parent.id, (n) =>
            n.kind === "split"
              ? { ...n, stackRow: true, children: normalizeWeights(children) }
              : n
          )
        ),
        newTileId: newId,
      };
    }

    // Above / below — cell-local: wrap this stack into a vertical stack column
    const kept =
      stackNode && stackNode.kind === "split"
        ? normalizeSlotStack({ ...stackNode, slotStack: true })
        : emptyStack(100);
    kept.weight = 100;
    sibling.weight = 100;
    const band = createStackColumn(
      kept.weight || stackNode?.weight || 100,
      side === "above" ? [sibling, kept] : [kept, sibling]
    );
    band.weight = stackNode?.weight || 100;
    return {
      tree: normalizeEmailTileTree(mapTile(root, stackId, () => band)),
      newTileId: newId,
    };
  }

  // Inside a layout column
  if (parent && (isEmailTileLayoutColumn(parent) || parent.layoutColumn)) {
    const index = parent.children.findIndex((c) => c.id === stackId);
    if (index < 0) return { tree: root, newTileId: null };

    if (!horizontal) {
      const insertAt = side === "above" ? index : index + 1;
      const children = [...parent.children];
      children.splice(insertAt, 0, sibling);
      return {
        tree: normalizeEmailTileTree(
          mapTile(root, parent.id, (n) =>
            n.kind === "split" ? { ...n, layoutColumn: true, children } : n
          )
        ),
        newTileId: newId,
      };
    }

    // left/right → wrap this stack into a stack row
    const kept =
      stackNode && stackNode.kind === "split"
        ? normalizeSlotStack({ ...stackNode, slotStack: true })
        : emptyStack(100);
    kept.weight = 50;
    sibling.weight = 50;
    const row: EmailTileSplit = {
      id: createEmailTileId("stackrow"),
      kind: "split",
      direction: "row",
      weight: 100,
      stackRow: true,
      children: normalizeWeights(
        side === "left" ? [sibling, kept] : [kept, sibling]
      ),
    };
    return {
      tree: normalizeEmailTileTree(mapTile(root, stackId, () => row)),
      newTileId: newId,
    };
  }

  // Direct under block (legacy) — wrap column then insert
  if (
    parent &&
    parent.kind === "split" &&
    parent.direction === "row" &&
    !parent.stackRow &&
    stackNode
  ) {
    const kept =
      stackNode.kind === "split"
        ? normalizeSlotStack({ ...stackNode, slotStack: true })
        : emptyStack(100);
    if (horizontal) {
      const row: EmailTileSplit = {
        id: createEmailTileId("stackrow"),
        kind: "split",
        direction: "row",
        weight: 100,
        stackRow: true,
        children: normalizeWeights(
          side === "left"
            ? [sibling, { ...kept, weight: 50 }]
            : [{ ...kept, weight: 50 }, sibling]
        ),
      };
      const col = createDefaultColumn(stackNode.weight || 100, undefined);
      col.children = [row];
      return {
        tree: normalizeEmailTileTree(mapTile(root, stackId, () => col)),
        newTileId: newId,
      };
    }
    const col: EmailTileSplit = {
      id: createEmailTileId("col"),
      kind: "split",
      direction: "column",
      weight: stackNode.weight || 100,
      layoutColumn: true,
      children: side === "above" ? [sibling, kept] : [kept, sibling],
    };
    return {
      tree: normalizeEmailTileTree(mapTile(root, stackId, () => col)),
      newTileId: newId,
    };
  }

  if (side === "left" || side === "right") {
    return { tree: root, newTileId: null };
  }
  return insertEmailTileStack(root, tileId, side);
}

/**
 * Insert a full-width stack above/below the stack row that contains `tileId`
 * (spans the whole column — not cell-local).
 */
export function insertEmailTileStackBand(
  root: EmailTileNode,
  tileId: string,
  side: "above" | "below"
): { tree: EmailTileNode; newTileId: string | null } {
  const node = findEmailTile(root, tileId);
  if (!node) return { tree: root, newTileId: null };

  let cursorId = tileId;
  if (node.kind === "content") {
    const parent = findEmailTileParent(root, tileId);
    if (parent && (isEmailTileSlotStack(parent) || parent.slotStack)) {
      cursorId = parent.id;
    } else {
      return insertEmailTileStackSibling(root, tileId, side);
    }
  }

  // Climb to the stack row (through an optional stack column).
  let stackRow: EmailTileSplit | null = null;
  let walkId = cursorId;
  for (let i = 0; i < 8; i++) {
    const parent = findEmailTileParent(root, walkId);
    if (!parent) break;
    if (isEmailTileStackRow(parent) || parent.stackRow) {
      stackRow = parent;
      break;
    }
    walkId = parent.id;
  }

  if (!stackRow) {
    // Already a full-width stack in a column — normal sibling insert.
    return insertEmailTileStackSibling(root, cursorId, side);
  }

  const column = findEmailTileParent(root, stackRow.id);
  const sibling = emptyStack(100);
  const newId = firstContentId(sibling);

  if (column && (isEmailTileLayoutColumn(column) || column.layoutColumn)) {
    const rowIndex = column.children.findIndex((c) => c.id === stackRow!.id);
    if (rowIndex < 0) return { tree: root, newTileId: null };
    const insertAt = side === "above" ? rowIndex : rowIndex + 1;
    const children = [...column.children];
    children.splice(insertAt, 0, sibling);
    return {
      tree: normalizeEmailTileTree(
        mapTile(root, column.id, (n) =>
          n.kind === "split" ? { ...n, layoutColumn: true, children } : n
        )
      ),
      newTileId: newId,
    };
  }

  // Stack row without column — wrap into a column with the band stack.
  const col = createDefaultColumn(stackRow.weight || 100, undefined);
  col.children =
    side === "above" ? [sibling, stackRow] : [stackRow, sibling];
  return {
    tree: normalizeEmailTileTree(mapTile(root, stackRow.id, () => col)),
    newTileId: newId,
  };
}

/**
 * True when the selection sits in a side-by-side stack row (or a stack
 * column inside one) — so full-width band insert is available.
 */
export function canInsertEmailTileStackBand(
  root: EmailTileNode,
  tileId: string | null | undefined
): boolean {
  if (!tileId) return false;
  const node = findEmailTile(root, tileId);
  if (!node) return false;

  let cursorId = tileId;
  if (node.kind === "content") {
    const parent = findEmailTileParent(root, tileId);
    if (parent && (isEmailTileSlotStack(parent) || parent.slotStack)) {
      cursorId = parent.id;
    } else {
      return false;
    }
  }

  let walkId = cursorId;
  for (let i = 0; i < 8; i++) {
    const parent = findEmailTileParent(root, walkId);
    if (!parent) return false;
    if (isEmailTileStackRow(parent) || parent.stackRow) return true;
    if (isEmailTileStackColumn(parent) || parent.stackColumn) {
      walkId = parent.id;
      continue;
    }
    return false;
  }
  return false;
}

/** Insert a 2-stack horizontal band inside a column (or promote into one). */
export function insertEmailTileStackRow(
  root: EmailTileNode,
  tileId: string,
  side: "above" | "below" = "below"
): { tree: EmailTileNode; newTileId: string | null } {
  const left = emptyStack(50);
  const right = emptyStack(50);
  const row: EmailTileSplit = {
    id: createEmailTileId("stackrow"),
    kind: "split",
    direction: "row",
    weight: 100,
    stackRow: true,
    children: normalizeWeights([left, right]),
  };
  const newId =
    left.children.find((c) => c.kind === "content")?.id ?? left.id;

  const node = findEmailTile(root, tileId);
  if (!node) return { tree: root, newTileId: null };

  // Resolve anchor stack / column
  let anchorId = tileId;
  const parent = findEmailTileParent(root, tileId);
  if (node.kind === "content" && parent && (parent.slotStack || isEmailTileSlotStack(parent))) {
    anchorId = parent.id;
  }

  const anchorParent = findEmailTileParent(root, anchorId);

  if (
    anchorParent &&
    (isEmailTileLayoutColumn(anchorParent) || anchorParent.layoutColumn)
  ) {
    const index = anchorParent.children.findIndex((c) => c.id === anchorId);
    if (index < 0) return { tree: root, newTileId: null };
    const insertAt = side === "above" ? index : index + 1;
    const children = [...anchorParent.children];
    children.splice(insertAt, 0, row);
    return {
      tree: normalizeEmailTileTree(
        mapTile(root, anchorParent.id, (n) =>
          n.kind === "split" ? { ...n, layoutColumn: true, children } : n
        )
      ),
      newTileId: newId,
    };
  }

  // Anchor is stack under block row → wrap column with stack + stack row
  const anchor = findEmailTile(root, anchorId);
  if (
    anchor &&
    anchorParent &&
    anchorParent.kind === "split" &&
    anchorParent.direction === "row" &&
    !anchorParent.stackRow
  ) {
    const kept =
      anchor.kind === "split" && (anchor.slotStack || isEmailTileSlotStack(anchor))
        ? normalizeSlotStack({ ...anchor, slotStack: true })
        : anchor.kind === "content"
          ? normalizeSlotStack({
              id: createEmailTileId("stack"),
              kind: "split",
              direction: "column",
              weight: 100,
              slotStack: true,
              backgroundColor: anchor.backgroundColor || "#f4f4f4",
              children: [{ ...anchor, weight: 100, padding: 0 }],
            })
          : emptyStack(100);
    const col: EmailTileSplit = {
      id: createEmailTileId("col"),
      kind: "split",
      direction: "column",
      weight: anchor.weight || 100,
      layoutColumn: true,
      children: side === "above" ? [row, kept] : [kept, row],
    };
    return {
      tree: normalizeEmailTileTree(mapTile(root, anchorId, () => col)),
      newTileId: newId,
    };
  }

  if (
    anchorParent &&
    (isEmailTileSlotStack(anchorParent) || anchorParent.slotStack)
  ) {
    // Inside stack — insert stack row as sibling by promoting parent column
    return insertEmailTileStackRow(root, anchorParent.id, side);
  }

  return { tree: root, newTileId: null };
}

export function findEmailTile(
  root: EmailTileNode,
  id: string
): EmailTileNode | null {
  if (root.id === id) return root;
  if (root.kind !== "split") return null;
  for (const child of root.children) {
    const found = findEmailTile(child, id);
    if (found) return found;
  }
  return null;
}

/** Depth-first list of content tiles for layers UI. */
export function flattenEmailTileContents(
  root: EmailTileNode,
  depth = 0
): Array<{ tile: EmailTileContent; depth: number }> {
  if (root.kind === "content") {
    return [{ tile: root, depth }];
  }
  return root.children.flatMap((child) =>
    flattenEmailTileContents(child, depth + 1)
  );
}

/** Hierarchical layers entries (splits + content). */
export type EmailTileLayerEntry = {
  node: EmailTileNode;
  depth: number;
};

export function flattenEmailTileTree(
  root: EmailTileNode,
  depth = 0
): EmailTileLayerEntry[] {
  if (root.kind === "content") {
    return [{ node: root, depth }];
  }
  return [
    { node: root, depth },
    ...root.children.flatMap((child) => flattenEmailTileTree(child, depth + 1)),
  ];
}

export function isStarterTextTile(tile: EmailTileContent) {
  return tile.type === "text" && tile.text === "Add your copy";
}

export function isChooseContentTile(tile: EmailTileContent) {
  if (tile.type !== "text") return false;
  if (tile.awaitingContent === true) return true;
  if (tile.awaitingContent === false) return false;
  // Legacy: empty text with no flag = Choose content placeholder.
  if (tile.text.trim() !== "") return false;
  if (tile.richHtml && tile.richHtml.replace(/<[^>]+>/g, "").trim() !== "") {
    return false;
  }
  return true;
}

export function isSoloRootStarter(root: EmailTileNode) {
  const contents = flattenEmailTileContents(root);
  if (contents.length !== 1) return false;
  return isStarterTextTile(contents[0].tile);
}

export function validateEmailTileTree(root: EmailTileNode): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();

  const walk = (node: EmailTileNode, depth: number) => {
    if (!node.id) issues.push("Node missing id");
    if (seen.has(node.id)) issues.push(`Duplicate id ${node.id}`);
    seen.add(node.id);
    if (depth > 16) issues.push(`Tree deeper than 16 at ${node.id}`);
    if (node.weight <= 0) issues.push(`Non-positive weight on ${node.id}`);

    if (node.kind === "content") {
      if (
        !["text", "image", "button", "spacer", "divider", "icon"].includes(
          node.type
        )
      ) {
        issues.push(`Invalid content type on ${node.id}`);
      }
      return;
    }

    if (node.direction !== "row" && node.direction !== "column") {
      issues.push(`Invalid direction on ${node.id}`);
    }
    if (!node.children || node.children.length < 2) {
      issues.push(`Split ${node.id} needs ≥2 children`);
    }
    const floor = siblingMinPct(node.children?.length ?? 0);
    for (const child of node.children ?? []) {
      if (child.weight + 0.05 < floor) {
        issues.push(
          `Child of ${node.id} is under min ${floor.toFixed(1)}% (${child.weight.toFixed(1)}%)`
        );
      }
    }
    const sum = (node.children ?? []).reduce(
      (s, c) => s + Math.max(0, c.weight || 0),
      0
    );
    if (Math.abs(sum - 100) > 1.5) {
      issues.push(`Split ${node.id} weights sum to ${sum.toFixed(1)}`);
    }
    for (const child of node.children ?? []) walk(child, depth + 1);
  };

  walk(root, 0);
  if (seen.size > 100) issues.push(`Leaf/node count ${seen.size} exceeds 100`);
  return issues;
}

export function findEmailTileParent(
  root: EmailTileNode,
  id: string
): EmailTileSplit | null {
  if (root.kind !== "split") return null;
  if (root.children.some((c) => c.id === id)) return root;
  for (const child of root.children) {
    const found = findEmailTileParent(child, id);
    if (found) return found;
  }
  return null;
}

/** Sibling weight label, e.g. "30 / 70". */
export function formatSplitWeights(split: EmailTileSplit): string {
  return split.children.map((c) => Math.round(c.weight)).join(" / ");
}

/**
 * Human-readable structure for the selected tile's parent layout.
 * Shows this column’s share of the block as x/100.
 */
export function describeEmailTileStructure(
  root: EmailTileNode,
  tileId: string
): string | null {
  const parent = findEmailTileParent(root, tileId);
  if (!parent) {
    return "Block · 100/100";
  }

  if (parent.direction === "row") {
    const child = parent.children.find((c) => c.id === tileId);
    const w = Math.round(child?.weight ?? 100);
    return `Block · ${w}/100`;
  }

  if (parent.slotStack || isEmailTileSlotStack(parent)) {
    const grand = findEmailTileParent(root, parent.id);
    if (grand && grand.direction === "row") {
      const child = grand.children.find((c) => c.id === parent.id);
      const w = Math.round(child?.weight ?? parent.weight ?? 100);
      return `Block · ${w}/100`;
    }
    return `Stack · ${parent.children.length}`;
  }

  // Child of the root vertical stack = full-width block.
  if (parent.direction === "column") {
    return "Block · 100/100";
  }

  return "Block · 100/100";
}

/** Wireframe cell for Insert-menu hover cards. */
export type InsertSchematicCell = {
  pct: number;
  /** Currently selected column / stack item */
  active?: boolean;
  /** Slot that would be added */
  isNew?: boolean;
  /**
   * Nested vertical stack inside this column cell (Content above/below).
   * Keeps the same horizontal column sandwich as Column left/right.
   */
  stack?: InsertSchematicCell[];
};

export type InsertSchematicRow = {
  cells: InsertSchematicCell[];
  /** `row` = side-by-side columns (default). `column` = stacked slots in one band. */
  direction?: "row" | "column";
};

export type InsertSchematic = {
  before: InsertSchematicRow[];
  after: InsertSchematicRow[];
};

export type InsertSchematicAction =
  | { kind: "split"; side: "left" | "right" }
  | { kind: "stack"; side: "above" | "below" }
  | { kind: "section"; side: "above" | "below" };

function roundWeights(weights: number[]): number[] {
  if (weights.length === 0) return [];
  const rounded = weights.map((w) => Math.max(1, Math.round(w)));
  const drift = 100 - rounded.reduce((s, w) => s + w, 0);
  rounded[rounded.length - 1] = Math.max(1, rounded[rounded.length - 1] + drift);
  return rounded;
}

function evenWeights(count: number): number[] {
  if (count <= 0) return [];
  return roundWeights(Array.from({ length: count }, () => 100 / count));
}

function rowFromWeights(
  weights: number[],
  opts?: { activeIndex?: number; newIndex?: number }
): InsertSchematicRow {
  const pcts = roundWeights(weights);
  return {
    cells: pcts.map((pct, i) => ({
      pct,
      active: opts?.activeIndex === i,
      isNew: opts?.newIndex === i,
    })),
  };
}

function fullWidthRow(opts?: {
  active?: boolean;
  isNew?: boolean;
}): InsertSchematicRow {
  return {
    cells: [{ pct: 100, active: opts?.active, isNew: opts?.isNew }],
  };
}

/**
 * Resolve the horizontal row that column left/right would modify,
 * and the index of the selected column within it.
 */
function resolveRowForColumnInsert(
  root: EmailTileNode,
  tileId: string
): { weights: number[]; activeIndex: number } | null {
  const parent = findEmailTileParent(root, tileId);
  if (!parent) {
    return { weights: [100], activeIndex: 0 };
  }

  if (parent.direction === "row") {
    const index = parent.children.findIndex((c) => c.id === tileId);
    if (index < 0) return null;
    return {
      weights: parent.children.map((c) => c.weight || 100),
      activeIndex: index,
    };
  }

  if (parent.slotStack || isEmailTileSlotStack(parent)) {
    const rowParent = findEmailTileParent(root, parent.id);
    if (rowParent && rowParent.direction === "row") {
      const index = rowParent.children.findIndex((c) => c.id === parent.id);
      if (index < 0) return null;
      return {
        weights: rowParent.children.map((c) => c.weight || 100),
        activeIndex: index,
      };
    }
    return { weights: [100], activeIndex: 0 };
  }

  // Solo block → becomes a 2-column row
  return { weights: [100], activeIndex: 0 };
}

function resolveStackCount(root: EmailTileNode, tileId: string): {
  count: number;
  activeIndex: number;
} {
  const parent = findEmailTileParent(root, tileId);
  if (parent && (parent.slotStack || isEmailTileSlotStack(parent))) {
    const index = parent.children.findIndex((c) => c.id === tileId);
    return {
      count: parent.children.length,
      activeIndex: Math.max(0, index),
    };
  }
  return { count: 1, activeIndex: 0 };
}

/**
 * Middle band for Content above/below: same sibling-column row as Column
 * left/right, with optional nested stack inside the selected column.
 * Stack slots inherit the column width % (e.g. 50%), not 100%.
 */
function columnRowWithStack(
  weights: number[],
  activeIndex: number,
  stack: InsertSchematicCell[] | null
): InsertSchematicRow {
  const pcts = roundWeights(weights);
  return {
    cells: pcts.map((pct, i) => {
      if (i !== activeIndex) return { pct };
      if (stack && stack.length > 1) {
        return {
          pct,
          stack: stack.map((slot) => ({ ...slot, pct })),
        };
      }
      return { pct, active: true };
    }),
  };
}

/**
 * Before/after layout wireframes for Insert menu hover cards.
 * Sandwich: context 100% / active band / context 100% (same as Column).
 */
export function getInsertLayoutSchematic(
  root: EmailTileNode,
  tileId: string,
  action: InsertSchematicAction
): InsertSchematic {
  if (action.kind === "split") {
    const row = resolveRowForColumnInsert(root, tileId);
    const weights = row?.weights ?? [100];
    const activeIndex = row?.activeIndex ?? 0;
    const insertAt =
      action.side === "left" ? activeIndex : activeIndex + 1;
    const afterCount = weights.length + 1;
    const afterWeights = evenWeights(afterCount);
    const afterActive =
      action.side === "left" ? activeIndex + 1 : activeIndex;

    return {
      before: [
        fullWidthRow(),
        rowFromWeights(weights, { activeIndex }),
        fullWidthRow(),
      ],
      after: [
        fullWidthRow(),
        rowFromWeights(afterWeights, {
          activeIndex: afterActive,
          newIndex: insertAt,
        }),
        fullWidthRow(),
      ],
    };
  }

  if (action.kind === "stack") {
    const row = resolveRowForColumnInsert(root, tileId);
    const weights = row?.weights ?? [100];
    const colIndex = row?.activeIndex ?? 0;
    const { count, activeIndex } = resolveStackCount(root, tileId);
    const insertAt = action.side === "above" ? activeIndex : activeIndex + 1;

    const beforeStack: InsertSchematicCell[] | null =
      count > 1
        ? Array.from({ length: count }, (_, i) => ({
            pct: 100,
            active: i === activeIndex,
          }))
        : null;

    const afterStack: InsertSchematicCell[] = Array.from(
      { length: count + 1 },
      (_, i) => ({
        pct: 100,
        active:
          action.side === "above" ? i === activeIndex + 1 : i === activeIndex,
        isNew: i === insertAt,
      })
    );

    return {
      before: [
        fullWidthRow(),
        columnRowWithStack(weights, colIndex, beforeStack),
        fullWidthRow(),
      ],
      after: [
        fullWidthRow(),
        columnRowWithStack(weights, colIndex, afterStack),
        fullWidthRow(),
      ],
    };
  }

  // section above/below — same sandwich; middle band stacks full-width rows
  const sectionMiddle = (
    cells: InsertSchematicCell[]
  ): InsertSchematicRow => ({ cells, direction: "column" });

  return {
    before: [
      fullWidthRow(),
      fullWidthRow({ active: true }),
      fullWidthRow(),
    ],
    after:
      action.side === "above"
        ? [
            fullWidthRow(),
            sectionMiddle([
              { pct: 100, isNew: true },
              { pct: 100, active: true },
            ]),
            fullWidthRow(),
          ]
        : [
            fullWidthRow(),
            sectionMiddle([
              { pct: 100, active: true },
              { pct: 100, isNew: true },
            ]),
            fullWidthRow(),
          ],
  };
}

/** Layers panel label for a split node. */
export function describeEmailTileSplitLayer(node: EmailTileSplit): string {
  const weights = formatSplitWeights(node);
  if (node.stackRow || isEmailTileStackRow(node)) {
    return `Stack row · ${weights}`;
  }
  if (node.slotStack || isEmailTileSlotStack(node)) {
    return `Stack · ${node.children.length}`;
  }
  if (node.layoutColumn || isEmailTileLayoutColumn(node)) {
    return `Column · ${node.children.length}`;
  }
  if (node.direction === "row") {
    const stack = node.stackOnMobile ? " · mobile stack" : "";
    return `Block · ${weights}${stack}`;
  }
  return `Blocks · ${node.children.length}`;
}

export type EmailTileInsertPreview =
  | "tile-left"
  | "tile-right"
  | "stack-above"
  | "stack-below"
  | "block-above"
  | "block-below";

function mapTile(
  root: EmailTileNode,
  id: string,
  mapper: (node: EmailTileNode) => EmailTileNode
): EmailTileNode {
  if (root.id === id) return mapper(root);
  if (root.kind !== "split") return root;
  return {
    ...root,
    children: root.children.map((child) => mapTile(child, id, mapper)),
  };
}

export function updateEmailTileNode(
  root: EmailTileNode,
  id: string,
  patch: Partial<EmailTileContent> & { backgroundColor?: string }
): EmailTileNode {
  return normalizeEmailTileTree(
    mapTile(root, id, (node) => {
      if (node.kind !== "content") {
        return { ...node, ...patch, kind: node.kind };
      }
      const next = {
        ...node,
        ...patch,
        kind: "content" as const,
        type: patch.type ?? node.type,
      } as EmailTileContent;
      // Any content edit leaves Choose-content mode.
      if (
        next.type === "text" &&
        (patch.text !== undefined ||
          patch.richHtml !== undefined ||
          ("awaitingContent" in patch && patch.awaitingContent === false))
      ) {
        return { ...next, awaitingContent: false };
      }
      if (
        next.type === "icon" &&
        (patch.iconName !== undefined ||
          patch.iconStyle !== undefined ||
          patch.size !== undefined ||
          patch.color !== undefined)
      ) {
        // Drop cached raster — store re-bakes PNG after the patch.
        const { svgMarkup: _s, pngDataUrl: _p, ...rest } = next;
        return rest as typeof next;
      }
      return next;
    })
  );
}

export function replaceEmailTileType(
  root: EmailTileNode,
  id: string,
  type: EmailTileContentType
): EmailTileNode {
  return normalizeEmailTileTree(
    mapTile(root, id, (node) => {
      if (node.kind !== "content") return node;
      // Text must stay editable — do not leave an empty Choose placeholder
      // (normalize would otherwise migrate "Add your copy" back to choose).
      if (type === "text") {
        const next = createDefaultEmailTileContent("text", node.weight, {
          emptyText: true,
        });
        return {
          ...next,
          id: node.id,
          awaitingContent: false,
          // Content lives inside stacks — stack padding owns the inset.
          padding: 0,
          paddingTop: 0,
          paddingRight: 0,
          paddingBottom: 0,
          paddingLeft: 0,
          backgroundColor:
            node.backgroundColor && node.backgroundColor !== "transparent"
              ? node.backgroundColor
              : "#ffffff",
        };
      }
      const next = createDefaultEmailTileContent(type, node.weight);
      return {
        ...next,
        id: node.id,
        padding: 0,
        paddingTop: 0,
        paddingRight: 0,
        paddingBottom: 0,
        paddingLeft: 0,
        backgroundColor: node.backgroundColor ?? next.backgroundColor,
      };
    })
  );
}

/** Apply a Lucide icon to a content tile (creates/replaces icon content). */
export function applyEmailTileIcon(
  root: EmailTileNode,
  id: string,
  opts: { iconName: string; iconStyle: "outline" | "solid" }
): EmailTileNode {
  return normalizeEmailTileTree(
    mapTile(root, id, (node) => {
      if (node.kind !== "content") return node;
      if (node.type === "icon") {
        const { svgMarkup: _s, pngDataUrl: _p, ...rest } = node;
        return {
          ...rest,
          iconName: opts.iconName,
          iconStyle: opts.iconStyle,
        };
      }
      const next = createDefaultEmailTileContent("icon", node.weight);
      if (next.type !== "icon") return node;
      return {
        ...next,
        id: node.id,
        iconName: opts.iconName,
        iconStyle: opts.iconStyle,
        padding: 0,
        paddingTop: 0,
        paddingRight: 0,
        paddingBottom: 0,
        paddingLeft: 0,
        backgroundColor: node.backgroundColor ?? next.backgroundColor,
      };
    })
  );
}

/**
 * Stack another content tile above/below inside the same slot (card column).
 * Creates or grows a `slotStack` — does not add a new block section.
 */
export function insertEmailTileStack(
  root: EmailTileNode,
  tileId: string,
  side: "above" | "below"
): { tree: EmailTileNode; newTileId: string | null } {
  const target = findEmailTile(root, tileId);
  if (!target || target.kind !== "content") {
    return { tree: root, newTileId: null };
  }

  const sibling = zeroContentPadding(
    createDefaultEmailTileContent("text", 100, {
      emptyText: true,
    })
  );
  const parent = findEmailTileParent(root, tileId);

  // Already in a slot stack — insert sibling content.
  if (parent && (parent.slotStack || isEmailTileSlotStack(parent))) {
    const index = parent.children.findIndex((c) => c.id === tileId);
    if (index < 0) return { tree: root, newTileId: null };
    const insertAt = side === "above" ? index : index + 1;
    const children = [...parent.children];
    children.splice(insertAt, 0, sibling);
    return {
      tree: normalizeEmailTileTree(
        mapTile(root, parent.id, (node) =>
          node.kind === "split"
            ? { ...node, slotStack: true, direction: "column", children }
            : node
        )
      ),
      newTileId: sibling.id,
    };
  }

  // Wrap the tile in a new slot stack (card column).
  const cardBg = target.backgroundColor || "#f4f4f4";
  const kept: EmailTileContent = {
    ...target,
    weight: 100,
    // Card chrome moves to the stack; keep content tight inside.
    backgroundColor: cardBg,
    padding: 0,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    margin: 0,
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
  };
  sibling.weight = 100;
  sibling.backgroundColor = cardBg;
  sibling.padding = 0;
  sibling.paddingTop = 0;
  sibling.paddingRight = 0;
  sibling.paddingBottom = 0;
  sibling.paddingLeft = 0;
  const stack: EmailTileSplit = {
    id: createEmailTileId("stack"),
    kind: "split",
    direction: "column",
    weight: target.weight,
    slotStack: true,
    backgroundColor: cardBg,
    borderRadius: target.borderRadius ?? 12,
    padding: target.padding ?? EMAIL_TILE_STACK_PADDING_PX,
    paddingTop: target.paddingTop ?? EMAIL_TILE_STACK_PADDING_PX,
    paddingRight: target.paddingRight ?? EMAIL_TILE_STACK_PADDING_PX,
    paddingBottom: target.paddingBottom ?? EMAIL_TILE_STACK_PADDING_PX,
    paddingLeft: target.paddingLeft ?? EMAIL_TILE_STACK_PADDING_PX,
    margin: target.margin,
    marginTop: target.marginTop ?? 0,
    marginRight: target.marginRight ?? 0,
    marginBottom: target.marginBottom ?? 0,
    marginLeft: target.marginLeft ?? 0,
    children: side === "above" ? [sibling, kept] : [kept, sibling],
  };

  return {
    tree: normalizeEmailTileTree(mapTile(root, tileId, () => stack)),
    newTileId: sibling.id,
  };
}

function findPathToTile(
  root: EmailTileNode,
  tileId: string,
  path: EmailTileNode[] = []
): EmailTileNode[] | null {
  const next = [...path, root];
  if (root.id === tileId) return next;
  if (root.kind !== "split") return null;
  for (const child of root.children) {
    const found = findPathToTile(child, tileId, next);
    if (found) return found;
  }
  return null;
}

/**
 * Add a new full-width **block** above/below the block that contains `tileId`.
 * New block is always Block → Column → Stack → content.
 */
export function insertEmailTileBlock(
  root: EmailTileNode,
  tileId: string,
  side: "above" | "below"
): { tree: EmailTileNode; newTileId: string | null } {
  const block = findContainingEmailTileBlock(root, tileId);
  if (!block) return { tree: root, newTileId: null };

  const siblingBlock = createDefaultBlock(50);
  const newTileId = firstContentId(siblingBlock);

  // Root is already a vertical stack of blocks.
  if (
    root.kind === "split" &&
    root.direction === "column" &&
    !root.slotStack &&
    !root.layoutColumn
  ) {
    const index = root.children.findIndex((c) => c.id === block.id);
    if (index < 0) {
      const childIndex = root.children.findIndex((c) =>
        Boolean(findEmailTile(c, tileId))
      );
      if (childIndex < 0) return { tree: root, newTileId: null };
      const n = root.children.length + 1;
      const even = 100 / n;
      const children = root.children.map((c) => ({ ...c, weight: even }));
      siblingBlock.weight = even;
      const insertAt = side === "above" ? childIndex : childIndex + 1;
      children.splice(insertAt, 0, siblingBlock);
      return {
        tree: normalizeEmailTileTree({ ...root, children }),
        newTileId,
      };
    }
    const n = root.children.length + 1;
    const even = 100 / n;
    const children = root.children.map((c) => ({ ...c, weight: even }));
    siblingBlock.weight = even;
    const insertAt = side === "above" ? index : index + 1;
    children.splice(insertAt, 0, siblingBlock);
    return {
      tree: normalizeEmailTileTree({ ...root, children }),
      newTileId,
    };
  }

  // Single block at root → wrap into vertical stack of two blocks.
  const kept =
    block.kind === "split"
      ? { ...block, weight: 50 }
      : createDefaultBlock(50, [ensureColumn(block)]);
  siblingBlock.weight = 50;
  const blocksRoot: EmailTileSplit = {
    id: createEmailTileId("blocks"),
    kind: "split",
    direction: "column",
    weight: 100,
    children:
      side === "above" ? [siblingBlock, kept] : [kept, siblingBlock],
  };
  return {
    tree: normalizeEmailTileTree(blocksRoot),
    newTileId,
  };
}

/** @deprecated Use insertEmailTileBlock — kept for store call sites. */
export function insertFullWidthRow(
  root: EmailTileNode,
  tileId: string,
  side: "above" | "below"
): { tree: EmailTileNode; newTileId: string | null } {
  return insertEmailTileBlock(root, tileId, side);
}

/**
 * Resize two adjacent siblings by transferring weight between them.
 * `deltaPct` is added to child at `index` and subtracted from `index+1`.
 */
export function resizeEmailTilePair(
  root: EmailTileNode,
  parentId: string,
  leftIndex: number,
  deltaPct: number,
  options?: { minPct?: number; snap?: boolean }
): EmailTileNode {
  const minW = options?.minPct ?? EMAIL_TILE_MIN_WEIGHT_PCT;
  return normalizeEmailTileTree(
    mapTile(root, parentId, (node) => {
      if (node.kind !== "split") return node;
      // Only horizontal (column) splits redistribute width %.
      if (node.direction !== "row") return node;
      const children = [...node.children];
      const a = children[leftIndex];
      const b = children[leftIndex + 1];
      if (!a || !b) return node;

      const pairFloor = Math.min(
        minW,
        siblingMinPct(node.children.length)
      );

      let nextA = a.weight + deltaPct;
      let nextB = b.weight - deltaPct;

      if (nextA < pairFloor) {
        nextB -= pairFloor - nextA;
        nextA = pairFloor;
      }
      if (nextB < pairFloor) {
        nextA -= pairFloor - nextB;
        nextB = pairFloor;
      }
      nextA = Math.max(pairFloor, nextA);
      nextB = Math.max(pairFloor, nextB);

      if (options?.snap) {
        const pairSum = nextA + nextB;
        const snapped = snapWeightPct(nextA);
        nextA = Math.max(pairFloor, Math.min(pairSum - pairFloor, snapped));
        nextB = pairSum - nextA;
      }

      children[leftIndex] = { ...a, weight: nextA };
      children[leftIndex + 1] = { ...b, weight: nextB };
      return { ...node, children };
    })
  );
}

/** Deep-clone a tile tree with fresh ids (safe to insert). */
export function cloneEmailTileWithNewIds(node: EmailTileNode): EmailTileNode {
  if (node.kind === "content") {
    const prefix =
      node.type === "text"
        ? "text"
        : node.type === "image"
          ? "image"
          : node.type === "button"
            ? "button"
            : node.type === "spacer"
              ? "spacer"
              : node.type === "icon"
                ? "icon"
                : "divider";
    return { ...node, id: createEmailTileId(prefix) } as EmailTileContent;
  }
  let prefix = "split";
  if (node.slotStack) prefix = "stack";
  else if (node.layoutColumn) prefix = "col";
  else if (node.stackRow) prefix = "stackrow";
  else if (node.direction === "row") prefix = "block";
  else if (node.direction === "column") prefix = "blocks";
  return {
    ...node,
    id: createEmailTileId(prefix),
    children: node.children.map(cloneEmailTileWithNewIds),
  };
}

/**
 * Duplicate a layout column (and its stacks/content) as the next sibling
 * in the same block. Weights are redistributed evenly.
 */
export function duplicateEmailTileColumn(
  root: EmailTileNode,
  tileId: string
): { tree: EmailTileNode; newTileId: string | null } {
  const node = findEmailTile(root, tileId);
  if (!node) return { tree: root, newTileId: null };

  let column: EmailTileNode | null = null;
  if (isEmailTileLayoutColumn(node) || node.layoutColumn) {
    column = node;
  } else {
    let walk: EmailTileNode | null = node;
    while (walk) {
      const parent = findEmailTileParent(root, walk.id);
      if (!parent) break;
      if (isEmailTileLayoutColumn(parent) || parent.layoutColumn) {
        column = parent;
        break;
      }
      walk = parent;
    }
  }
  if (!column) return { tree: root, newTileId: null };

  const block = findEmailTileParent(root, column.id);
  if (!block || block.kind !== "split" || !isEmailTileBlockRow(block)) {
    return { tree: root, newTileId: null };
  }

  const index = block.children.findIndex((c) => c.id === column!.id);
  if (index < 0) return { tree: root, newTileId: null };

  const copy = cloneEmailTileWithNewIds(column);
  const n = block.children.length + 1;
  const even = 100 / n;
  const children = block.children.map((c) => ({ ...c, weight: even }));
  children.splice(index + 1, 0, { ...copy, weight: even });

  return {
    tree: normalizeEmailTileTree(
      mapTile(root, block.id, (next) =>
        next.kind === "split" ? { ...next, children } : next
      )
    ),
    newTileId: copy.id,
  };
}

/** Remove a tile; sibling absorbs space. Root content resets to empty text. */
export function deleteEmailTile(
  root: EmailTileNode,
  tileId: string
): { tree: EmailTileNode; nextSelectedId: string | null } {
  if (root.id === tileId) {
    const fresh = createDefaultEmailTileTree();
    return { tree: fresh, nextSelectedId: fresh.id };
  }

  const parent = findEmailTileParent(root, tileId);
  if (!parent) {
    return { tree: root, nextSelectedId: tileId };
  }

  const removeFrom = (node: EmailTileNode): EmailTileNode => {
    if (node.kind !== "split") return node;
    if (node.children.some((c) => c.id === tileId)) {
      const remaining = node.children.filter((c) => c.id !== tileId);
      if (remaining.length === 0) {
        return createDefaultEmailTileContent("text", node.weight);
      }
      if (remaining.length === 1) {
        return { ...remaining[0], weight: node.weight };
      }
      return {
        ...node,
        children: normalizeWeights(remaining),
      };
    }
    return {
      ...node,
      children: node.children.map(removeFrom),
    };
  };

  const tree = normalizeEmailTileTree(removeFrom(root));
  const sibling =
    parent.children.find((c) => c.id !== tileId) ??
    (tree.kind === "content" ? tree : tree.children[0]);
  return {
    tree,
    nextSelectedId: sibling?.id ?? (tree.kind === "content" ? tree.id : null),
  };
}

function escapeHtml(value: string | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Never stringify null/undefined into email HTML (shows up as visible text). */
function htmlFragment(value: string | null | undefined): string {
  return value == null ? "" : value;
}

/** Page fill. `transparent` stays transparent; anything else falls back to white. */
export function pageBackgroundCss(value: string | undefined): string {
  const v = (value || "").trim();
  if (/^(transparent|none)$/i.test(v)) return "transparent";
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v)) return v;
  return "#ffffff";
}

export function isDefaultWhite(value: string | undefined): boolean {
  const v = (value || "").trim().toLowerCase();
  return v === "" || v === "#fff" || v === "#ffffff";
}

/** Layout chrome bg — keeps explicit `transparent` (not coerced to white). */
function chromeBackgroundCss(
  value: string | undefined,
  fallback: string
): string {
  if (typeof value === "string" && value.trim() !== "") {
    const v = value.trim();
    if (/^(transparent|none)$/i.test(v)) return "transparent";
    return escapeHtml(v);
  }
  return escapeHtml(fallback);
}

export type TilePaddingBox = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

/** Default uniform padding when none is set (by content / chrome role). */
export function defaultTilePadding(
  tile: EmailTileContent | EmailTileNodeBase | EmailTileSplit
): number {
  if ("kind" in tile && tile.kind === "split") {
    if (tile.slotStack) return EMAIL_TILE_STACK_PADDING_PX;
    if (tile.stackRow || tile.stackColumn) return 0;
    // Block (row of columns) or layout column chrome.
    if (tile.layoutColumn || (tile.direction === "row" && !tile.stackRow)) {
      return EMAIL_TILE_BLOCK_COLUMN_PADDING_PX;
    }
    return 0;
  }
  if (!("type" in tile)) return 0;
  if (tile.type === "image" || tile.type === "spacer" || tile.type === "icon") {
    return 0;
  }
  return 16;
}

/** Resolve per-side padding with legacy `padding` fallback. */
export function resolveTilePadding(
  tile: EmailTileContent | EmailTileNodeBase
): TilePaddingBox {
  const fallback =
    typeof tile.padding === "number" && Number.isFinite(tile.padding)
      ? Math.max(0, tile.padding)
      : defaultTilePadding(tile);
  const side = (v: number | undefined) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : fallback;
  return {
    top: side(tile.paddingTop),
    right: side(tile.paddingRight),
    bottom: side(tile.paddingBottom),
    left: side(tile.paddingLeft),
  };
}

export function tilePaddingCss(tile: EmailTileContent | EmailTileNodeBase): string {
  const { top, right, bottom, left } = resolveTilePadding(tile);
  if (top === right && right === bottom && bottom === left) {
    return `${top}px`;
  }
  return `${top}px ${right}px ${bottom}px ${left}px`;
}

/** Resolve per-side outer margin (defaults to 0). */
export function resolveTileMargin(
  tile: EmailTileContent | EmailTileNodeBase
): TilePaddingBox {
  const fallback =
    typeof tile.margin === "number" && Number.isFinite(tile.margin)
      ? Math.max(0, tile.margin)
      : 0;
  const side = (v: number | undefined) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : fallback;
  return {
    top: side(tile.marginTop),
    right: side(tile.marginRight),
    bottom: side(tile.marginBottom),
    left: side(tile.marginLeft),
  };
}

export function tileMarginCss(tile: EmailTileContent | EmailTileNodeBase): string {
  const { top, right, bottom, left } = resolveTileMargin(tile);
  if (top === right && right === bottom && bottom === left) {
    return `${top}px`;
  }
  return `${top}px ${right}px ${bottom}px ${left}px`;
}

export function hasTileMargin(tile: EmailTileContent | EmailTileNodeBase): boolean {
  const m = resolveTileMargin(tile);
  return m.top > 0 || m.right > 0 || m.bottom > 0 || m.left > 0;
}

export function resolveTileGap(node: EmailTileSplit): number {
  const g = node.gap;
  if (typeof g !== "number" || !Number.isFinite(g)) return 0;
  return Math.max(0, Math.min(64, Math.round(g)));
}

/** Default content corner radius (px). */
export const EMAIL_TILE_DEFAULT_RADIUS = 8;

export function resolveTileBorderRadius(
  tile: EmailTileContent | EmailTileNodeBase
): number {
  if (typeof tile.borderRadius === "number" && Number.isFinite(tile.borderRadius)) {
    return Math.max(0, Math.min(48, Math.round(tile.borderRadius)));
  }
  return EMAIL_TILE_DEFAULT_RADIUS;
}

export function tileBorderRadiusCss(
  tile: EmailTileContent | EmailTileNodeBase
): string {
  const r = resolveTileBorderRadius(tile);
  return r > 0 ? `border-radius:${r}px;` : "";
}

/** Patch helpers for All / Each padding UI. */
export function paddingPatchAll(value: number): Partial<EmailTileNodeBase> {
  const v = Math.max(0, Math.min(64, Math.round(value)));
  return {
    padding: v,
    paddingTop: v,
    paddingRight: v,
    paddingBottom: v,
    paddingLeft: v,
  };
}

export function paddingPatchSide(
  side: "top" | "right" | "bottom" | "left",
  value: number,
  current: TilePaddingBox
): Partial<EmailTileNodeBase> {
  const v = Math.max(0, Math.min(64, Math.round(value)));
  const next = { ...current, [side]: v };
  const uniform =
    next.top === next.right &&
    next.right === next.bottom &&
    next.bottom === next.left;
  return {
    paddingTop: next.top,
    paddingRight: next.right,
    paddingBottom: next.bottom,
    paddingLeft: next.left,
    padding: uniform ? next.top : undefined,
  };
}

/** Patch helpers for All / Each outer margin UI. */
export function marginPatchAll(value: number): Partial<EmailTileNodeBase> {
  const v = Math.max(0, Math.round(value));
  return {
    margin: v,
    marginTop: v,
    marginRight: v,
    marginBottom: v,
    marginLeft: v,
  };
}

export function marginPatchSide(
  side: "top" | "right" | "bottom" | "left",
  value: number,
  current: TilePaddingBox
): Partial<EmailTileNodeBase> {
  const v = Math.max(0, Math.round(value));
  const next = { ...current, [side]: v };
  const uniform =
    next.top === next.right &&
    next.right === next.bottom &&
    next.bottom === next.left;
  return {
    marginTop: next.top,
    marginRight: next.right,
    marginBottom: next.bottom,
    marginLeft: next.left,
    margin: uniform ? next.top : undefined,
  };
}

function cellPaddingCss(tile: EmailTileContent): string {
  return tilePaddingCss(tile);
}

function renderTextInner(tile: Extract<EmailTileContent, { type: "text" }>) {
  const weight = tile.bold ? "700" : "400";
  const family = escapeHtml(tile.fontFamily || "Arial");
  const lineHeight =
    typeof tile.lineHeight === "number" && tile.lineHeight > 0
      ? tile.lineHeight
      : 1.5;
  const style = [
    `font-family:${family},Helvetica,sans-serif`,
    `font-size:${tile.fontSize}px`,
    `line-height:${lineHeight}`,
    `color:${escapeHtml(tile.color)}`,
    `font-weight:${weight}`,
    tile.italic ? "font-style:italic" : null,
    tile.underline ? "text-decoration:underline" : null,
  ]
    .filter(Boolean)
    .join(";");
  const raw = effectiveRichHtml(tile);
  let body = sanitizeEmailTileHtml(raw);
  if (!body) {
    body = escapeHtml(tile.text || "").replace(/\n/g, "<br/>");
  }
  if (tile.href?.trim() && !/<a\b/i.test(body)) {
    body = `<a href="${escapeHtml(tile.href)}" style="color:${escapeHtml(tile.color)};text-decoration:${tile.underline ? "underline" : "none"};">${body}</a>`;
  }
  return `<span style="${style}">${body}</span>`;
}

function renderButtonHtml(
  tile: Extract<EmailTileContent, { type: "button" }>
): string {
  const label = escapeHtml(tile.label);
  const href = escapeHtml(tile.href || "#");
  const bg = escapeHtml(tile.buttonColor);
  const fg = escapeHtml(tile.textColor);

  if (tile.outlookVml === false) {
    return `<a href="${href}" style="display:inline-block;padding:12px 20px;background:${bg};color:${fg};font-family:Arial,sans-serif;font-size:14px;font-weight:600;text-decoration:none;border-radius:4px;">${label}</a>`;
  }

  // Bulletproof button (VML for Outlook + HTML fallback).
  return `<!--[if mso]>
  <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:44px;v-text-anchor:middle;width:160px;" arcsize="10%" stroke="f" fillcolor="${bg}">
    <w:anchorlock/>
    <center style="color:${fg};font-family:Arial,sans-serif;font-size:14px;font-weight:bold;">${label}</center>
  </v:roundrect>
  <![endif]-->
  <!--[if !mso]><!-- -->
  <a href="${href}" style="background:${bg};border-radius:4px;color:${fg};display:inline-block;font-family:Arial,sans-serif;font-size:14px;font-weight:600;line-height:44px;text-align:center;text-decoration:none;padding:0 20px;-webkit-text-size-adjust:none;">${label}</a>
  <!--<![endif]-->`;
}

function contentVAlign(
  v?: "top" | "middle" | "bottom"
): "top" | "middle" | "bottom" {
  return v === "middle" || v === "bottom" ? v : "top";
}

function contentToHtml(tile: EmailTileContent, cellWidth: number): string {
  const bg = escapeHtml(tile.backgroundColor || "#ffffff");
  const padCss = cellPaddingCss(tile);
  const box = resolveTilePadding(tile);
  const radiusCss = tileBorderRadiusCss(tile);
  const margin = resolveTileMargin(tile);
  const marginCss = tileMarginCss(tile);
  const outer = hasTileMargin(tile);
  const widthAttr = Math.round(cellWidth);
  // When wrapped for margin, inner cell fills the padded outer cell.
  const innerWidthAttr = outer ? "100%" : String(widthAttr);
  const innerWidthStyle = outer ? "width:100%;" : `width:${widthAttr}px;`;

  let innerTd: string;
  switch (tile.type) {
    case "text": {
      const v = contentVAlign(tile.verticalAlign);
      const lineHeight =
        typeof tile.lineHeight === "number" && tile.lineHeight > 0
          ? tile.lineHeight
          : 1.5;
      // Explicit font-size / line-height so ancestors with font-size:0 (image cells)
      // cannot collapse or mis-align copy in Code preview.
      innerTd = `<td width="${innerWidthAttr}" valign="${v}" style="${innerWidthStyle}background:${bg};padding:${padCss};${radiusCss}text-align:${tile.align};vertical-align:${v};font-size:${tile.fontSize}px;line-height:${lineHeight};">${renderTextInner(tile)}</td>`;
      break;
    }
    case "image": {
      if (!tile.src) {
        innerTd = `<td width="${innerWidthAttr}" valign="top" style="${innerWidthStyle}background:${bg};padding:${padCss};${radiusCss}color:#71717a;font-family:Arial,sans-serif;font-size:13px;text-align:center;">Add image</td>`;
        break;
      }
      const contentW = outer
        ? Math.max(40, cellWidth - margin.left - margin.right)
        : cellWidth;
      const w = Math.min(contentW, tile.width || contentW);
      const fixedH = tile.height && tile.height > 0 ? tile.height : null;
      const fixedW = tile.width && tile.width > 0;
      const hAttr = fixedH ? ` height="${fixedH}"` : "";
      const hStyle = fixedH
        ? `height:${fixedH}px;object-fit:cover;`
        : "height:auto;";
      const align = tile.align || "center";
      const v = contentVAlign(tile.verticalAlign);
      const widthStyle = fixedW
        ? `width:${Math.round(w)}px;max-width:100%;`
        : `width:100%;max-width:${Math.round(w)}px;`;
      const imgRadius = resolveTileBorderRadius(tile);
      const imgRadiusCss =
        imgRadius > 0 ? `border-radius:${imgRadius}px;` : "";
      // display:block ignores text-align — margin honors Design align when width is fixed.
      const margin =
        !fixedW || align === "left"
          ? ""
          : align === "center"
            ? "margin:0 auto;"
            : "margin-left:auto;margin-right:0;";
      let img = `<img src="${escapeHtml(tile.src)}" alt="${escapeHtml(tile.alt || "")}" width="${Math.round(w)}"${hAttr} style="display:block;${margin}${widthStyle}${hStyle}${imgRadiusCss}border:0;outline:none;text-decoration:none;" />`;
      if (tile.href?.trim()) {
        img = `<a href="${escapeHtml(tile.href)}" style="display:block;${margin}text-decoration:none;border:0;line-height:0;">${img}</a>`;
      }
      innerTd = `<td width="${innerWidthAttr}" valign="${v}" align="${align}" style="${innerWidthStyle}background:${bg};padding:${padCss};${radiusCss}text-align:${align};vertical-align:${v};font-size:0;line-height:0;">${img}</td>`;
      break;
    }
    case "button": {
      const align = tile.align || "center";
      const v = contentVAlign(tile.verticalAlign);
      innerTd = `<td width="${innerWidthAttr}" valign="${v}" align="${align}" style="${innerWidthStyle}background:${bg};padding:${padCss};${radiusCss}text-align:${align};vertical-align:${v};">${renderButtonHtml(tile)}</td>`;
      break;
    }
    case "spacer": {
      const spacerBg = chromeBackgroundCss(tile.backgroundColor, "transparent");
      const spacerH =
        typeof tile.height === "number" && Number.isFinite(tile.height)
          ? Math.max(4, Math.round(tile.height))
          : 24;
      innerTd = `<td width="${innerWidthAttr}" style="${innerWidthStyle}background:${spacerBg};${radiusCss}font-size:0;line-height:0;height:${spacerH}px;padding:0;">&nbsp;</td>`;
      break;
    }
    case "divider": {
      const inset = Math.max(0, tile.inset ?? 0);
      innerTd = `<td width="${innerWidthAttr}" valign="middle" style="${innerWidthStyle}background:${bg};${radiusCss}padding:${box.top}px ${box.right + inset}px ${box.bottom}px ${box.left + inset}px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:${tile.thickness}px solid ${escapeHtml(tile.color)};font-size:0;line-height:0;">&nbsp;</td></tr></table></td>`;
      break;
    }
    case "icon": {
      const align = tile.align || "center";
      const v = contentVAlign(tile.verticalAlign);
      let iconHtml = renderEmailIconSvgHtml(tile, align);
      if (tile.href?.trim()) {
        const margin =
          align === "center"
            ? "margin:0 auto;"
            : align === "right"
              ? "margin-left:auto;margin-right:0;"
              : "margin:0;";
        iconHtml = `<a href="${escapeHtml(tile.href)}" style="display:block;${margin}width:fit-content;max-width:100%;text-decoration:none;border:0;line-height:0;">${iconHtml}</a>`;
      }
      innerTd = `<td width="${innerWidthAttr}" valign="${v}" align="${align}" style="${innerWidthStyle}background:${bg};padding:${padCss};${radiusCss}text-align:${align};vertical-align:${v};font-size:0;line-height:0;">${iconHtml}</td>`;
      break;
    }
    default:
      innerTd = `<td width="${innerWidthAttr}" style="${innerWidthStyle}">&nbsp;</td>`;
  }

  if (!outer) return innerTd;

  return `<td width="${widthAttr}" valign="top" style="width:${widthAttr}px;padding:${marginCss};background:transparent;border:0;font-size:0;line-height:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;"><tr>${innerTd}</tr></table></td>`;
}

/** Width available inside chrome after horizontal padding (and optional margin). */
function chromeContentWidth(
  width: number,
  pad: TilePaddingBox,
  margin?: TilePaddingBox
): number {
  const m = margin ?? { top: 0, right: 0, bottom: 0, left: 0 };
  return Math.max(40, width - pad.left - pad.right - m.left - m.right);
}

function tileToTableHtml(
  node: EmailTileNode,
  width: number,
  opts?: { stackOnMobile?: boolean }
): string {
  if (node.kind === "content") {
    return `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;"><tr>${contentToHtml(node, width)}</tr></table>`;
  }

  const weights = normalizeWeights(node.children).map((c) => c.weight);
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  const stackOnMobile = Boolean(node.stackOnMobile ?? opts?.stackOnMobile);
  // Desktop columns; mobile stacking uses ab-cols-stack (never touch nested stack tables).
  const rowStackClass =
    stackOnMobile && node.direction === "row" ? " ab-cols-stack" : "";

  if (node.direction === "row") {
    // Block chrome: size children to the padded content box (Design box-model).
    const isBlock = isEmailTileBlockRow(node);
    const pad = isBlock
      ? resolveTilePadding(node)
      : { top: 0, right: 0, bottom: 0, left: 0 };
    const margin = isBlock ? resolveTileMargin(node) : undefined;
    const outer = isBlock && hasTileMargin(node);
    const rowWidth = isBlock
      ? chromeContentWidth(width, pad, outer ? margin : undefined)
      : width;

    const gapPx = resolveTileGap(node);
    const gapTotal = gapPx * Math.max(0, node.children.length - 1);
    const contentWidth = Math.max(40, rowWidth - gapTotal);
    const cells = node.children
      .map((child, i) => {
        const childW = (weights[i] / total) * contentWidth;
        const inner = tileToTableHtml(child, childW, opts);
        // Layout columns / stacks always top-align so Design + Code match.
        // Do NOT set font-size:0 here — it inherits into text tiles and collapses copy.
        const cell = `<td class="ab-col" width="${Math.round(childW)}" valign="top" style="width:${Math.round(childW)}px;vertical-align:top;">${inner}</td>`;
        if (gapPx > 0 && i < node.children.length - 1) {
          return `${cell}<td class="ab-col-gap" width="${gapPx}" style="width:${gapPx}px;font-size:0;line-height:0;padding:0;">&nbsp;</td>`;
        }
        return cell;
      })
      .join("");
    const rowTable = `<table role="presentation" class="ab-row${rowStackClass}" width="${Math.round(rowWidth)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(rowWidth)}px;border-collapse:collapse;border-spacing:0;"><tr>${cells}</tr></table>`;

    // Block chrome: background + padding + email-safe margin (wrapper padding).
    if (isBlock) {
      const bg = chromeBackgroundCss(node.backgroundColor, "#ffffff");
      const padCss = tilePaddingCss(node);
      const radiusCss = tileBorderRadiusCss(node);
      const marginCss = tileMarginCss(node);
      const minH =
        typeof node.height === "number" && node.height > 0
          ? `min-height:${Math.round(node.height)}px;`
          : "";
      // valign=top: tall padded cells must not vertically center nested rows.
      const padded = `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;border-spacing:0;"><tr><td valign="top" style="background:${bg};padding:${padCss};${radiusCss}${minH}vertical-align:top;">${rowTable}</td></tr></table>`;
      if (!outer) return padded;
      return `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;border-spacing:0;"><tr><td valign="top" style="padding:${marginCss};vertical-align:top;">${padded}</td></tr></table>`;
    }

    return rowTable;
  }

  // Slot stacks (cards): wrap with background, radius, padding, margin.
  if (node.slotStack || isEmailTileSlotStack(node)) {
    const pad = resolveTilePadding(node);
    const margin = resolveTileMargin(node);
    const outer = hasTileMargin(node);
    const innerWidth = chromeContentWidth(
      width,
      pad,
      outer ? margin : undefined
    );
    const bg = chromeBackgroundCss(node.backgroundColor, "#ffffff");
    const padCss = tilePaddingCss(node);
    const radius = resolveTileBorderRadius(node);
    const radiusCss = radius > 0 ? `border-radius:${radius}px;` : "";
    // Match Design: clip children to the rounded card (border-radius alone
    // does not clip nested images in table cells).
    const clipCss = radius > 0 ? "overflow:hidden;" : "";
    const marginCss = tileMarginCss(node);
    const minH =
      typeof node.height === "number" && node.height > 0
        ? `min-height:${Math.round(node.height)}px;`
        : "";
    const gapPx = resolveTileGap(node);
    // Inherit card radius onto leaf images that have no own radius so
    // Design (stack clip) and Code (img radius) stay visually close.
    const rowsHtml = node.children
      .map((child, i) => {
        let leaf = child;
        if (child.kind === "content") {
          // Match Design inSlotStack: stack owns card bg; leaf padding/bg flush.
          // Keep image corner radius; inherit stack radius only when image has none.
          const keepImgRadius =
            child.type === "image" &&
            typeof child.borderRadius === "number" &&
            child.borderRadius > 0
              ? child.borderRadius
              : 0;
          leaf = zeroContentPadding({
            ...child,
            backgroundColor: "transparent",
            borderRadius: keepImgRadius,
          });
          if (radius > 0 && leaf.type === "image" && keepImgRadius <= 0) {
            leaf = { ...leaf, borderRadius: radius };
          }
        }
        const inner = tileToTableHtml(leaf, innerWidth, opts);
        const row = `<tr><td valign="top" style="vertical-align:top;">${inner}</td></tr>`;
        if (gapPx > 0 && i < node.children.length - 1) {
          return `${row}<tr><td height="${gapPx}" style="height:${gapPx}px;font-size:0;line-height:0;padding:0;">&nbsp;</td></tr>`;
        }
        return row;
      })
      .join("");
    const innerTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border-spacing:0;">${rowsHtml}</table>`;
    // valign=top is required: HTML td defaults to middle, which floats short
    // Lorem copy in the center of tall stack cards (Design keeps content at top).
    const padded = `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;border-spacing:0;"><tr><td valign="top" style="background:${bg};padding:${padCss};${radiusCss}${clipCss}${minH}vertical-align:top;">${innerTable}</td></tr></table>`;
    if (!outer) return padded;
    return `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;border-spacing:0;"><tr><td valign="top" style="padding:${marginCss};vertical-align:top;">${padded}</td></tr></table>`;
  }

  const gapPx = resolveTileGap(node);
  const colPad =
    isEmailTileLayoutColumn(node) || node.layoutColumn
      ? resolveTilePadding(node)
      : { top: 0, right: 0, bottom: 0, left: 0 };
  const colMargin =
    isEmailTileLayoutColumn(node) || node.layoutColumn
      ? resolveTileMargin(node)
      : undefined;
  const colOuter =
    (isEmailTileLayoutColumn(node) || node.layoutColumn) &&
    hasTileMargin(node);
  const childWidth =
    isEmailTileLayoutColumn(node) || node.layoutColumn
      ? chromeContentWidth(width, colPad, colOuter ? colMargin : undefined)
      : width;

  const rows = node.children
    .map((child, i) => {
      const inner = tileToTableHtml(child, childWidth, opts);
      const row = `<tr><td valign="top" style="vertical-align:top;">${inner}</td></tr>`;
      if (gapPx > 0 && i < node.children.length - 1) {
        return `${row}<tr><td height="${gapPx}" style="height:${gapPx}px;font-size:0;line-height:0;padding:0;">&nbsp;</td></tr>`;
      }
      return row;
    })
    .join("");

  // Layout columns: background + padding + radius + email-safe margin.
  if (isEmailTileLayoutColumn(node) || node.layoutColumn) {
    const bg = chromeBackgroundCss(node.backgroundColor, "transparent");
    const padCss = tilePaddingCss(node);
    const radiusCss = tileBorderRadiusCss(node);
    const marginCss = tileMarginCss(node);
    const innerTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border-spacing:0;">${rows}</table>`;
    const minH =
      typeof node.height === "number" && node.height > 0
        ? `min-height:${Math.round(node.height)}px;`
        : "";
    const padded = `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;border-spacing:0;"><tr><td valign="top" style="background:${bg};padding:${padCss};${radiusCss}${minH}vertical-align:top;">${innerTable}</td></tr></table>`;
    if (!colOuter) return padded;
    return `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;border-spacing:0;"><tr><td valign="top" style="padding:${marginCss};vertical-align:top;">${padded}</td></tr></table>`;
  }

  return `<table role="presentation" width="${Math.round(width)}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(width)}px;border-collapse:collapse;">${rows}</table>`;
}

function treeWantsMobileStack(node: EmailTileNode): boolean {
  if (node.kind === "split") {
    if (node.stackOnMobile && node.direction === "row") return true;
    return node.children.some(treeWantsMobileStack);
  }
  return false;
}

/** Default white blocks let the page color show through. Custom fills stay. */
function revealPageBackground(node: EmailTileNode): EmailTileNode {
  const openBlock = (block: EmailTileNode): EmailTileNode => {
    if (
      block.kind !== "split" ||
      block.direction !== "row" ||
      block.stackRow
    ) {
      return block;
    }
    if (!isDefaultWhite(block.backgroundColor)) return block;
    return { ...block, backgroundColor: "transparent" };
  };

  if (
    node.kind === "split" &&
    node.direction === "column" &&
    !node.slotStack &&
    !node.layoutColumn
  ) {
    return { ...node, children: node.children.map(openBlock) };
  }
  return openBlock(node);
}

/** Compile tile tree to Outlook-friendly nested tables. */
export function emailTilesToHtml(
  doc: BuilderDocument,
  page?: BuilderPage
): string {
  const target =
    page ??
    doc.pages?.find((p) => p.id === doc.activePageId) ??
    doc.pages?.[0];
  const tree = revealPageBackground(
    normalizeEmailTileTree(
      target?.emailTileTree ?? createDefaultEmailTileTree()
    )
  );
  const width = clampEmailTemplateWidth(
    doc.theme.contentWidth || EMAIL_TEMPLATE_WIDTH_DEFAULT
  );
  const bg = pageBackgroundCss(doc.theme.backgroundColor);
  const contentBg = bg;
  const title = escapeHtml(doc.name || "Email");
  const body = tileToTableHtml(tree, width);
  // Keep head CSS as literal strings only — never ${nullable} in the template
  // (JS stringifies null/undefined into visible "null" / "undefined" text).
  const mobileStackStyle = treeWantsMobileStack(tree)
    ? `<style type="text/css">
    @media only screen and (max-width: 480px) {
      table.ab-cols-stack { width: 100% !important; }
      table.ab-cols-stack > tbody > tr > td.ab-col,
      table.ab-cols-stack > tr > td.ab-col {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      table.ab-cols-stack > tbody > tr > td.ab-col-gap,
      table.ab-cols-stack > tr > td.ab-col-gap {
        display: none !important;
      }
    }
  </style>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
  <title>${title}</title>
  <style type="text/css">
    :root { color-scheme: light; supported-color-schemes: light; }
  </style>
  ${mobileStackStyle}
</head>
<body style="margin:0;padding:0;background:${escapeHtml(bg)};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${escapeHtml(bg)};">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" width="${width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${width}px;background:${contentBg};">
          <tr>
            <td style="padding:0;background:${contentBg};">${htmlFragment(body)}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return stripAccidentalNullText(formatHtmlForEditor(html));
}

/** Remove stray "null"/"undefined" text nodes from bad template interpolations. */
function stripAccidentalNullText(html: string): string {
  return html
    .replace(/nullnull/gi, "")
    .replace(/undefined\s+undefined/gi, "")
    .replace(/(^|\n)[ \t]*null[ \t]*(?=\n|$)/gi, "$1")
    .replace(/(^|\n)[ \t]*undefined[ \t]*(?=\n|$)/gi, "$1")
    .replace(/>\s*null\s*</gi, "><")
    .replace(/>\s*undefined\s*</gi, "><");
}

/**
 * Set a content tile's weight (% of parent). Transfers delta to the adjacent sibling.
 */
export function setEmailTileWeight(
  root: EmailTileNode,
  tileId: string,
  nextWeightPct: number,
  options?: { minPct?: number }
): EmailTileNode {
  // Width % applies to the row child — climb out of slot stacks.
  let id = tileId;
  let parent = findEmailTileParent(root, id);
  while (parent && (parent.slotStack || isEmailTileSlotStack(parent))) {
    id = parent.id;
    parent = findEmailTileParent(root, id);
  }
  // Width % only applies to horizontal (column) splits.
  if (!parent || parent.direction !== "row" || parent.children.length < 2) {
    return root;
  }
  const idx = parent.children.findIndex((c) => c.id === id);
  if (idx < 0) return root;

  const minW = options?.minPct ?? siblingMinPct(parent.children.length);
  const leftIndex = idx < parent.children.length - 1 ? idx : idx - 1;
  const a = parent.children[leftIndex];
  const b = parent.children[leftIndex + 1];
  if (!a || !b) return root;

  const targetIsLeft = idx === leftIndex;
  const clamped = Math.max(
    minW,
    Math.min(a.weight + b.weight - minW, nextWeightPct)
  );
  const delta = targetIsLeft
    ? clamped - a.weight
    : a.weight - (a.weight + b.weight - clamped);

  return resizeEmailTilePair(root, parent.id, leftIndex, delta, {
    minPct: minW,
    snap: false,
  });
}

export function updateEmailTileSplit(
  root: EmailTileNode,
  splitId: string,
  patch: Partial<
    Pick<
      EmailTileSplit,
      | "stackOnMobile"
      | "backgroundColor"
      | "padding"
      | "paddingTop"
      | "paddingRight"
      | "paddingBottom"
      | "paddingLeft"
      | "margin"
      | "marginTop"
      | "marginRight"
      | "marginBottom"
      | "marginLeft"
      | "borderRadius"
      | "height"
      | "slotStack"
      | "gap"
    >
  >
): EmailTileNode {
  return normalizeEmailTileTree(
    mapTile(root, splitId, (node) => {
      if (node.kind !== "split") return node;
      return { ...node, ...patch, kind: "split" };
    })
  );
}

export type EmailTileStarterId =
  | "blank"
  | "two-column"
  | "sixty-forty"
  | "hero-two-col"
  | "three-column";

export const EMAIL_TILE_STARTERS: {
  id: EmailTileStarterId;
  name: string;
  description: string;
}[] = [
  { id: "blank", name: "Blank", description: "One full-width block" },
  {
    id: "two-column",
    name: "50 / 50",
    description: "One block with two tiles",
  },
  {
    id: "sixty-forty",
    name: "60 / 40",
    description: "One block — wide + narrow tiles",
  },
  {
    id: "hero-two-col",
    name: "Hero + columns",
    description: "Block stack: hero, then two tiles",
  },
  {
    id: "three-column",
    name: "Three columns",
    description: "One block with three tiles",
  },
];

export function createEmailTileStarter(id: EmailTileStarterId): EmailTileNode {
  const text = (
    weight: number,
    copy: string,
    empty = false
  ): Extract<EmailTileContent, { type: "text" }> => {
    const base = createDefaultEmailTileContent("text", weight, {
      emptyText: empty,
    });
    if (base.type !== "text") {
      return {
        id: createEmailTileId("text"),
        kind: "content",
        type: "text",
        weight,
        text: empty ? "" : copy,
        align: "left",
        fontSize: 16,
        color: "#18181b",
        padding: 16,
      };
    }
    return { ...base, text: empty ? "" : copy };
  };

  switch (id) {
    case "two-column":
      return normalizeEmailTileTree({
        id: createEmailTileId("split"),
        kind: "split",
        direction: "row",
        weight: 100,
        stackOnMobile: true,
        children: [
          text(50, "Left column"),
          text(50, "", true),
        ],
      });
    case "sixty-forty":
      return normalizeEmailTileTree({
        id: createEmailTileId("split"),
        kind: "split",
        direction: "row",
        weight: 100,
        stackOnMobile: true,
        children: [
          { ...text(60, "Main story"), fontSize: 18, bold: true },
          text(40, "", true),
        ],
      });
    case "hero-two-col":
      return normalizeEmailTileTree({
        id: createEmailTileId("split"),
        kind: "split",
        direction: "column",
        weight: 100,
        children: [
          {
            ...text(40, "Hero headline"),
            fontSize: 28,
            bold: true,
            align: "center",
          },
          {
            id: createEmailTileId("split"),
            kind: "split",
            direction: "row",
            weight: 60,
            stackOnMobile: true,
            children: [text(50, "Column A"), text(50, "Column B")],
          },
        ],
      });
    case "three-column":
      return normalizeEmailTileTree({
        id: createEmailTileId("split"),
        kind: "split",
        direction: "row",
        weight: 100,
        stackOnMobile: true,
        children: [
          text(33.333, "One"),
          text(33.333, "Two"),
          text(33.334, "Three"),
        ],
      });
    case "blank":
    default:
      return createDefaultEmailTileTree();
  }
}

export const EMAIL_TILE_CONTENT_TYPES: {
  type: EmailTileContentType;
  name: string;
}[] = [
  { type: "text", name: "Text" },
  { type: "image", name: "Image" },
  { type: "button", name: "Button" },
  { type: "icon", name: "Icon" },
  { type: "divider", name: "Divider" },
  { type: "spacer", name: "Spacer" },
];
