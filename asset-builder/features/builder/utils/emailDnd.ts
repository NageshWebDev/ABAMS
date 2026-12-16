import type {
  BuilderDocument,
  EmailTileContent,
  EmailTileContentType,
  EmailTileNode,
  EmailTileSplit,
} from "../types";

import {
  createDefaultBlock,
  createDefaultStack,
  createDefaultEmailTileContent,
  findEmailTile,
  findEmailTileParent,
  insertEmailTileStackSibling,
  normalizeEmailTileTree,
  replaceEmailTileType,
  updateEmailTileNode,
} from "./emailTiles";

export type DndSide = "left" | "right" | "top" | "bottom";

export function documentUsesEmailDnd(doc: BuilderDocument) {
  return doc.assetType === "email-dnd";
}

/** One blank column. Content is placed inside it, or beside content already there. */
export function createEmailDndTree(): EmailTileNode {
  return createDefaultBlock(100);
}

export function isDndPlaceholder(node: EmailTileNode): boolean {
  return (
    node.kind === "content" &&
    node.type === "text" &&
    node.awaitingContent !== false &&
    !node.text.trim()
  );
}

export function realDndContents(node: EmailTileNode): EmailTileContent[] {
  if (node.kind === "content") return isDndPlaceholder(node) ? [] : [node];
  return node.children.flatMap(realDndContents);
}

function editableContent(type: EmailTileContentType): EmailTileContent {
  const content = createDefaultEmailTileContent(type, 100);
  if (content.type === "text") {
    return {
      ...content,
      awaitingContent: false,
      text: "Text",
      backgroundColor: "transparent",
    };
  }
  return content;
}

function mapSplit(
  node: EmailTileNode,
  id: string,
  update: (node: EmailTileSplit) => EmailTileSplit
): EmailTileNode {
  if (node.kind !== "split") return node;
  if (node.id === id) return update(node);
  return {
    ...node,
    children: node.children.map((child) => mapSplit(child, id, update)),
  };
}

function replaceContentNode(
  node: EmailTileNode,
  id: string,
  next: EmailTileContent
): EmailTileNode {
  if (node.kind === "content") {
    return node.id === id ? { ...next, id } : node;
  }
  return {
    ...node,
    children: node.children.map((child) => replaceContentNode(child, id, next)),
  };
}

function finishPlaced(
  tree: EmailTileNode,
  id: string,
  type: EmailTileContentType
): EmailTileNode {
  const next = replaceEmailTileType(tree, id, type);
  if (type !== "text") return next;
  return updateEmailTileNode(next, id, {
    text: "Text",
    awaitingContent: false,
    backgroundColor: "transparent",
  });
}

function siblingSide(side: DndSide): "left" | "right" | "above" | "below" {
  if (side === "top") return "above";
  if (side === "bottom") return "below";
  return side;
}

export function dropContentIntoColumn(
  tree: EmailTileNode,
  columnId: string,
  type: EmailTileContentType
): { tree: EmailTileNode; selectId: string | null } {
  const column = findEmailTile(tree, columnId);
  if (!column || column.kind !== "split") return { tree, selectId: null };
  const items = realDndContents(column);
  if (items.length === 0) {
    const placeholder = findPlaceholder(column);
    if (placeholder) {
      return {
        tree: finishPlaced(tree, placeholder.id, type),
        selectId: placeholder.id,
      };
    }
  }
  const content = editableContent(type);
  const stack = createDefaultStack(100, content);
  return {
    tree: normalizeEmailTileTree(
      mapSplit(tree, columnId, (node) => ({
        ...node,
        children: [...node.children, stack],
      }))
    ),
    selectId: content.id,
  };
}

function findPlaceholder(node: EmailTileNode): EmailTileContent | null {
  if (node.kind === "content") return isDndPlaceholder(node) ? node : null;
  for (const child of node.children) {
    const found = findPlaceholder(child);
    if (found) return found;
  }
  return null;
}

export function placeContentAt(
  tree: EmailTileNode,
  anchorId: string,
  side: DndSide,
  type: EmailTileContentType
): { tree: EmailTileNode; selectId: string | null } {
  const anchor = findEmailTile(tree, anchorId);
  if (!anchor || anchor.kind !== "content" || isDndPlaceholder(anchor)) {
    return { tree, selectId: null };
  }
  const inserted = insertEmailTileStackSibling(tree, anchorId, siblingSide(side));
  if (!inserted.newTileId) return { tree, selectId: null };
  return {
    tree: finishPlaced(inserted.tree, inserted.newTileId, type),
    selectId: inserted.newTileId,
  };
}

export function moveContentToColumn(
  tree: EmailTileNode,
  contentId: string,
  columnId: string
): EmailTileNode {
  const content = findEmailTile(tree, contentId);
  const column = findEmailTile(tree, columnId);
  if (!content || content.kind !== "content" || !column || column.kind !== "split") return tree;
  if (realDndContents(column).some((item) => item.id === contentId)) return tree;
  const removed = removeDndContent(tree, contentId).tree;
  const stack = createDefaultStack(100, { ...content, weight: 100 });
  return normalizeEmailTileTree(
    mapSplit(removed, columnId, (node) => ({
      ...node,
      children: [...node.children.filter((child) => !isPlaceholderStack(child)), stack],
    }))
  );
}

function isPlaceholderStack(node: EmailTileNode): boolean {
  return node.kind === "split" && realDndContents(node).length === 0;
}

export function moveContentBeside(
  tree: EmailTileNode,
  contentId: string,
  anchorId: string,
  side: DndSide
): { tree: EmailTileNode; selectId: string | null } {
  if (contentId === anchorId) return { tree, selectId: contentId };
  const content = findEmailTile(tree, contentId);
  const anchor = findEmailTile(tree, anchorId);
  if (!content || content.kind !== "content" || !anchor || anchor.kind !== "content") {
    return { tree, selectId: null };
  }
  const inserted = insertEmailTileStackSibling(tree, anchorId, siblingSide(side));
  if (!inserted.newTileId) return { tree, selectId: null };
  const grafted = normalizeEmailTileTree(
    replaceContentNode(inserted.tree, inserted.newTileId, {
      ...content,
      id: inserted.newTileId,
      weight: 100,
    })
  );
  const removed = removeDndContent(grafted, contentId);
  return { tree: removed.tree, selectId: inserted.newTileId };
}

function unwrapBands(node: EmailTileNode): EmailTileNode {
  if (node.kind === "content") return node;
  const children = node.children.map(unwrapBands);
  if ((node.stackRow || node.stackColumn) && children.length === 1) {
    return { ...children[0], weight: node.weight };
  }
  return { ...node, children };
}

function fillEmptyColumns(node: EmailTileNode): EmailTileNode {
  if (node.kind === "content") return node;
  const children = node.children.map(fillEmptyColumns);
  if (node.layoutColumn && children.length === 0) {
    return { ...node, children: [createDefaultStack(100)] };
  }
  return { ...node, children };
}

export function removeDndContent(
  tree: EmailTileNode,
  contentId: string
): { tree: EmailTileNode; selectId: string | null } {
  const stack = findEmailTileParent(tree, contentId);
  if (!stack) return { tree, selectId: null };
  const container = findEmailTileParent(tree, stack.id);
  if (!container) return { tree, selectId: null };
  const stripped = mapSplit(tree, container.id, (node) => ({
    ...node,
    children: node.children.filter((child) => child.id !== stack.id),
  }));
  return {
    tree: normalizeEmailTileTree(fillEmptyColumns(unwrapBands(stripped))),
    selectId: null,
  };
}
