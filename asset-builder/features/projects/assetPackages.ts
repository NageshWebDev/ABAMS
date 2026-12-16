import type { AssetType, BuilderDocument } from "@/features/builder/types";
import type { AssetMetadata } from "@/features/builder/utils/assetMetadata";
import { createDefaultMetadata } from "@/features/builder/utils/assetMetadata";
import { buildAbsoluteHtml } from "@/features/builder/utils/exportDocument";
import { useAssetMetadataStore } from "@/features/builder/store/assetMetadataStore";
import { useBuilderStore } from "@/features/builder/store/builderStore";
import { useSavedDocumentsStore } from "@/features/builder/store/savedDocumentsStore";

import {
  createAssetPackage,
  fetchAssetPackage,
  updateAssetPackage,
} from "./api";
import {
  clearProjectAssetContext,
  getProjectAssetContext,
  setProjectAssetContext,
} from "./projectAssetContext";
import type { AssetPackage } from "./types";

/** Rendered HTML snapshot saved as asset.html for download + package preview. */
export function renderDocumentHtml(doc: BuilderDocument): string {
  try {
    // Postgres JSONB rejects U+0000; strip before persisting.
    return buildAbsoluteHtml(doc).replaceAll("\u0000", "");
  } catch {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(
      doc.name || "Asset"
    )}</title></head><body><p>Preview unavailable</p></body></html>`;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function applyMetadataToStore(meta: AssetMetadata) {
  const id = meta.assetId;
  if (!id) return;
  useAssetMetadataStore.setState((state) => ({
    byDocumentId: {
      ...state.byDocumentId,
      [id]: meta,
    },
  }));
}

/** Open a package from the API into the builder stores. */
export async function openAssetPackageInBuilder(
  folderOrFileId: number,
  opts?: { returnFolderId?: number | null }
): Promise<{ documentId: string; packageFolderId: number; projectId: number }> {
  const pkg = await fetchAssetPackage(folderOrFileId);
  return hydrateBuilderFromPackage(pkg, opts);
}

export function hydrateBuilderFromPackage(
  pkg: AssetPackage,
  opts?: { returnFolderId?: number | null }
): {
  documentId: string;
  packageFolderId: number;
  projectId: number;
} {
  const asset = pkg.asset as unknown as BuilderDocument;
  if (!asset?.id || !asset.assetType) {
    throw new Error("Package asset.json is missing id or assetType");
  }

  useBuilderStore.getState().openSavedDocument(asset);
  useSavedDocumentsStore.getState().upsert(asset);

  const metaRaw = pkg.metadata as Partial<AssetMetadata>;
  const meta: AssetMetadata = {
    ...createDefaultMetadata({
      assetId: asset.id,
      title: pkg.name || asset.name,
      resourceType: asset.assetType,
      language: asset.language,
    }),
    ...metaRaw,
    assetId: asset.id,
    title: (metaRaw.title as string) || pkg.name || asset.name,
    resourceType:
      (metaRaw.resourceType as AssetType | "") || asset.assetType || "",
  };
  applyMetadataToStore(meta);

  const existing = getProjectAssetContext();
  // Prefer explicit override; else keep return folder if re-hydrating the same package
  // (e.g. create set parent folder, then builder page reloads the package).
  const returnFolderId =
    opts?.returnFolderId !== undefined
      ? opts.returnFolderId
      : existing?.packageFolderId === pkg.id
        ? existing.returnFolderId
        : pkg.id;

  setProjectAssetContext({
    projectId: pkg.project_id,
    packageFolderId: pkg.id,
    returnFolderId,
  });

  return {
    documentId: asset.id,
    packageFolderId: pkg.id,
    projectId: pkg.project_id,
  };
}

/**
 * Create a new asset package under a project folder (or root),
 * seed the builder, and return ids for navigation.
 */
export async function createProjectAssetPackage(opts: {
  projectId: number;
  parentId: number | null;
  name: string;
  assetType: AssetType;
}): Promise<{ documentId: string; packageFolderId: number }> {
  useBuilderStore.getState().setAssetType(opts.assetType);
  const doc = {
    ...useBuilderStore.getState().document,
    name: opts.name,
  };
  useBuilderStore.setState((state) => ({
    document: { ...state.document, name: opts.name },
  }));

  const meta = useAssetMetadataStore.getState().ensureForDocument({
    documentId: doc.id,
    title: opts.name,
    resourceType: opts.assetType,
    language: doc.language,
    region: doc.region,
  });

  const html = renderDocumentHtml(doc);

  const pkg = await createAssetPackage(opts.projectId, {
    name: opts.name,
    parent_id: opts.parentId,
    asset: doc,
    metadata: meta,
    html,
  });

  useSavedDocumentsStore.getState().upsert(doc);
  setProjectAssetContext({
    projectId: opts.projectId,
    packageFolderId: pkg.id,
    returnFolderId: opts.parentId,
  });

  return { documentId: doc.id, packageFolderId: pkg.id };
}

/** @deprecated Prefer createProjectAssetPackage */
export async function createEmailTilesPackage(opts: {
  projectId: number;
  parentId: number | null;
  name: string;
}): Promise<{ documentId: string; packageFolderId: number }> {
  return createProjectAssetPackage({ ...opts, assetType: "email-tiles" });
}

/** Persist current builder document + metadata into the open project package. */
export async function saveBuilderToProjectPackage(): Promise<boolean> {
  const ctx = getProjectAssetContext();
  if (!ctx) return false;

  let doc = useBuilderStore.getState().document;
  if (!doc.assetType) {
    throw new Error("Cannot save — no asset type selected");
  }

  const meta = useAssetMetadataStore.getState().ensureForDocument({
    documentId: doc.id,
    title: doc.name,
    resourceType: doc.assetType,
    language: doc.language,
    region: doc.region,
  });

  const packageName =
    (typeof meta.title === "string" && meta.title.trim()) ||
    doc.name ||
    "Untitled Asset";

  // Keep folder name in sync with metadata title.
  if (doc.name !== packageName) {
    doc = { ...doc, name: packageName };
    useBuilderStore.setState((state) => ({
      document: { ...state.document, name: packageName },
    }));
  }

  const html = renderDocumentHtml(doc);

  await updateAssetPackage(ctx.packageFolderId, {
    name: packageName,
    asset: doc,
    metadata: { ...meta, title: packageName, assetId: doc.id },
    html,
  });

  useSavedDocumentsStore.getState().upsert(doc);
  return true;
}

export { clearProjectAssetContext, getProjectAssetContext, setProjectAssetContext, projectsReturnHref } from "./projectAssetContext";
