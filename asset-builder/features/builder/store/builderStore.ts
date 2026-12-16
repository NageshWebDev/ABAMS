import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  AssetType,
  BuilderComponent,
  BuilderDocument,
  BuilderPage,
  BuilderTheme,
  ComponentType,
  DadContentLeaf,
  EmailDadBox,
  EmailDadCard,
} from "../types";
import {
  deepCloneComponents,
  variantKey,
} from "../utils/variants";
import {
  createEmptyPage,
  createPageId,
  deepClonePages,
  ensureDocumentPages,
  insertIndexForPlacement,
  arrangementForPlacement,
  nextPageName,
  setActivePageOnDocument,
  withActiveComponents,
  type PagePlacement,
} from "../utils/pages";
import {
  measureTextBlockHeight,
  TEXT_PRESETS,
  type TextPreset,
} from "../utils/textPresets";
import {
  createUniqueAssetId,
  needsUniqueAssetId,
  PLACEHOLDER_ASSET_ID,
} from "../utils/assetIds";
import {
  clampEmailBlockWidthsToTemplate,
  clampEmailTemplateWidth,
  createEmailBlock,
  createEmailBlockId,
  createDefaultEmailStructureBlocks,
  createStructureFromPreset,
  type StructurePresetId,
} from "../utils/emailBlocks";
import {
  createDefaultEmailTileTree,
  createEmailTileStarter,
  deleteEmailTile,
  duplicateEmailTileColumn as duplicateEmailTileColumnInTree,
  emailTileTreeHasStarterCopy,
  findFirstChooseContentTileId,
  findFirstEmailTileContentId,
  findEmailTile,
  flattenEmailTileContents,
  normalizeEmailTileTree,
  applyEmailTileIcon as applyEmailTileIconInTree,
  replaceEmailTileType,
  resizeEmailTilePair,
  setEmailTileWeight,
  splitEmailTile,
  insertFullWidthRow,
  insertEmailTileStack as insertEmailTileStackInTree,
  insertEmailTileStackSibling as insertEmailTileStackSiblingInTree,
  insertEmailTileStackBand as insertEmailTileStackBandInTree,
  insertEmailTileStackRow as insertEmailTileStackRowInTree,
  reorderEmailTileSibling as reorderEmailTileSiblingInTree,
  updateEmailTileNode,
  updateEmailTileSplit,
  type EmailTileMoveDirection,
  type EmailTileStarterId,
} from "../utils/emailTiles";
import { createEmailDndTree } from "../utils/emailDnd";
import {
  cloneDadBox,
  createDefaultEmailDadBoxes,
  createEmailDadBox,
  createEmailDadCard,
  dadBoxCards,
  ensureDadBoxes,
  flattenDadCards,
  syncDadBoxes,
} from "../utils/emailDadLayout";
import { bakeEmailIconPngDataUrl } from "../utils/emailIconSvg";
import { insertEmailBlockTemplate as insertEmailBlockTemplateInTree } from "../utils/emailBlockTemplates";
import type {
  EmailBlock,
  EmailBlockType,
  EmailTileContent,
  EmailTileContentType,
  EmailTileNode,
  EmailTileSplitSide,
} from "../types";
import {
  BUTTON_PRESETS,
  type ButtonPreset,
} from "../utils/buttonPresets";
import {
  SHAPE_PRESETS,
  type ShapePreset,
} from "../utils/shapePresets";

interface BuilderHistory {
  past: BuilderDocument[];
  future: BuilderDocument[];
}

/** Library images for the Image chooser. http(s) CDN entries are persisted; blob uploads are not. */
export interface SessionImage {
  id: string;
  name: string;
  src: string;
  thumbnailUrl: string;
}

/** True when the image URL can survive a page reload (not a blob: object URL). */
export function isPersistableLibraryImage(src: string): boolean {
  const value = src.trim();
  if (!value) return false;
  if (value.startsWith("data:image/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function filterPersistableLibraryImages(
  images: SessionImage[]
): SessionImage[] {
  return images.filter((image) => isPersistableLibraryImage(image.src));
}

/** Bake Lucide → PNG data URL after React has finished rendering. */
function bakeIconSvgForTile(
  get: () => BuilderState,
  set: (
    partial:
      | Partial<BuilderState>
      | ((state: BuilderState) => Partial<BuilderState>)
  ) => void,
  id: string
) {
  const state = get();
  const flushed = persistCurrentVariant(ensureDocumentPages(state.document));
  const page = flushed.pages.find((p) => p.id === flushed.activePageId);
  if (!page?.emailTileTree) return;
  const node = findEmailTile(page.emailTileTree, id);
  if (!node || node.kind !== "content" || node.type !== "icon") return;
  const snapshot = { ...node };

  void (async () => {
    const pngDataUrl = await bakeEmailIconPngDataUrl(snapshot);
    if (!pngDataUrl) return;
    const latest = get();
    const latestDoc = persistCurrentVariant(
      ensureDocumentPages(latest.document)
    );
    const latestPage = latestDoc.pages.find(
      (p) => p.id === latestDoc.activePageId
    );
    const latestNode = latestPage?.emailTileTree
      ? findEmailTile(latestPage.emailTileTree, id)
      : null;
    if (
      !latestNode ||
      latestNode.kind !== "content" ||
      latestNode.type !== "icon"
    ) {
      return;
    }
    if (
      latestNode.iconName !== snapshot.iconName ||
      latestNode.iconStyle !== snapshot.iconStyle ||
      latestNode.size !== snapshot.size ||
      latestNode.color !== snapshot.color
    ) {
      return;
    }
    if (latestNode.pngDataUrl === pngDataUrl) return;
    set((s) => {
      const doc = persistCurrentVariant(ensureDocumentPages(s.document));
      const pages = doc.pages.map((p) => {
        if (p.id !== doc.activePageId || !p.emailTileTree) return p;
        return {
          ...p,
          emailTileTree: updateEmailTileNode(p.emailTileTree, id, {
            pngDataUrl,
            svgMarkup: undefined,
          }),
        };
      });
      return {
        document: persistCurrentVariant({ ...doc, pages }),
      };
    });
  })();
}

interface BuilderState extends BuilderHistory {
  document: BuilderDocument;
  selectedComponentId: string | null;
  /** Nested selection inside an email `structure` block (content item). */
  selectedEmailColumnId: string | null;
  selectedEmailContentId: string | null;
  /** When editing inside a nested structure cell, which nested column is active. */
  selectedEmailNestedColumnId: string | null;
  /** Inline text editing — UI-only, never in document history. */
  editingComponentId: string | null;
  previewMode: boolean;
  /** Preview plus canvas comment pins. UI-only. */
  commentMode: boolean;
  /** Pin cursor. Starts on when comment mode opens. UI-only. */
  commentToolActive: boolean;
  /**
   * Left-panel insert mode for email tiles (block / column / stack).
   * UI-only — never in document history.
   */
  emailTilesInsertKind: "block" | "column" | "stack" | null;
  /**
   * Whether the email-tiles left rail panel is expanded.
   * UI-only — never in document history.
   */
  emailTilesLeftPanelOpen: boolean;
  hydrated: boolean;
  /** Visual canvas scale only (1 = 100%). Does not change document coordinates. */
  zoom: number;
  /**
   * Whether zoom tracks Fit-to-screen. UI-only — not in document history.
   * When "fit", main-nav chrome width changes should re-fit.
   */
  zoomMode: "fit" | "manual";
  /**
   * Bumped when entering Design mode so canvases re-run Fit-to-screen.
   * UI-only — not in document history.
   */
  designFitNonce: number;
  /**
   * Design vs Code (Developer Mode). UI-only — never stored in document history.
   */
  editorMode: "design" | "code";
  /**
   * Image library entries for the chooser. Not in document history.
   * http(s) / data URLs are persisted; blob: uploads are session-only.
   */
  sessionImages: SessionImage[];

  addComponent: (type: ComponentType) => void;
  addText: (
    preset: TextPreset,
    position?: { x: number; y: number }
  ) => void;
  addButton: (
    preset: ButtonPreset,
    position?: { x: number; y: number }
  ) => void;
  addImage: (
    src: string,
    alt: string,
    position?: { x: number; y: number }
  ) => void;
  addShape: (
    preset: ShapePreset,
    position?: { x: number; y: number }
  ) => void;
  /** @deprecated Prefer addImage — kept for Asset library cards. */
  addImageFromLibrary: (src: string, alt: string) => void;
  addSessionImage: (entry: Omit<SessionImage, "id">) => SessionImage;
  removeComponent: (id: string) => void;
  duplicateComponent: (id: string) => void;
  selectComponent: (id: string | null) => void;
  /** Select a content item inside a structure block (also selects the parent block). */
  selectEmailContent: (
    blockId: string,
    columnId: string,
    contentId: string,
    nestedColumnId?: string | null
  ) => void;
  /** Select a structure column (empty or with content focus cleared). */
  selectEmailColumn: (blockId: string, columnId: string) => void;
  /** Select a column inside a nested structure cell. */
  selectEmailNestedColumn: (
    blockId: string,
    columnId: string,
    structureContentId: string,
    nestedColumnId: string
  ) => void;
  clearEmailContentSelection: () => void;
  setEditingComponent: (id: string | null) => void;
  toggleLock: (id: string) => void;
  updateComponent: (
    id: string,
    props: Record<string, unknown>,
    options?: { recordHistory?: boolean }
  ) => void;
  updateLayout: (
    id: string,
    layout: Partial<BuilderComponent["layout"]>,
    options?: { recordHistory?: boolean }
  ) => void;
  updateEmailDadCard: (
    id: string,
    patch: Partial<Omit<EmailDadCard, "id">>,
    options?: { recordHistory?: boolean }
  ) => void;
  addEmailDadCard: (at?: { x: number; y: number }) => void;
  addEmailDadBox: (
    anchorCardId: string | null,
    side: "above" | "below",
    source?: EmailDadBox
  ) => void;
  addEmailDadCardInBox: (
    boxId: string,
    rect: { x: number; y: number; width: number; height: number }
  ) => void;
  placeEmailDadCard: (
    cardId: string,
    boxId: string,
    rect: { x: number; y: number; width: number; height: number }
  ) => void;
  updateEmailDadBox: (
    id: string,
    patch: { height?: number; pieces?: DadContentLeaf[] },
    options?: { recordHistory?: boolean }
  ) => void;
  removeEmailDadCard: (id: string) => void;
  removeEmailDadBox: (id: string) => void;
  setAssetType: (
    assetType: AssetType,
    options?: { width?: number; height?: number }
  ) => void;
  /**
   * Change asset type in-place (keeps id, name, layers).
   * Updates canvas size to the type default. Used when metadata type changes.
   */
  convertAssetType: (assetType: AssetType) => void;
  setName: (name: string, options?: { recordHistory?: boolean }) => void;
  /**
   * Sync identity fields from Asset Metadata. UI-only sync — never records history.
   */
  syncIdentityFromMetadata: (fields: {
    name?: string;
    language?: string;
    region?: string;
  }) => void;
  updateTheme: (
    theme: Partial<BuilderTheme>,
    options?: { recordHistory?: boolean }
  ) => void;
  /** Email Design: clamp template width (320–800) and shrink oversized block widths. */
  setEmailTemplateWidth: (
    width: number,
    options?: { recordHistory?: boolean }
  ) => void;
  bringForward: (id: string) => void;
  sendBackward: (id: string) => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;
  switchVariant: (region: string, language: string) => void;
  setActivePage: (pageId: string) => void;
  addPage: (placement?: PagePlacement) => void;
  setPageArrangement: (arrangement: "vertical" | "horizontal") => void;
  duplicatePage: (pageId?: string) => void;
  renamePage: (pageId: string, name: string) => void;
  removePage: (pageId: string) => void;
  setPreviewMode: (value: boolean) => void;
  setCommentMode: (value: boolean) => void;
  setCommentToolActive: (value: boolean) => void;
  openEmailTilesInsert: (kind: "block" | "column" | "stack") => void;
  closeEmailTilesInsert: () => void;
  setEmailTilesLeftPanelOpen: (open: boolean) => void;
  /** @deprecated Prefer openEmailTilesInsert("stack") */
  openEmailTilesStackInsert: () => void;
  closeEmailTilesStackInsert: () => void;
  setEditorMode: (mode: "design" | "code") => void;
  /**
   * Clear selection and request Fit when Design is already active
   * (e.g. leaving Preview).
   */
  prepareDesignView: () => void;
  /** Email block Design (tabular compile). */
  addEmailBlock: (type: EmailBlockType, index?: number) => void;
  /** Insert a Stripo-like structure row from a width preset. */
  addEmailStructure: (
    presetId: StructurePresetId,
    index?: number
  ) => void;
  updateEmailBlock: (
    id: string,
    patch: Partial<EmailBlock>,
    options?: { recordHistory?: boolean }
  ) => void;
  removeEmailBlock: (id: string) => void;
  moveEmailBlock: (id: string, direction: "up" | "down") => void;
  duplicateEmailBlock: (id: string) => void;
  /** Replace the active page's email tile tree (email-tiles). */
  setEmailTileTree: (
    tree: EmailTileNode,
    options?: { recordHistory?: boolean; selectId?: string | null }
  ) => void;
  /**
   * Persist Block→Column→Stack normalize + migrate "Add your copy" → Choose content.
   * Selects the choose-content tile when present.
   */
  hydrateEmailTileTree: () => void;
  /** Patch a content tile in the active email tile tree. */
  updateEmailTile: (
    id: string,
    patch: Partial<EmailTileContent>,
    options?: { recordHistory?: boolean }
  ) => void;
  replaceEmailTileContentType: (
    id: string,
    type: EmailTileContentType
  ) => void;
  /** Set Lucide icon on a content tile (replaces type when needed). */
  applyEmailTileIcon: (
    id: string,
    opts: { iconName: string; iconStyle: "outline" | "solid" }
  ) => void;
  splitSelectedEmailTile: (
    side: EmailTileSplitSide,
    tileId?: string
  ) => void;
  /** Insert a full-width row above/below the column section containing the tile. */
  insertFullWidthEmailTileRow: (
    side: "above" | "below",
    tileId?: string
  ) => void;
  /** Stack content above/below inside the same tile slot (card column). */
  insertEmailTileStack: (side: "above" | "below", tileId?: string) => void;
  /** Add a stack sibling (promotes to layout column when needed). */
  insertEmailTileStackSibling: (
    side: "above" | "below" | "left" | "right",
    tileId?: string
  ) => void;
  /** Full-width stack above/below the current stack row (spans the column). */
  insertEmailTileStackBand: (
    side: "above" | "below",
    tileId?: string
  ) => void;
  /** Add a horizontal stack | stack band inside a column. */
  insertEmailTileStackRow: (
    side?: "above" | "below",
    tileId?: string
  ) => void;
  /**
   * Insert a saved block template as the next block after the selection
   * (or at the end of the page when nothing is selected).
   */
  insertEmailBlockTemplate: (
    templateBlock: EmailTileNode,
    tileId?: string | null
  ) => void;
  /** Reorder columns in a block or stacks in a column. */
  moveEmailTileSibling: (
    direction: EmailTileMoveDirection,
    tileId?: string
  ) => void;
  resizeEmailTileDivider: (
    parentId: string,
    leftIndex: number,
    deltaPct: number,
    options?: {
      recordHistory?: boolean;
      minPct?: number;
      snap?: boolean;
    }
  ) => void;
  /** Set selected tile weight % (transfers to adjacent sibling). */
  setEmailTileWeight: (
    id: string,
    weightPct: number,
    options?: { recordHistory?: boolean; minPct?: number }
  ) => void;
  updateEmailTileSplitMeta: (
    splitId: string,
    patch: {
      stackOnMobile?: boolean;
      backgroundColor?: string;
      padding?: number;
      paddingTop?: number;
      paddingRight?: number;
      paddingBottom?: number;
      paddingLeft?: number;
      margin?: number;
      marginTop?: number;
      marginRight?: number;
      marginBottom?: number;
      marginLeft?: number;
      borderRadius?: number;
      height?: number;
      gap?: number;
    },
    options?: { recordHistory?: boolean }
  ) => void;
  applyEmailTileStarter: (starterId: string) => void;
  /** Duplicate a layout column (and nested stacks) as the next sibling. */
  duplicateEmailTileColumn: (id: string) => void;
  removeEmailTile: (id: string) => void;
  /**
   * Replace the working document (e.g. after HTML parse). Records history by default.
   * Does not touch zoom, editorMode, or other UI-only fields.
   */
  applyDocument: (
    document: BuilderDocument,
    options?: { recordHistory?: boolean }
  ) => void;
  /** Load a template as a new working copy (new document id). */
  loadDocument: (document: BuilderDocument) => void;
  /** Open a saved library document, keeping its id so metadata stays linked. */
  openSavedDocument: (document: BuilderDocument) => void;
  resetBuilder: () => void;
  /** Push current document onto undo stack without changing it (start of drag/resize/typing). */
  checkpointHistory: () => void;
  undo: () => void;
  redo: () => void;
  setHydrated: (value: boolean) => void;
  setZoom: (zoom: number) => void;
  /** Apply zoom while staying in Fit mode (chrome resize re-fit). */
  applyFitZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 0.1;

export function clampZoom(zoom: number) {
  const rounded = Math.round(zoom * 1000) / 1000;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, rounded));
}

/** Allow tighter shrink when fitting tall assets (e.g. emails) into the viewport. */
export function clampFitZoom(zoom: number) {
  const rounded = Math.round(zoom * 1000) / 1000;
  return Math.min(ZOOM_MAX, Math.max(0.05, rounded));
}

const getNextY = (components: BuilderComponent[]) => {
  if (components.length === 0) return 0;
  return Math.max(
    ...components.map((c) => c.layout.y + c.layout.height)
  );
};

const createComponent = (
  type: ComponentType,
  canvasWidth: number,
  y: number,
  zIndex: number,
  image?: { src: string; alt: string }
): BuilderComponent => {
  const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (type === "text") {
    return {
      id,
      type: "text",
      locked: false,
      layout: {
        x: 0,
        y,
        width: canvasWidth,
        height: 80,
        zIndex,
        rotation: 0,
      },
      props: {
        text: "Your headline goes here",
        fontSize: 40,
        color: "#111827",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "left",
        lineHeight: 1.2,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    };
  }

  if (type === "image") {
    return {
      id,
      type: "image",
      locked: false,
      layout: {
        x: 0,
        y,
        width: canvasWidth,
        height: 300,
        zIndex,
        rotation: 0,
      },
      props: {
        src:
          image?.src ??
          "https://images.unsplash.com/photo-1529139574466-a303027c1d8b",
        alt: image?.alt ?? "Hero image",
        objectFit: "cover",
        objectPosition: "center",
        borderRadius: 0,
      },
    };
  }

  if (type === "shape") {
    const def = SHAPE_PRESETS.rectangle;
    return {
      id,
      type: "shape",
      locked: false,
      layout: {
        x: Math.round((canvasWidth - def.width) / 2),
        y,
        width: Math.min(def.width, canvasWidth),
        height: def.height,
        zIndex,
        rotation: 0,
      },
      props: { ...def.props },
    };
  }

  return {
    id,
    type: "button",
    locked: false,
    layout: {
      x: 0,
      y,
      width: canvasWidth,
      height: 56,
      zIndex,
      rotation: 0,
    },
    props: {
      text: "Shop Now",
      href: "#",
      backgroundColor: "#111827",
      color: "#ffffff",
      borderRadius: 999,
      fontSize: 16,
      textDecoration: "none",
    },
  };
};

export const defaultDocument: BuilderDocument = {
  id: PLACEHOLDER_ASSET_ID,
  name: "Untitled Asset",
  assetType: null,
  region: "US",
  language: "English",
  theme: {
    backgroundColor: "#ffffff",
    backgroundImage: "",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundFill: "solid",
    gradientDirection: "left-right",
    gradientFrom: "#0f172a",
    gradientTo: "#38bdf8",
    contentWidth: 1200,
    contentHeight: 500,
  },
  pages: [
    {
      id: "page-1",
      name: "Page 1",
      components: [],
    },
  ],
  activePageId: "page-1",
  pageArrangement: "vertical",
  components: [],
  variants: {
    [variantKey("US", "English")]: {
      region: "US",
      language: "English",
      pages: [
        {
          id: "page-1",
          name: "Page 1",
          components: [],
        },
      ],
      components: [],
    },
  },
};

const MAX_HISTORY = 50;

function cloneDocument(doc: BuilderDocument): BuilderDocument {
  return JSON.parse(JSON.stringify(doc)) as BuilderDocument;
}

/** Document-only history — never includes zoom, selection, or other UI state. */
const pushHistory = (state: BuilderState): BuilderHistory => ({
  past: [...state.past, cloneDocument(state.document)].slice(-MAX_HISTORY),
  future: [],
});

function shouldRecord(options?: { recordHistory?: boolean }) {
  return options?.recordHistory !== false;
}

function persistCurrentVariant(doc: BuilderDocument): BuilderDocument {
  const synced = withActiveComponents(ensureDocumentPages(doc), doc.components);
  const key = variantKey(synced.region, synced.language);
  return {
    ...synced,
    variants: {
      ...synced.variants,
      [key]: {
        region: synced.region,
        language: synced.language,
        pages: deepClonePages(synced.pages),
        components: deepCloneComponents(synced.components),
      },
    },
  };
}

function normalizeDocument(doc: BuilderDocument): BuilderDocument {
  return persistCurrentVariant(ensureDocumentPages(doc));
}

function canvasSizeFor(assetType: AssetType) {
  switch (assetType) {
    case "email":
    case "email-tiles":
    case "email-dnd":
    case "email-dad":
      return { width: 600, height: 900 };
    case "flyer":
      return { width: 1080, height: 1350 };
    case "banner":
      return { width: 1200, height: 400 };
    case "social":
      return { width: 1200, height: 630 };
    case "infographic":
      return { width: 800, height: 2000 };
    case "html":
      return { width: 600, height: 600 };
  }
}

function assetTypeLabel(assetType: AssetType) {
  if (assetType === "html") return "HTML";
  if (assetType === "social") return "Social card";
  if (assetType === "email-tiles") return "Email tiles";
  if (assetType === "email-dnd") return "Simple email";
  if (assetType === "email-dad") return "Email DAD";
  return `${assetType.charAt(0).toUpperCase()}${assetType.slice(1)}`;
}

function stripEmailFields(page: BuilderPage): BuilderPage {
  const {
    emailBlocks: _blocks,
    emailTileTree: _tiles,
    emailDadBoxes: _boxes,
    emailDadCards: _cards,
    ...rest
  } = page;
  return { ...rest };
}

function dadMailWidth(doc: BuilderDocument): number {
  return Math.max(140, Math.round(doc.theme.contentWidth || 600));
}

function withActiveDadBoxes(
  doc: BuilderDocument,
  boxes: EmailDadBox[]
): BuilderDocument {
  const synced = syncDadBoxes(boxes, dadMailWidth(doc));
  const pages = doc.pages.map((page) =>
    page.id === doc.activePageId
      ? {
          ...page,
          emailDadBoxes: synced,
          emailDadCards: flattenDadCards(synced),
        }
      : page
  );
  return persistCurrentVariant({ ...doc, pages });
}

export const useBuilderStore = create<BuilderState>()(
  persist(
    (set, get) => ({
      document: defaultDocument,
      selectedComponentId: null,
      selectedEmailColumnId: null,
      selectedEmailContentId: null,
      selectedEmailNestedColumnId: null,
      editingComponentId: null,
      previewMode: false,
      commentMode: false,
      commentToolActive: false,
      emailTilesInsertKind: null,
      emailTilesLeftPanelOpen: false,
      past: [],
      future: [],
      hydrated: false,
      zoom: 1,
      zoomMode: "fit",
      designFitNonce: 0,
      editorMode: "design",
      sessionImages: [],

      setHydrated: (value) => set({ hydrated: value }),

      addSessionImage: (entry) => {
        const src = entry.src.trim();
        const thumbnailUrl = (entry.thumbnailUrl || entry.src).trim() || src;
        let created: SessionImage | null = null;

        set((state) => {
          const existing = state.sessionImages.find(
            (image) => image.src === src
          );
          if (existing) {
            created = existing;
            return {
              sessionImages: [
                existing,
                ...state.sessionImages.filter((image) => image.id !== existing.id),
              ],
            };
          }

          const image: SessionImage = {
            id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: entry.name,
            src,
            thumbnailUrl,
          };
          created = image;
          return {
            sessionImages: [image, ...state.sessionImages],
          };
        });

        return created!;
      },

      setZoom: (zoom) =>
        set({ zoom: clampZoom(zoom), zoomMode: "manual" }),

      applyFitZoom: (zoom) =>
        set({ zoom: clampFitZoom(zoom), zoomMode: "fit" }),

      zoomIn: () =>
        set((state) => ({
          zoom: clampZoom(state.zoom + ZOOM_STEP),
          zoomMode: "manual",
        })),

      zoomOut: () =>
        set((state) => ({
          zoom: clampZoom(state.zoom - ZOOM_STEP),
          zoomMode: "manual",
        })),

      addComponent: (type) =>
        set((state) => {
          const components = state.document.components;
          const y = getNextY(components);
          const maxZ = Math.max(
            0,
            ...components.map((c) => c.layout.zIndex)
          );
          const component = createComponent(
            type,
            state.document.theme.contentWidth,
            y,
            maxZ + 1
          );
          const document = persistCurrentVariant({
            ...state.document,
            components: [...components, component],
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: component.id,
            editingComponentId: null,
          };
        }),

      addText: (preset, position) =>
        set((state) => {
          const def = TEXT_PRESETS[preset];
          const canvasW = state.document.theme.contentWidth;
          const canvasH = state.document.theme.contentHeight;
          const width = Math.round(
            Math.min(canvasW, Math.max(120, canvasW * def.widthRatio))
          );
          const height = measureTextBlockHeight(def.props, width);
          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );

          // position is treated as the visible-center insert point
          let x = position
            ? Math.round(position.x - width / 2)
            : Math.round((canvasW - width) / 2);
          let y = position
            ? Math.round(position.y - height / 2)
            : Math.round((canvasH - height) / 2);
          x = Math.min(Math.max(0, x), Math.max(0, canvasW - width));
          y = Math.min(Math.max(0, y), Math.max(0, canvasH - height));

          const component: BuilderComponent = {
            id: `text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: "text",
            locked: false,
            layout: {
              x,
              y,
              width,
              height,
              zIndex: maxZ + 1,
              rotation: 0,
            },
            props: { ...def.props },
          };

          const document = persistCurrentVariant({
            ...state.document,
            components: [...state.document.components, component],
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: component.id,
            editingComponentId: null,
          };
        }),

      addButton: (preset, position) =>
        set((state) => {
          const def = BUTTON_PRESETS[preset];
          const canvasW = state.document.theme.contentWidth;
          const canvasH = state.document.theme.contentHeight;
          const width = Math.min(def.width, canvasW);
          const height = Math.min(def.height, canvasH);
          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );

          let x = position
            ? Math.round(position.x - width / 2)
            : Math.round((canvasW - width) / 2);
          let y = position
            ? Math.round(position.y - height / 2)
            : Math.round((canvasH - height) / 2);
          x = Math.min(Math.max(0, x), Math.max(0, canvasW - width));
          y = Math.min(Math.max(0, y), Math.max(0, canvasH - height));

          const component: BuilderComponent = {
            id: `button-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: "button",
            locked: false,
            layout: {
              x,
              y,
              width,
              height,
              zIndex: maxZ + 1,
              rotation: 0,
            },
            props: { ...def.props },
          };

          const document = persistCurrentVariant({
            ...state.document,
            components: [...state.document.components, component],
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: component.id,
            editingComponentId: null,
          };
        }),

      addImage: (src, alt, position) =>
        set((state) => {
          const canvasW = state.document.theme.contentWidth;
          const canvasH = state.document.theme.contentHeight;
          const width = Math.min(480, canvasW);
          const height = Math.min(320, canvasH);
          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );

          let x = position
            ? Math.round(position.x - width / 2)
            : Math.round((canvasW - width) / 2);
          let y = position
            ? Math.round(position.y - height / 2)
            : Math.round((canvasH - height) / 2);
          x = Math.min(Math.max(0, x), Math.max(0, canvasW - width));
          y = Math.min(Math.max(0, y), Math.max(0, canvasH - height));

          const component: BuilderComponent = {
            id: `image-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: "image",
            locked: false,
            layout: {
              x,
              y,
              width,
              height,
              zIndex: maxZ + 1,
              rotation: 0,
            },
            props: {
              src,
              alt,
              objectFit: "cover",
              objectPosition: "center",
              borderRadius: 0,
            },
          };

          const document = persistCurrentVariant({
            ...state.document,
            components: [...state.document.components, component],
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: component.id,
            editingComponentId: null,
          };
        }),

      addImageFromLibrary: (src, alt) => {
        useBuilderStore.getState().addImage(src, alt);
      },

      addShape: (preset, position) =>
        set((state) => {
          const def = SHAPE_PRESETS[preset];
          const canvasW = state.document.theme.contentWidth;
          const canvasH = state.document.theme.contentHeight;
          const width = Math.min(def.width, canvasW);
          const height = Math.min(def.height, canvasH);
          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );

          let x = position
            ? Math.round(position.x - width / 2)
            : Math.round((canvasW - width) / 2);
          let y = position
            ? Math.round(position.y - height / 2)
            : Math.round((canvasH - height) / 2);
          x = Math.min(Math.max(0, x), Math.max(0, canvasW - width));
          y = Math.min(Math.max(0, y), Math.max(0, canvasH - height));

          const component: BuilderComponent = {
            id: `shape-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: "shape",
            locked: false,
            layout: {
              x,
              y,
              width,
              height,
              zIndex: maxZ + 1,
              rotation: 0,
            },
            props: { ...def.props },
          };

          const document = persistCurrentVariant({
            ...state.document,
            components: [...state.document.components, component],
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: component.id,
            editingComponentId: null,
          };
        }),

      removeComponent: (id) =>
        set((state) => {
          if (!state.document.components.some((c) => c.id === id)) {
            return state;
          }

          const document = persistCurrentVariant({
            ...state.document,
            components: state.document.components.filter(
              (c) => c.id !== id
            ),
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId:
              state.selectedComponentId === id
                ? null
                : state.selectedComponentId,
            editingComponentId:
              state.editingComponentId === id
                ? null
                : state.editingComponentId,
          };
        }),

      duplicateComponent: (id) =>
        set((state) => {
          const original = state.document.components.find(
            (c) => c.id === id
          );
          if (!original) return state;

          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );

          const canvasW = state.document.theme.contentWidth;
          const canvasH = state.document.theme.contentHeight;
          const nextX = Math.min(
            original.layout.x + 10,
            Math.max(0, canvasW - original.layout.width)
          );
          const nextY = Math.min(
            original.layout.y + 10,
            Math.max(0, canvasH - original.layout.height)
          );

          const duplicate: BuilderComponent = {
            ...original,
            id: `${original.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            locked: false,
            layout: {
              ...original.layout,
              x: nextX,
              y: nextY,
              zIndex: maxZ + 1,
            },
            props: { ...original.props },
          } as BuilderComponent;

          const document = persistCurrentVariant({
            ...state.document,
            components: [...state.document.components, duplicate],
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: duplicate.id,
            editingComponentId: null,
          };
        }),

      selectComponent: (id) =>
        set({
          selectedComponentId: id,
          selectedEmailColumnId: null,
          selectedEmailContentId: null,
          selectedEmailNestedColumnId: null,
          editingComponentId: null,
        }),

      openEmailTilesInsert: (kind) =>
        set({ emailTilesInsertKind: kind, emailTilesLeftPanelOpen: true }),

      closeEmailTilesInsert: () => set({ emailTilesInsertKind: null }),

      setEmailTilesLeftPanelOpen: (open) =>
        set({
          emailTilesLeftPanelOpen: open,
          ...(open ? {} : { emailTilesInsertKind: null }),
        }),

      openEmailTilesStackInsert: () =>
        set({ emailTilesInsertKind: "stack", emailTilesLeftPanelOpen: true }),

      closeEmailTilesStackInsert: () => set({ emailTilesInsertKind: null }),

      selectEmailContent: (blockId, columnId, contentId, nestedColumnId) =>
        set({
          selectedComponentId: blockId,
          selectedEmailColumnId: columnId,
          selectedEmailContentId: contentId,
          selectedEmailNestedColumnId: nestedColumnId ?? null,
          editingComponentId: null,
        }),

      selectEmailColumn: (blockId, columnId) =>
        set({
          selectedComponentId: blockId,
          selectedEmailColumnId: columnId,
          selectedEmailContentId: null,
          selectedEmailNestedColumnId: null,
          editingComponentId: null,
        }),

      selectEmailNestedColumn: (
        blockId,
        columnId,
        structureContentId,
        nestedColumnId
      ) =>
        set({
          selectedComponentId: blockId,
          selectedEmailColumnId: columnId,
          selectedEmailContentId: structureContentId,
          selectedEmailNestedColumnId: nestedColumnId,
          editingComponentId: null,
        }),

      clearEmailContentSelection: () =>
        set({
          selectedEmailColumnId: null,
          selectedEmailContentId: null,
          selectedEmailNestedColumnId: null,
        }),

      setEditingComponent: (id) =>
        set({
          editingComponentId: id,
          ...(id ? { selectedComponentId: id } : {}),
        }),

      toggleLock: (id) =>
        set((state) => {
          if (!state.document.components.some((c) => c.id === id)) {
            return state;
          }

          const document = persistCurrentVariant({
            ...state.document,
            components: state.document.components.map((component) =>
              component.id === id
                ? { ...component, locked: !component.locked }
                : component
            ),
          });

          return {
            ...pushHistory(state),
            document,
            editingComponentId:
              state.editingComponentId === id
                ? null
                : state.editingComponentId,
          };
        }),

      checkpointHistory: () =>
        set((state) => ({
          ...pushHistory(state),
        })),

      updateComponent: (id, props, options) =>
        set((state) => {
          const target = state.document.components.find((c) => c.id === id);
          if (!target || target.locked) return state;

          const nextComponents = state.document.components.map((component) =>
            component.id === id
              ? ({
                  ...component,
                  props: { ...component.props, ...props },
                } as BuilderComponent)
              : component
          );

          const document = persistCurrentVariant({
            ...state.document,
            components: nextComponents,
          });

          // Keep Image library label in sync when Alt is edited on a canvas image.
          let sessionImages = state.sessionImages;
          if (
            target.type === "image" &&
            typeof props.alt === "string" &&
            props.alt.trim()
          ) {
            const src = target.props.src;
            const nextName = props.alt.trim();
            sessionImages = state.sessionImages.map((image) =>
              image.src === src ? { ...image, name: nextName } : image
            );
          }

          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document,
            sessionImages,
          };
        }),

      updateLayout: (id, layout, options) =>
        set((state) => {
          const target = state.document.components.find((c) => c.id === id);
          if (!target || target.locked) return state;

          const document = persistCurrentVariant({
            ...state.document,
            components: state.document.components.map((component) =>
              component.id === id
                ? {
                    ...component,
                    layout: { ...component.layout, ...layout },
                  }
                : component
            ),
          });

          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document,
          };
        }),

      updateEmailDadCard: (id, patch, options) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          const index = boxes.findIndex((box) =>
            dadBoxCards(box).some((card) => card.id === id)
          );
          if (index < 0) return state;
          const current = boxes[index];
          const nextBox: EmailDadBox = {
            ...current,
            cards: dadBoxCards(current).map((card) =>
              card.id === id ? { ...card, ...patch, id: card.id } : card
            ),
          };
          const next = boxes.map((box, item) => (item === index ? nextBox : box));
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: withActiveDadBoxes(base, next),
          };
        }),

      addEmailDadCard: () =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          const box = createEmailDadBox(dadMailWidth(base), 600);
          return {
            ...pushHistory(state),
            document: withActiveDadBoxes(base, [...boxes, box]),
            selectedComponentId: box.cards[0]?.id ?? null,
          };
        }),

      addEmailDadCardInBox: (boxId, rect) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          const index = boxes.findIndex((box) => box.id === boxId);
          if (index < 0) return state;
          const card = {
            ...createEmailDadCard(rect.width, rect.height),
            x: rect.x,
            y: rect.y,
          };
          const next = boxes.map((box, item) =>
            item === index
              ? { ...box, cards: [...dadBoxCards(box), card] }
              : { ...box, cards: dadBoxCards(box) }
          );
          return {
            ...pushHistory(state),
            document: withActiveDadBoxes(base, next),
            selectedComponentId: card.id,
          };
        }),

      placeEmailDadCard: (cardId, boxId, rect) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          let moving: EmailDadCard | undefined;
          const stripped = boxes.map((box) => {
            const cards = dadBoxCards(box);
            const found = cards.find((card) => card.id === cardId);
            if (found) moving = found;
            return { ...box, cards: cards.filter((card) => card.id !== cardId) };
          });
          if (!moving) return state;
          const index = stripped.findIndex((box) => box.id === boxId);
          if (index < 0) return state;
          const card = { ...moving, ...rect, id: moving.id };
          const next = stripped.map((box, item) =>
            item === index ? { ...box, cards: [...box.cards, card] } : box
          );
          return {
            ...pushHistory(state),
            document: withActiveDadBoxes(base, next),
            selectedComponentId: card.id,
          };
        }),

      updateEmailDadBox: (id, patch, options) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          if (!boxes.some((box) => box.id === id)) return state;
          const next = boxes.map((box) =>
            box.id === id
              ? {
                  ...box,
                  height: patch.height ?? box.height,
                  cards: dadBoxCards(box),
                  ...("pieces" in patch ? { pieces: patch.pieces } : {}),
                }
              : { ...box, cards: dadBoxCards(box) }
          );
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: withActiveDadBoxes(base, next),
          };
        }),

      addEmailDadBox: (anchorCardId, side, source) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          const box = source
            ? cloneDadBox(source)
            : createEmailDadBox(dadMailWidth(base), 600);
          const index = boxes.findIndex(
            (item) =>
              item.id === anchorCardId ||
              dadBoxCards(item).some((card) => card.id === anchorCardId)
          );
          const insertAt =
            index < 0
              ? boxes.length
              : side === "above"
                ? index
                : index + 1;
          const next = [
            ...boxes.slice(0, insertAt),
            box,
            ...boxes.slice(insertAt),
          ];
          return {
            ...pushHistory(state),
            document: withActiveDadBoxes(base, next),
            selectedComponentId: box.cards[0]?.id ?? null,
          };
        }),

      removeEmailDadBox: (id) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          if (!boxes.some((box) => box.id === id)) return state;
          const next = boxes.filter((box) => box.id !== id);
          return {
            ...pushHistory(state),
            document: withActiveDadBoxes(base, next),
            selectedComponentId: null,
          };
        }),

      removeEmailDadCard: (id) =>
        set((state) => {
          const base = ensureDocumentPages(state.document);
          const page = base.pages.find((item) => item.id === base.activePageId);
          if (!page) return state;
          const boxes = ensureDadBoxes(page);
          const index = boxes.findIndex((box) =>
            dadBoxCards(box).some((card) => card.id === id)
          );
          if (index < 0) return state;
          const current = boxes[index];
          const remaining = dadBoxCards(current).filter((card) => card.id !== id);
          const next = boxes.map((box, item) =>
            item === index ? { ...box, cards: remaining } : { ...box, cards: dadBoxCards(box) }
          );
          return {
            ...pushHistory(state),
            document: withActiveDadBoxes(base, next),
            selectedComponentId:
              state.selectedComponentId === id ? null : state.selectedComponentId,
          };
        }),

      setAssetType: (assetType, options) =>
        set((state) => {
          const defaults = canvasSizeFor(assetType);
          const width = Math.max(
            1,
            Math.round(options?.width ?? defaults.width)
          );
          const height = Math.max(
            1,
            Math.round(options?.height ?? defaults.height)
          );
          const label = assetTypeLabel(assetType);
          const id = createUniqueAssetId();
          const pages: BuilderPage[] =
            assetType === "email"
              ? state.document.pages.map((page) => ({
                  ...stripEmailFields(page),
                  components: [],
                  emailBlocks: createDefaultEmailStructureBlocks(),
                }))
              : assetType === "email-tiles" || assetType === "email-dnd"
                ? state.document.pages.map((page) => ({
                    ...stripEmailFields(page),
                    components: [],
                    emailTileTree:
                      assetType === "email-dnd"
                        ? createEmailDndTree()
                        : createDefaultEmailTileTree(),
                  }))
                : assetType === "email-dad"
                  ? state.document.pages.map((page) => {
                      const boxes = syncDadBoxes(
                        createDefaultEmailDadBoxes(width),
                        width
                      );
                      return {
                        ...stripEmailFields(page),
                        components: [],
                        emailDadBoxes: boxes,
                        emailDadCards: flattenDadCards(boxes),
                      };
                    })
                : state.document.pages.map((page) => ({
                    ...stripEmailFields(page),
                    components: page.components,
                  }));

          const activePage =
            pages.find((p) => p.id === state.document.activePageId) ?? pages[0];
          const defaultBlock =
            assetType === "email"
              ? activePage?.emailBlocks?.[0]
              : null;
          const defaultSection =
            defaultBlock?.type === "structure"
              ? defaultBlock.columns[0]
              : null;
          const defaultTileId =
            assetType === "email-tiles"
              ? findFirstChooseContentTileId(createDefaultEmailTileTree())
              : null;

          const document = persistCurrentVariant({
            ...state.document,
            id,
            assetType,
            name: `New ${label}`,
            pages,
            activePageId: activePage?.id ?? state.document.activePageId,
            components: [],
            theme: {
              ...state.document.theme,
              contentWidth: width,
              contentHeight: height,
            },
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: defaultBlock?.id ?? defaultTileId,
            selectedEmailColumnId: defaultSection?.id ?? null,
            selectedEmailContentId: null,
            selectedEmailNestedColumnId: null,
            editingComponentId: null,
          };
        }),

      convertAssetType: (assetType) =>
        set((state) => {
          if (state.document.assetType === assetType) return state;
          const defaults = canvasSizeFor(assetType);
          const pages: BuilderPage[] =
            assetType === "email"
              ? state.document.pages.map((page) => {
                  const existing = page.emailBlocks ?? [];
                  const base = stripEmailFields(page);
                  return {
                    ...base,
                    emailBlocks:
                      existing.length > 0
                        ? existing
                        : createDefaultEmailStructureBlocks(),
                  };
                })
              : assetType === "email-tiles" || assetType === "email-dnd"
                ? state.document.pages.map((page) => {
                    const existing = page.emailTileTree;
                    const base = stripEmailFields(page);
                    return {
                      ...base,
                      emailTileTree: existing
                        ? normalizeEmailTileTree(existing)
                        : assetType === "email-dnd"
                          ? createEmailDndTree()
                          : createDefaultEmailTileTree(),
                    };
                  })
                : assetType === "email-dad"
                  ? state.document.pages.map((page) => {
                      const boxes = syncDadBoxes(
                        ensureDadBoxes(page),
                        defaults.width
                      );
                      return {
                        ...stripEmailFields(page),
                        emailDadBoxes: boxes,
                        emailDadCards: flattenDadCards(boxes),
                      };
                    })
                : state.document.pages.map((page) => stripEmailFields(page));

          const activePage =
            pages.find((p) => p.id === state.document.activePageId) ?? pages[0];
          const defaultBlock =
            assetType === "email"
              ? activePage?.emailBlocks?.[0]
              : null;
          const defaultSection =
            defaultBlock?.type === "structure"
              ? defaultBlock.columns[0]
              : null;
          const defaultTileId =
            assetType === "email-tiles" && activePage?.emailTileTree
              ? findFirstChooseContentTileId(
                  normalizeEmailTileTree(activePage.emailTileTree)
                )
              : assetType === "email-tiles"
                ? findFirstChooseContentTileId(createDefaultEmailTileTree())
                : null;

          return {
            ...pushHistory(state),
            document: persistCurrentVariant({
              ...state.document,
              assetType,
              pages,
              activePageId: activePage?.id ?? state.document.activePageId,
              components: activePage?.components ?? state.document.components,
              theme: {
                ...state.document.theme,
                contentWidth: defaults.width,
                contentHeight: defaults.height,
              },
            }),
            selectedComponentId: defaultBlock?.id ?? defaultTileId,
            selectedEmailColumnId: defaultSection?.id ?? null,
            selectedEmailContentId: null,
            selectedEmailNestedColumnId: null,
            editingComponentId: null,
          };
        }),

      setName: (name, options) =>
        set((state) => {
          if (state.document.name === name) return state;
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: { ...state.document, name },
          };
        }),

      syncIdentityFromMetadata: (fields) =>
        set((state) => {
          const name = fields.name?.trim();
          const language = fields.language?.trim();
          const region = fields.region?.trim();
          const next = {
            ...state.document,
            ...(name ? { name } : {}),
            ...(language ? { language } : {}),
            ...(region ? { region } : {}),
          };
          if (
            next.name === state.document.name &&
            next.language === state.document.language &&
            next.region === state.document.region
          ) {
            return state;
          }
          return { document: next };
        }),

      updateTheme: (theme, options) =>
        set((state) => ({
          ...(shouldRecord(options) ? pushHistory(state) : {}),
          document: persistCurrentVariant({
            ...state.document,
            theme: { ...state.document.theme, ...theme },
          }),
        })),

      setEmailTemplateWidth: (width, options) =>
        set((state) => {
          const nextWidth = clampEmailTemplateWidth(width);
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (!page.emailBlocks) return page;
            const emailBlocks = clampEmailBlockWidthsToTemplate(
              page.emailBlocks,
              nextWidth
            );
            const changed = emailBlocks.some(
              (block, index) => block !== page.emailBlocks![index]
            );
            return changed ? { ...page, emailBlocks } : page;
          });
          const themeSame =
            clampEmailTemplateWidth(flushed.theme.contentWidth) === nextWidth;
          const pagesSame = pages.every(
            (page, index) => page === flushed.pages[index]
          );
          if (themeSame && pagesSame) return state;
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({
              ...flushed,
              pages,
              theme: { ...flushed.theme, contentWidth: nextWidth },
            }),
          };
        }),

      bringForward: (id) =>
        set((state) => {
          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );
          const component = state.document.components.find(
            (c) => c.id === id
          );
          if (!component || component.layout.zIndex >= maxZ) {
            return state;
          }

          return {
            ...pushHistory(state),
            document: persistCurrentVariant({
              ...state.document,
              components: state.document.components.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      layout: {
                        ...item.layout,
                        zIndex: Math.min(maxZ, item.layout.zIndex + 1),
                      },
                    }
                  : item
              ),
            }),
          };
        }),

      sendBackward: (id) =>
        set((state) => {
          const component = state.document.components.find(
            (c) => c.id === id
          );
          if (!component || component.layout.zIndex <= 1) {
            return state;
          }

          return {
            ...pushHistory(state),
            document: persistCurrentVariant({
              ...state.document,
              components: state.document.components.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      layout: {
                        ...item.layout,
                        zIndex: Math.max(1, item.layout.zIndex - 1),
                      },
                    }
                  : item
              ),
            }),
          };
        }),

      bringToFront: (id) =>
        set((state) => {
          const component = state.document.components.find(
            (c) => c.id === id
          );
          if (!component) return state;

          const maxZ = Math.max(
            0,
            ...state.document.components.map((c) => c.layout.zIndex)
          );
          if (component.layout.zIndex === maxZ) return state;

          return {
            ...pushHistory(state),
            document: persistCurrentVariant({
              ...state.document,
              components: state.document.components.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      layout: { ...item.layout, zIndex: maxZ + 1 },
                    }
                  : item
              ),
            }),
          };
        }),

      sendToBack: (id) =>
        set((state) => {
          const component = state.document.components.find(
            (c) => c.id === id
          );
          if (!component || component.layout.zIndex <= 1) {
            return state;
          }

          return {
            ...pushHistory(state),
            document: persistCurrentVariant({
              ...state.document,
              components: state.document.components.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      layout: { ...item.layout, zIndex: 1 },
                    }
                  : item
              ),
            }),
          };
        }),

      switchVariant: (region, language) =>
        set((state) => {
          if (
            state.document.region === region &&
            state.document.language === language
          ) {
            return state;
          }

          const saved = persistCurrentVariant(state.document);
          const nextKey = variantKey(region, language);
          const baseKey = variantKey("US", "English");
          const existing = saved.variants[nextKey];
          const baseVariant = saved.variants[baseKey];
          const nextPages = deepClonePages(
            existing?.pages?.length
              ? existing.pages
              : baseVariant?.pages?.length
                ? baseVariant.pages
                : saved.pages
          );
          const activePageId = nextPages.some(
            (page) => page.id === saved.activePageId
          )
            ? saved.activePageId
            : nextPages[0].id;
          const active =
            nextPages.find((page) => page.id === activePageId) ?? nextPages[0];

          const document: BuilderDocument = persistCurrentVariant({
            ...saved,
            region,
            language,
            pages: nextPages,
            activePageId,
            components: deepCloneComponents(active.components),
          });

          return {
            ...pushHistory(state),
            document,
            selectedComponentId: null,
          };
        }),

      setActivePage: (pageId) =>
        set((state) => {
          const current = ensureDocumentPages(state.document);
          if (current.activePageId === pageId) return state;
          if (!current.pages.some((page) => page.id === pageId)) {
            return state;
          }
          const document = persistCurrentVariant(
            setActivePageOnDocument(current, pageId)
          );
          return {
            document,
            selectedComponentId: null,
            editingComponentId: null,
          };
        }),

      addPage: (placement = "below") =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const page = createEmptyPage(nextPageName(flushed.pages));
          page.id = createPageId();
          if (flushed.assetType === "email") {
            page.emailBlocks = createDefaultEmailStructureBlocks();
          }
          if (flushed.assetType === "email-tiles") {
            page.emailTileTree = createDefaultEmailTileTree();
          }
          if (flushed.assetType === "email-dnd") {
            page.emailTileTree = createEmailDndTree();
          }
          if (flushed.assetType === "email-dad") {
            const boxes = syncDadBoxes(
              createDefaultEmailDadBoxes(flushed.theme.contentWidth),
              flushed.theme.contentWidth
            );
            page.emailDadBoxes = boxes;
            page.emailDadCards = flattenDadCards(boxes);
          }
          const activeIndex = Math.max(
            0,
            flushed.pages.findIndex((p) => p.id === flushed.activePageId)
          );
          const insertAt = insertIndexForPlacement(activeIndex, placement);
          const pages = [
            ...flushed.pages.slice(0, insertAt),
            page,
            ...flushed.pages.slice(insertAt),
          ];
          const document = persistCurrentVariant({
            ...flushed,
            pages,
            activePageId: page.id,
            pageArrangement: arrangementForPlacement(placement),
            components: [],
          });
          const defaultBlock = page.emailBlocks?.[0];
          const defaultSection =
            defaultBlock?.type === "structure"
              ? defaultBlock.columns[0]
              : null;
          return {
            ...pushHistory(state),
            document,
            selectedComponentId: defaultBlock?.id ?? null,
            selectedEmailColumnId: defaultSection?.id ?? null,
            selectedEmailContentId: null,
            selectedEmailNestedColumnId: null,
            editingComponentId: null,
          };
        }),

      setPageArrangement: (arrangement) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          if (
            (flushed.pageArrangement ?? "vertical") === arrangement
          ) {
            return state;
          }
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({
              ...flushed,
              pageArrangement: arrangement,
            }),
          };
        }),

      duplicatePage: (pageId) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const sourceId = pageId ?? flushed.activePageId;
          const source = flushed.pages.find((page) => page.id === sourceId);
          if (!source) return state;
          const dadCopy =
            flushed.assetType === "email-dad"
              ? syncDadBoxes(
                  ensureDadBoxes(source).map(cloneDadBox),
                  Math.max(140, Math.round(flushed.theme.contentWidth || 600))
                )
              : undefined;
          const copy: typeof source = {
            id: createPageId(),
            name: nextPageName(flushed.pages),
            components: deepCloneComponents(source.components),
            emailBlocks: source.emailBlocks
              ? (JSON.parse(JSON.stringify(source.emailBlocks)) as typeof source.emailBlocks)
              : undefined,
            emailTileTree: source.emailTileTree
              ? (JSON.parse(
                  JSON.stringify(source.emailTileTree)
                ) as typeof source.emailTileTree)
              : undefined,
            emailDadBoxes: dadCopy,
            emailDadCards: dadCopy ? flattenDadCards(dadCopy) : undefined,
          };
          const index = flushed.pages.findIndex((page) => page.id === sourceId);
          const pages = [
            ...flushed.pages.slice(0, index + 1),
            copy,
            ...flushed.pages.slice(index + 1),
          ];
          const document = persistCurrentVariant({
            ...flushed,
            pages,
            activePageId: copy.id,
            components: deepCloneComponents(copy.components),
          });
          return {
            ...pushHistory(state),
            document,
            selectedComponentId: null,
            editingComponentId: null,
          };
        }),

      renamePage: (pageId, name) =>
        set((state) => {
          const trimmed = name.trim() || "Page";
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const document = persistCurrentVariant({
            ...flushed,
            pages: flushed.pages.map((page) =>
              page.id === pageId ? { ...page, name: trimmed } : page
            ),
          });
          return {
            ...pushHistory(state),
            document,
          };
        }),

      removePage: (pageId) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          if (flushed.pages.length <= 1) return state;
          const pages = flushed.pages.filter((page) => page.id !== pageId);
          if (pages.length === flushed.pages.length) return state;
          const activePageId =
            flushed.activePageId === pageId
              ? pages[Math.max(0, flushed.pages.findIndex((p) => p.id === pageId) - 1)]
                  ?.id ?? pages[0].id
              : flushed.activePageId;
          const active =
            pages.find((page) => page.id === activePageId) ?? pages[0];
          const document = persistCurrentVariant({
            ...flushed,
            pages,
            activePageId: active.id,
            components: deepCloneComponents(active.components),
          });
          return {
            ...pushHistory(state),
            document,
            selectedComponentId: null,
            editingComponentId: null,
          };
        }),

      setPreviewMode: (value) =>
        set({
          previewMode: value,
          commentMode: value ? get().commentMode : false,
          commentToolActive:
            value && get().commentMode ? get().commentToolActive : false,
          selectedComponentId: null,
          selectedEmailColumnId: null,
          selectedEmailContentId: null,
          selectedEmailNestedColumnId: null,
          editingComponentId: null,
          emailTilesInsertKind: null,
          emailTilesLeftPanelOpen: false,
        }),

      setCommentMode: (value) =>
        set({
          commentMode: value,
          commentToolActive: value,
          previewMode: value ? true : get().previewMode,
          selectedComponentId: null,
          selectedEmailColumnId: null,
          selectedEmailContentId: null,
          selectedEmailNestedColumnId: null,
          editingComponentId: null,
          emailTilesInsertKind: null,
          emailTilesLeftPanelOpen: false,
        }),

      setCommentToolActive: (value) => set({ commentToolActive: value }),

      addEmailBlock: (type, index) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const block = createEmailBlock(type);
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId) return page;
            const current = page.emailBlocks ? [...page.emailBlocks] : [];
            const at =
              typeof index === "number"
                ? Math.max(0, Math.min(current.length, index))
                : current.length;
            current.splice(at, 0, block);
            return { ...page, emailBlocks: current };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: block.id,
            selectedEmailColumnId: null,
            selectedEmailContentId: null,
            selectedEmailNestedColumnId: null,
          };
        }),

      addEmailStructure: (presetId, index) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const block = createStructureFromPreset(presetId);
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId) return page;
            const current = page.emailBlocks ? [...page.emailBlocks] : [];
            const at =
              typeof index === "number"
                ? Math.max(0, Math.min(current.length, index))
                : current.length;
            current.splice(at, 0, block);
            return { ...page, emailBlocks: current };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: block.id,
            selectedEmailColumnId: null,
            selectedEmailContentId: null,
            selectedEmailNestedColumnId: null,
          };
        }),

      updateEmailBlock: (id, patch, options) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const templateWidth = clampEmailTemplateWidth(
            flushed.theme.contentWidth
          );
          const patchWidth = (patch as { width?: number }).width;
          let nextPatch = patch;
          if (typeof patchWidth === "number" && Number.isFinite(patchWidth)) {
            nextPatch = {
              ...patch,
              width: Math.max(
                40,
                Math.min(templateWidth, Math.round(patchWidth))
              ),
            } as Partial<EmailBlock>;
          }
          let changed = false;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailBlocks) {
              return page;
            }
            const emailBlocks = page.emailBlocks.map((block) => {
              if (block.id !== id) return block;
              changed = true;
              return {
                ...block,
                ...nextPatch,
                id: block.id,
                type: block.type,
              } as EmailBlock;
            });
            return { ...page, emailBlocks };
          });
          if (!changed) return state;
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({ ...flushed, pages }),
          };
        }),

      removeEmailBlock: (id) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelectedBlockId: string | null = null;
          let nextSelectedColumnId: string | null = null;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailBlocks) {
              return page;
            }
            const remaining = page.emailBlocks.filter((block) => block.id !== id);
            const emailBlocks =
              remaining.length > 0
                ? remaining
                : createDefaultEmailStructureBlocks();
            const focus = emailBlocks[0];
            if (focus) {
              nextSelectedBlockId = focus.id;
              nextSelectedColumnId =
                focus.type === "structure" ? focus.columns[0]?.id ?? null : null;
            }
            return { ...page, emailBlocks };
          });
          const clearedSelection = state.selectedComponentId === id;
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: clearedSelection
              ? nextSelectedBlockId
              : state.selectedComponentId,
            ...(clearedSelection
              ? {
                  selectedEmailColumnId: nextSelectedColumnId,
                  selectedEmailContentId: null,
                  selectedEmailNestedColumnId: null,
                }
              : {}),
          };
        }),

      moveEmailBlock: (id, direction) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailBlocks) {
              return page;
            }
            const list = [...page.emailBlocks];
            const from = list.findIndex((block) => block.id === id);
            if (from < 0) return page;
            const to = direction === "up" ? from - 1 : from + 1;
            if (to < 0 || to >= list.length) return page;
            const [item] = list.splice(from, 1);
            list.splice(to, 0, item);
            return { ...page, emailBlocks: list };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
          };
        }),

      duplicateEmailBlock: (id) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let newId: string | null = null;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailBlocks) {
              return page;
            }
            const list = [...page.emailBlocks];
            const index = list.findIndex((block) => block.id === id);
            if (index < 0) return page;
            const source = list[index];
            const copy = {
              ...JSON.parse(JSON.stringify(source)),
              id: createEmailBlockId(source.type),
            } as EmailBlock;
            newId = copy.id;
            list.splice(index + 1, 0, copy);
            return { ...page, emailBlocks: list };
          });
          if (!newId) return state;
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: newId,
          };
        }),

      setEmailTileTree: (tree, options) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) =>
            page.id === flushed.activePageId
              ? { ...page, emailTileTree: normalizeEmailTileTree(tree) }
              : page
          );
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({ ...flushed, pages }),
            ...(options?.selectId !== undefined
              ? { selectedComponentId: options.selectId }
              : {}),
          };
        }),

      hydrateEmailTileTree: () =>
        set((state) => {
          if (state.document.assetType !== "email-tiles") return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const page =
            flushed.pages.find((p) => p.id === flushed.activePageId) ??
            flushed.pages[0];
          const raw = page?.emailTileTree;
          if (!raw) {
            const fresh = createDefaultEmailTileTree();
            const pages = flushed.pages.map((p) =>
              p.id === flushed.activePageId
                ? { ...p, emailTileTree: fresh }
                : p
            );
            return {
              document: persistCurrentVariant({ ...flushed, pages }),
              selectedComponentId: findFirstChooseContentTileId(fresh),
            };
          }

          const hadStarter = emailTileTreeHasStarterCopy(raw);
          const contents = (() => {
            try {
              return flattenEmailTileContents(raw);
            } catch {
              return [];
            }
          })();
          // Solo legacy starter → hard reset to Block→Column→Stack + Choose content
          const soloStarter =
            hadStarter &&
            contents.length === 1 &&
            contents[0]?.tile.type === "text" &&
            contents[0].tile.text.trim() === "Add your copy";

          const next = soloStarter
            ? createDefaultEmailTileTree()
            : normalizeEmailTileTree(raw);
          const chooseId = findFirstChooseContentTileId(next);
          const hasSelection = state.selectedComponentId != null;
          const selectionOk = Boolean(
            state.selectedComponentId &&
              findEmailTile(next, state.selectedComponentId)
          );
          const fallbackId =
            chooseId ?? findFirstEmailTileContentId(next);
          const selectId = selectionOk
            ? state.selectedComponentId
            : fallbackId;

          const changed =
            soloStarter ||
            hadStarter ||
            JSON.stringify(raw) !== JSON.stringify(next);

          if (!changed) {
            // Preserve intentional empty selection (e.g. entering Design).
            if (!hasSelection) return state;
            if (
              chooseId &&
              (!selectionOk || state.selectedComponentId !== chooseId) &&
              contents.length <= 1
            ) {
              return { selectedComponentId: chooseId };
            }
            if (!selectionOk && fallbackId) {
              return { selectedComponentId: fallbackId };
            }
            return state;
          }

          const pages = flushed.pages.map((p) =>
            p.id === flushed.activePageId
              ? { ...p, emailTileTree: next }
              : p
          );
          return {
            document: persistCurrentVariant({ ...flushed, pages }),
            // Don't invent a selection when the user cleared it.
            selectedComponentId: hasSelection ? selectId : null,
          };
        }),

      updateEmailTile: (id, patch, options) => {
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            return {
              ...page,
              emailTileTree: updateEmailTileNode(
                page.emailTileTree,
                id,
                patch
              ),
            };
          });
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({ ...flushed, pages }),
          };
        });
        // No-op unless this id is an icon tile (safe for all content patches).
        queueMicrotask(() => bakeIconSvgForTile(get, set, id));
      },

      replaceEmailTileContentType: (id, type) => {
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            return {
              ...page,
              emailTileTree: replaceEmailTileType(
                page.emailTileTree,
                id,
                type
              ),
            };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: id,
          };
        });
        if (type === "icon") {
          queueMicrotask(() => bakeIconSvgForTile(get, set, id));
        }
      },

      applyEmailTileIcon: (id, opts) => {
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            return {
              ...page,
              emailTileTree: applyEmailTileIconInTree(
                page.emailTileTree,
                id,
                opts
              ),
            };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: id,
          };
        });
        queueMicrotask(() => bakeIconSvgForTile(get, set, id));
      },

      splitSelectedEmailTile: (side, tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = selectedId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = splitEmailTile(
              page.emailTileTree,
              selectedId,
              side
            );
            nextSelected = result.newTileId ?? selectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      insertFullWidthEmailTileRow: (side, tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = selectedId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = insertFullWidthRow(
              page.emailTileTree,
              selectedId,
              side
            );
            nextSelected = result.newTileId ?? selectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      insertEmailTileStack: (side, tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = selectedId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = insertEmailTileStackInTree(
              page.emailTileTree,
              selectedId,
              side
            );
            nextSelected = result.newTileId ?? selectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      insertEmailTileStackSibling: (side, tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = selectedId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = insertEmailTileStackSiblingInTree(
              page.emailTileTree,
              selectedId,
              side
            );
            nextSelected = result.newTileId ?? selectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      insertEmailTileStackBand: (side, tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = selectedId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = insertEmailTileStackBandInTree(
              page.emailTileTree,
              selectedId,
              side
            );
            nextSelected = result.newTileId ?? selectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      insertEmailTileStackRow: (side = "below", tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = selectedId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = insertEmailTileStackRowInTree(
              page.emailTileTree,
              selectedId,
              side
            );
            nextSelected = result.newTileId ?? selectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      insertEmailBlockTemplate: (templateBlock, tileId) =>
        set((state) => {
          const anchorId =
            tileId === undefined ? state.selectedComponentId : tileId;
          console.log("[BlockTemplateInsert] store.insertEmailBlockTemplate", {
            tileId,
            anchorId,
            blockId: templateBlock?.id,
            blockKind: templateBlock?.kind,
            activePageId: state.document.activePageId,
          });
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected = state.selectedComponentId;
          let didInsert = false;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              console.log("[BlockTemplateInsert] skip page", {
                pageId: page.id,
                hasTree: Boolean(page.emailTileTree),
              });
              return page;
            }
            const beforeCount =
              page.emailTileTree.kind === "split"
                ? page.emailTileTree.children.length
                : 1;
            const result = insertEmailBlockTemplateInTree(
              page.emailTileTree,
              anchorId,
              templateBlock
            );
            const afterCount =
              result.tree.kind === "split" ? result.tree.children.length : 1;
            didInsert = true;
            console.log("[BlockTemplateInsert] tree insert result", {
              pageId: page.id,
              beforeCount,
              afterCount,
              newTileId: result.newTileId,
              changed: beforeCount !== afterCount || result.newTileId != null,
            });
            nextSelected = result.newTileId ?? state.selectedComponentId;
            return { ...page, emailTileTree: result.tree };
          });
          if (!didInsert) {
            console.warn(
              "[BlockTemplateInsert] no active page tree — insert skipped"
            );
          }
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
            emailTilesLeftPanelOpen: false,
            emailTilesInsertKind: null,
          };
        }),

      moveEmailTileSibling: (direction, tileId) =>
        set((state) => {
          const selectedId = tileId ?? state.selectedComponentId;
          if (!selectedId) return state;
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let moved = false;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = reorderEmailTileSiblingInTree(
              page.emailTileTree,
              selectedId,
              direction
            );
            moved = result.moved;
            return { ...page, emailTileTree: result.tree };
          });
          if (!moved) return state;
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: selectedId,
          };
        }),

      resizeEmailTileDivider: (parentId, leftIndex, deltaPct, options) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            return {
              ...page,
              emailTileTree: resizeEmailTilePair(
                page.emailTileTree,
                parentId,
                leftIndex,
                deltaPct,
                { minPct: options?.minPct, snap: options?.snap }
              ),
            };
          });
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({ ...flushed, pages }),
          };
        }),

      setEmailTileWeight: (id, weightPct, options) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            return {
              ...page,
              emailTileTree: setEmailTileWeight(
                page.emailTileTree,
                id,
                weightPct,
                { minPct: options?.minPct }
              ),
            };
          });
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({ ...flushed, pages }),
          };
        }),

      updateEmailTileSplitMeta: (splitId, patch, options) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            return {
              ...page,
              emailTileTree: updateEmailTileSplit(
                page.emailTileTree,
                splitId,
                patch
              ),
            };
          });
          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document: persistCurrentVariant({ ...flushed, pages }),
          };
        }),

      applyEmailTileStarter: (starterId) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          const tree = createEmailTileStarter(starterId as EmailTileStarterId);
          const pages = flushed.pages.map((page) =>
            page.id === flushed.activePageId
              ? { ...page, emailTileTree: tree }
              : page
          );
          const selectId = findFirstEmailTileContentId(tree);
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: selectId,
          };
        }),

      duplicateEmailTileColumn: (id) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let newId: string | null = null;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = duplicateEmailTileColumnInTree(
              page.emailTileTree,
              id
            );
            newId = result.newTileId;
            return { ...page, emailTileTree: result.tree };
          });
          if (!newId) return state;
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: newId,
          };
        }),

      removeEmailTile: (id) =>
        set((state) => {
          const flushed = persistCurrentVariant(
            ensureDocumentPages(state.document)
          );
          let nextSelected: string | null = state.selectedComponentId;
          const pages = flushed.pages.map((page) => {
            if (page.id !== flushed.activePageId || !page.emailTileTree) {
              return page;
            }
            const result = deleteEmailTile(page.emailTileTree, id);
            nextSelected = result.nextSelectedId;
            return { ...page, emailTileTree: result.tree };
          });
          return {
            ...pushHistory(state),
            document: persistCurrentVariant({ ...flushed, pages }),
            selectedComponentId: nextSelected,
          };
        }),

      setEditorMode: (mode) =>
        set((state) => {
          if (mode === "code") {
            return {
              editorMode: mode,
              selectedComponentId: null,
              selectedEmailColumnId: null,
              selectedEmailContentId: null,
              selectedEmailNestedColumnId: null,
              editingComponentId: null,
              emailTilesInsertKind: null,
              emailTilesLeftPanelOpen: false,
            };
          }
          return {
            editorMode: mode,
            selectedComponentId: null,
            selectedEmailColumnId: null,
            selectedEmailContentId: null,
            selectedEmailNestedColumnId: null,
            editingComponentId: null,
            emailTilesInsertKind: null,
            emailTilesLeftPanelOpen: false,
            zoomMode: "fit",
            designFitNonce: state.designFitNonce + 1,
          };
        }),

      prepareDesignView: () =>
        set((state) => ({
          selectedComponentId: null,
          selectedEmailColumnId: null,
          selectedEmailContentId: null,
          selectedEmailNestedColumnId: null,
          editingComponentId: null,
          emailTilesInsertKind: null,
          emailTilesLeftPanelOpen: false,
          zoomMode: "fit",
          designFitNonce: state.designFitNonce + 1,
        })),

      applyDocument: (incoming, options) =>
        set((state) => {
          const document = persistCurrentVariant(
            ensureDocumentPages({
              ...incoming,
              id: state.document.id,
            })
          );
          const selectionStillExists = document.components.some(
            (component) => component.id === state.selectedComponentId
          );

          return {
            ...(shouldRecord(options) ? pushHistory(state) : {}),
            document,
            selectedComponentId: selectionStillExists
              ? state.selectedComponentId
              : null,
          };
        }),

      loadDocument: (incoming) => {
        const document = normalizeDocument({
          ...incoming,
          id: createUniqueAssetId(),
        });

        set({
          document,
          selectedComponentId: null,
          previewMode: false,
          commentMode: false,
          commentToolActive: false,
          editorMode: "design",
          past: [],
          future: [],
          // zoom intentionally preserved
        });
      },

      openSavedDocument: (incoming) => {
        const document = normalizeDocument(incoming);

        set({
          document,
          selectedComponentId: null,
          editingComponentId: null,
          previewMode: false,
          commentMode: false,
          commentToolActive: false,
          editorMode: "design",
          past: [],
          future: [],
        });
      },

      undo: () =>
        set((state) => {
          if (state.past.length === 0) return state;

          const previous = state.past[state.past.length - 1];
          const selectionStillExists = previous.components.some(
            (component) => component.id === state.selectedComponentId
          );

          return {
            document: cloneDocument(previous),
            past: state.past.slice(0, -1),
            future: [
              cloneDocument(state.document),
              ...state.future,
            ].slice(0, MAX_HISTORY),
            selectedComponentId: selectionStillExists
              ? state.selectedComponentId
              : null,
            // zoom, previewMode, editorMode, hydrated unchanged
          };
        }),

      redo: () =>
        set((state) => {
          if (state.future.length === 0) return state;

          const next = state.future[0];
          const selectionStillExists = next.components.some(
            (component) => component.id === state.selectedComponentId
          );

          return {
            document: cloneDocument(next),
            future: state.future.slice(1),
            past: [
              ...state.past,
              cloneDocument(state.document),
            ].slice(-MAX_HISTORY),
            selectedComponentId: selectionStillExists
              ? state.selectedComponentId
              : null,
          };
        }),

      resetBuilder: () =>
        set({
          document: {
            ...cloneDocument(defaultDocument),
            id: PLACEHOLDER_ASSET_ID,
          },
          selectedComponentId: null,
          editingComponentId: null,
          previewMode: false,
          commentMode: false,
          commentToolActive: false,
          editorMode: "design",
          past: [],
          future: [],
          sessionImages: [],
          // zoom preserved
        }),
    }),
    {
      name: "asset-builder-document",
      partialize: (state) => ({
        document: state.document,
        sessionImages: filterPersistableLibraryImages(state.sessionImages),
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.document) {
          state.document = normalizeDocument(state.document);
          if (state.document.assetType === "email-tiles") {
            const pages = (state.document.pages ?? []).map((page) => {
              const raw = page.emailTileTree;
              if (!raw) {
                return {
                  ...page,
                  emailTileTree: createDefaultEmailTileTree(),
                };
              }
              const contents = flattenEmailTileContents(raw);
              const soloStarter =
                emailTileTreeHasStarterCopy(raw) &&
                contents.length === 1 &&
                contents[0]?.tile.type === "text" &&
                contents[0].tile.text.trim() === "Add your copy";
              return {
                ...page,
                emailTileTree: soloStarter
                  ? createDefaultEmailTileTree()
                  : normalizeEmailTileTree(raw),
              };
            });
            state.document = { ...state.document, pages };
            const active =
              pages.find((p) => p.id === state.document.activePageId) ??
              pages[0];
            if (active?.emailTileTree) {
              state.selectedComponentId = findFirstChooseContentTileId(
                active.emailTileTree
              );
            }
          }
          if (
            needsUniqueAssetId(state.document.id) &&
            state.document.assetType
          ) {
            const previousId = state.document.id;
            const nextId = createUniqueAssetId();
            state.document = {
              ...state.document,
              id: nextId,
            };
            queueMicrotask(() => {
              void import("./assetMetadataStore").then(
                ({ useAssetMetadataStore }) => {
                  useAssetMetadataStore
                    .getState()
                    .rekeyDocument(previousId, nextId);
                  useAssetMetadataStore.getState().ensureForDocument({
                    documentId: nextId,
                    title: state.document.name,
                    resourceType: state.document.assetType,
                    language: state.document.language,
                    region: state.document.region,
                  });
                }
              );
            });
          }
        }
        state.sessionImages = filterPersistableLibraryImages(
          state.sessionImages ?? []
        );
        state.setHydrated(true);
      },
    }
  )
);
