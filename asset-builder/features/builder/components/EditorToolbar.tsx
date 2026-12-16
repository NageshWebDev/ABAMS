"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  Code2,
  Download,
  Eye,
  MessageCircle,
  LogOut,
  Pencil,
  Save,
  ScrollText,
} from "lucide-react";

import { flushCodeModeToDocument } from "../codeModeBridge";
import { useAssetMetadataStore } from "../store/assetMetadataStore";
import { useBuilderStore } from "../store/builderStore";
import { useExportHistoryStore } from "../store/exportHistoryStore";
import { saveCurrentDocumentToLibrary } from "../store/savedDocumentsStore";
import { appAlert, appConfirm } from "../store/uiDialogStore";
import {
  clearProjectAssetContext,
  getProjectAssetContext,
  projectsReturnHref,
  saveBuilderToProjectPackage,
} from "@/features/projects/assetPackages";
import {
  exportCanvasJpg,
  exportCanvasPdf,
  exportCanvasPng,
  exportHtml,
  exportJson,
  copyEmailHtmlRich,
  copyEmailHtmlSource,
  exportEmailDadImageEml,
  exportEmailEml,
  type HtmlExportMode,
} from "../utils/exportDocument";
import type { ExportFormat } from "../store/exportHistoryStore";
import EmbedExportDialog, {
  type EmbedExportKind,
} from "./EmbedExportDialog";
import SendEmailDialog from "./SendEmailDialog";
import ExportPagesDialog from "./ExportPagesDialog";
import { assetTypes } from "../assetTypes";
import { documentUsesEmailBlocks } from "../utils/emailBlocks";
import { exportForAi } from "../utils/exportForAi";
import type { AssetType } from "../types";

type PageExportFormat = Exclude<ExportFormat, "json" | "eml" | "for-ai">;

export default function EditorToolbar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [exportOpen, setExportOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pageExportFormat, setPageExportFormat] =
    useState<PageExportFormat | null>(null);
  const [embedExportKind, setEmbedExportKind] =
    useState<EmbedExportKind | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exitMenuRef = useRef<HTMLDivElement>(null);

  const previewMode = useBuilderStore((state) => state.previewMode);
  const commentMode = useBuilderStore((state) => state.commentMode);
  const setPreviewMode = useBuilderStore((state) => state.setPreviewMode);
  const setCommentMode = useBuilderStore((state) => state.setCommentMode);
  const editorMode = useBuilderStore((state) => state.editorMode);
  const setEditorMode = useBuilderStore((state) => state.setEditorMode);
  const prepareDesignView = useBuilderStore(
    (state) => state.prepareDesignView
  );
  const builderDocument = useBuilderStore((state) => state.document);
  const setName = useBuilderStore((state) => state.setName);
  const checkpointHistory = useBuilderStore(
    (state) => state.checkpointHistory
  );
  const resetBuilder = useBuilderStore((state) => state.resetBuilder);
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const syncIdentityFromMetadata = useBuilderStore(
    (state) => state.syncIdentityFromMetadata
  );
  const addRecord = useExportHistoryStore((state) => state.addRecord);

  /** Prefer the package in the URL (folder user had selected) over a stale parent folder id. */
  const exitToProjectsHref = () => {
    const ctx = getProjectAssetContext();
    const packageIdRaw = searchParams.get("packageId");
    const packageId = packageIdRaw ? Number(packageIdRaw) : NaN;
    if (
      ctx &&
      Number.isFinite(packageId) &&
      ctx.packageFolderId === packageId
    ) {
      return projectsReturnHref({
        ...ctx,
        returnFolderId: packageId,
      });
    }
    return projectsReturnHref(ctx);
  };

  const openDrawer = useAssetMetadataStore((state) => state.openDrawer);
  const ensureForDocument = useAssetMetadataStore(
    (state) => state.ensureForDocument
  );
  const validateForDocument = useAssetMetadataStore(
    (state) => state.validateForDocument
  );
  const getMetadataForDocument = useAssetMetadataStore(
    (state) => state.getForDocument
  );
  const saveDraft = useAssetMetadataStore((state) => state.saveDraft);
  const isDraftDirty = useAssetMetadataStore((state) => state.isDraftDirty);
  const drawerOpen = useAssetMetadataStore((state) => state.drawerOpen);
  const closeDrawer = useAssetMetadataStore((state) => state.closeDrawer);

  useEffect(() => {
    ensureForDocument({
      documentId: builderDocument.id,
      title: builderDocument.name,
      resourceType: builderDocument.assetType,
      language: builderDocument.language,
      region: builderDocument.region,
    });
  }, [
    builderDocument.assetType,
    builderDocument.id,
    builderDocument.language,
    builderDocument.name,
    builderDocument.region,
    ensureForDocument,
  ]);

  useEffect(() => {
    if (!exportOpen && !exitOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        exportOpen &&
        exportMenuRef.current &&
        !exportMenuRef.current.contains(target)
      ) {
        setExportOpen(false);
      }
      if (
        exitOpen &&
        exitMenuRef.current &&
        !exitMenuRef.current.contains(target)
      ) {
        setExitOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExportOpen(false);
        setExitOpen(false);
      }
    };

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exportOpen, exitOpen]);

  const trackExport = (format: ExportFormat, filename: string) => {
    addRecord({
      documentId: builderDocument.id,
      documentName: builderDocument.name,
      format,
      filename,
      region: builderDocument.region,
      language: builderDocument.language,
    });
  };

  const assertMetadataReady = async () => {
    if (drawerOpen && isDraftDirty()) {
      const errors = saveDraft();
      if (errors.length > 0) {
        await appAlert(
          [
            "Complete required asset metadata before continuing:",
            "",
            ...errors.map((e) => `• ${e}`),
          ].join("\n"),
          "Metadata required"
        );
        return false;
      }
      const saved = useAssetMetadataStore.getState().draft;
      if (saved) {
        syncIdentityFromMetadata({
          name: saved.title,
          language: saved.language,
          region:
            saved.language === "German"
              ? "DE"
              : saved.geo === "APAC"
                ? "IN"
                : saved.geo === "EMEA"
                  ? "UK"
                  : "US",
        });
        const doc = useBuilderStore.getState().document;
        if (
          saved.resourceType &&
          saved.resourceType !== doc.assetType
        ) {
          useBuilderStore
            .getState()
            .convertAssetType(saved.resourceType as AssetType);
        }
      }
    }

    const errors = validateForDocument(builderDocument.id);
    if (errors.length > 0) {
      await appAlert(
        [
          "Complete required asset metadata before continuing:",
          "",
          ...errors.map((e) => `• ${e}`),
          "",
          "Open Metadata to fill in the required fields.",
        ].join("\n"),
        "Metadata required"
      );
      openDrawer({
        documentId: builderDocument.id,
        title: builderDocument.name,
        resourceType: builderDocument.assetType,
        language: builderDocument.language,
        region: builderDocument.region,
      });
      return false;
    }
    return true;
  };

  const getCanvasElement = () =>
    window.document.querySelector("[data-export-root]") as HTMLElement | null;

  const pageCount = Math.max(1, builderDocument.pages?.length ?? 1);

  const runExport = async (
    format: PageExportFormat,
    pageIds?: string[],
    htmlMode: HtmlExportMode = "single",
    embedImages = false
  ) => {
    if (format === "html") {
      setExporting(true);
      try {
        const doc = useBuilderStore.getState().document;
        const result = await exportHtml(doc, pageIds, htmlMode, {
          embedImages,
        });
        trackExport(result.format, result.filename);
      } catch (error) {
        console.error(error);
        await appAlert("HTML export failed. Try again.", "Export");
      } finally {
        setExporting(false);
      }
      return;
    }

    if (editorMode === "code") {
      await appAlert(
        "Switch to Design mode to export PNG, JPG, or PDF from the canvas.",
        "Export"
      );
      return;
    }

    const element = getCanvasElement();
    if (!element) {
      await appAlert("Canvas not ready for export.", "Export");
      return;
    }

    setExporting(true);
    const store = useBuilderStore.getState();
    const previousSelection = store.selectedComponentId;
    selectComponent(null);

    try {
      // Let selection chrome unmount before capture.
      await new Promise((resolve) => setTimeout(resolve, 50));
      const doc = useBuilderStore.getState().document;
      const result =
        format === "png"
          ? await exportCanvasPng(element, doc, pageIds)
          : format === "jpg"
            ? await exportCanvasJpg(element, doc, pageIds)
            : await exportCanvasPdf(element, doc, pageIds);
      trackExport(result.format, result.filename);
    } catch (error) {
      console.error(error);
      await appAlert(
        "Export failed. Try again after images load.",
        "Export"
      );
    } finally {
      selectComponent(previousSelection);
      setExporting(false);
    }
  };

  const downloadEmailDadView = async () => {
    setExportOpen(false);
    if (!(await assertMetadataReady())) return;
    if (editorMode === "code") {
      await appAlert(
        "Switch to Design mode to export the canvas as an image.",
        "Export"
      );
      return;
    }
    const element = getCanvasElement();
    if (!element) {
      await appAlert("Canvas not ready for export.", "Export");
      return;
    }
    setExporting(true);
    const previousSelection = useBuilderStore.getState().selectedComponentId;
    selectComponent(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const doc = useBuilderStore.getState().document;
      const result = await exportEmailDadImageEml(element, doc);
      trackExport(result.format, result.filename);
    } catch (error) {
      console.error(error);
      await appAlert("EML export failed. Try again.", "Export");
    } finally {
      selectComponent(previousSelection);
      setExporting(false);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    setExportOpen(false);
    if (!(await assertMetadataReady())) return;

    if (format === "json") {
      setEmbedExportKind("json");
      return;
    }

    if (format === "eml") {
      setEmbedExportKind("eml");
      return;
    }

    if (format === "for-ai") {
      if (editorMode === "code") {
        const result = flushCodeModeToDocument();
        if (!result.ok) {
          await appAlert(
            "Fix HTML errors in Code mode before Export for AI.",
            "Export"
          );
          return;
        }
      }
      setExporting(true);
      try {
        const doc = useBuilderStore.getState().document;
        const meta = getMetadataForDocument(doc.id, {
          title: doc.name,
          resourceType: doc.assetType,
          language: doc.language,
          region: doc.region,
        });
        const result = exportForAi(doc, {
          description: meta.description,
          title: meta.title,
        });
        trackExport(result.format, result.filename);
      } catch (error) {
        console.error(error);
        await appAlert("Export for AI failed. Try again.", "Export");
      } finally {
        setExporting(false);
      }
      return;
    }

    // HTML always opens options (embed toggle); multi-page for raster/pdf.
    if (format === "html" || pageCount > 1) {
      setPageExportFormat(format);
      return;
    }

    const onlyId =
      builderDocument.pages?.[0]?.id ?? builderDocument.activePageId;
    await runExport(format, onlyId ? [onlyId] : undefined);
  };

  const handleCopyEmailHtmlRich = async () => {
    setExportOpen(false);
    if (!(await assertMetadataReady())) return;
    setEmbedExportKind("gmail-rich");
  };

  const handleCopyEmailHtmlSource = async () => {
    setExportOpen(false);
    if (!(await assertMetadataReady())) return;
    setEmbedExportKind("gmail-source");
  };

  const runEmbedExport = async (
    kind: EmbedExportKind,
    embedImages: boolean
  ) => {
    setExporting(true);
    try {
      const doc = useBuilderStore.getState().document;
      if (kind === "json") {
        const result = await exportJson(doc, { embedImages });
        trackExport(result.format, result.filename);
        return;
      }
      if (kind === "eml") {
        const result = await exportEmailEml(doc, { embedImages });
        trackExport(result.format, result.filename);
        return;
      }
      if (kind === "gmail-rich") {
        const result = await copyEmailHtmlRich(doc, { embedImages });
        trackExport(result.format, result.filename);
        await appAlert(
          "Copied. Open Gmail Compose and paste (Ctrl+V).",
          "Copy for Gmail"
        );
        return;
      }
      const result = await copyEmailHtmlSource(doc, { embedImages });
      trackExport(result.format, result.filename);
      await appAlert("HTML source copied to clipboard.", "Copy HTML source");
    } catch (error) {
      console.error(error);
      const message =
        kind === "json"
          ? "JSON export failed. Try again."
          : kind === "eml"
            ? "EML export failed. Try again."
            : "Could not copy. Try again.";
      await appAlert(message, "Export");
    } finally {
      setExporting(false);
    }
  };

  const handleExitWithoutSave = async () => {
    setExitOpen(false);
    setExportOpen(false);
    const ok = await appConfirm(
      "Exit without saving? Unsaved changes on this canvas will be lost. Assets already in the library are kept.",
      {
        title: "Exit without saving",
        confirmLabel: "Exit",
        tone: "danger",
      }
    );
    if (!ok) return;

    if (drawerOpen) closeDrawer();
    const href = exitToProjectsHref();
    clearProjectAssetContext();
    resetBuilder();
    router.push(href);
  };

  const handleSave = async () => {
    setExitOpen(false);
    setExportOpen(false);
    if (editorMode === "code") {
      const result = flushCodeModeToDocument();
      if (!result.ok) {
        await appAlert(
          "Cannot save — fix HTML errors in Code mode first.",
          "Save"
        );
        return;
      }
    }

    if (!(await assertMetadataReady())) return;

    const projectCtx = getProjectAssetContext();
    if (projectCtx) {
      try {
        await saveBuilderToProjectPackage();
      } catch (err) {
        await appAlert(
          err instanceof Error
            ? err.message
            : "Failed to save asset package to the project.",
          "Save"
        );
      }
      return;
    }

    const saved = saveCurrentDocumentToLibrary(
      useBuilderStore.getState().document
    );
    if (saved.id !== useBuilderStore.getState().document.id) {
      useBuilderStore.setState((state) => ({
        document: { ...state.document, id: saved.id },
      }));
    }
  };

  const handleSaveAndExit = async () => {
    setExitOpen(false);
    setExportOpen(false);
    if (editorMode === "code") {
      const result = flushCodeModeToDocument();
      if (!result.ok) {
        await appAlert(
          "Cannot save and exit — fix HTML errors in Code mode first.",
          "Save and exit"
        );
        return;
      }
    }

    if (!(await assertMetadataReady())) return;

    const projectCtx = getProjectAssetContext();
    if (projectCtx) {
      try {
        await saveBuilderToProjectPackage();
      } catch (err) {
        await appAlert(
          err instanceof Error
            ? err.message
            : "Failed to save asset package to the project.",
          "Save and exit"
        );
        return;
      }

      if (drawerOpen) closeDrawer();
      const href = exitToProjectsHref();
      clearProjectAssetContext();
      resetBuilder();
      router.push(href);
      return;
    }

    const saved = saveCurrentDocumentToLibrary(
      useBuilderStore.getState().document
    );
    if (saved.id !== useBuilderStore.getState().document.id) {
      useBuilderStore.setState((state) => ({
        document: { ...state.document, id: saved.id },
      }));
    }

    if (drawerOpen) closeDrawer();

    resetBuilder();
    router.push("/projects");
  };

  const handleOpenMetadata = () => {
    openDrawer({
      documentId: builderDocument.id,
      title: builderDocument.name,
      resourceType: builderDocument.assetType,
      language: builderDocument.language,
      region: builderDocument.region,
    });
  };

  const handleEditorMode = async (mode: "design" | "code") => {
    if (mode === editorMode) return;

    if (
      mode === "design" &&
      editorMode === "code" &&
      !documentUsesEmailBlocks(builderDocument)
    ) {
      const result = flushCodeModeToDocument();
      if (!result.ok) {
        await appAlert(
          [
            "Cannot switch to Design mode — HTML could not be converted.",
            "The last valid document was kept. Fix the errors listed in Code mode, then try again.",
            "",
            ...result.issues
              .filter((i) => i.severity === "error")
              .map((i) => `• ${i.message}`),
          ]
            .filter(Boolean)
            .join("\n"),
          "Cannot switch mode"
        );
        return;
      }

      const warnings = result.issues.filter((i) => i.severity === "warning");
      if (warnings.length > 0) {
        await appAlert(
          [
            "Switched to Design with unsupported markup skipped:",
            "",
            ...warnings.slice(0, 8).map((i) => `• ${i.message}`),
            warnings.length > 8 ? `• …and ${warnings.length - 8} more` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          "Design mode"
        );
      }
    }

    setEditorMode(mode);
  };

  const enterPreview = async (title: string) => {
    if (editorMode === "code") {
      const result = flushCodeModeToDocument();
      if (!result.ok) {
        await appAlert(
          "Fix HTML errors in Code mode before previewing.",
          title
        );
        return false;
      }
    }
    return true;
  };

  const handlePreview = async () => {
    setCommentMode(false);
    if (previewMode && !commentMode) return;
    if (!(await enterPreview("Preview"))) return;
    setPreviewMode(true);
  };

  const selectComment = async () => {
    if (!(await enterPreview("Comment"))) return;
    setCommentMode(true);
  };

  const selectDesign = () => {
    if (previewMode) setPreviewMode(false);
    // Already in Design (e.g. leaving Preview): still clear selection + Fit.
    if (editorMode === "design") {
      prepareDesignView();
      return;
    }
    void handleEditorMode("design");
  };

  const selectCode = () => {
    if (previewMode) setPreviewMode(false);
    void handleEditorMode("code");
  };

  const designActive = !previewMode && editorMode === "design";
  const codeActive = !previewMode && editorMode === "code";
  const previewActive = previewMode && !commentMode;
  const commentActive = commentMode;
  const assetTypeMeta = assetTypes.find(
    (entry) => entry.type === builderDocument.assetType
  );
  const assetTypeLabel = assetTypeMeta?.name ?? builderDocument.assetType;
  const AssetTypeIcon = assetTypeMeta?.icon;

  return (
    <div className="relative z-50 flex h-14 min-w-0 shrink-0 items-center gap-1.5 border-b border-zinc-200 bg-white px-2 sm:gap-2">
      {/* Left: title, asset type underneath */}
      <div className="flex w-36 shrink-0 flex-col justify-center gap-1 sm:w-44">
        <input
          value={builderDocument.name}
          disabled={previewMode}
          onFocus={() => checkpointHistory()}
          onChange={(event) =>
            setName(event.target.value, { recordHistory: false })
          }
          aria-label="Document name"
          title="Edit document name"
          className="h-6 w-full truncate border-0 bg-transparent p-0 text-sm font-semibold leading-none text-zinc-900 outline-none"
        />
        <span
          title="Asset type"
          className="inline-flex h-5 w-fit max-w-full items-center gap-1 rounded-full bg-app-accent px-2 text-[11px] font-semibold leading-none text-app-accent-fg"
        >
          {AssetTypeIcon ? (
            <AssetTypeIcon size={12} className="shrink-0" strokeWidth={1.75} />
          ) : null}
          <span className="truncate">{assetTypeLabel}</span>
        </span>
      </div>

      {/* Center: mode switcher, aligned with the canvas dock */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="pointer-events-auto flex max-w-full items-center rounded-lg bg-zinc-100 p-0.5 shadow-sm ring-1 ring-zinc-200/80">
          <button
            type="button"
            title="Design mode"
            onClick={selectDesign}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
              designActive
                ? "bg-white text-zinc-950 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <Pencil size={13} />
            Design
          </button>
          <button
            type="button"
            title="Code mode (Developer)"
            onClick={selectCode}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
              codeActive
                ? "bg-white text-zinc-950 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <Code2 size={13} />
            Code
          </button>
          <button
            type="button"
            title="Preview"
            onClick={handlePreview}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
              previewActive
                ? "bg-white text-zinc-950 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <Eye size={13} />
            Preview
          </button>
          <button
            type="button"
            title="Comment"
            onClick={() => void selectComment()}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
              commentActive
                ? "bg-white text-zinc-950 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <MessageCircle size={13} />
            Comment
          </button>
        </div>
      </div>

      {/* Right: primary actions */}
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          title="Asset metadata"
          onClick={handleOpenMetadata}
          disabled={previewMode}
          className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 px-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
        >
          <ScrollText size={14} />
          Metadata
        </button>

        <div className="relative" ref={exitMenuRef}>
          <button
            type="button"
            title="Exit"
            aria-expanded={exitOpen}
            onClick={() => {
              setExportOpen(false);
              setExitOpen((open) => !open);
            }}
            className="flex h-8 items-center gap-1 rounded-md border border-zinc-200 px-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 sm:gap-1.5 sm:px-2.5"
          >
            <LogOut size={14} />
            <span className="hidden lg:inline">Exit</span>
            <ChevronDown size={12} className="opacity-70" />
          </button>

          {exitOpen && (
            <div className="absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-xl">
              <button
                type="button"
                onClick={() => void handleSave()}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
              >
                <Save size={14} className="text-zinc-400" />
                Save
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAndExit()}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
              >
                <Save size={14} className="text-zinc-400" />
                Save and exit
              </button>
              <button
                type="button"
                onClick={() => void handleExitWithoutSave()}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
              >
                <LogOut size={14} className="text-zinc-400" />
                Exit
              </button>
            </div>
          )}
        </div>

        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExitOpen(false);
              setExportOpen((open) => !open);
            }}
            className="flex h-8 items-center gap-1 rounded-md bg-app-accent px-2.5 text-sm font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:opacity-50 sm:gap-1.5 sm:px-3"
          >
            <Download size={15} />
            <span>{exporting ? "…" : "Export"}</span>
            <ChevronDown size={12} className="opacity-70" />
          </button>

          {exportOpen && (
            <div className="absolute right-0 z-40 mt-1 w-64 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-xl">
              {(builderDocument.assetType === "email" ||
                builderDocument.assetType === "email-tiles" ||
                builderDocument.assetType === "email-dnd") && (
                <>
                  <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                    Email
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyEmailHtmlRich()}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Copy for Gmail
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      Paste into Gmail Compose with Ctrl+V.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyEmailHtmlSource()}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Copy HTML source
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      For Mailchimp, Klaviyo, and other ESP code editors.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("eml")}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Download .eml
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      Opens as a draft in Outlook or Apple Mail.
                    </span>
                  </button>
                  {builderDocument.assetType === "email-tiles" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void downloadEmailDadView()}
                        className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                      >
                        <span className="block text-sm text-zinc-800">
                          Download .eml (image)
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                          A fixed picture of the canvas. Text cannot be edited.
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportOpen(false);
                          setSendOpen(true);
                        }}
                        className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                      >
                        <span className="block text-sm text-zinc-800">
                          Send email
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                          Deliver the table email to an external address.
                        </span>
                      </button>
                    </>
                  )}
                  <div className="my-1 border-t border-zinc-100" />
                </>
              )}
              {builderDocument.assetType === "email-dad" && (
                <>
                  <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                    Email
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleExport("eml")}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Download .eml
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      Turns this canvas into a table email for Outlook.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadEmailDadView()}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Download .eml (image)
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      A fixed picture of the canvas. Text cannot be edited.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      setSendOpen(true);
                    }}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Send email
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      Deliver the table email to an external address.
                    </span>
                  </button>
                  <div className="my-1 border-t border-zinc-100" />
                </>
              )}
              {builderDocument.assetType !== "email" &&
                builderDocument.assetType !== "email-tiles" &&
                builderDocument.assetType !== "email-dnd" && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExport("for-ai")}
                    className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="block text-sm text-zinc-800">
                      Export for AI
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      Template Hub JSON for Navigator AI fill.
                    </span>
                  </button>
                  <div className="my-1 border-t border-zinc-100" />
                </>
              )}
              {(
                [
                  ["png", "PNG image"],
                  ["jpg", "JPG image"],
                  ["pdf", "PDF"],
                  ["html", "HTML file"],
                  ["json", "Download JSON"],
                ] as const
              ).map(([format, label]) => (
                <button
                  key={format}
                  type="button"
                  onClick={() => handleExport(format)}
                  className="block w-full px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <SendEmailDialog open={sendOpen} onClose={() => setSendOpen(false)} />
      <ExportPagesDialog
        open={pageExportFormat !== null}
        format={pageExportFormat ?? "png"}
        pages={
          builderDocument.pages?.length
            ? builderDocument.pages
            : [
                {
                  id: builderDocument.activePageId || "page-1",
                  name: "Page 1",
                  components: builderDocument.components,
                },
              ]
        }
        activePageId={builderDocument.activePageId}
        document={builderDocument}
        onCancel={() => setPageExportFormat(null)}
        onConfirm={({ pageIds, htmlMode, embedImages }) => {
          const format = pageExportFormat;
          setPageExportFormat(null);
          if (!format) return;
          void runExport(
            format,
            pageIds,
            htmlMode ?? "single",
            embedImages ?? false
          );
        }}
      />

      <EmbedExportDialog
        open={embedExportKind !== null}
        kind={embedExportKind ?? "json"}
        document={builderDocument}
        onCancel={() => setEmbedExportKind(null)}
        onConfirm={({ embedImages }) => {
          const kind = embedExportKind;
          setEmbedExportKind(null);
          if (!kind) return;
          void runEmbedExport(kind, embedImages);
        }}
      />
    </div>
  );
}
