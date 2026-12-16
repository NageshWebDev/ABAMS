"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Minus,
  MousePointerClick,
  PanelLeftClose,
  Palette,
  Plus,
  Rows2,
  Smile,
  Space,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import SourceColorSwatches, { NamedHexInput } from "./SourceColorSwatches";
import type { EmailTileContentType, EmailTileNode } from "../types";
import {
  EMAIL_TILE_CONTENT_TYPES,
  canInsertEmailTileStackBand,
  describeEmailTileSplitLayer,
  findEmailTile,
  flattenEmailTileTree,
  getActiveEmailTileTree,
  getEmailTileInsertContextRole,
  isEmailTileSlotStack,
  validateEmailTileTree,
} from "../utils/emailTiles";
import BlockTemplatesPanel from "./BlockTemplatesPanel";
import EmailDesignPanel from "./EmailDesignPanel";
import IconsPanel from "./IconsPanel";

type LeftTab = "content" | "layers" | "layout" | "templates" | "icons";
type InsertKind = "block" | "column" | "stack";

const TAB_LABEL: Record<LeftTab, string> = {
  content: "Content",
  layers: "Layers",
  layout: "Layout",
  templates: "Templates",
  icons: "Icons",
};

const INSERT_HEADER: Record<InsertKind, string> = {
  block: "Insert block",
  column: "Insert column",
  stack: "Insert stack",
};

const CONTENT_ICON: Record<EmailTileContentType, LucideIcon> = {
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  spacer: Space,
  divider: Minus,
  icon: Smile,
};

function toHexColor(value: string) {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) return withHash.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, a, b, c] = withHash;
    return `#${a}${a}${b}${b}${c}${c}`.toLowerCase();
  }
  return "#ffffff";
}

function PageBackgroundPanel() {
  const backgroundColor = useBuilderStore(
    (state) => state.document.theme.backgroundColor
  );
  const updateTheme = useBuilderStore((state) => state.updateTheme);
  const checkpointHistory = useBuilderStore((state) => state.checkpointHistory);
  const transparent = /^(transparent|none)$/i.test(
    (backgroundColor || "").trim()
  );
  const swatch = toHexColor(transparent ? "#ffffff" : backgroundColor || "#ffffff");

  return (
    <div className="border-t border-zinc-100 px-3 py-3">
      <div className="pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
        Page background
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <label
          className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-300"
          title="Pick color"
          style={{
            backgroundColor: transparent ? "#ffffff" : swatch,
            backgroundImage: transparent
              ? "linear-gradient(45deg, #d4d4d8 25%, transparent 25%), linear-gradient(-45deg, #d4d4d8 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d4d4d8 75%), linear-gradient(-45deg, transparent 75%, #d4d4d8 75%)"
              : undefined,
            backgroundSize: "8px 8px",
            backgroundPosition: "0 0, 0 4px, 4px -4px, -4px 0",
          }}
        >
          <input
            type="color"
            value={swatch}
            onPointerDown={() => checkpointHistory()}
            onChange={(event) =>
              updateTheme(
                { backgroundColor: event.target.value },
                { recordHistory: false }
              )
            }
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <NamedHexInput
          value={transparent ? "" : backgroundColor || ""}
          placeholder={transparent ? "transparent" : "#ffffff"}
          onFocus={() => checkpointHistory()}
          onChange={(raw) =>
            updateTheme(
              { backgroundColor: raw },
              { recordHistory: false }
            )
          }
          onBlur={(raw) => {
            const trimmed = raw.trim();
            updateTheme(
              {
                backgroundColor: /^(transparent|none)$/i.test(trimmed)
                  ? "transparent"
                  : toHexColor(trimmed),
              },
              { recordHistory: false }
            );
          }}
          className="h-9 min-w-0 flex-1 rounded-md border border-zinc-200 px-2 text-sm"
        />
      </div>
      <button
        type="button"
        onPointerDown={() => checkpointHistory()}
        onClick={() =>
          updateTheme({
            backgroundColor: transparent ? "#ffffff" : "transparent",
          })
        }
        className={`mt-2 h-8 w-full rounded-md text-[11px] font-medium ${
          transparent
            ? "bg-app-accent text-app-accent-fg"
            : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
        }`}
      >
        Transparent
      </button>
      <SourceColorSwatches
        value={transparent ? "" : backgroundColor || ""}
        onPick={(hex) => {
          checkpointHistory();
          updateTheme({ backgroundColor: hex }, { recordHistory: false });
        }}
      />
      <p className="mt-1.5 text-[10px] leading-snug text-zinc-400">
        Fills the email page behind the tiles.
      </p>
    </div>
  );
}

function layerLabel(node: EmailTileNode) {
  if (node.kind === "split") {
    return describeEmailTileSplitLayer(node);
  }
  if (node.type === "text") {
    return node.text.trim() ? node.text.trim().slice(0, 28) : "Text";
  }
  if (node.type === "button") return node.label || "Button";
  if (node.type === "image") return node.alt || "Image";
  if (node.type === "divider") return "Divider";
  if (node.type === "icon") return node.iconName || "Icon";
  return `Spacer (${node.height}px)`;
}

export default function EmailTilesSidebar() {
  const [tab, setTab] = useState<LeftTab>("layout");
  const rootRef = useRef<HTMLElement>(null);

  const document = useBuilderStore((state) => state.document);
  const selectedId = useBuilderStore((state) => state.selectedComponentId);
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const insertKind = useBuilderStore((state) => state.emailTilesInsertKind);
  const panelOpen = useBuilderStore((state) => state.emailTilesLeftPanelOpen);
  const setEmailTilesLeftPanelOpen = useBuilderStore(
    (state) => state.setEmailTilesLeftPanelOpen
  );
  const openEmailTilesInsert = useBuilderStore(
    (state) => state.openEmailTilesInsert
  );
  const closeEmailTilesInsert = useBuilderStore(
    (state) => state.closeEmailTilesInsert
  );
  const replaceEmailTileContentType = useBuilderStore(
    (state) => state.replaceEmailTileContentType
  );
  const splitSelectedEmailTile = useBuilderStore(
    (state) => state.splitSelectedEmailTile
  );
  const insertFullWidthEmailTileRow = useBuilderStore(
    (state) => state.insertFullWidthEmailTileRow
  );
  const insertEmailTileStack = useBuilderStore(
    (state) => state.insertEmailTileStack
  );
  const insertEmailTileStackSibling = useBuilderStore(
    (state) => state.insertEmailTileStackSibling
  );
  const insertEmailTileStackBand = useBuilderStore(
    (state) => state.insertEmailTileStackBand
  );
  const removeEmailTile = useBuilderStore((state) => state.removeEmailTile);
  const tree = getActiveEmailTileTree(document);
  const layers = flattenEmailTileTree(tree);
  const treeIssues = validateEmailTileTree(tree);
  const contentLeaves = layers.filter((e) => e.node.kind === "content");
  const hasContentSelection = Boolean(
    selectedId &&
      contentLeaves.some((entry) => entry.node.id === selectedId)
  );
  const showFullStackInsert = canInsertEmailTileStackBand(tree, selectedId);
  const insertOpen = insertKind != null;

  const resolveInsertKind = (): InsertKind => {
    if (!selectedId) return "stack";
    const ctx = getEmailTileInsertContextRole(tree, selectedId);
    if (ctx.role === "block") return "block";
    if (ctx.role === "column") return "column";
    return "stack";
  };

  useEffect(() => {
    if (!insertOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeEmailTilesInsert();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [insertOpen, closeEmailTilesInsert]);

  useEffect(() => {
    if (!panelOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (rootRef.current?.contains(target)) return;
      if (target.closest("[data-floating-popover]")) return;
      // Portaled modals live on document.body — don't treat as outside click.
      if (
        target.closest("[data-block-template-preview]") ||
        target.closest("[data-save-block-template-modal]")
      ) {
        return;
      }
      // Keep panel open while working on tiles / inspector / quick bar.
      if (
        target.closest("[data-email-tile-id]") ||
        target.closest("[data-email-tile-split]") ||
        target.closest("[data-tile-quick-bar]") ||
        target.closest("[data-tile-layout-badge]") ||
        target.closest("[data-canvas-dock]")
      ) {
        return;
      }
      setEmailTilesLeftPanelOpen(false);
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [panelOpen, setEmailTilesLeftPanelOpen]);

  useEffect(() => {
    const onTemplatesChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ openPanel?: boolean }>).detail;
      if (detail?.openPanel) {
        setTab("templates");
        setEmailTilesLeftPanelOpen(true);
      }
    };
    window.addEventListener("block-templates-changed", onTemplatesChanged);
    return () =>
      window.removeEventListener("block-templates-changed", onTemplatesChanged);
  }, [setEmailTilesLeftPanelOpen]);

  // Selecting an icon (or its stack) opens the Icons library beside the inspector.
  useEffect(() => {
    if (!selectedId) return;
    const currentTree = getActiveEmailTileTree(
      useBuilderStore.getState().document
    );
    const node = findEmailTile(currentTree, selectedId);
    if (!node) return;
    let isIcon = node.kind === "content" && node.type === "icon";
    if (
      !isIcon &&
      node.kind === "split" &&
      (isEmailTileSlotStack(node) || node.slotStack)
    ) {
      isIcon = node.children.some(
        (c) => c.kind === "content" && c.type === "icon"
      );
    }
    if (!isIcon) return;
    closeEmailTilesInsert();
    setTab("icons");
    setEmailTilesLeftPanelOpen(true);
  }, [selectedId, closeEmailTilesInsert, setEmailTilesLeftPanelOpen]);

  const selectTab = (next: LeftTab) => {
    closeEmailTilesInsert();
    setTab(next);
    if (!panelOpen) setEmailTilesLeftPanelOpen(true);
  };

  const ensureSelection = () => {
    if (hasContentSelection) return selectedId!;
    const fallback =
      contentLeaves[0]?.node.id ??
      (tree.kind === "content" ? tree.id : tree.children[0]?.id);
    if (fallback) selectComponent(fallback);
    return fallback;
  };

  const runInsert = (action: () => void) => {
    action();
    closeEmailTilesInsert();
    setEmailTilesLeftPanelOpen(false);
  };

  const headerLabel = insertKind
    ? INSERT_HEADER[insertKind]
    : TAB_LABEL[tab];

  return (
    <aside
      ref={rootRef}
      className="pointer-events-auto absolute left-2 top-2 bottom-2 z-[120] flex max-h-[calc(100%-1rem)] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex w-11 shrink-0 flex-col items-center gap-0.5 border-r border-zinc-100 bg-zinc-50/80 py-2">
        <RailBtn
          title="Content & split"
          active={tab === "content" && panelOpen && !insertOpen}
          onClick={() => selectTab("content")}
        >
          <LayoutTemplate size={16} />
        </RailBtn>
        <RailBtn
          title="Tile layers"
          active={tab === "layers" && panelOpen && !insertOpen}
          onClick={() => selectTab("layers")}
        >
          <Layers size={16} />
        </RailBtn>
        <RailBtn
          title="Layout"
          active={tab === "layout" && panelOpen && !insertOpen}
          onClick={() => selectTab("layout")}
        >
          <Palette size={16} />
        </RailBtn>
        <RailBtn
          title="Block templates"
          active={tab === "templates" && panelOpen && !insertOpen}
          onClick={() => selectTab("templates")}
        >
          <LayoutGrid size={16} />
        </RailBtn>
        <RailBtn
          title="Icons"
          active={tab === "icons" && panelOpen && !insertOpen}
          onClick={() => selectTab("icons")}
        >
          <Smile size={16} />
        </RailBtn>
        <RailBtn
          title="Insert"
          active={insertOpen && panelOpen}
          onClick={() => {
            openEmailTilesInsert(resolveInsertKind());
          }}
        >
          <Plus size={16} />
        </RailBtn>

        <div className="mt-auto flex flex-col items-center gap-0.5 pb-1">
          <RailBtn
            title={panelOpen ? "Hide panel" : "Show panel"}
            active={false}
            onClick={() => {
              setEmailTilesLeftPanelOpen(!panelOpen);
            }}
          >
            <PanelLeftClose
              size={16}
              className={panelOpen ? "" : "rotate-180"}
            />
          </RailBtn>
        </div>
      </div>

      {panelOpen ? (
        <div className="flex w-[250px] min-w-0 flex-col overflow-hidden bg-white sm:w-[270px] xl:w-[290px]">
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              {headerLabel}
            </span>
            {insertOpen ? (
              <button
                type="button"
                aria-label="Close insert"
                title="Close insert"
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                onClick={() => closeEmailTilesInsert()}
              >
                <X size={14} />
              </button>
            ) : null}
          </div>

          <div
            className={`thin-scroll min-h-0 flex-1 overflow-x-hidden ${
              !insertOpen && (tab === "icons" || tab === "templates")
                ? "flex flex-col overflow-hidden"
                : "overflow-y-auto"
            }`}
          >
            {insertKind === "stack" ? (
              <LayoutInsertPanel
                kind="stack"
                selectedId={selectedId}
                showFullStackInsert={showFullStackInsert}
                onAbove={() =>
                  runInsert(() => {
                    if (selectedId) insertEmailTileStackSibling("above", selectedId);
                  })
                }
                onBelow={() =>
                  runInsert(() => {
                    if (selectedId) insertEmailTileStackSibling("below", selectedId);
                  })
                }
                onFullAbove={() =>
                  runInsert(() => {
                    if (selectedId) insertEmailTileStackBand("above", selectedId);
                  })
                }
                onFullBelow={() =>
                  runInsert(() => {
                    if (selectedId) insertEmailTileStackBand("below", selectedId);
                  })
                }
                onLeft={() =>
                  runInsert(() => {
                    if (selectedId) insertEmailTileStackSibling("left", selectedId);
                  })
                }
                onRight={() =>
                  runInsert(() => {
                    if (selectedId) insertEmailTileStackSibling("right", selectedId);
                  })
                }
              />
            ) : insertKind === "column" ? (
              <LayoutInsertPanel
                kind="column"
                selectedId={selectedId}
                onLeft={() =>
                  runInsert(() => {
                    if (selectedId) splitSelectedEmailTile("left", selectedId);
                  })
                }
                onRight={() =>
                  runInsert(() => {
                    if (selectedId) splitSelectedEmailTile("right", selectedId);
                  })
                }
              />
            ) : insertKind === "block" ? (
              <LayoutInsertPanel
                kind="block"
                selectedId={selectedId}
                onAbove={() =>
                  runInsert(() => {
                    if (selectedId)
                      insertFullWidthEmailTileRow("above", selectedId);
                  })
                }
                onBelow={() =>
                  runInsert(() => {
                    if (selectedId)
                      insertFullWidthEmailTileRow("below", selectedId);
                  })
                }
              />
            ) : tab === "layout" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <EmailDesignPanel />
                <PageBackgroundPanel />
              </div>
            ) : tab === "templates" ? (
              <BlockTemplatesPanel />
            ) : tab === "icons" ? (
              <IconsPanel />
            ) : tab === "content" ? (
              <div className="space-y-4 px-2 py-2">
                {!hasContentSelection ? (
                  <p className="px-2 py-6 text-center text-[12px] leading-relaxed text-zinc-500">
                    Select a tile to edit it
                  </p>
                ) : (
                  <>
                    <section className="space-y-1">
                      <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                        Content
                      </div>
                      {EMAIL_TILE_CONTENT_TYPES.map((entry) => {
                        const Icon = CONTENT_ICON[entry.type];
                        return (
                          <button
                            key={entry.type}
                            type="button"
                            onClick={() => {
                              const id = ensureSelection();
                              if (id) replaceEmailTileContentType(id, entry.type);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] text-zinc-700 hover:bg-zinc-100"
                          >
                            <Icon size={14} className="shrink-0 text-zinc-500" />
                            {entry.name}
                          </button>
                        );
                      })}
                    </section>

                    <section className="space-y-1">
                      <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                        Side by side
                      </div>
                      <div className="grid grid-cols-1 gap-1 px-1">
                        {(
                          [
                            [
                              "left",
                              "Column left",
                              "New column to the left",
                            ],
                            [
                              "right",
                              "Column right",
                              "New column to the right",
                            ],
                          ] as const
                        ).map(([side, label, hint]) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => {
                              const id = ensureSelection();
                              if (id) splitSelectedEmailTile(side, id);
                            }}
                            className="flex items-start gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-2 text-left hover:bg-zinc-50"
                          >
                            <Columns2
                              size={13}
                              className="mt-0.5 shrink-0 text-zinc-500"
                            />
                            <span className="min-w-0">
                              <span className="block text-[11px] font-medium text-zinc-800">
                                {label}
                              </span>
                              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                                {hint}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                        In this card
                      </div>
                      <div className="grid grid-cols-1 gap-1 px-1">
                        {(
                          [
                            ["above", "Content above", "Stack item above"],
                            ["below", "Content below", "Stack item below"],
                          ] as const
                        ).map(([side, label, hint]) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => {
                              const id = ensureSelection();
                              if (id) insertEmailTileStack(side, id);
                            }}
                            className="flex items-start gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-2 text-left hover:bg-zinc-50"
                          >
                            <Layers
                              size={13}
                              className="mt-0.5 shrink-0 text-zinc-500"
                            />
                            <span className="min-w-0">
                              <span className="block text-[11px] font-medium text-zinc-800">
                                {label}
                              </span>
                              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                                {hint}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                        New section
                      </div>
                      <div className="grid grid-cols-1 gap-1 px-1">
                        {(
                          [
                            ["above", "Section above", "Full-width row above"],
                            ["below", "Section below", "Full-width row below"],
                          ] as const
                        ).map(([side, label, hint]) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => {
                              const id = ensureSelection();
                              if (id) insertFullWidthEmailTileRow(side, id);
                            }}
                            className="flex items-start gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-2 text-left hover:bg-zinc-50"
                          >
                            <Rows2
                              size={13}
                              className="mt-0.5 shrink-0 text-zinc-500"
                            />
                            <span className="min-w-0">
                              <span className="block text-[11px] font-medium text-zinc-800">
                                {label}
                              </span>
                              <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                                {hint}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-0.5 px-2 py-2">
                {treeIssues.length > 0 && process.env.NODE_ENV !== "production" ? (
                  <p className="mx-1 mb-2 rounded-md bg-amber-50 px-2 py-1.5 text-[10px] leading-snug text-amber-800">
                    Layout check: {treeIssues[0]}
                    {treeIssues.length > 1
                      ? ` (+${treeIssues.length - 1})`
                      : ""}
                  </p>
                ) : null}
                {layers.length === 0 ? (
                  <p className="px-2 py-4 text-[11px] text-zinc-400">
                    No tiles yet.
                  </p>
                ) : (
                  layers.map(({ node, depth }) => {
                    const selected = selectedId === node.id;
                    const isSplit = node.kind === "split";
                    const Icon = isSplit
                      ? LayoutGrid
                      : CONTENT_ICON[node.type];
                    return (
                      <div
                        key={node.id}
                        className={`group flex items-center gap-1 rounded-lg ${
                          selected
                            ? isSplit
                              ? "bg-zinc-200 text-zinc-900"
                              : "bg-app-accent text-app-accent-fg"
                            : "hover:bg-zinc-100"
                        }`}
                        style={{ paddingLeft: 8 + depth * 10 }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (node.kind === "content") {
                              selectComponent(node.id);
                            } else if (node.children[0]) {
                              const firstContent =
                                flattenEmailTileTree(node).find(
                                  (e) => e.node.kind === "content"
                                )?.node.id ?? node.children[0].id;
                              selectComponent(firstContent);
                            }
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 py-2 pr-1 text-left"
                        >
                          <Icon
                            size={13}
                            className={
                              selected && !isSplit
                                ? "text-white/70"
                                : "text-zinc-500"
                            }
                          />
                          <span className="truncate text-[12px] font-medium">
                            {layerLabel(node)}
                          </span>
                        </button>
                        {node.kind === "content" && (
                          <button
                            type="button"
                            title="Delete tile"
                            onClick={() => removeEmailTile(node.id)}
                            className={`mr-1 rounded px-1.5 py-0.5 text-[10px] ${
                              selected
                                ? "text-white/70 hover:bg-white/10 hover:text-white"
                                : "text-zinc-400 opacity-0 hover:bg-zinc-200 hover:text-zinc-700 group-hover:opacity-100"
                            }`}
                          >
                            Del
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

function LayoutInsertPanel({
  kind,
  selectedId,
  showFullStackInsert = false,
  onAbove,
  onBelow,
  onFullAbove,
  onFullBelow,
  onLeft,
  onRight,
}: {
  kind: InsertKind;
  selectedId: string | null;
  showFullStackInsert?: boolean;
  onAbove?: () => void;
  onBelow?: () => void;
  onFullAbove?: () => void;
  onFullBelow?: () => void;
  onLeft?: () => void;
  onRight?: () => void;
}) {
  if (!selectedId) {
    const noun =
      kind === "block" ? "block" : kind === "column" ? "column" : "stack";
    return (
      <p className="px-3 py-6 text-center text-[12px] leading-relaxed text-zinc-500">
        Select a {noun} on the canvas, then choose where to add another {noun}.
      </p>
    );
  }

  const items: {
    key: string;
    label: string;
    description: string;
    Icon: LucideIcon;
    onPick: () => void;
  }[] = [];

  if (kind === "block") {
    items.push(
      {
        key: "above",
        label: "Above",
        description: "New block section above this one",
        Icon: ArrowUp,
        onPick: () => onAbove?.(),
      },
      {
        key: "below",
        label: "Below",
        description: "New block section below this one",
        Icon: ArrowDown,
        onPick: () => onBelow?.(),
      }
    );
  } else if (kind === "column") {
    items.push(
      {
        key: "left",
        label: "Left",
        description: "New column to the left of this one",
        Icon: ArrowLeft,
        onPick: () => onLeft?.(),
      },
      {
        key: "right",
        label: "Right",
        description: "New column to the right of this one",
        Icon: ArrowRight,
        onPick: () => onRight?.(),
      }
    );
  } else {
    items.push(
      {
        key: "above",
        label: "Above",
        description: "Stack directly above this one (same cell)",
        Icon: ArrowUp,
        onPick: () => onAbove?.(),
      },
      {
        key: "below",
        label: "Below",
        description: "Stack directly below this one (same cell)",
        Icon: ArrowDown,
        onPick: () => onBelow?.(),
      }
    );
    if (showFullStackInsert) {
      items.push(
        {
          key: "full-above",
          label: "Full width above",
          description: "Spans the whole column, above this side-by-side row",
          Icon: ArrowUp,
          onPick: () => onFullAbove?.(),
        },
        {
          key: "full-below",
          label: "Full width below",
          description: "Spans the whole column, below this side-by-side row",
          Icon: ArrowDown,
          onPick: () => onFullBelow?.(),
        }
      );
    }
    items.push(
      {
        key: "left",
        label: "Left",
        description: "Add a stack to the left of this one",
        Icon: ArrowLeft,
        onPick: () => onLeft?.(),
      },
      {
        key: "right",
        label: "Right",
        description: "Add a stack to the right of this one",
        Icon: ArrowRight,
        onPick: () => onRight?.(),
      }
    );
  }

  const intro =
    kind === "block"
      ? "Choose where the new block should go relative to the selected block."
      : kind === "column"
        ? "Choose where the new column should go relative to the selected column."
        : "Choose where the new stack should go relative to the selected stack.";

  const hoverClass =
    kind === "block"
      ? "hover:bg-app-accent-soft"
      : kind === "column"
        ? "hover:bg-purple-50"
        : "hover:bg-violet-50";
  const iconClass =
    kind === "block"
      ? "text-app-accent"
      : kind === "column"
        ? "text-purple-500"
        : "text-violet-500";

  return (
    <div className="space-y-1 px-2 py-2">
      <p className="px-2 pb-2 text-[11px] leading-snug text-zinc-400">{intro}</p>
      {items.map(({ key, label, description, Icon, onPick }) => (
        <button
          key={key}
          type="button"
          onClick={onPick}
          className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-2.5 text-left ${hoverClass}`}
        >
          <Icon size={14} className={`mt-0.5 shrink-0 ${iconClass}`} />
          <span className="min-w-0">
            <span className="block text-[12px] font-medium text-zinc-800">
              {label}
            </span>
            <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
              {description}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function RailBtn({
  children,
  title,
  onClick,
  active,
}: {
  children: ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
        active
          ? "bg-app-accent text-app-accent-fg"
          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      }`}
    >
      {children}
    </button>
  );
}
