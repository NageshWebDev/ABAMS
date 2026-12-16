"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

import Builder from "@/features/builder/components/Builder";
import { useBuilderStore } from "@/features/builder/store/builderStore";
import { useSavedDocumentsStore } from "@/features/builder/store/savedDocumentsStore";
import { useAssetMetadataStore } from "@/features/builder/store/assetMetadataStore";
import { needsUniqueAssetId } from "@/features/builder/utils/assetIds";
import { isBuilderDocumentDirty } from "@/features/builder/utils/unsavedChanges";
import { openAssetPackageInBuilder } from "@/features/projects/assetPackages";

/**
 * Edit an asset at /builder/<assetId>.
 * Loads from the Assets library, an open project package, or ?packageId=.
 */
function BuilderAssetPageInner() {
  const params = useParams<{ assetId: string }>();
  const searchParams = useSearchParams();
  const rawId = params.assetId;
  const assetId = typeof rawId === "string" ? decodeURIComponent(rawId) : "";
  const packageIdParam = searchParams.get("packageId");

  const hydrated = useBuilderStore((state) => state.hydrated);
  const documentId = useBuilderStore((state) => state.document.id);
  const assetType = useBuilderStore((state) => state.document.assetType);
  const openSavedDocument = useBuilderStore((state) => state.openSavedDocument);
  const getSaved = useSavedDocumentsStore((state) => state.get);
  const ensureForDocument = useAssetMetadataStore(
    (state) => state.ensureForDocument
  );

  const [libraryReady, setLibraryReady] = useState(() =>
    typeof window === "undefined"
      ? false
      : useSavedDocumentsStore.persist.hasHydrated()
  );
  const [status, setStatus] = useState<"loading" | "ready" | "missing">(
    "loading"
  );

  useEffect(() => {
    if (useSavedDocumentsStore.persist.hasHydrated()) {
      setLibraryReady(true);
      return;
    }
    return useSavedDocumentsStore.persist.onFinishHydration(() => {
      setLibraryReady(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated || !libraryReady) return;

    let cancelled = false;

    const run = async () => {
      if (!assetId || needsUniqueAssetId(assetId)) {
        if (!cancelled) setStatus("missing");
        return;
      }

      const packageId = packageIdParam ? Number(packageIdParam) : NaN;
      const hasPackageId = Number.isFinite(packageId);

      // ?packageId= means Postgres is the source of truth for this session.
      if (hasPackageId) {
        try {
          await openAssetPackageInBuilder(packageId);
          if (!cancelled) setStatus("ready");
          return;
        } catch {
          /* fall through to local / missing */
        }
      }

      const working = useBuilderStore.getState().document;
      if (working.id === assetId && working.assetType) {
        ensureForDocument({
          documentId: assetId,
          title: working.name,
          resourceType: working.assetType,
          language: working.language,
          region: working.region,
        });
        if (!cancelled) setStatus("ready");
        return;
      }

      const doc = getSaved(assetId);
      if (doc) {
        openSavedDocument(doc);
        ensureForDocument({
          documentId: doc.id,
          title: doc.name,
          resourceType: doc.assetType,
          language: doc.language,
          region: doc.region,
        });
        if (!cancelled) setStatus("ready");
        return;
      }

      if (!cancelled) setStatus("missing");
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    hydrated,
    libraryReady,
    assetId,
    documentId,
    assetType,
    packageIdParam,
    getSaved,
    openSavedDocument,
    ensureForDocument,
  ]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isBuilderDocumentDirty()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  if (!hydrated || !libraryReady || status === "loading") {
    return (
      <div className="flex h-screen items-center justify-center bg-app-bg text-sm text-app-muted-fg">
        Loading builder…
      </div>
    );
  }

  if (status === "missing") {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-app-bg px-4 text-center">
        <p className="text-sm font-medium text-app-fg">Asset not found</p>
        <p className="max-w-sm text-sm text-app-muted-fg">
          No asset with id{" "}
          <span className="font-mono text-app-fg-secondary">{assetId || "(empty)"}</span>{" "}
          is available.
        </p>
        <div className="mt-2 flex gap-2">
          <Link
            href="/projects"
            className="rounded-lg bg-app-accent px-3 py-2 text-sm font-medium text-app-accent-fg hover:bg-app-accent-hover"
          >
            Projects
          </Link>
          <Link
            href="/builder"
            className="rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm font-medium text-app-fg-secondary hover:bg-app-hover"
          >
            Create asset
          </Link>
        </div>
      </div>
    );
  }

  return <Builder />;
}

export default function BuilderAssetPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-app-bg text-sm text-app-muted-fg">
          Loading builder…
        </div>
      }
    >
      <BuilderAssetPageInner />
    </Suspense>
  );
}
