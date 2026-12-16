import type { BuilderComponent, BuilderDocument, BuilderPage, DocumentVariant } from "../types";
import { deepCloneComponents } from "./variants";
import {
  createDefaultEmailStructureBlocks,
  normalizeEmailBlocks,
} from "./emailBlocks";
import {
  createDefaultEmailTileTree,
  normalizeEmailTileTree,
} from "./emailTiles";
import { createEmailDndTree } from "./emailDnd";
import { createDefaultEmailDadBoxes, ensureDadBoxes, flattenDadCards, syncDadBoxes } from "./emailDadLayout";

export function createPageId() {
  return `page-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyPage(name = "Page 1"): BuilderPage {
  return {
    id: createPageId(),
    name,
    components: [],
  };
}

export function deepClonePages(pages: BuilderPage[]): BuilderPage[] {
  return JSON.parse(JSON.stringify(pages)) as BuilderPage[];
}

export function getActivePage(doc: BuilderDocument): BuilderPage {
  const pages = doc.pages?.length ? doc.pages : [];
  return pages.find((page) => page.id === doc.activePageId) ?? pages[0] ?? createEmptyPage();
}

/** Write the components mirror into the active page slot. */
export function syncMirrorIntoPages(doc: BuilderDocument): BuilderPage[] {
  const pages =
    doc.pages?.length > 0
      ? doc.pages
      : [
          {
            id: doc.activePageId || createPageId(),
            name: "Page 1",
            components: doc.components ?? [],
          },
        ];
  const activeId = pages.some((page) => page.id === doc.activePageId)
    ? doc.activePageId
    : pages[0].id;

  return pages.map((page) =>
    page.id === activeId
      ? { ...page, components: deepCloneComponents(doc.components ?? []) }
      : page
  );
}

function withNormalizedEmailBlocks(
  pages: BuilderPage[],
  assetType?: BuilderDocument["assetType"]
): BuilderPage[] {
  return pages.map((page) => {
    if (assetType === "email") {
      const blocks = page.emailBlocks;
      if (!Array.isArray(blocks) || blocks.length === 0) {
        return {
          ...page,
          emailBlocks: createDefaultEmailStructureBlocks(),
        };
      }
      return {
        ...page,
        emailBlocks: normalizeEmailBlocks(blocks),
      };
    }
    if (assetType === "email-tiles" || assetType === "email-dnd") {
      return {
        ...page,
        emailTileTree: normalizeEmailTileTree(
          page.emailTileTree ??
            (assetType === "email-dnd"
              ? createEmailDndTree()
              : createDefaultEmailTileTree())
        ),
      };
    }
    if (assetType === "email-dad") {
      const boxes = syncDadBoxes(ensureDadBoxes(page), 600);
      return {
        ...page,
        emailDadBoxes: boxes,
        emailDadCards: flattenDadCards(boxes),
      };
    }
    return page.emailBlocks
      ? {
          ...page,
          emailBlocks: normalizeEmailBlocks(page.emailBlocks),
        }
      : page;
  });
}

function migrateVariantPages(
  variant: DocumentVariant,
  templatePages: BuilderPage[],
  assetType?: BuilderDocument["assetType"]
): BuilderPage[] {
  if (variant.pages?.length) {
    return withNormalizedEmailBlocks(deepClonePages(variant.pages), assetType);
  }
  const flat = variant.components ?? [];
  if (!templatePages.length) {
    return [
      {
        id: createPageId(),
        name: "Page 1",
        components: deepCloneComponents(flat),
      },
    ];
  }
  return templatePages.map((page, index) => ({
    id: page.id,
    name: page.name,
    components:
      index === 0
        ? deepCloneComponents(flat)
        : deepCloneComponents([]),
  }));
}

/**
 * Migrate legacy flat documents / variants into pages[] + activePageId + mirror.
 */
export function ensureDocumentPages(doc: BuilderDocument): BuilderDocument {
  const legacyComponents = doc.components ?? [];

  const pages: BuilderPage[] =
    Array.isArray(doc.pages) && doc.pages.length > 0
      ? withNormalizedEmailBlocks(deepClonePages(doc.pages), doc.assetType)
      : [
          {
            id: createPageId(),
            name: "Page 1",
            components: deepCloneComponents(legacyComponents),
            ...(doc.assetType === "email"
              ? { emailBlocks: createDefaultEmailStructureBlocks() }
              : {}),
            ...(doc.assetType === "email-tiles"
              ? { emailTileTree: createDefaultEmailTileTree() }
              : {}),
            ...(doc.assetType === "email-dnd"
              ? { emailTileTree: createEmailDndTree() }
              : {}),
            ...(doc.assetType === "email-dad"
              ? (() => {
                  const boxes = syncDadBoxes(createDefaultEmailDadBoxes(), 600);
                  return {
                    emailDadBoxes: boxes,
                    emailDadCards: flattenDadCards(boxes),
                  };
                })()
              : {}),
          },
        ];

  const variants: BuilderDocument["variants"] = {};
  for (const [key, variant] of Object.entries(doc.variants ?? {})) {
    const migratedPages = migrateVariantPages(variant, pages, doc.assetType);
    const active =
      migratedPages.find((page) => page.id === doc.activePageId) ??
      migratedPages[0];
    variants[key] = {
      region: variant.region,
      language: variant.language,
      pages: migratedPages,
      components: deepCloneComponents(active?.components ?? []),
    };
  }

  const activePageId = pages.some((page) => page.id === doc.activePageId)
    ? doc.activePageId
    : pages[0].id;
  const active = pages.find((page) => page.id === activePageId) ?? pages[0];

  return {
    ...doc,
    pages,
    activePageId,
    pageArrangement: doc.pageArrangement === "horizontal" ? "horizontal" : "vertical",
    components: deepCloneComponents(active.components),
    variants,
  };
}

export function nextPageName(pages: BuilderPage[]): string {
  let n = pages.length + 1;
  const names = new Set(pages.map((page) => page.name));
  while (names.has(`Page ${n}`)) n += 1;
  return `Page ${n}`;
}

export type PagePlacement = "above" | "below" | "left" | "right";

export function pageStackSize(
  pageCount: number,
  pageWidth: number,
  pageHeight: number,
  arrangement: "vertical" | "horizontal" = "vertical",
  gap = 48
): { width: number; height: number } {
  const count = Math.max(1, pageCount);
  if (arrangement === "horizontal") {
    return {
      width: count * pageWidth + (count - 1) * gap,
      height: pageHeight,
    };
  }
  return {
    width: pageWidth,
    height: count * pageHeight + (count - 1) * gap,
  };
}

/** @deprecated Prefer pageStackSize */
export function pageStackHeight(
  pageCount: number,
  pageHeight: number,
  gap = 48
): number {
  return pageStackSize(pageCount, 1, pageHeight, "vertical", gap).height;
}

export function arrangementForPlacement(
  placement: PagePlacement
): "vertical" | "horizontal" {
  return placement === "left" || placement === "right"
    ? "horizontal"
    : "vertical";
}

export function insertIndexForPlacement(
  activeIndex: number,
  placement: PagePlacement
): number {
  const before = placement === "above" || placement === "left";
  return before ? activeIndex : activeIndex + 1;
}

export function withActiveComponents(
  doc: BuilderDocument,
  components: BuilderComponent[]
): BuilderDocument {
  const pages = syncMirrorIntoPages({ ...doc, components });
  const activePageId = pages.some((page) => page.id === doc.activePageId)
    ? doc.activePageId
    : pages[0].id;
  return {
    ...doc,
    pages,
    activePageId,
    components: deepCloneComponents(
      pages.find((page) => page.id === activePageId)?.components ?? components
    ),
  };
}

export function setActivePageOnDocument(
  doc: BuilderDocument,
  pageId: string
): BuilderDocument {
  const flushed = withActiveComponents(doc, doc.components);
  const target = flushed.pages.find((page) => page.id === pageId);
  if (!target) return flushed;
  return {
    ...flushed,
    activePageId: pageId,
    components: deepCloneComponents(target.components),
  };
}
