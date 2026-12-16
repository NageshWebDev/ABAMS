"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Eye, LayoutTemplate, Plus, Trash2, X } from "lucide-react";

import {
  deleteBlockTemplate,
  fetchBlockTemplates,
  type EmailBlockTemplate,
} from "../blockTemplates/client";
import { BlockTemplateThumbnail } from "../blockTemplates/BlockTemplateThumbnail";
import { useBuilderStore } from "../store/builderStore";
import { useSaveBlockTemplateUi } from "../store/saveBlockTemplateUi";
import {
  findContainingEmailTileBlock,
  findEmailTile,
  getActiveEmailTileTree,
  isEmailTileBlockRow,
} from "../utils/emailTiles";

function BlockTemplatePreviewModal({
  template,
  onClose,
  onInsert,
}: {
  template: EmailBlockTemplate;
  onClose: () => void;
  onInsert: (template: EmailBlockTemplate) => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const thumb = template.thumbnailUrl?.trim() ?? "";
    console.log("[BlockTemplateInsert] preview modal mounted", {
      id: template.id,
      name: template.name,
      hasBlock: Boolean(template.block),
      hasThumbnail: Boolean(thumb),
      thumbnailLen: thumb.length,
      thumbnailStart: thumb ? thumb.slice(0, 48) : null,
    });
    return () => {
      console.log("[BlockTemplateInsert] preview modal unmounted", {
        id: template.id,
      });
    };
  }, [template.id, template.name, template.block, template.thumbnailUrl]);

  return createPortal(
    <div
      style={{
        zIndex: 9999,
        backgroundColor: "rgba(15, 23, 42, 0.45)",
      }}
      className="fixed inset-0 flex items-center justify-center p-4"
      data-block-template-preview=""
      onMouseDown={(event) => {
        const isBackdrop = event.target === event.currentTarget;
        console.log("[BlockTemplateInsert] overlay mousedown", {
          isBackdrop,
          target: (event.target as HTMLElement)?.tagName,
        });
        if (isBackdrop) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-template-preview-title"
        style={{
          width: "min(100%, 560px)",
          minWidth: "min(100%, 480px)",
          minHeight: 420,
          maxHeight: "85vh",
          border: "1px solid #E5E7EB",
          borderRadius: 12,
          boxShadow: "0 8px 30px rgba(0,0,0,0.12)",
          backgroundColor: "#FFFFFF",
        }}
        className="relative flex w-full flex-col overflow-hidden"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h2
              id="block-template-preview-title"
              className="text-[17px] font-semibold tracking-tight"
              style={{ color: "#111827" }}
            >
              {template.name}
            </h2>
            <p
              className="mt-1 text-[13px] leading-relaxed"
              style={{ color: "#6B7280" }}
            >
              {template.description?.trim() ||
                "Preview of what will be inserted."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close preview"
            title="Close"
            onClick={onClose}
            className="mt-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition hover:bg-zinc-100"
            style={{ color: "#9CA3AF" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = "#374151";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = "#9CA3AF";
            }}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          <div
            className="overflow-hidden"
            style={{
              backgroundColor: "#F9FAFB",
              border: "1px solid #E5E7EB",
              borderRadius: 8,
              minHeight: 220,
            }}
          >
            <BlockTemplateThumbnail
              block={template.block}
              thumbnailUrl={template.thumbnailUrl}
              size="lg"
              className="rounded-lg"
            />
          </div>
        </div>

        <div
          className="flex shrink-0 items-center justify-end gap-2 px-5 py-3.5"
          style={{ borderTop: "1px solid #E5E7EB" }}
        >
          <button
            type="button"
            onClick={(event) => {
              console.log("[BlockTemplateInsert] Close clicked", {
                target: (event.target as HTMLElement)?.tagName,
              });
              onClose();
            }}
            className="inline-flex h-10 min-w-[88px] cursor-pointer items-center justify-center rounded-lg px-4 text-[13px] font-medium transition"
            style={{
              backgroundColor: "#F3F4F6",
              color: "#374151",
              border: "1px solid #E5E7EB",
            }}
          >
            Close
          </button>
          <button
            type="button"
            onMouseDown={(event) => {
              console.log("[BlockTemplateInsert] Insert mousedown", {
                button: event.button,
                defaultPrevented: event.defaultPrevented,
              });
            }}
            onClick={(event) => {
              console.log("[BlockTemplateInsert] Insert click", {
                templateId: template.id,
                templateName: template.name,
                hasBlock: Boolean(template.block),
                blockKind: template.block?.kind,
                blockDirection: template.block?.direction,
                children: template.block?.children?.length,
              });
              event.preventDefault();
              event.stopPropagation();
              try {
                onInsert(template);
                console.log("[BlockTemplateInsert] onInsert() returned");
              } catch (err) {
                console.error("[BlockTemplateInsert] onInsert() threw", err);
              }
            }}
            className="inline-flex h-10 min-w-[88px] cursor-pointer items-center justify-center rounded-lg px-4 text-[13px] font-medium text-white transition hover:bg-[#1F2937]"
            style={{ backgroundColor: "#111827" }}
          >
            Insert
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function BlockTemplatesPanel() {
  const [templates, setTemplates] = useState<EmailBlockTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [justInsertedId, setJustInsertedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<EmailBlockTemplate | null>(null);

  const builderDocument = useBuilderStore((s) => s.document);
  const selectedId = useBuilderStore((s) => s.selectedComponentId);
  const openSaveBlockTemplate = useSaveBlockTemplateUi((s) => s.openSave);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchBlockTemplates();
      setTemplates(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load templates"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onChanged = () => {
      void reload();
    };
    window.addEventListener("block-templates-changed", onChanged);
    return () =>
      window.removeEventListener("block-templates-changed", onChanged);
  }, [reload]);

  useEffect(() => {
    if (!justInsertedId) return;
    const t = window.setTimeout(() => setJustInsertedId(null), 1200);
    return () => window.clearTimeout(t);
  }, [justInsertedId]);

  const tree = getActiveEmailTileTree(builderDocument);

  const selectedBlock = (() => {
    if (!selectedId) return null;
    const node = findEmailTile(tree, selectedId);
    if (node && node.kind === "split" && isEmailTileBlockRow(node)) return node;
    return findContainingEmailTileBlock(tree, selectedId);
  })();

  const handleInsert = (tpl: EmailBlockTemplate) => {
    console.log("[BlockTemplateInsert] handleInsert called", {
      id: tpl?.id,
      name: tpl?.name,
      hasBlock: Boolean(tpl?.block),
      block: tpl?.block
        ? {
            id: tpl.block.id,
            kind: tpl.block.kind,
            direction: tpl.block.direction,
            children: tpl.block.children?.length,
          }
        : null,
    });
    if (!tpl?.block) {
      console.warn("[BlockTemplateInsert] abort: missing tpl.block");
      return;
    }
    const store = useBuilderStore.getState();
    const anchorId = store.selectedComponentId ?? null;
    const treeBefore = getActiveEmailTileTree(store.document);
    console.log("[BlockTemplateInsert] before store insert", {
      anchorId,
      activePageId: store.document.activePageId,
      treeRootId: treeBefore?.id,
      treeKind: treeBefore?.kind,
      treeChildCount:
        treeBefore?.kind === "split" ? treeBefore.children.length : null,
    });
    try {
      store.insertEmailBlockTemplate(tpl.block, anchorId);
      const after = useBuilderStore.getState();
      const treeAfter = getActiveEmailTileTree(after.document);
      console.log("[BlockTemplateInsert] after store insert", {
        selectedComponentId: after.selectedComponentId,
        leftPanelOpen: after.emailTilesLeftPanelOpen,
        treeRootId: treeAfter?.id,
        treeChildCount:
          treeAfter?.kind === "split" ? treeAfter.children.length : null,
      });
    } catch (err) {
      console.error("[BlockTemplateInsert] store.insertEmailBlockTemplate threw", err);
      return;
    }
    setJustInsertedId(tpl.id);
    setPreview(null);
    store.setEmailTilesLeftPanelOpen(false);
    console.log("[BlockTemplateInsert] handleInsert done (preview closed, panel closed)");
  };

  const handleDelete = async (tpl: EmailBlockTemplate) => {
    if (!window.confirm(`Remove “${tpl.name}”?`)) return;
    setBusyId(tpl.id);
    try {
      await deleteBlockTemplate(tpl.id);
      if (preview?.id === tpl.id) setPreview(null);
      await reload();
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : "Failed to remove template"
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-2.5 px-2.5 py-3">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="animate-pulse overflow-hidden rounded-xl bg-zinc-100"
          >
            <div className="h-[72px] bg-zinc-200/70" />
            <div className="space-y-2 p-2.5">
              <div className="h-3 w-2/3 rounded bg-zinc-200/80" />
              <div className="h-2.5 w-1/3 rounded bg-zinc-200/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-2.5 my-3 rounded-xl border border-red-100 bg-red-50 px-3 py-3">
        <p className="text-[12px] leading-snug text-red-700">{error}</p>
        <button
          type="button"
          className="mt-2 cursor-pointer text-[11px] font-semibold text-red-800 hover:underline"
          onClick={() => void reload()}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 overflow-hidden px-2.5 py-3">
      <button
        type="button"
        disabled={!selectedBlock}
        onClick={() => {
          if (selectedBlock) openSaveBlockTemplate(selectedBlock);
        }}
        className={`flex w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
          selectedBlock
            ? "bg-app-accent text-app-accent-fg shadow-sm hover:bg-app-accent-hover active:scale-[0.99]"
            : "cursor-default border border-dashed border-zinc-200 bg-zinc-50/80 text-zinc-400"
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
            selectedBlock ? "bg-white/15" : "bg-zinc-200/60"
          }`}
        >
          <Plus size={14} strokeWidth={2.25} />
        </span>
        <span className="min-w-0">
          <span className="block text-[12px] font-semibold leading-tight">
            {selectedBlock
              ? "Save block as template"
              : "Select a block to save"}
          </span>
          <span
            className={`mt-0.5 block text-[10px] leading-snug ${
              selectedBlock ? "text-white/60" : "text-zinc-400"
            }`}
          >
            {selectedBlock
              ? "Keeps this layout for reuse"
              : "Click a Block badge on the canvas"}
          </span>
        </span>
      </button>

      {templates.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-zinc-100 bg-zinc-50/60 px-4 py-8 text-center">
          <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-zinc-400 shadow-sm ring-1 ring-zinc-200/80">
            <LayoutTemplate size={18} />
          </span>
          <p className="text-[12px] font-medium text-zinc-700">No templates yet</p>
          <p className="mt-1 max-w-[160px] text-[11px] leading-relaxed text-zinc-400">
            Save a block once, then insert it anywhere with one click.
          </p>
        </div>
      ) : (
        <ul className="thin-scroll min-h-0 flex-1 space-y-2 overflow-y-auto pb-1 pr-0.5">
          {templates.map((tpl) => {
            const busy = busyId === tpl.id;
            const inserted = justInsertedId === tpl.id;

            return (
              <li key={tpl.id}>
                <div
                  className={`group rounded-xl border bg-white transition ${
                    inserted
                      ? "border-emerald-300 ring-2 ring-emerald-100"
                      : "border-zinc-200/90 hover:border-zinc-300 hover:shadow-sm"
                  } ${busy ? "opacity-60" : ""}`}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      console.log("[BlockTemplateInsert] card thumbnail insert", {
                        id: tpl.id,
                        name: tpl.name,
                      });
                      handleInsert(tpl);
                    }}
                    className="relative block w-full cursor-pointer overflow-hidden rounded-t-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-900/20"
                    title={`Insert “${tpl.name}”`}
                  >
                    <BlockTemplateThumbnail
                      block={tpl.block}
                      thumbnailUrl={tpl.thumbnailUrl}
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-zinc-900/0 opacity-0 transition group-hover:bg-zinc-900/35 group-hover:opacity-100">
                      <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-zinc-900 shadow-md">
                        Insert
                      </span>
                    </div>
                    {inserted ? (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-emerald-500/20">
                        <span className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-md">
                          <Check size={12} strokeWidth={2.5} />
                          Added
                        </span>
                      </div>
                    ) : null}
                  </button>

                  <div className="flex items-center gap-0.5 border-t border-zinc-100 px-1.5 py-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        console.log("[BlockTemplateInsert] card name insert", {
                          id: tpl.id,
                          name: tpl.name,
                        });
                        handleInsert(tpl);
                      }}
                      className="min-w-0 flex-1 cursor-pointer truncate px-1.5 py-1 text-left text-[12px] font-semibold text-zinc-800 hover:text-zinc-950"
                      title={tpl.name}
                    >
                      {tpl.name}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Preview ${tpl.name}`}
                      title="Preview"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800"
                      onClick={(e) => {
                        e.stopPropagation();
                        console.log("[BlockTemplateInsert] Preview opened", {
                          id: tpl.id,
                          name: tpl.name,
                          hasBlock: Boolean(tpl.block),
                        });
                        setPreview(tpl);
                      }}
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Remove ${tpl.name}`}
                      title="Remove"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(tpl);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {preview ? (
        <BlockTemplatePreviewModal
          template={preview}
          onClose={() => setPreview(null)}
          onInsert={handleInsert}
        />
      ) : null}
    </div>
  );
}
