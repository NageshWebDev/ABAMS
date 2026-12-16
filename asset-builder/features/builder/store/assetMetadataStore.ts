import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AssetType } from "../types";
import {
  type AssetMetadata,
  createDefaultMetadata,
  isMetadataEqual,
  validateAssetMetadata,
} from "../utils/assetMetadata";

interface AssetMetadataState {
  /** Persisted metadata keyed by builder document id */
  byDocumentId: Record<string, AssetMetadata>;
  drawerOpen: boolean;
  /** Working copy while drawer is open */
  draft: AssetMetadata | null;
  /** Snapshot when drawer opened — for dirty detection */
  draftBaseline: AssetMetadata | null;

  openDrawer: (seed: {
    documentId: string;
    title: string;
    resourceType: AssetType | null;
    language?: string;
    region?: string;
  }) => void;
  closeDrawer: () => void;
  updateDraft: (patch: Partial<AssetMetadata>) => void;
  addDraftTag: (tag: string) => void;
  removeDraftTag: (tag: string) => void;
  /** Persist draft; returns validation errors (empty = success). */
  saveDraft: () => string[];
  isDraftDirty: () => boolean;
  getForDocument: (
    documentId: string,
    seed?: {
      title?: string;
      resourceType?: AssetType | null;
      language?: string;
      region?: string;
    }
  ) => AssetMetadata;
  /** Ensure saved metadata exists for document (e.g. after load). */
  ensureForDocument: (seed: {
    documentId: string;
    title: string;
    resourceType: AssetType | null;
    language?: string;
    region?: string;
  }) => AssetMetadata;
  /** Move metadata from one document id to another (id repair / rename). */
  rekeyDocument: (fromId: string, toId: string) => void;
  clearForDocument: (documentId: string) => void;
  validateForDocument: (documentId: string) => string[];
}

function regionToGeo(region?: string): string {
  switch (region) {
    case "US":
    case "UK":
    case "CA":
      return "NA";
    case "DE":
    case "FR":
      return "EMEA";
    case "IN":
    case "JP":
    case "AU":
      return "APAC";
    default:
      return "NA";
  }
}

export const useAssetMetadataStore = create<AssetMetadataState>()(
  persist(
    (set, get) => ({
      byDocumentId: {},
      drawerOpen: false,
      draft: null,
      draftBaseline: null,

      getForDocument: (documentId, seed) => {
        const existing = get().byDocumentId[documentId];
        if (existing) return existing;
        return createDefaultMetadata({
          assetId: documentId,
          title: seed?.title,
          resourceType: seed?.resourceType,
          language: seed?.language,
          geo: regionToGeo(seed?.region),
        });
      },

      ensureForDocument: (seed) => {
        const existing = get().byDocumentId[seed.documentId];
        if (existing) {
          let next = existing;
          if (existing.assetId !== seed.documentId) {
            next = { ...next, assetId: seed.documentId };
          }
          // Builder asset type is source of truth — keep metadata aligned.
          if (
            seed.resourceType &&
            existing.resourceType !== seed.resourceType
          ) {
            next = {
              ...next,
              resourceType: seed.resourceType,
              updatedAt: new Date().toISOString(),
            };
          }
          if (next !== existing) {
            set((state) => ({
              byDocumentId: {
                ...state.byDocumentId,
                [seed.documentId]: next,
              },
            }));
          }
          return next;
        }
        const created = createDefaultMetadata({
          assetId: seed.documentId,
          title: seed.title,
          resourceType: seed.resourceType,
          language: seed.language,
          geo: regionToGeo(seed.region),
        });
        set((state) => ({
          byDocumentId: {
            ...state.byDocumentId,
            [seed.documentId]: created,
          },
        }));
        return created;
      },

      rekeyDocument: (fromId, toId) => {
        if (!fromId || !toId || fromId === toId) return;
        set((state) => {
          const existing = state.byDocumentId[fromId];
          if (!existing) return state;
          const next = { ...state.byDocumentId };
          delete next[fromId];
          next[toId] = {
            ...existing,
            assetId: toId,
            updatedAt: new Date().toISOString(),
          };
          return { byDocumentId: next };
        });
      },

      openDrawer: (seed) => {
        const current = get().getForDocument(seed.documentId, seed);
        const draft: AssetMetadata = {
          ...current,
          assetId: seed.documentId,
          title: seed.title || current.title,
          // Builder type wins when opening the drawer.
          resourceType:
            seed.resourceType || current.resourceType || current.resourceType,
        };
        set({
          drawerOpen: true,
          draft,
          draftBaseline: JSON.parse(JSON.stringify(draft)) as AssetMetadata,
        });
      },

      closeDrawer: () =>
        set({
          drawerOpen: false,
          draft: null,
          draftBaseline: null,
        }),

      updateDraft: (patch) =>
        set((state) => {
          if (!state.draft) return state;
          return { draft: { ...state.draft, ...patch } };
        }),

      addDraftTag: (tag) => {
        const cleaned = tag.trim();
        if (!cleaned) return;
        set((state) => {
          if (!state.draft) return state;
          if (state.draft.tags.includes(cleaned)) return state;
          return {
            draft: {
              ...state.draft,
              tags: [...state.draft.tags, cleaned],
            },
          };
        });
      },

      removeDraftTag: (tag) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              tags: state.draft.tags.filter((t) => t !== tag),
            },
          };
        }),

      isDraftDirty: () => {
        const { draft, draftBaseline } = get();
        if (!draft || !draftBaseline) return false;
        return !isMetadataEqual(draft, draftBaseline);
      },

      saveDraft: () => {
        const { draft } = get();
        if (!draft) return ["No metadata draft to save."];
        const errors = validateAssetMetadata(draft);
        if (errors.length > 0) return errors;

        const documentId = draft.assetId;
        if (!documentId) {
          return ["Missing asset id — reopen Metadata and try again."];
        }

        const saved: AssetMetadata = {
          ...draft,
          assetId: documentId,
          title: draft.title.trim(),
          updatedAt: new Date().toISOString(),
        };

        set((state) => ({
          byDocumentId: {
            ...state.byDocumentId,
            [documentId]: saved,
          },
          draft: saved,
          draftBaseline: JSON.parse(JSON.stringify(saved)) as AssetMetadata,
        }));

        return [];
      },

      clearForDocument: (documentId) =>
        set((state) => {
          const next = { ...state.byDocumentId };
          delete next[documentId];
          return { byDocumentId: next };
        }),

      validateForDocument: (documentId) => {
        const meta = get().byDocumentId[documentId];
        if (!meta) {
          return [
            "Asset title is required.",
            "Language is required.",
            "Usage rights is required.",
          ];
        }
        return validateAssetMetadata(meta);
      },
    }),
    {
      name: "asset-builder-metadata",
      partialize: (state) => ({
        byDocumentId: state.byDocumentId,
      }),
    }
  )
);
