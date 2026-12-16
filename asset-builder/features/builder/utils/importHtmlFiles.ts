import { defaultDocument } from "../store/builderStore";
import { useAssetMetadataStore } from "../store/assetMetadataStore";
import { useSavedDocumentsStore } from "../store/savedDocumentsStore";
import type { AssetType, BuilderDocument } from "../types";
import { createDefaultMetadata } from "../utils/assetMetadata";
import { htmlToDocument } from "../utils/htmlDocumentBridge";
import { variantKey } from "../utils/variants";

export type HtmlImportResult =
  | { ok: true; id: string; name: string }
  | { ok: false; name: string; error: string };

function newId() {
  return `asset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function titleFromFilename(filename: string) {
  return filename.replace(/\.html?$/i, "").trim() || "Imported HTML";
}

function baseDocumentForImport(
  resourceType: AssetType,
  title: string
): BuilderDocument {
  const id = newId();
  const pageId = `page-${Date.now()}`;
  const region = "US";
  const language = "English";
  const key = variantKey(region, language);
  const pages = [
    {
      id: pageId,
      name: "Page 1",
      components: [],
    },
  ];

  return {
    ...JSON.parse(JSON.stringify(defaultDocument)) as BuilderDocument,
    id,
    name: title,
    assetType: resourceType,
    region,
    language,
    pages,
    activePageId: pageId,
    components: [],
    variants: {
      [key]: {
        region,
        language,
        pages: JSON.parse(JSON.stringify(pages)),
        components: [],
      },
    },
  };
}

/** Parse one HTML file and save it to the asset library. */
export async function importHtmlFileToLibrary(
  file: File,
  resourceType: AssetType = "html"
): Promise<HtmlImportResult> {
  const name = titleFromFilename(file.name);

  if (!/\.html?$/i.test(file.name) && file.type && !file.type.includes("html")) {
    return {
      ok: false,
      name: file.name,
      error: "Only .html files are supported.",
    };
  }

  let text = "";
  try {
    text = await file.text();
  } catch {
    return { ok: false, name: file.name, error: "Could not read file." };
  }

  if (!text.trim()) {
    return { ok: false, name: file.name, error: "File is empty." };
  }

  const base = baseDocumentForImport(resourceType, name);
  const result = htmlToDocument(text, base);

  if (!result.ok) {
    const message =
      result.issues.find((issue) => issue.severity === "error")?.message ||
      "HTML could not be imported.";
    return { ok: false, name: file.name, error: message };
  }

  const document: BuilderDocument = {
    ...result.document,
    id: base.id,
    name,
    assetType: resourceType,
  };

  useSavedDocumentsStore.getState().upsert(document);

  const now = new Date().toISOString();
  const meta = {
    ...createDefaultMetadata({
      assetId: document.id,
      title: name,
      resourceType,
      language: document.language,
      geo: "NA",
    }),
    usageRights: "Internal only",
    status: "Draft",
    createdAt: now,
    updatedAt: now,
  };

  useAssetMetadataStore.setState((state) => ({
    byDocumentId: {
      ...state.byDocumentId,
      [document.id]: meta,
    },
  }));

  return { ok: true, id: document.id, name };
}

export async function importHtmlFilesToLibrary(
  files: FileList | File[],
  resourceType: AssetType = "html"
): Promise<HtmlImportResult[]> {
  const list = Array.from(files);
  const results: HtmlImportResult[] = [];
  for (const file of list) {
    results.push(await importHtmlFileToLibrary(file, resourceType));
  }
  return results;
}
