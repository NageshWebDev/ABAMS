import type { EmailTileNode, EmailTileSplit } from "../types";
import {
  cloneEmailTileWithNewIds,
  createEmailTileId,
  findContainingEmailTileBlock,
  findEmailTile,
  isEmailTileBlockRow,
  normalizeEmailTileTree,
  EMAIL_TILE_BLOCK_COLUMN_PADDING_PX,
  EMAIL_TILE_STACK_PADDING_PX,
} from "./emailTiles";
import type { EmailBlockTemplate } from "../blockTemplates/types";

export { cloneEmailTileWithNewIds } from "./emailTiles";

function firstContentId(node: EmailTileNode): string {
  if (node.kind === "content") return node.id;
  for (const child of node.children) {
    return firstContentId(child);
  }
  return node.id;
}

function asBlockSplit(node: EmailTileNode): EmailTileSplit {
  const cloned = cloneEmailTileWithNewIds(node);
  if (cloned.kind === "split" && isEmailTileBlockRow(cloned)) {
    return { ...cloned, weight: cloned.weight || 100 };
  }
  // Wrap non-block payloads into a single-column block.
  return {
    id: createEmailTileId("block"),
    kind: "split",
    direction: "row",
    weight: 100,
    stackOnMobile: true,
    backgroundColor: "#ffffff",
    padding: EMAIL_TILE_BLOCK_COLUMN_PADDING_PX,
    children: [
      {
        id: createEmailTileId("col"),
        kind: "split",
        direction: "column",
        weight: 100,
        layoutColumn: true,
        padding: EMAIL_TILE_BLOCK_COLUMN_PADDING_PX,
        children: [
          cloned.kind === "split" && (cloned.slotStack || cloned.layoutColumn)
            ? cloned
            : {
                id: createEmailTileId("stack"),
                kind: "split",
                direction: "column",
                weight: 100,
                slotStack: true,
                backgroundColor: "transparent",
                padding: EMAIL_TILE_STACK_PADDING_PX,
                children: [cloned],
              },
        ],
      },
    ],
  };
}

/**
 * Insert a saved block template below the block that contains `tileId`
 * (or at the end of the page when `tileId` is null).
 */
export function insertEmailBlockTemplate(
  root: EmailTileNode,
  tileId: string | null,
  templateBlock: EmailTileNode
): { tree: EmailTileNode; newTileId: string | null } {
  console.log("[BlockTemplateInsert] tree.insertEmailBlockTemplate enter", {
    rootId: root?.id,
    rootKind: root?.kind,
    rootDirection: root?.kind === "split" ? root.direction : null,
    rootSlotStack: root?.kind === "split" ? Boolean(root.slotStack) : null,
    rootLayoutColumn: root?.kind === "split" ? Boolean(root.layoutColumn) : null,
    rootChildCount: root?.kind === "split" ? root.children.length : null,
    tileId,
    templateBlockId: templateBlock?.id,
    templateBlockKind: templateBlock?.kind,
  });

  const siblingBlock = asBlockSplit(templateBlock);
  const newTileId = firstContentId(siblingBlock);

  const anchorId =
    tileId && findEmailTile(root, tileId) ? tileId : null;
  const block = anchorId
    ? findContainingEmailTileBlock(root, anchorId)
    : null;

  console.log("[BlockTemplateInsert] tree.insert resolved anchor", {
    tileId,
    anchorId,
    containingBlockId: block?.id ?? null,
    siblingBlockId: siblingBlock.id,
    newTileId,
  });

  // Root is already a vertical stack of blocks.
  if (
    root.kind === "split" &&
    root.direction === "column" &&
    !root.slotStack &&
    !root.layoutColumn
  ) {
    let insertAt = root.children.length;
    if (block) {
      const index = root.children.findIndex((c) => c.id === block.id);
      if (index >= 0) insertAt = index + 1;
      else {
        const childIndex = root.children.findIndex((c) =>
          Boolean(anchorId && findEmailTile(c, anchorId))
        );
        if (childIndex >= 0) insertAt = childIndex + 1;
      }
    }
    const n = root.children.length + 1;
    const even = 100 / n;
    const children = root.children.map((c) => ({ ...c, weight: even }));
    siblingBlock.weight = even;
    children.splice(insertAt, 0, siblingBlock);
    console.log("[BlockTemplateInsert] tree.insert path=column-stack", {
      insertAt,
      beforeCount: root.children.length,
      afterCount: children.length,
      newTileId,
    });
    return {
      tree: normalizeEmailTileTree({ ...root, children }),
      newTileId,
    };
  }

  // Single block at root → wrap into vertical stack.
  const kept =
    root.kind === "split" && isEmailTileBlockRow(root)
      ? { ...root, weight: 50 }
      : asBlockSplit(root);
  kept.weight = 50;
  siblingBlock.weight = 50;
  console.log("[BlockTemplateInsert] tree.insert path=wrap-root", {
    keptId: kept.id,
    siblingBlockId: siblingBlock.id,
    newTileId,
  });
  return {
    tree: normalizeEmailTileTree({
      id: createEmailTileId("blocks"),
      kind: "split",
      direction: "column",
      weight: 100,
      children: [kept, siblingBlock],
    }),
    newTileId,
  };
}

export function templateFromBlock(
  block: EmailTileSplit,
  name: string,
  existing?: Pick<EmailBlockTemplate, "id" | "createdAt" | "file">
): EmailBlockTemplate {
  const id =
    existing?.id ??
    `bt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  return {
    id,
    name: name.trim() || "Untitled block",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    file: existing?.file ?? `data/${id}.json`,
    block: cloneEmailTileWithNewIds(block) as EmailTileSplit,
  };
}
