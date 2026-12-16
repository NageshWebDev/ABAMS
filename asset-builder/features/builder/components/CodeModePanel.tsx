"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Code2,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { useTheme } from "@/components/theme/ThemeProvider";
import { registerCodeModeFlush } from "../codeModeBridge";
import {
  clampZoom,
  useBuilderStore,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
} from "../store/builderStore";
import { useZoomPan } from "../hooks/useZoomPan";
import {
  htmlToDocument,
  pageToHtml,
  sanitizeHtml,
  type HtmlParseIssue,
} from "../utils/htmlDocumentBridge";
import {
  documentUsesEmailBlocks,
  emailBlocksToHtml,
} from "../utils/emailBlocks";
import {
  documentUsesEmailTiles,
  emailTilesToHtml,
} from "../utils/emailTiles";
import { documentUsesEmailDnd } from "../utils/emailDnd";
import { documentUsesEmailDad, emailDadToHtml } from "../utils/emailDad";
import { compactHtmlForRender } from "../utils/formatHtml";

const APPLY_DEBOUNCE_MS = 450;
const PREVIEW_PADDING = 24;

function withPreviewChrome(html: string) {
  // Pretty-printed table HTML can introduce gaps from whitespace text nodes;
  // compact before iframe render so Preview matches Design.
  const compact = compactHtmlForRender(html);
  // Do not override body background — the email HTML owns page + content colors
  // (must match Design / .eml). Only reset margin and keep columns desktop-width.
  const chrome = `<style id="ab-preview-chrome">
html, body { margin: 0 !important; padding: 0 !important; }
.canvas, [data-ab-canvas] { margin: 0 auto !important; }
img { display: block; border: 0; }
/* Code preview is template-width: keep desktop columns (match Design). */
table.ab-cols-stack { display: table !important; width: 100% !important; }
table.ab-cols-stack > tbody { display: table-row-group !important; }
table.ab-cols-stack > tbody > tr,
table.ab-cols-stack > tr { display: table-row !important; width: auto !important; }
table.ab-cols-stack > tbody > tr > td.ab-col,
table.ab-cols-stack > tr > td.ab-col {
  display: table-cell !important;
  box-sizing: border-box !important;
}
</style>`;
  if (/<\/head>/i.test(compact)) {
    return compact.replace(/<\/head>/i, `${chrome}</head>`);
  }
  return chrome + compact;
}

export default function CodeModePanel() {
  const { theme } = useTheme();
  const codeDark = theme === "dark";
  const builderDocument = useBuilderStore((state) => state.document);
  const applyDocument = useBuilderStore((state) => state.applyDocument);
  const setActivePage = useBuilderStore((state) => state.setActivePage);
  const checkpointHistory = useBuilderStore(
    (state) => state.checkpointHistory
  );

  const pages = builderDocument.pages?.length
    ? builderDocument.pages
    : [
        {
          id: builderDocument.activePageId || "page-1",
          name: "Page 1",
          components: builderDocument.components,
        },
      ];
  const activePageId = pages.some(
    (page) => page.id === builderDocument.activePageId
  )
    ? builderDocument.activePageId
    : pages[0].id;
  const activePageIndex = Math.max(
    0,
    pages.findIndex((page) => page.id === activePageId)
  );

  const contentWidth = builderDocument.theme.contentWidth;
  const contentHeight = builderDocument.theme.contentHeight;
  const isEmailDad = documentUsesEmailDad(builderDocument);
  const isCompiledEmail =
    documentUsesEmailBlocks(builderDocument) ||
    documentUsesEmailTiles(builderDocument) ||
    documentUsesEmailDnd(builderDocument) ||
    isEmailDad;

  const [html, setHtml] = useState(() =>
    pageToHtml(builderDocument, activePageId)
  );
  const [previewHtml, setPreviewHtml] = useState(() =>
    pageToHtml(builderDocument, activePageId)
  );
  const [issues, setIssues] = useState<HtmlParseIssue[]>([]);
  const [status, setStatus] = useState<"synced" | "pending" | "error">(
    "synced"
  );
  const [previewZoom, setPreviewZoom] = useState(1);
  const [iframeHeight, setIframeHeight] = useState(() =>
    Math.max(contentHeight, 800)
  );
  const {
    resetPan,
    panHandlers,
    contentStyle,
    scaleStyle,
    cursorClass,
  } = useZoomPan({ variant: "preview" });

  const htmlRef = useRef(html);
  const docIdRef = useRef(builderDocument.id);
  const pageIdRef = useRef(activePageId);
  const lastAppliedHtmlRef = useRef(pageToHtml(builderDocument, activePageId));
  const historyCheckpointedRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextDocSyncRef = useRef(false);
  const scrollTopRef = useRef(0);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const previewViewportRef = useRef<HTMLDivElement>(null);
  const didAutoFitRef = useRef(false);

  htmlRef.current = html;

  const fitPreview = useCallback(() => {
    const el = previewViewportRef.current;
    if (!el) return;

    const availableW = Math.max(0, el.clientWidth - PREVIEW_PADDING * 2);
    const availableH = Math.max(0, el.clientHeight - PREVIEW_PADDING * 2);
    if (availableW <= 0) return;

    const emailH = Math.max(iframeHeight, 400);
    const scale =
      isCompiledEmail
        ? availableH <= 0
          ? availableW / contentWidth
          : Math.min(availableW / contentWidth, availableH / emailH)
        : availableH <= 0
          ? availableW / contentWidth
          : Math.min(availableW / contentWidth, availableH / contentHeight);

    // Allow email fit below normal zoom floor so the full message is visible.
    const next = isCompiledEmail
      ? Math.min(ZOOM_MAX, Math.max(0.05, Math.round(scale * 1000) / 1000))
      : clampZoom(scale);
    setPreviewZoom(next);
    resetPan();
  }, [
    contentHeight,
    contentWidth,
    iframeHeight,
    isCompiledEmail,
    resetPan,
  ]);

  const measureIframeHeight = useCallback(
    (frame: HTMLIFrameElement | null) => {
      if (!frame || !isCompiledEmail) return;
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        const h = Math.max(
          doc.documentElement?.scrollHeight ?? 0,
          doc.body?.scrollHeight ?? 0,
          400
        );
        setIframeHeight(h);
      } catch {
        // Cross-origin / sandbox — keep last height.
      }
    },
    [isCompiledEmail]
  );

  useEffect(() => {
    if (!isCompiledEmail) {
      setIframeHeight(contentHeight);
    }
  }, [contentHeight, isCompiledEmail]);

  useEffect(() => {
    didAutoFitRef.current = false;
    const id = requestAnimationFrame(() => {
      fitPreview();
      didAutoFitRef.current = true;
    });
    return () => cancelAnimationFrame(id);
  }, [fitPreview, activePageId]);

  useEffect(() => {
    const el = previewViewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!didAutoFitRef.current) fitPreview();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitPreview]);

  const commitHtml = useCallback(
    (source: string, options?: { recordHistory?: boolean; pageId?: string }) => {
      const targetPageId =
        options?.pageId ??
        useBuilderStore.getState().document.activePageId;

      const working = useBuilderStore.getState().document;
      // Block-based emails: Design blocks are the source of truth.
      // Code shows compiled table HTML; edits preview only and do not rewrite blocks.
      if (
        documentUsesEmailBlocks(working) ||
        documentUsesEmailTiles(working) ||
        documentUsesEmailDnd(working) ||
        documentUsesEmailDad(working)
      ) {
        setPreviewHtml(source);
        setIssues([
          {
            severity: "warning",
            message: documentUsesEmailDad(working)
              ? "Email DAD cards are the source of truth. Code shows generated table HTML for export/preview — switch to Design to edit layout."
              : documentUsesEmailTiles(working)
              ? "Email tiles are the source of truth. Code shows generated table HTML for export/preview — switch to Design to edit layout."
              : documentUsesEmailDnd(working)
                ? "This email is the source of truth. Code shows generated table HTML for export/preview — switch to Design to edit layout."
                : "Email Design blocks are the source of truth. Code shows generated table HTML for export/preview — switch to Design to edit content.",
          },
        ]);
        setStatus("synced");
        const page =
          working.pages.find((p) => p.id === targetPageId) ?? working.pages[0];
        lastAppliedHtmlRef.current = documentUsesEmailDad(working)
          ? emailDadToHtml(working, page, { layout: "email" })
          : documentUsesEmailTiles(working) || documentUsesEmailDnd(working)
            ? emailTilesToHtml(working, page)
            : emailBlocksToHtml(working, page);
        return {
          ok: true as const,
          document: working,
          issues: [] as HtmlParseIssue[],
          sanitizedHtml: source,
        };
      }

      try {
        const result = htmlToDocument(
          source,
          useBuilderStore.getState().document,
          { targetPageId }
        );

        if (!result.ok) {
          const { html: sanitized } = sanitizeHtml(source);
          setPreviewHtml(sanitized);
          setIssues(result.issues);
          setStatus("error");
          return result;
        }

        const outputHtml = result.sanitizedHtml;
        setPreviewHtml(outputHtml);
        setIssues(result.issues);
        setStatus("synced");

        // Write repaired data-ab-* attrs back into the editor without fighting the caret
        // unless we actually injected missing metadata.
        if (result.repairedLayerMeta && outputHtml !== source) {
          const editor = editorRef.current;
          const scrollTop = editor?.getScrollTop();
          const position = editor?.getPosition() ?? null;
          setHtml(outputHtml);
          htmlRef.current = outputHtml;
          requestAnimationFrame(() => {
            if (!editor) return;
            if (scrollTop != null) editor.setScrollTop(scrollTop);
            if (position) editor.setPosition(position);
          });
        }

        const current = useBuilderStore.getState().document;
        const nextJson = JSON.stringify({
          pages: result.document.pages,
          components: result.document.components,
          theme: result.document.theme,
          name: result.document.name,
          activePageId: result.document.activePageId,
        });
        const curJson = JSON.stringify({
          pages: current.pages,
          components: current.components,
          theme: current.theme,
          name: current.name,
          activePageId: current.activePageId,
        });

        if (nextJson !== curJson) {
          if (
            !historyCheckpointedRef.current &&
            options?.recordHistory !== true
          ) {
            checkpointHistory();
            historyCheckpointedRef.current = true;
          }

          skipNextDocSyncRef.current = true;
          applyDocument(result.document, {
            recordHistory: options?.recordHistory === true,
          });
          lastAppliedHtmlRef.current = result.repairedLayerMeta
            ? outputHtml
            : pageToHtml(
                useBuilderStore.getState().document,
                targetPageId
              );
        } else {
          lastAppliedHtmlRef.current = result.repairedLayerMeta
            ? outputHtml
            : source;
          if (result.issues.length === 0) setStatus("synced");
        }

        return result;
      } catch {
        setStatus("error");
        setIssues([
          {
            severity: "error",
            message:
              "HTML could not be applied. The last valid document was kept.",
          },
        ]);
        return {
          ok: false as const,
          sanitizedHtml: source,
          issues: [
            {
              severity: "error" as const,
              message:
                "HTML could not be applied. The last valid document was kept.",
            },
          ],
        };
      }
    },
    [applyDocument, checkpointHistory]
  );

  const flush = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const result = commitHtml(htmlRef.current, {
      recordHistory: false,
      pageId: pageIdRef.current,
    });
    if (result.ok) {
      historyCheckpointedRef.current = false;
    }
    return {
      ok: result.ok,
      issues: result.issues,
    };
  }, [commitHtml]);

  useEffect(() => {
    registerCodeModeFlush(flush);
    return () => registerCodeModeFlush(null);
  }, [flush]);

  // Sync editor when document / active page changes from Design / Undo / Redo
  useEffect(() => {
    if (skipNextDocSyncRef.current) {
      skipNextDocSyncRef.current = false;
      pageIdRef.current = activePageId;
      return;
    }

    const next = pageToHtml(builderDocument, activePageId);
    if (
      next === lastAppliedHtmlRef.current &&
      docIdRef.current === builderDocument.id &&
      pageIdRef.current === activePageId
    ) {
      return;
    }

    docIdRef.current = builderDocument.id;
    pageIdRef.current = activePageId;
    lastAppliedHtmlRef.current = next;
    historyCheckpointedRef.current = false;
    setHtml(next);
    setPreviewHtml(next);
    setIssues([]);
    setStatus("synced");
  }, [builderDocument, activePageId]);

  const scheduleApply = useCallback(
    (nextHtml: string) => {
      setStatus("pending");
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        commitHtml(nextHtml, {
          recordHistory: false,
          pageId: pageIdRef.current,
        });
      }, APPLY_DEBOUNCE_MS);
    },
    [commitHtml]
  );

  const onChange = (value: string | undefined) => {
    const next = value ?? "";
    setHtml(next);
    setPreviewHtml(sanitizeHtml(next).html);
    scheduleApply(next);
  };

  const handleSelectPage = (nextPageId: string) => {
    if (nextPageId === activePageId) return;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const flushResult = commitHtml(htmlRef.current, {
      recordHistory: false,
      pageId: pageIdRef.current,
    });
    if (!flushResult.ok) return;

    historyCheckpointedRef.current = false;
    pageIdRef.current = nextPageId;
    skipNextDocSyncRef.current = true;
    setActivePage(nextPageId);

    const nextDoc = useBuilderStore.getState().document;
    const next = pageToHtml(nextDoc, nextPageId);
    lastAppliedHtmlRef.current = next;
    setHtml(next);
    setPreviewHtml(next);
    setIssues([]);
    setStatus("synced");
    skipNextDocSyncRef.current = false;
  };

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
    editor.setScrollTop(scrollTopRef.current);
    editor.onDidScrollChange(() => {
      scrollTopRef.current = editor.getScrollTop();
    });
  };

  const warnings = useMemo(
    () => issues.filter((i) => i.severity === "warning"),
    [issues]
  );
  const errors = useMemo(
    () => issues.filter((i) => i.severity === "error"),
    [issues]
  );

  return (
    <div
      className={`flex h-full min-h-0 w-full flex-col ${
        codeDark ? "bg-[#1e1e1e] text-zinc-100" : "bg-app-surface text-app-fg"
      }`}
    >
      <div
        className={`flex h-10 shrink-0 items-center gap-3 border-b px-3 ${
          codeDark ? "border-white/10" : "border-app-border"
        }`}
      >
        <Code2 size={14} className="text-[#0d99ff]" />
        <span className={`text-xs font-medium ${codeDark ? "text-zinc-200" : "text-app-fg"}`}>
          HTML
        </span>

        {!isCompiledEmail ? (
          <>
            <label
              className={`relative flex h-7 items-center rounded-md border pl-2 pr-7 ${
                codeDark
                  ? "border-white/10 bg-white/5 hover:bg-white/10"
                  : "border-app-border bg-app-muted hover:bg-app-hover"
              }`}
            >
              <select
                value={activePageId}
                onChange={(event) => handleSelectPage(event.target.value)}
                className={`h-7 cursor-pointer appearance-none border-0 bg-transparent text-xs font-medium outline-none ${
                  codeDark ? "text-zinc-100" : "text-app-fg"
                }`}
                aria-label="Select page HTML"
              >
                {pages.map((page, index) => (
                  <option
                    key={page.id}
                    value={page.id}
                    className={codeDark ? "bg-zinc-900 text-zinc-100" : "bg-app-surface text-app-fg"}
                  >
                    {`Page ${index + 1}`}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={12}
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400"
              />
            </label>
            <span className="text-[11px] tabular-nums text-zinc-500">
              {activePageIndex + 1}/{pages.length}
            </span>
            <span className="hidden text-[11px] text-zinc-500 lg:inline">
              One HTML document per page · Undo/Redo shared with Design
            </span>
          </>
        ) : (
          <span className="hidden text-[11px] text-zinc-500 lg:inline">
            {isEmailDad
              ? "Generated from Email DAD cards · edit content in Design mode"
              : "Generated from Design blocks · edit content in Design mode"}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2 text-[11px]">
          {status === "synced" && errors.length === 0 && (
            <span className="flex items-center gap-1 text-emerald-400">
              <CheckCircle2 size={12} />
              Synced
            </span>
          )}
          {status === "pending" && (
            <span className="text-zinc-400">Applying…</span>
          )}
          {status === "error" && (
            <span className="flex items-center gap-1 text-amber-400">
              <AlertTriangle size={12} />
              Invalid — last valid document kept
            </span>
          )}
        </div>
      </div>

      {(errors.length > 0 || warnings.length > 0) && (
        <div className={`max-h-28 shrink-0 overflow-y-auto border-b px-3 py-2 ${
          codeDark ? "border-white/10 bg-[#252526]" : "border-app-border bg-app-muted"
        }`}>
          {errors.map((issue, i) => (
            <p key={`e-${i}`} className="text-[11px] text-red-400">
              {issue.message}
            </p>
          ))}
          {warnings.map((issue, i) => (
            <p key={`w-${i}`} className="text-[11px] text-amber-400/90">
              {issue.message}
            </p>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className={`min-h-0 min-w-0 flex-1 border-r ${codeDark ? "border-white/10" : "border-app-border"}`}>
          <Editor
            height="100%"
            defaultLanguage="html"
            theme={codeDark ? "vs-dark" : "light"}
            value={html}
            onChange={onChange}
            onMount={handleEditorMount}
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              lineNumbers: "on",
              wordWrap: "on",
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              padding: { top: 12 },
            }}
            loading={
              <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                Loading editor…
              </div>
            }
          />
        </div>

        <div
          className={`flex w-[46%] min-w-[280px] max-w-[560px] shrink-0 flex-col ${
            codeDark ? "bg-[#2c2c2c]" : "bg-app-bg"
          }`}
        >
          <div
            className={`flex h-10 shrink-0 items-center gap-2 border-b px-3 ${
              codeDark ? "border-white/10" : "border-app-border"
            }`}
          >
            <span className={`text-xs font-medium ${codeDark ? "text-zinc-300" : "text-app-fg"}`}>
              {isCompiledEmail
                ? "Preview"
                : `Preview · Page ${activePageIndex + 1}`}
            </span>
            <div className={`ml-auto flex items-center gap-0.5 rounded-md p-0.5 ${codeDark ? "bg-black/30" : "bg-app-muted"}`}>
              <button
                type="button"
                title="Zoom out"
                disabled={previewZoom <= ZOOM_MIN}
                onClick={() =>
                  setPreviewZoom((z) => clampZoom(z - ZOOM_STEP))
                }
                className={`flex h-7 w-7 items-center justify-center rounded disabled:opacity-40 ${
                  codeDark ? "text-zinc-300 hover:bg-white/10" : "text-app-fg-secondary hover:bg-app-hover"
                }`}
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                title="Reset to 100%"
                onClick={() => setPreviewZoom(1)}
                className={`min-w-[2.75rem] rounded px-1 text-center text-[11px] font-semibold tabular-nums ${
                  codeDark ? "text-zinc-200 hover:bg-white/10" : "text-app-fg hover:bg-app-hover"
                }`}
              >
                {Math.round(previewZoom * 100)}%
              </button>
              <button
                type="button"
                title="Zoom in"
                disabled={previewZoom >= ZOOM_MAX}
                onClick={() =>
                  setPreviewZoom((z) => clampZoom(z + ZOOM_STEP))
                }
                className={`flex h-7 w-7 items-center justify-center rounded disabled:opacity-40 ${
                  codeDark ? "text-zinc-300 hover:bg-white/10" : "text-app-fg-secondary hover:bg-app-hover"
                }`}
              >
                <ZoomIn size={14} />
              </button>
              <div className={`mx-0.5 h-4 w-px ${codeDark ? "bg-white/15" : "bg-app-border"}`} />
              <button
                type="button"
                title="Fit to screen"
                onClick={fitPreview}
                className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium ${
                  codeDark ? "text-zinc-300 hover:bg-white/10" : "text-app-fg-secondary hover:bg-app-hover"
                }`}
              >
                <Maximize2 size={13} />
                Fit
              </button>
            </div>
          </div>

          <div
            ref={previewViewportRef}
            className={`builder-stage preview-stage relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${cursorClass}`}
            style={{ padding: PREVIEW_PADDING }}
            {...panHandlers}
          >
            <div
              style={{
                width: contentWidth * previewZoom,
                height:
                  (isCompiledEmail ? iframeHeight : contentHeight) * previewZoom,
                flexShrink: 0,
                ...contentStyle(),
              }}
            >
              <iframe
                title="HTML preview"
                sandbox="allow-same-origin"
                srcDoc={withPreviewChrome(previewHtml)}
                onLoad={(event) => {
                  measureIframeHeight(event.currentTarget);
                  requestAnimationFrame(() =>
                    measureIframeHeight(event.currentTarget)
                  );
                }}
                className="pointer-events-none border-0 bg-white shadow-[0_16px_48px_rgba(0,0,0,0.45)]"
                style={{
                  width: contentWidth,
                  height: isCompiledEmail ? iframeHeight : contentHeight,
                  ...scaleStyle(previewZoom),
                  display: "block",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
