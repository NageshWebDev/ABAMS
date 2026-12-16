"use client";

import { useEffect, useRef, useState } from "react";
import {
  Columns2,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Megaphone,
  Minus,
  MousePointerClick,
  PanelLeftClose,
  PanelTop,
  Palette,
  RectangleHorizontal,
  Rows2,
  Rows3,
  Rows4,
  Space,
  Type,
  type LucideIcon,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import type { EmailBlock, EmailBlockType } from "../types";
import {
  EMAIL_BLOCK_CATALOG,
  getActiveEmailBlocks,
  STRUCTURE_PRESETS,
  type StructurePresetId,
} from "../utils/emailBlocks";
import EmailDesignPanel from "./EmailDesignPanel";

type LeftTab = "blocks" | "layers" | "design";

const TAB_LABEL: Record<LeftTab, string> = {
  blocks: "Blocks",
  layers: "Layers",
  design: "Design",
};

const BLOCK_ICON: Record<EmailBlockType, LucideIcon> = {
  header: PanelTop,
  hero: LayoutTemplate,
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  divider: Minus,
  spacer: Space,
  footer: PanelTop,
  columns: Columns2,
  productRow: Rows2,
  accent: Megaphone,
  featureRow2: RectangleHorizontal,
  featureRow3: Rows3,
  featureRow4: Rows4,
  structure: LayoutGrid,
};

const BLOCK_GROUPS: Array<{
  label: string;
  types: EmailBlockType[];
}> = [
  { label: "Structure", types: ["header", "hero", "footer"] },
  { label: "Content", types: ["text", "image", "button", "accent"] },
  { label: "Commerce", types: ["productRow"] },
  {
    label: "Cards & Columns",
    types: ["structure", "featureRow2", "featureRow3", "featureRow4", "columns"],
  },
  { label: "Spacing", types: ["divider", "spacer"] },
];

function blockIcon(type: string): LucideIcon {
  return BLOCK_ICON[type as EmailBlockType] ?? LayoutTemplate;
}

function blockLabel(block: EmailBlock) {
  switch (block.type) {
    case "header":
      return block.logoText || "Header";
    case "hero":
      return block.headline.slice(0, 28) || "Hero";
    case "text":
      return block.text.slice(0, 28) || "Text";
    case "image":
      return block.alt || "Image";
    case "button":
      return block.label || "Button";
    case "divider":
      return "Divider";
    case "spacer":
      return `Spacer (${block.height}px)`;
    case "footer":
      return "Footer";
    case "columns":
      return "2 columns";
    case "productRow":
      return block.title.slice(0, 28) || "Product row";
    case "accent":
      return block.text.slice(0, 28) || "Accent band";
    case "featureRow2":
      return "1×2 cards";
    case "featureRow3":
      return "1×3 cards";
    case "featureRow4":
      return "1×4 cards";
    case "structure":
      return `${block.columns.length} column structure`;
    default:
      return "Block";
  }
}

export default function EmailSidebar() {
  const [tab, setTab] = useState<LeftTab>("blocks");
  const [panelOpen, setPanelOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);

  const document = useBuilderStore((state) => state.document);
  const selectedId = useBuilderStore((state) => state.selectedComponentId);
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const addEmailBlock = useBuilderStore((state) => state.addEmailBlock);
  const addEmailStructure = useBuilderStore((state) => state.addEmailStructure);
  const removeEmailBlock = useBuilderStore((state) => state.removeEmailBlock);
  const designFitNonce = useBuilderStore((state) => state.designFitNonce);

  const blocks = getActiveEmailBlocks(document);
  const catalogByType = new Map(
    EMAIL_BLOCK_CATALOG.map((item) => [item.type, item] as const)
  );

  useEffect(() => {
    if (designFitNonce === 0) return;
    setPanelOpen(false);
  }, [designFitNonce]);

  useEffect(() => {
    if (!panelOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-floating-popover]")
      ) {
        return;
      }
      setPanelOpen(false);
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [panelOpen]);

  const selectTab = (next: LeftTab) => {
    setTab(next);
    if (!panelOpen) setPanelOpen(true);
  };

  return (
    <aside
      ref={rootRef}
      className="pointer-events-auto absolute left-2 top-2 bottom-2 z-40 flex max-h-[calc(100%-1rem)] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex w-11 shrink-0 flex-col items-center gap-0.5 border-r border-zinc-100 bg-zinc-50/80 py-2">
        <RailBtn
          title="Add blocks"
          active={tab === "blocks" && panelOpen}
          onClick={() => selectTab("blocks")}
        >
          <LayoutTemplate size={16} />
        </RailBtn>
        <RailBtn
          title="Block layers"
          active={tab === "layers" && panelOpen}
          onClick={() => selectTab("layers")}
        >
          <Layers size={16} />
        </RailBtn>
        <RailBtn
          title="Canvas design"
          active={tab === "design" && panelOpen}
          onClick={() => selectTab("design")}
        >
          <Palette size={16} />
        </RailBtn>

        <div className="mt-auto flex flex-col items-center gap-0.5 pb-1">
          <RailBtn
            title={panelOpen ? "Hide panel" : "Show panel"}
            active={false}
            onClick={() => setPanelOpen((open) => !open)}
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
          <div className="flex h-10 shrink-0 items-center border-b border-zinc-100 px-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              {TAB_LABEL[tab]}
            </span>
          </div>

          <div className="thin-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
            {tab === "design" ? (
              <EmailDesignPanel />
            ) : tab === "blocks" ? (
              <div className="space-y-3 px-2 py-2">
                {BLOCK_GROUPS.map((group) => (
                  <section key={group.label} className="space-y-1">
                    <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                      {group.label}
                    </div>
                    {group.label === "Cards & Columns" ? (
                      <>
                        {STRUCTURE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              addEmailStructure(preset.id as StructurePresetId);
                              setTab("layers");
                            }}
                            className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-zinc-100"
                          >
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-600">
                              <LayoutGrid size={14} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-zinc-900">
                                + {preset.name}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-zinc-400">
                                {preset.description} · resize on canvas
                              </span>
                            </span>
                          </button>
                        ))}
                        {group.types
                          .filter((type) => type !== "structure")
                          .map((type) => {
                            const item = catalogByType.get(type);
                            if (!item) return null;
                            const Icon = blockIcon(item.type);
                            return (
                              <button
                                key={item.type}
                                type="button"
                                onClick={() => {
                                  addEmailBlock(item.type);
                                  setTab("layers");
                                }}
                                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-zinc-100"
                              >
                                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-600">
                                  <Icon size={14} />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-sm font-medium text-zinc-900">
                                    + {item.name}
                                  </span>
                                  <span className="mt-0.5 block text-[11px] text-zinc-400">
                                    {item.description}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                      </>
                    ) : (
                      group.types.map((type) => {
                        const item = catalogByType.get(type);
                        if (!item) return null;
                        const Icon = blockIcon(item.type);
                        return (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => {
                              addEmailBlock(item.type);
                              setTab("layers");
                            }}
                            className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-zinc-100"
                          >
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-600">
                              <Icon size={14} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-zinc-900">
                                + {item.name}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-zinc-400">
                                {item.description}
                              </span>
                            </span>
                          </button>
                        );
                      })
                    )}
                  </section>
                ))}
              </div>
            ) : (
              <div className="space-y-0.5 px-2 py-2">
                {blocks.length === 0 ? (
                  <p className="px-2 py-4 text-[12px] leading-relaxed text-zinc-500">
                    No blocks yet. Add blocks from the Blocks tab.
                  </p>
                ) : (
                  blocks.map((block) => {
                    const Icon = blockIcon(block.type);
                    const active = selectedId === block.id;
                    return (
                      <div
                        key={block.id}
                        className={`group flex items-center gap-1 rounded-lg ${
                          active ? "bg-app-accent text-app-accent-fg" : "hover:bg-zinc-100"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectComponent(block.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left"
                        >
                          <Icon
                            size={14}
                            className={active ? "text-zinc-300" : "text-zinc-500"}
                          />
                          <span className="truncate text-[12px] font-medium">
                            {blockLabel(block)}
                          </span>
                        </button>
                        <button
                          type="button"
                          title="Delete block"
                          onClick={() => removeEmailBlock(block.id)}
                          className={`mr-1 hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] group-hover:flex ${
                            active
                              ? "text-zinc-300 hover:bg-white/10 hover:text-white"
                              : "text-zinc-400 hover:bg-zinc-200 hover:text-red-600"
                          }`}
                        >
                          ×
                        </button>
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

function RailBtn({
  children,
  title,
  onClick,
  active,
}: {
  children: React.ReactNode;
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
