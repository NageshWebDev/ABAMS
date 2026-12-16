import type {
  BuilderDocument,
  BuilderPage,
  EmailBlock,
  EmailBlockType,
  EmailCellContent,
  EmailFeatureCell,
  EmailStructureBlock,
  EmailStructureColumn,
} from "../types";
import { formatHtmlForEditor } from "./formatHtml";

/** Practical email template width bounds (px). */
export const EMAIL_TEMPLATE_WIDTH_MIN = 320;
export const EMAIL_TEMPLATE_WIDTH_MAX = 800;
export const EMAIL_TEMPLATE_WIDTH_DEFAULT = 600;

export function clampEmailTemplateWidth(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  const rounded = Number.isFinite(n)
    ? Math.round(n)
    : EMAIL_TEMPLATE_WIDTH_DEFAULT;
  return Math.max(
    EMAIL_TEMPLATE_WIDTH_MIN,
    Math.min(EMAIL_TEMPLATE_WIDTH_MAX, rounded)
  );
}

/** Shrink hero/image/product widths that exceed the template. */
export function clampEmailBlockWidthsToTemplate(
  blocks: EmailBlock[],
  templateWidth: number
): EmailBlock[] {
  const maxW = clampEmailTemplateWidth(templateWidth);
  return blocks.map((block) => {
    if (
      (block.type === "image" ||
        block.type === "hero" ||
        block.type === "productRow") &&
      typeof block.width === "number" &&
      block.width > maxW
    ) {
      return { ...block, width: maxW };
    }
    return block;
  });
}

export function createEmailBlockId(type: EmailBlockType = "text") {
  return `eb-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** True when this email page should use the block Design editor. */
export function pageUsesEmailBlocks(page: BuilderPage | undefined | null) {
  return Array.isArray(page?.emailBlocks);
}

export function documentUsesEmailBlocks(doc: BuilderDocument) {
  if (doc.assetType !== "email") return false;
  const page =
    doc.pages?.find((p) => p.id === doc.activePageId) ?? doc.pages?.[0];
  return pageUsesEmailBlocks(page);
}

export function getActiveEmailBlocks(doc: BuilderDocument): EmailBlock[] {
  const page =
    doc.pages?.find((p) => p.id === doc.activePageId) ?? doc.pages?.[0];
  return page?.emailBlocks
    ? normalizeEmailBlocks(page.emailBlocks)
    : [];
}

/** Migrate legacy block types and fill missing layout fields. */
export function normalizeEmailBlocks(
  blocks: EmailBlock[] | unknown[]
): EmailBlock[] {
  return (blocks as Array<Record<string, unknown>>).map((raw) => {
    const type = raw.type as string;
    let block: Record<string, unknown> = { ...raw };
    if (type === "featureGrid2") {
      const cells = Array.isArray(raw.cells) ? raw.cells.slice(0, 4) : [];
      block = { ...raw, type: "featureRow4", cells };
    } else if (type === "featureGrid3") {
      const cells = Array.isArray(raw.cells) ? raw.cells.slice(0, 3) : [];
      block = { ...raw, type: "featureRow3", cells };
    }
    return withLayoutDefaults(block as EmailBlock);
  });
}

function clampPx(value: unknown, fallback: number, max = 120): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(max, Math.round(n)));
}

export function defaultLayoutForType(type: EmailBlockType): {
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  borderRadius: number;
  gap: number;
} {
  const zeroOuter = {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
  };
  switch (type) {
    case "image":
    case "productRow":
      return {
        paddingTop: 0,
        paddingRight: 0,
        paddingBottom: 0,
        paddingLeft: 0,
        ...zeroOuter,
        borderRadius: 0,
        gap: 0,
      };
    case "spacer":
      return {
        paddingTop: 0,
        paddingRight: 0,
        paddingBottom: 0,
        paddingLeft: 0,
        ...zeroOuter,
        borderRadius: 0,
        gap: 0,
      };
    case "divider":
      return {
        paddingTop: 16,
        paddingRight: 24,
        paddingBottom: 16,
        paddingLeft: 24,
        ...zeroOuter,
        borderRadius: 0,
        gap: 0,
      };
    case "footer":
      return {
        paddingTop: 20,
        paddingRight: 24,
        paddingBottom: 20,
        paddingLeft: 24,
        ...zeroOuter,
        borderRadius: 0,
        gap: 0,
      };
    case "accent":
      return {
        paddingTop: 18,
        paddingRight: 24,
        paddingBottom: 18,
        paddingLeft: 24,
        ...zeroOuter,
        borderRadius: 0,
        gap: 0,
      };
    case "columns":
      return {
        paddingTop: 12,
        paddingRight: 12,
        paddingBottom: 12,
        paddingLeft: 12,
        ...zeroOuter,
        borderRadius: 0,
        gap: 12,
      };
    case "button":
      return {
        paddingTop: 24,
        paddingRight: 24,
        paddingBottom: 24,
        paddingLeft: 24,
        ...zeroOuter,
        borderRadius: 6,
        gap: 0,
      };
    case "featureRow2":
    case "featureRow3":
    case "featureRow4":
      return {
        paddingTop: 8,
        paddingRight: 8,
        paddingBottom: 8,
        paddingLeft: 8,
        ...zeroOuter,
        borderRadius: 0,
        gap: 8,
      };
    case "structure":
      return {
        paddingTop: 8,
        paddingRight: 8,
        paddingBottom: 8,
        paddingLeft: 8,
        ...zeroOuter,
        borderRadius: 0,
        gap: 8,
      };
    default:
      return {
        paddingTop: 24,
        paddingRight: 24,
        paddingBottom: 24,
        paddingLeft: 24,
        ...zeroOuter,
        borderRadius: 0,
        gap: 0,
      };
  }
}

function withLayoutDefaults(block: EmailBlock): EmailBlock {
  const d = defaultLayoutForType(block.type);
  const withLayout = {
    ...block,
    paddingTop: clampPx(block.paddingTop, d.paddingTop),
    paddingRight: clampPx(block.paddingRight, d.paddingRight),
    paddingBottom: clampPx(block.paddingBottom, d.paddingBottom),
    paddingLeft: clampPx(block.paddingLeft, d.paddingLeft),
    marginTop: clampPx(block.marginTop, d.marginTop),
    marginRight: clampPx(block.marginRight, d.marginRight),
    marginBottom: clampPx(block.marginBottom, d.marginBottom),
    marginLeft: clampPx(block.marginLeft, d.marginLeft),
    borderRadius: clampPx(block.borderRadius, d.borderRadius, 64),
    gap: clampPx(block.gap, d.gap),
  } as EmailBlock;

  if (withLayout.type === "image") {
    return {
      ...withLayout,
      width: clampPx(
        withLayout.width,
        EMAIL_TEMPLATE_WIDTH_DEFAULT,
        EMAIL_TEMPLATE_WIDTH_MAX
      ),
      height: clampPx(withLayout.height, 0, 1200),
    };
  }
  if (withLayout.type === "hero") {
    return {
      ...withLayout,
      width: clampPx(
        withLayout.width,
        EMAIL_TEMPLATE_WIDTH_DEFAULT,
        EMAIL_TEMPLATE_WIDTH_MAX
      ),
      height: clampPx(withLayout.height, 0, 1200),
    };
  }
  if (withLayout.type === "productRow") {
    return {
      ...withLayout,
      width: clampPx(withLayout.width, 300, EMAIL_TEMPLATE_WIDTH_MAX),
      height: clampPx(withLayout.height, 0, 1200),
    };
  }
  if (withLayout.type === "structure") {
    return normalizeStructureBlock(withLayout);
  }
  return withLayout;
}

function resolvedImageWidth(
  requested: number | undefined,
  fallback: number,
  contentWidth: number
) {
  const w = clampPx(requested, fallback, EMAIL_TEMPLATE_WIDTH_MAX);
  return Math.max(40, Math.min(contentWidth, w));
}

function imageHtmlAttrs(
  width: number,
  height: number | undefined,
  extraStyle = ""
) {
  const h = height && height > 0 ? height : null;
  const heightAttr = h ? ` height="${h}"` : "";
  const heightCss = h ? `height:${h}px;` : "height:auto;";
  return {
    attr: `width="${width}"${heightAttr}`,
    style: `display:block;border:0;width:100%;max-width:${width}px;${heightCss}${extraStyle}`,
  };
}

function layoutOf(block: EmailBlock) {
  return withLayoutDefaults(block);
}

export type StructurePresetId =
  | "1"
  | "2"
  | "3"
  | "4"
  | "2-1"
  | "1-2"
  | "2x1"
  | "3x1"
  | "4x1";

export type StructureLayoutDirection = "row" | "stack";

export const STRUCTURE_PRESETS: Array<{
  id: StructurePresetId;
  name: string;
  description: string;
  widths: number[];
  direction: StructureLayoutDirection;
}> = [
  {
    id: "1",
    name: "1×1",
    description: "One full-width section",
    widths: [100],
    direction: "row",
  },
  {
    id: "2",
    name: "1×2",
    description: "Two columns side by side",
    widths: [50, 50],
    direction: "row",
  },
  {
    id: "3",
    name: "1×3",
    description: "Three columns side by side",
    widths: [33.34, 33.33, 33.33],
    direction: "row",
  },
  {
    id: "4",
    name: "1×4",
    description: "Four columns side by side",
    widths: [25, 25, 25, 25],
    direction: "row",
  },
  {
    id: "2-1",
    name: "2/3 + 1/3",
    description: "Wide left, narrow right",
    widths: [67, 33],
    direction: "row",
  },
  {
    id: "1-2",
    name: "1/3 + 2/3",
    description: "Narrow left, wide right",
    widths: [33, 67],
    direction: "row",
  },
  {
    id: "2x1",
    name: "2×1",
    description: "Two stacked sections",
    widths: [100, 100],
    direction: "stack",
  },
  {
    id: "3x1",
    name: "3×1",
    description: "Three stacked sections",
    widths: [100, 100, 100],
    direction: "stack",
  },
  {
    id: "4x1",
    name: "4×1",
    description: "Four stacked sections",
    widths: [100, 100, 100, 100],
    direction: "stack",
  },
];

/** Nested layouts must split into 2+ sections (1×1 would only wrap content uselessly). */
export const NESTED_STRUCTURE_PRESETS = STRUCTURE_PRESETS.filter(
  (preset) => preset.widths.length > 1
);

export function resolvePresetDirection(
  presetId: StructurePresetId
): StructureLayoutDirection {
  return (
    STRUCTURE_PRESETS.find((item) => item.id === presetId)?.direction ?? "row"
  );
}

function presetSectionWidths(
  preset: (typeof STRUCTURE_PRESETS)[number]
): number[] {
  if (preset.direction === "stack") {
    return preset.widths.map(() => 100);
  }
  return normalizeColumnWidths(preset.widths);
}

function createCellContentId(type: EmailCellContent["type"] = "text") {
  return `ec-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createColumnId() {
  return `ecol-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultCellText(text = "Text"): EmailCellContent {
  return {
    id: createCellContentId("text"),
    type: "text",
    text,
    align: "left",
    fontSize: 14,
    color: "#334155",
  };
}

/** True when a structure row has no layout columns yet (fresh shell). */
export function isStructureEmpty(block: EmailStructureBlock): boolean {
  return !Array.isArray(block.columns) || block.columns.length === 0;
}

/** True when every column is empty of cell content. */
export function isStructureContentEmpty(block: EmailStructureBlock): boolean {
  if (isStructureEmpty(block)) return true;
  return block.columns.every((col) => col.contents.length === 0);
}

/** True when content id exists at top level or one nested structure level. */
export function structureContainsContentId(
  block: EmailStructureBlock,
  contentId: string
): boolean {
  for (const col of block.columns) {
    for (const item of col.contents) {
      if (item.id === contentId) return true;
      if (item.type === "structure") {
        for (const nestedCol of item.columns) {
          if (nestedCol.contents.some((entry) => entry.id === contentId)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

/**
 * Unwrap nested layouts that only have one nested section.
 * Those are leftover 1×1 wraps — content should live directly on the parent section.
 */
export function flattenRedundantNestedStructures(
  columns: EmailStructureColumn[]
): { columns: EmailStructureColumn[]; changed: boolean } {
  let changed = false;
  const next = columns.map((col) => {
    let colChanged = false;
    const contents: EmailCellContent[] = [];
    for (const item of col.contents) {
      if (item.type === "structure" && item.columns.length === 1) {
        colChanged = true;
        changed = true;
        contents.push(...item.columns[0].contents);
      } else {
        contents.push(item);
      }
    }
    return colChanged ? { ...col, contents } : col;
  });
  return { columns: changed ? next : columns, changed };
}

/** Keep at most one non-structure content cell in a list. */
function takeAtMostOneContentCell(
  contents: EmailCellContent[]
): EmailCellContent[] {
  const cell = contents.find((item) => item.type !== "structure");
  return cell ? [cell] : [];
}

/**
 * Product rule: each section (top-level or nested) holds at most one content cell.
 * A section may instead hold a single nested structure (whose columns each
 * also have at most one cell).
 */
export function enforceOneContentCellPerSection(
  columns: EmailStructureColumn[]
): { columns: EmailStructureColumn[]; changed: boolean } {
  let changed = false;

  const next = columns.map((col) => {
    const structures = col.contents.filter((item) => item.type === "structure");
    const cells = col.contents.filter((item) => item.type !== "structure");

    if (structures.length > 0) {
      const host = structures[0];
      if (host.type !== "structure") return col;

      const nestedColumns = host.columns.map((nc) => {
        const one = takeAtMostOneContentCell(nc.contents);
        if (
          one.length !== nc.contents.length ||
          (one[0] && one[0].id !== nc.contents[0]?.id)
        ) {
          changed = true;
        }
        return { ...nc, contents: one };
      });

      if (structures.length > 1 || cells.length > 0) changed = true;

      const newHost: Extract<EmailCellContent, { type: "structure" }> = {
        ...host,
        columns: nestedColumns,
      };
      const sameSole =
        col.contents.length === 1 &&
        col.contents[0]?.id === newHost.id &&
        col.contents[0]?.type === "structure" &&
        col.contents[0].columns.length === nestedColumns.length &&
        col.contents[0].columns.every(
          (nc, i) =>
            nc.id === nestedColumns[i]?.id &&
            nc.contents.length === nestedColumns[i].contents.length &&
            nc.contents[0]?.id === nestedColumns[i].contents[0]?.id
        );
      if (sameSole) return col;
      changed = true;
      return { ...col, contents: [newHost] };
    }

    if (cells.length > 1) {
      changed = true;
      return { ...col, contents: [cells[0]] };
    }
    if (cells.length === 1) {
      if (col.contents.length === 1 && col.contents[0]?.id === cells[0].id) {
        return col;
      }
      changed = true;
      return { ...col, contents: [cells[0]] };
    }
    if (col.contents.length > 0) {
      changed = true;
      return { ...col, contents: [] };
    }
    return col;
  });

  return { columns: changed ? next : columns, changed };
}

/** Flatten 1-col nests, then enforce one content cell per section. */
export function normalizeStructureColumns(
  columns: EmailStructureColumn[]
): { columns: EmailStructureColumn[]; changed: boolean } {
  const flat = flattenRedundantNestedStructures(columns);
  const enforced = enforceOneContentCellPerSection(flat.columns);
  return {
    columns: enforced.columns,
    changed: flat.changed || enforced.changed,
  };
}

/**
 * Set the section's single content cell (replace, never stack multiple cells).
 * Nested insert only when nestedColumnId is set.
 */
export function insertIntoStructureSelection(
  columns: EmailStructureColumn[],
  opts: {
    columnId: string;
    contentId: string | null;
    nestedColumnId: string | null;
    item: EmailCellContent;
  }
): EmailStructureColumn[] {
  const { columnId, nestedColumnId, item } = opts;

  const mapped = columns.map((col) => {
    if (col.id !== columnId) return col;

    if (nestedColumnId) {
      const nestedHost = col.contents.find(
        (entry) =>
          entry.type === "structure" &&
          entry.columns.some((nc) => nc.id === nestedColumnId)
      );
      if (nestedHost && nestedHost.type === "structure") {
        return {
          ...col,
          contents: col.contents.map((entry) => {
            if (entry.id !== nestedHost.id || entry.type !== "structure") {
              return entry;
            }
            return {
              ...entry,
              columns: entry.columns.map((nc) => {
                if (nc.id !== nestedColumnId) return nc;
                return { ...nc, contents: [item] };
              }),
            };
          }),
        };
      }
    }

    // Parent section: exactly one content cell (replaces prior cell or nest).
    return { ...col, contents: [item] };
  });

  return normalizeStructureColumns(mapped).columns;
}

export type StructureMoveDirection = "up" | "down" | "left" | "right";

/**
 * Move a top-level cell within a structure row.
 * Returns null if the move is a no-op; otherwise new columns + destination column id.
 */
export function moveStructureCellContent(
  columns: EmailStructureColumn[],
  contentId: string,
  direction: StructureMoveDirection
): { columns: EmailStructureColumn[]; columnId: string } | null {
  let columnIndex = -1;
  let contentIndex = -1;
  for (let ci = 0; ci < columns.length; ci += 1) {
    const idx = columns[ci].contents.findIndex((item) => item.id === contentId);
    if (idx >= 0) {
      columnIndex = ci;
      contentIndex = idx;
      break;
    }
  }
  if (columnIndex < 0 || contentIndex < 0) return null;

  const next = columns.map((col) => ({
    ...col,
    contents: [...col.contents],
  }));

  if (direction === "up" || direction === "down") {
    const col = next[columnIndex];
    const target =
      direction === "up" ? contentIndex - 1 : contentIndex + 1;
    if (target < 0 || target >= col.contents.length) return null;
    const swap = col.contents[contentIndex];
    col.contents[contentIndex] = col.contents[target];
    col.contents[target] = swap;
    return { columns: next, columnId: col.id };
  }

  const destCol =
    direction === "left" ? columnIndex - 1 : columnIndex + 1;
  if (destCol < 0 || destCol >= next.length) return null;
  const [item] = next[columnIndex].contents.splice(contentIndex, 1);
  if (!item) return null;
  next[destCol].contents.push(item);
  return { columns: next, columnId: next[destCol].id };
}

/**
 * Move a top-level section (column) within a block.
 * ←/↑ = earlier index, →/↓ = later index.
 */
export function moveStructureSection(
  columns: EmailStructureColumn[],
  sectionId: string,
  direction: StructureMoveDirection
): EmailStructureColumn[] | null {
  const from = columns.findIndex((col) => col.id === sectionId);
  if (from < 0) return null;
  const to =
    direction === "left" || direction === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= columns.length) return null;
  const next = columns.map((col) => ({
    ...col,
    contents: [...col.contents],
  }));
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Change a block's section layout (e.g. 1×2 → 1×3 or 2×1).
 * Existing section contents are kept by index; extras merge into the last section.
 */
export function applyBlockLayout(
  columns: EmailStructureColumn[],
  presetId: StructurePresetId
): { columns: EmailStructureColumn[]; direction: StructureLayoutDirection } {
  const preset =
    STRUCTURE_PRESETS.find((item) => item.id === presetId) ??
    STRUCTURE_PRESETS[1];
  const widths = presetSectionWidths(preset);
  const next = widths.map((widthPct, index) => {
    const previous = columns[index];
    if (previous) {
      return {
        ...previous,
        widthPct,
      };
    }
    return createStructureColumn(widthPct);
  });

  if (columns.length > next.length) {
    const overflow = columns
      .slice(next.length)
      .flatMap((col) => col.contents);
    if (overflow.length > 0) {
      const last = next[next.length - 1];
      next[next.length - 1] = {
        ...last,
        contents: [...last.contents, ...overflow],
      };
    }
  }

  return { columns: next, direction: preset.direction };
}

/**
 * Split a top-level section into nested sections (one nest level).
 * Existing content is wrapped into the first nested section (rule 2A).
 * If the section already has a nested layout, re-layouts those nested
 * sections (preserve by index; overflow merges into the last).
 * Rejects 1×1 — that would only wrap content in a useless structure.
 */
export function applySectionLayout(
  columns: EmailStructureColumn[],
  sectionId: string,
  presetId: StructurePresetId
): EmailStructureColumn[] | null {
  const preset =
    STRUCTURE_PRESETS.find((item) => item.id === presetId) ?? null;
  if (!preset || preset.widths.length < 2) return null;

  const section = columns.find((col) => col.id === sectionId);
  if (!section) return null;

  const existingHost =
    section.contents.length === 1 && section.contents[0]?.type === "structure"
      ? section.contents[0]
      : null;

  if (existingHost && existingHost.type === "structure") {
    const nextLayout = applyBlockLayout(existingHost.columns, presetId);
    const updated: Extract<EmailCellContent, { type: "structure" }> = {
      ...existingHost,
      direction: nextLayout.direction,
      columns: nextLayout.columns,
    };
    return columns.map((col) =>
      col.id === sectionId ? { ...col, contents: [updated] } : col
    );
  }

  const nested = createNestedStructureContent(presetId);
  if (nested.columns.length < 2) return null;

  const [first, ...rest] = nested.columns;
  const wrapped: Extract<EmailCellContent, { type: "structure" }> = {
    ...nested,
    columns: [
      { ...first, contents: [...section.contents] },
      ...rest.map((col) => ({ ...col, contents: [] as EmailCellContent[] })),
    ],
  };

  return columns.map((col) =>
    col.id === sectionId ? { ...col, contents: [wrapped] } : col
  );
}

/**
 * Move a content cell inside a nested section.
 */
export function moveNestedSectionCellContent(
  columns: EmailStructureColumn[],
  parentSectionId: string,
  structureContentId: string,
  contentId: string,
  direction: StructureMoveDirection
): EmailStructureColumn[] | null {
  const parent = columns.find((col) => col.id === parentSectionId);
  const host = parent?.contents.find(
    (item) => item.id === structureContentId && item.type === "structure"
  );
  if (!parent || !host || host.type !== "structure") return null;

  const moved = moveStructureCellContent(host.columns, contentId, direction);
  if (!moved) return null;

  return columns.map((col) => {
    if (col.id !== parentSectionId) return col;
    return {
      ...col,
      contents: col.contents.map((item) =>
        item.id === structureContentId && item.type === "structure"
          ? { ...item, columns: moved.columns }
          : item
      ),
    };
  });
}

export function createCellContent(
  type: Exclude<EmailCellContent["type"], "structure">
): EmailCellContent {
  switch (type) {
    case "image":
      return {
        id: createCellContentId("image"),
        type: "image",
        src: "",
        alt: "Image",
        width: 280,
        height: 0,
      };
    case "button":
      return {
        id: createCellContentId("button"),
        type: "button",
        label: "Shop now",
        href: "https://",
        align: "left",
        buttonColor: "#0f172a",
        textColor: "#ffffff",
      };
    case "spacer":
      return {
        id: createCellContentId("spacer"),
        type: "spacer",
        height: 16,
      };
    case "text":
    default:
      return createDefaultCellText();
  }
}

/**
 * Replace a content cell's type in place (keeps id and position).
 * Supports top-level cells and cells inside one nested structure level.
 */
export function replaceStructureCellType(
  columns: EmailStructureColumn[],
  opts: {
    columnId: string;
    contentId: string;
    nestedColumnId: string | null;
    type: Exclude<EmailCellContent["type"], "structure">;
  }
): EmailStructureColumn[] | null {
  const { columnId, contentId, nestedColumnId, type } = opts;
  const replacement = { ...createCellContent(type), id: contentId };
  let found = false;

  const next = columns.map((col) => {
    if (col.id !== columnId) return col;

    if (nestedColumnId) {
      return {
        ...col,
        contents: col.contents.map((entry) => {
          if (entry.type !== "structure") return entry;
          if (!entry.columns.some((nc) => nc.id === nestedColumnId)) {
            return entry;
          }
          return {
            ...entry,
            columns: entry.columns.map((nc) => {
              if (nc.id !== nestedColumnId) return nc;
              const at = nc.contents.findIndex((item) => item.id === contentId);
              if (at < 0) return nc;
              found = true;
              return { ...nc, contents: [replacement] };
            }),
          };
        }),
      };
    }

    const at = col.contents.findIndex((item) => item.id === contentId);
    if (at < 0) return col;
    found = true;
    return { ...col, contents: [replacement] };
  });

  return found ? normalizeStructureColumns(next).columns : null;
}

/** Nested structure content for inserting inside a parent section. */
export function createNestedStructureContent(
  presetId: StructurePresetId
): Extract<EmailCellContent, { type: "structure" }> {
  const preset =
    STRUCTURE_PRESETS.find((item) => item.id === presetId) ??
    STRUCTURE_PRESETS[1];
  const widths = presetSectionWidths(preset);
  return {
    id: createCellContentId("structure"),
    type: "structure",
    backgroundColor: "#ffffff",
    direction: preset.direction,
    columns: widths.map((widthPct) => createStructureColumn(widthPct)),
  };
}

function createStructureColumn(widthPct: number): EmailStructureColumn {
  return {
    id: createColumnId(),
    widthPct,
    backgroundColor: "#ffffff",
    contents: [],
  };
}

/** Normalize widths so they sum to 100. */
export function normalizeColumnWidths(
  widths: number[]
): number[] {
  if (widths.length === 0) return [100];
  const safe = widths.map((w) =>
    Number.isFinite(w) && w > 0 ? w : 1
  );
  const sum = safe.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const even = 100 / safe.length;
    return safe.map(() => even);
  }
  return safe.map((w) => Math.round((w / sum) * 1000) / 10);
}

export function createStructureBlock(
  widths: number[] = [],
  direction: StructureLayoutDirection = "row"
): EmailStructureBlock {
  const layout = defaultLayoutForType("structure");
  if (widths.length === 0) {
    return {
      id: createEmailBlockId("structure"),
      type: "structure",
      ...layout,
      backgroundColor: "#ffffff",
      direction: "row",
      columns: [],
    };
  }
  const normalized =
    direction === "stack"
      ? widths.map(() => 100)
      : normalizeColumnWidths(widths);
  return {
    id: createEmailBlockId("structure"),
    type: "structure",
    ...layout,
    backgroundColor: "#ffffff",
    direction,
    columns: normalized.map((widthPct) => createStructureColumn(widthPct)),
  };
}

export function createStructureFromPreset(
  presetId: StructurePresetId
): EmailStructureBlock {
  const preset =
    STRUCTURE_PRESETS.find((item) => item.id === presetId) ??
    STRUCTURE_PRESETS[1];
  return createStructureBlock(preset.widths, preset.direction);
}

function normalizeStructureBlock(
  block: EmailStructureBlock
): EmailStructureBlock {
  const columns = Array.isArray(block.columns) ? block.columns : [];
  const direction = block.direction === "stack" ? "stack" : "row";
  if (columns.length === 0) {
    return {
      ...block,
      type: "structure",
      backgroundColor: block.backgroundColor || "#ffffff",
      direction,
      columns: [],
    };
  }
  const widths =
    direction === "stack"
      ? columns.map(() => 100)
      : normalizeColumnWidths(columns.map((col) => col.widthPct || 1));
  const normalizedColumns = columns.map((col, index) => ({
    id: col.id || createColumnId(),
    widthPct: widths[index] ?? (direction === "stack" ? 100 : 100 / columns.length),
    backgroundColor: col.backgroundColor || "#ffffff",
    contents: Array.isArray(col.contents)
      ? col.contents.map(normalizeCellContent)
      : [],
  }));
  return {
    ...block,
    type: "structure",
    backgroundColor: block.backgroundColor || "#ffffff",
    direction,
    columns: normalizeStructureColumns(normalizedColumns).columns,
  };
}

function normalizeCellContent(content: EmailCellContent): EmailCellContent {
  if (content.type !== "structure") return content;
  const direction = content.direction === "stack" ? "stack" : "row";
  const columns = Array.isArray(content.columns) ? content.columns : [];
  const widths =
    direction === "stack"
      ? columns.map(() => 100)
      : normalizeColumnWidths(columns.map((col) => col.widthPct || 1));
  return {
    ...content,
    direction,
    columns: columns.map((col, index) => ({
      id: col.id || createColumnId(),
      widthPct: widths[index] ?? 100,
      backgroundColor: col.backgroundColor || "#ffffff",
      contents: Array.isArray(col.contents) ? col.contents : [],
    })),
  };
}

/**
 * Drag-resize adjacent columns. `leftIndex` is the column to the left of the divider.
 * `deltaPct` is added to left and subtracted from right (clamped).
 */
export function resizeAdjacentColumns(
  columns: EmailStructureColumn[],
  leftIndex: number,
  deltaPct: number,
  minPct = 12
): EmailStructureColumn[] {
  if (
    leftIndex < 0 ||
    leftIndex >= columns.length - 1 ||
    !Number.isFinite(deltaPct)
  ) {
    return columns;
  }
  const left = columns[leftIndex];
  const right = columns[leftIndex + 1];
  const nextLeft = Math.max(
    minPct,
    Math.min(100 - minPct * (columns.length - 1), left.widthPct + deltaPct)
  );
  const applied = nextLeft - left.widthPct;
  const nextRight = right.widthPct - applied;
  if (nextRight < minPct) return columns;
  return columns.map((col, index) => {
    if (index === leftIndex) return { ...col, widthPct: nextLeft };
    if (index === leftIndex + 1) return { ...col, widthPct: nextRight };
    return col;
  });
}

function paddingCss(block: EmailBlock) {
  const l = layoutOf(block);
  return `padding:${l.paddingTop}px ${l.paddingRight}px ${l.paddingBottom}px ${l.paddingLeft}px;`;
}

function radiusCss(block: EmailBlock) {
  const r = layoutOf(block).borderRadius;
  return r > 0 ? `border-radius:${r}px;overflow:hidden;` : "";
}

function wrapBlockRow(block: EmailBlock, innerTdHtml: string): string {
  const l = layoutOf(block);
  if (
    l.marginTop <= 0 &&
    l.marginRight <= 0 &&
    l.marginBottom <= 0 &&
    l.marginLeft <= 0
  ) {
    return `<tr>${innerTdHtml}</tr>`;
  }
  return `<tr><td style="padding:${l.marginTop}px ${l.marginRight}px ${l.marginBottom}px ${l.marginLeft}px;font-size:0;line-height:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    ${innerTdHtml}
  </tr></table>
</td></tr>`;
}

export function createEmailBlock(type: EmailBlockType): EmailBlock {
  const id = createEmailBlockId(type);
  const layout = defaultLayoutForType(type);
  switch (type) {
    case "header":
      return {
        id,
        type,
        ...layout,
        logoText: "Brand",
        logoSrc: "",
        backgroundColor: "#0f172a",
        textColor: "#ffffff",
      };
    case "hero":
      return {
        id,
        type,
        ...layout,
        headline: "Your headline goes here",
        support: "Add a short supporting line that explains the offer.",
        imageSrc: "",
        imageAlt: "Hero",
        width: 600,
        height: 0,
        backgroundColor: "#ffffff",
        textColor: "#0f172a",
      };
    case "text":
      return {
        id,
        type,
        ...layout,
        text: "Write your email copy here. Keep paragraphs short and scannable.",
        align: "left",
        fontSize: 16,
        color: "#334155",
        backgroundColor: "#ffffff",
      };
    case "image":
      return {
        id,
        type,
        ...layout,
        src: "",
        alt: "Image",
        href: "",
        width: 600,
        height: 0,
        backgroundColor: "#ffffff",
      };
    case "button":
      return {
        id,
        type,
        ...layout,
        label: "Shop now",
        href: "https://example.com",
        align: "center",
        backgroundColor: "#ffffff",
        textColor: "#ffffff",
        buttonColor: "#2563eb",
      };
    case "divider":
      return {
        id,
        type,
        ...layout,
        color: "#e2e8f0",
        backgroundColor: "#ffffff",
      };
    case "spacer":
      return {
        id,
        type,
        ...layout,
        height: 24,
        backgroundColor: "#ffffff",
      };
    case "footer":
      return {
        id,
        type,
        ...layout,
        text: "You received this email because you subscribed. Unsubscribe · Privacy",
        backgroundColor: "#f8fafc",
        textColor: "#64748b",
      };
    case "columns":
      return {
        id,
        type,
        ...layout,
        leftTitle: "Left column",
        leftBody: "Short supporting copy for this column.",
        rightTitle: "Right column",
        rightBody: "Short supporting copy for this column.",
        backgroundColor: "#ffffff",
        textColor: "#0f172a",
      };
    case "productRow":
      return {
        id,
        type,
        ...layout,
        title: "Feature or product name",
        body: "• Key benefit one\n• Key benefit two\n• Key benefit three",
        imageSrc: "",
        imageAlt: "Product",
        imageSide: "right",
        width: 300,
        height: 0,
        backgroundColor: "#ffffff",
        textColor: "#0f172a",
      };
    case "accent":
      return {
        id,
        type,
        ...layout,
        text: "Short announcement or section label",
        backgroundColor: "#e2e8f0",
        textColor: "#0f172a",
      };
    case "featureRow2":
      return {
        id,
        type,
        ...layout,
        textColor: "#ffffff",
        gapColor: "#ffffff",
        cells: createFeatureCells(2, ["#692863", "#2a5298"]),
      };
    case "featureRow3":
      return {
        id,
        type,
        ...layout,
        textColor: "#ffffff",
        gapColor: "#ffffff",
        cells: createFeatureCells(3, ["#692863", "#2a5298", "#0f766e"]),
      };
    case "featureRow4":
      return {
        id,
        type,
        ...layout,
        textColor: "#ffffff",
        gapColor: "#ffffff",
        cells: createFeatureCells(4, [
          "#692863",
          "#2a5298",
          "#2a5298",
          "#692863",
        ]),
      };
    case "structure":
      return createStructureBlock();
  }
}

function createFeatureCells(
  count: number,
  colors: string[]
): EmailFeatureCell[] {
  return Array.from({ length: count }, (_, index) => ({
    title: `Feature ${index + 1}`,
    body: "Short supporting copy for this card.",
    backgroundColor: colors[index % colors.length] || "#334155",
  }));
}

/** Starter stack for Templates gallery (not used on blank create). */
export function createStarterEmailBlocks(): EmailBlock[] {
  return [
    createEmailBlock("header"),
    createEmailBlock("hero"),
    createEmailBlock("text"),
    createEmailBlock("button"),
    createEmailBlock("footer"),
  ];
}

/** Blank email canvas: one empty structure block (choose layout to add sections). */
export function createDefaultEmailStructureBlocks(): EmailBlock[] {
  return [createStructureBlock()];
}

function escapeHtml(value: string | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function nl2br(value: string) {
  return escapeHtml(value).replace(/\r\n|\n|\r/g, "<br />");
}

function blockToTableRow(block: EmailBlock, contentWidth: number): string {
  const l = layoutOf(block);
  const pad = paddingCss(block);
  const radius = radiusCss(block);

  switch (block.type) {
    case "header": {
      const logo = block.logoSrc
        ? `<img src="${escapeHtml(block.logoSrc)}" alt="${escapeHtml(block.logoText)}" width="120" style="display:block;border:0;max-width:120px;height:auto;" />`
        : `<div style="font-family:Arial,sans-serif;font-size:20px;font-weight:700;color:${escapeHtml(block.textColor)};">${escapeHtml(block.logoText)}</div>`;
      return wrapBlockRow(
        block,
        `<td align="left" style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">${logo}</td>`
      );
    }
    case "hero": {
      const imgW = resolvedImageWidth(block.width, contentWidth, contentWidth);
      const radiusExtra =
        l.borderRadius > 0 ? `border-radius:${l.borderRadius}px;` : "";
      const sized = imageHtmlAttrs(imgW, block.height, radiusExtra);
      const img = block.imageSrc
        ? `<img src="${escapeHtml(block.imageSrc)}" alt="${escapeHtml(block.imageAlt)}" ${sized.attr} style="${sized.style}" />`
        : "";
      return wrapBlockRow(
        block,
        `<td style="background:${escapeHtml(block.backgroundColor)};padding:0;${radius}">
  ${img}
  <div style="${pad}font-family:Arial,sans-serif;color:${escapeHtml(block.textColor)};">
    <div style="font-size:28px;font-weight:700;line-height:1.25;margin:0 0 8px;">${nl2br(block.headline)}</div>
    <div style="font-size:16px;line-height:1.5;margin:0;">${nl2br(block.support)}</div>
  </div>
</td>`
      );
    }
    case "text":
      return wrapBlockRow(
        block,
        `<td align="${block.align}" style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}font-family:Arial,sans-serif;font-size:${block.fontSize}px;line-height:1.55;color:${escapeHtml(block.color)};">${nl2br(block.text)}</td>`
      );
    case "image": {
      if (!block.src) {
        return wrapBlockRow(
          block,
          `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">&nbsp;</td>`
        );
      }
      const imgW = resolvedImageWidth(block.width, contentWidth, contentWidth);
      const imgRadius =
        l.borderRadius > 0 ? `border-radius:${l.borderRadius}px;` : "";
      const sized = imageHtmlAttrs(imgW, block.height, imgRadius);
      const img = `<img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt)}" ${sized.attr} style="${sized.style}" />`;
      const inner = block.href
        ? `<a href="${escapeHtml(block.href)}" style="text-decoration:none;">${img}</a>`
        : img;
      return wrapBlockRow(
        block,
        `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">${inner}</td>`
      );
    }
    case "button": {
      const btnRadius = l.borderRadius;
      return wrapBlockRow(
        block,
        `<td align="${block.align}" style="background:${escapeHtml(block.backgroundColor)};${pad}">
  <a href="${escapeHtml(block.href)}" style="display:inline-block;background:${escapeHtml(block.buttonColor)};color:${escapeHtml(block.textColor)};font-family:Arial,sans-serif;font-size:16px;font-weight:700;text-decoration:none;padding:12px 28px;border-radius:${btnRadius}px;">${escapeHtml(block.label)}</a>
</td>`
      );
    }
    case "divider":
      return wrapBlockRow(
        block,
        `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">
  <hr style="border:0;border-top:1px solid ${escapeHtml(block.color)};margin:0;" />
</td>`
      );
    case "spacer":
      return wrapBlockRow(
        block,
        `<td style="background:${escapeHtml(block.backgroundColor)};font-size:0;line-height:0;height:${Math.max(4, block.height)}px;">&nbsp;</td>`
      );
    case "footer":
      return wrapBlockRow(
        block,
        `<td align="center" style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:${escapeHtml(block.textColor)};">${nl2br(block.text)}</td>`
      );
    case "columns": {
      const colPad = Math.max(4, Math.round(l.gap / 2));
      const col = (title: string, body: string) =>
        `<td width="50%" valign="top" style="padding:${colPad}px;font-family:Arial,sans-serif;color:${escapeHtml(block.textColor)};">
  <div style="font-size:18px;font-weight:700;margin:0 0 8px;">${escapeHtml(title)}</div>
  <div style="font-size:14px;line-height:1.5;">${nl2br(body)}</div>
</td>`;
      return wrapBlockRow(
        block,
        `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    ${col(block.leftTitle, block.leftBody)}
    ${col(block.rightTitle, block.rightBody)}
  </tr></table>
</td>`
      );
    }
    case "productRow": {
      const half = Math.floor(contentWidth / 2);
      const imgW = resolvedImageWidth(block.width, half, half);
      const textPad = Math.max(12, l.paddingTop || 20);
      const textCell = `<td width="50%" valign="top" style="padding:${textPad}px;font-family:Arial,sans-serif;color:${escapeHtml(block.textColor)};">
  <div style="font-size:18px;font-weight:700;line-height:1.3;margin:0 0 10px;">${nl2br(block.title)}</div>
  <div style="font-size:14px;line-height:1.5;">${nl2br(block.body)}</div>
</td>`;
      const imgRadius =
        l.borderRadius > 0 ? `border-radius:${l.borderRadius}px;` : "";
      const sized = imageHtmlAttrs(imgW, block.height, imgRadius);
      const imageInner = block.imageSrc
        ? `<img src="${escapeHtml(block.imageSrc)}" alt="${escapeHtml(block.imageAlt)}" ${sized.attr} style="${sized.style}" />`
        : `&nbsp;`;
      const imageCell = `<td width="50%" valign="middle" style="padding:0;font-size:0;">
  ${imageInner}
</td>`;
      const cells =
        block.imageSide === "left"
          ? `${imageCell}${textCell}`
          : `${textCell}${imageCell}`;
      return wrapBlockRow(
        block,
        `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    ${cells}
  </tr></table>
</td>`
      );
    }
    case "accent":
      return wrapBlockRow(
        block,
        `<td align="center" style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}font-family:Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.4;color:${escapeHtml(block.textColor)};">${nl2br(block.text)}</td>`
      );
    case "featureRow2":
      return featureRowToTableRow(block, 2);
    case "featureRow3":
      return featureRowToTableRow(block, 3);
    case "featureRow4":
      return featureRowToTableRow(block, 4);
    case "structure":
      return structureToTableRow(block, contentWidth);
  }
}

function cellContentToHtml(
  content: EmailCellContent,
  columnWidthPx: number
): string {
  switch (content.type) {
    case "text":
      return `<div style="font-family:Arial,sans-serif;font-size:${content.fontSize}px;line-height:1.5;color:${escapeHtml(content.color)};text-align:${content.align};margin:0 0 8px;">${nl2br(content.text)}</div>`;
    case "image": {
      if (!content.src) {
        return `<div style="font-family:Arial,sans-serif;font-size:12px;color:#94a3b8;padding:16px 0;">Add an image</div>`;
      }
      const imgW = resolvedImageWidth(
        content.width,
        Math.min(columnWidthPx, 280),
        columnWidthPx
      );
      const sized = imageHtmlAttrs(imgW, content.height);
      return `<div style="margin:0 0 8px;"><img src="${escapeHtml(content.src)}" alt="${escapeHtml(content.alt)}" ${sized.attr} style="${sized.style}" /></div>`;
    }
    case "button":
      return `<div style="text-align:${content.align};margin:0 0 8px;">
  <a href="${escapeHtml(content.href)}" style="display:inline-block;background:${escapeHtml(content.buttonColor)};color:${escapeHtml(content.textColor)};font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:4px;">${escapeHtml(content.label)}</a>
</div>`;
    case "spacer":
      return `<div style="height:${Math.max(4, content.height)}px;line-height:0;font-size:0;">&nbsp;</div>`;
    case "structure":
      return nestedStructureToHtml(content, columnWidthPx);
  }
}

function nestedStructureToHtml(
  content: Extract<EmailCellContent, { type: "structure" }>,
  contentWidth: number
): string {
  const gap = 8;
  const stacked = content.direction === "stack";

  if (stacked) {
    const rows = content.columns
      .map((col, index) => {
        const padBottom =
          index < content.columns.length - 1 ? `padding-bottom:${gap}px;` : "";
        const inner = col.contents.length
          ? col.contents
              .map((item) => cellContentToHtml(item, contentWidth))
              .join("\n")
          : "&nbsp;";
        return `<tr>
  <td width="100%" valign="top" style="${padBottom}background:${escapeHtml(col.backgroundColor)};">
  ${inner}
  </td>
</tr>`;
      })
      .join("");
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;background:${escapeHtml(content.backgroundColor)};">
${rows}
</table>`;
  }

  const cols = content.columns.length || 1;
  const gapTotal = gap * Math.max(0, cols - 1);
  const usable = Math.max(40, contentWidth - gapTotal);
  const tds = content.columns
    .map((col, index) => {
      const widthPx = Math.max(
        40,
        Math.round((usable * col.widthPct) / 100)
      );
      const padRight =
        index < content.columns.length - 1 ? `padding-right:${gap}px;` : "";
      const inner = col.contents.length
        ? col.contents
            .map((item) => cellContentToHtml(item, widthPx))
            .join("\n")
        : "";
      return `<td width="${Math.round(col.widthPct)}%" valign="top" style="${padRight}background:${escapeHtml(col.backgroundColor)};">
  ${inner}
</td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;background:${escapeHtml(content.backgroundColor)};"><tr>
  ${tds}
</tr></table>`;
}

function structureToTableRow(
  block: EmailStructureBlock,
  contentWidth: number
): string {
  const l = layoutOf(block);
  const pad = paddingCss(block);
  const radius = radiusCss(block);
  const gap = l.gap ?? 8;
  const stacked = block.direction === "stack";

  if (stacked) {
    const rows = block.columns
      .map((col, index) => {
        const padBottom =
          index < block.columns.length - 1 ? `padding-bottom:${gap}px;` : "";
        const inner = col.contents.length
          ? col.contents
              .map((item) => cellContentToHtml(item, contentWidth))
              .join("\n")
          : "&nbsp;";
        return `<tr>
  <td width="100%" valign="top" style="${padBottom}background:${escapeHtml(col.backgroundColor)};">
  ${inner}
  </td>
</tr>`;
      })
      .join("");

    return wrapBlockRow(
      block,
      `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${rows}
  </table>
</td>`
    );
  }

  const cols = block.columns.length || 1;
  const gapTotal = gap * Math.max(0, cols - 1);
  const usable = Math.max(40, contentWidth - gapTotal);

  const tds = block.columns
    .map((col, index) => {
      const widthPx = Math.max(
        40,
        Math.round((usable * col.widthPct) / 100)
      );
      const padRight =
        index < block.columns.length - 1 ? `padding-right:${gap}px;` : "";
      const inner = col.contents.length
        ? col.contents
            .map((item) => cellContentToHtml(item, widthPx))
            .join("\n")
        : "";
      return `<td width="${Math.round(col.widthPct)}%" valign="top" style="${padRight}background:${escapeHtml(col.backgroundColor)};">
  ${inner}
</td>`;
    })
    .join("");

  return wrapBlockRow(
    block,
    `<td style="background:${escapeHtml(block.backgroundColor)};${pad}${radius}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    ${tds}
  </tr></table>
</td>`
  );
}

function featureRowToTableRow(
  block: Extract<
    EmailBlock,
    { type: "featureRow2" | "featureRow3" | "featureRow4" }
  >,
  columns: 2 | 3 | 4
): string {
  const l = layoutOf(block);
  const list = [...block.cells];
  while (list.length < columns) {
    list.push({
      title: `Feature ${list.length + 1}`,
      body: "Short supporting copy for this card.",
      backgroundColor: "#334155",
    });
  }
  const gap = l.gap;
  const cardRadius =
    l.borderRadius > 0
      ? `border-radius:${l.borderRadius}px;overflow:hidden;`
      : "";
  const tds = list.slice(0, columns).map((cell, index) => {
    const padRight = index < columns - 1 ? `padding-right:${gap}px;` : "";
    return `<td width="${Math.floor(100 / columns)}%" valign="top" style="${padRight}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="background:${escapeHtml(cell.backgroundColor)};padding:20px;font-family:Arial,sans-serif;color:${escapeHtml(block.textColor)};${cardRadius}">
      <div style="font-size:16px;font-weight:700;line-height:1.3;margin:0 0 8px;">${nl2br(cell.title)}</div>
      <div style="font-size:13px;line-height:1.45;">${nl2br(cell.body)}</div>
    </td>
  </tr></table>
</td>`;
  });
  return wrapBlockRow(
    block,
    `<td style="background:${escapeHtml(block.gapColor)};${paddingCss(block)}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>${tds.join("")}</tr>
  </table>
</td>`
  );
}

/** Compile email blocks to Outlook-friendly tabular HTML. */
export function emailBlocksToHtml(
  doc: BuilderDocument,
  page?: BuilderPage
): string {
  const target =
    page ??
    doc.pages?.find((p) => p.id === doc.activePageId) ??
    doc.pages?.[0];
  const blocks = target?.emailBlocks
    ? normalizeEmailBlocks(target.emailBlocks)
    : [];
  const width = clampEmailTemplateWidth(doc.theme.contentWidth);
  const bg = doc.theme.backgroundColor || "#f1f5f9";
  const contentBg = "#ffffff";
  const title = escapeHtml(doc.name || "Email");
  const rows = blocks.map((block) => blockToTableRow(block, width)).join("\n");

  return formatHtmlForEditor(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${title}</title>
  <style type="text/css">
    :root { color-scheme: light; supported-color-schemes: light; }
  </style>
</head>
<body style="margin:0;padding:0;background:${escapeHtml(bg)};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${escapeHtml(bg)};">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" width="${width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${width}px;background:${contentBg};">
${rows}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`);
}

export const EMAIL_BLOCK_CATALOG: {
  type: EmailBlockType;
  name: string;
  description: string;
}[] = [
  { type: "header", name: "Header", description: "Logo / brand bar" },
  { type: "hero", name: "Hero", description: "Image + headline" },
  { type: "text", name: "Text", description: "Paragraph copy" },
  { type: "image", name: "Image", description: "Full-width image" },
  { type: "button", name: "Button", description: "Call to action" },
  {
    type: "productRow",
    name: "Product row",
    description: "Image + title and bullets",
  },
  { type: "accent", name: "Accent band", description: "Colored announcement strip" },
  {
    type: "featureRow2",
    name: "1×2 cards",
    description: "One row, two colored cards",
  },
  {
    type: "featureRow3",
    name: "1×3 cards",
    description: "One row, three colored cards",
  },
  {
    type: "featureRow4",
    name: "1×4 cards",
    description: "One row, four colored cards",
  },
  { type: "columns", name: "2 columns", description: "Side-by-side text" },
  {
    type: "structure",
    name: "Structure",
    description: "Flexible columns — resize and fill cells",
  },
  { type: "divider", name: "Divider", description: "Horizontal rule" },
  { type: "spacer", name: "Spacer", description: "Vertical space" },
  { type: "footer", name: "Footer", description: "Legal / unsubscribe" },
];
