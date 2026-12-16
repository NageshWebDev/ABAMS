import type { BuilderDocument, BuilderPage } from "../types";
import { useBuilderStore } from "../store/builderStore";
import { useSavedDocumentsStore } from "../store/savedDocumentsStore";

function fingerprintPage(page: BuilderPage) {
  return {
    id: page.id,
    name: page.name,
    components: page.components,
    emailBlocks: page.emailBlocks ?? null,
    emailTileTree: page.emailTileTree ?? null,
    emailDadBoxes: page.emailDadBoxes ?? null,
    emailDadCards: page.emailDadCards ?? null,
  };
}

/** Stable compare key for “has the working document diverged from the library?” */
export function documentFingerprint(doc: BuilderDocument): string {
  return JSON.stringify({
    id: doc.id,
    name: doc.name,
    assetType: doc.assetType,
    region: doc.region,
    language: doc.language,
    theme: doc.theme,
    pageArrangement: doc.pageArrangement,
    activePageId: doc.activePageId,
    components: doc.components,
    pages: (doc.pages ?? []).map(fingerprintPage),
    variants: Object.fromEntries(
      Object.entries(doc.variants ?? {}).map(([key, variant]) => [
        key,
        {
          region: variant.region,
          language: variant.language,
          components: variant.components,
          pages: (variant.pages ?? []).map(fingerprintPage),
        },
      ])
    ),
  });
}

function pageHasContent(page: BuilderPage | undefined) {
  if (!page) return false;
  if ((page.components?.length ?? 0) > 0) return true;
  if ((page.emailBlocks?.length ?? 0) > 0) return true;
  if (page.emailTileTree != null) return true;
  if ((page.emailDadBoxes?.length ?? 0) > 0) return true;
  if ((page.emailDadCards?.length ?? 0) > 0) return true;
  return false;
}

/**
 * True when the open builder document differs from the Assets library copy,
 * or is a new asset with edits that have not been saved yet.
 */
export function isBuilderDocumentDirty(): boolean {
  const { document: doc, past } = useBuilderStore.getState();
  if (!doc.assetType) return false;

  const saved = useSavedDocumentsStore.getState().get(doc.id);
  if (!saved) {
    if (past.length > 0) return true;
    if ((doc.components?.length ?? 0) > 0) return true;
    if ((doc.pages ?? []).some(pageHasContent)) return true;
    return false;
  }

  return documentFingerprint(doc) !== documentFingerprint(saved);
}
