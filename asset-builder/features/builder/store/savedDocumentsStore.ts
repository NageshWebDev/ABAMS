import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AssetType, BuilderDocument } from "../types";
import type { AssetMetadata } from "../utils/assetMetadata";
import {
  createUniqueAssetId,
  needsUniqueAssetId,
  PLACEHOLDER_ASSET_ID,
} from "../utils/assetIds";
import { useAssetMetadataStore } from "./assetMetadataStore";

export type SavedAssetListItem = {
  id: string;
  name: string;
  resourceType: AssetType | "";
  region: string;
  language: string;
  geo: string;
  status: string;
  tags: string[];
  pageCount: number;
  createdAt: string;
  updatedAt: string;
};

interface SavedDocumentsState {
  /** Full builder documents keyed by document id */
  byId: Record<string, BuilderDocument>;
  upsert: (document: BuilderDocument) => void;
  remove: (documentId: string) => void;
  get: (documentId: string) => BuilderDocument | null;
  list: () => BuilderDocument[];
}

function cloneDoc(doc: BuilderDocument): BuilderDocument {
  return JSON.parse(JSON.stringify(doc)) as BuilderDocument;
}

export const useSavedDocumentsStore = create<SavedDocumentsState>()(
  persist(
    (set, get) => ({
      byId: {},

      upsert: (document) => {
        if (!document?.id) return;
        set((state) => ({
          byId: {
            ...state.byId,
            [document.id]: cloneDoc(document),
          },
        }));
      },

      remove: (documentId) =>
        set((state) => {
          const next = { ...state.byId };
          delete next[documentId];
          return { byId: next };
        }),

      get: (documentId) => {
        const doc = get().byId[documentId];
        return doc ? cloneDoc(doc) : null;
      },

      list: () => Object.values(get().byId).map(cloneDoc),
    }),
    {
      name: "asset-builder-saved-documents",
      partialize: (state) => ({ byId: state.byId }),
    }
  )
);

/**
 * Persist the working document into the library (Save and exit / New asset).
 * Returns the document actually saved (may have a newly minted id).
 */
export function saveCurrentDocumentToLibrary(
  document: BuilderDocument
): BuilderDocument {
  let doc = document;

  if (needsUniqueAssetId(doc.id)) {
    const previousId = doc.id || PLACEHOLDER_ASSET_ID;
    const id = createUniqueAssetId();
    doc = { ...doc, id };
    useAssetMetadataStore.getState().rekeyDocument(previousId, id);
  }

  useSavedDocumentsStore.getState().upsert(doc);
  useAssetMetadataStore.getState().ensureForDocument({
    documentId: doc.id,
    title: doc.name,
    resourceType: doc.assetType,
    language: doc.language,
    region: doc.region,
  });

  return doc;
}

export { createUniqueAssetId, needsUniqueAssetId, PLACEHOLDER_ASSET_ID };

/** Clone a saved document (+ metadata) into a new library entry. */
export function duplicateSavedAsset(documentId: string): string | null {
  const source = useSavedDocumentsStore.getState().get(documentId);
  if (!source) return null;

  const newId = createUniqueAssetId();
  const baseName =
    source.name.replace(/\s*\(copy\)\s*$/i, "").trim() || "Untitled";
  const copy: BuilderDocument = {
    ...cloneDoc(source),
    id: newId,
    name: `${baseName} (copy)`,
  };
  useSavedDocumentsStore.getState().upsert(copy);

  const sourceMeta =
    useAssetMetadataStore.getState().byDocumentId[documentId];
  const now = new Date().toISOString();

  if (sourceMeta) {
    const titleBase =
      sourceMeta.title.replace(/\s*\(copy\)\s*$/i, "").trim() || baseName;
    const cloned = JSON.parse(JSON.stringify(sourceMeta)) as AssetMetadata;
    useAssetMetadataStore.setState((state) => ({
      byDocumentId: {
        ...state.byDocumentId,
        [newId]: {
          ...cloned,
          assetId: newId,
          title: `${titleBase} (copy)`,
          createdAt: now,
          updatedAt: now,
        },
      },
    }));
  } else {
    useAssetMetadataStore.getState().ensureForDocument({
      documentId: newId,
      title: copy.name,
      resourceType: source.assetType,
      language: source.language,
      region: source.region,
    });
  }

  return newId;
}

/** Remove a saved document and its metadata from the library. */
export function deleteSavedAsset(documentId: string) {
  useSavedDocumentsStore.getState().remove(documentId);
  useAssetMetadataStore.getState().clearForDocument(documentId);
}

function metaFor(
  documentId: string,
  byMeta: Record<string, AssetMetadata>
): AssetMetadata | null {
  return byMeta[documentId] ?? null;
}

/** Join saved documents with metadata for library UIs. */
export function listSavedAssets(
  byId: Record<string, BuilderDocument>,
  byMeta: Record<string, AssetMetadata>
): SavedAssetListItem[] {
  const items: SavedAssetListItem[] = Object.values(byId).map((doc) => {
    const meta = metaFor(doc.id, byMeta);
    const pageCount = Math.max(1, doc.pages?.length ?? 1);
    return {
      id: doc.id,
      name: meta?.title?.trim() || doc.name || "Untitled asset",
      resourceType: meta?.resourceType || doc.assetType || "",
      region: doc.region || meta?.countryMarket || "—",
      language: meta?.language || doc.language || "—",
      geo: meta?.geo || "—",
      status: meta?.status || "draft",
      tags: meta?.tags ?? [],
      pageCount,
      createdAt: meta?.createdAt || "",
      updatedAt: meta?.updatedAt || meta?.createdAt || "",
    };
  });

  return items.sort((a, b) => {
    const aTime = a.updatedAt || a.createdAt;
    const bTime = b.updatedAt || b.createdAt;
    return bTime.localeCompare(aTime);
  });
}

/** Convenience for non-React callers. */
export function getSavedAssetList(): SavedAssetListItem[] {
  return listSavedAssets(
    useSavedDocumentsStore.getState().byId,
    useAssetMetadataStore.getState().byDocumentId
  );
}
