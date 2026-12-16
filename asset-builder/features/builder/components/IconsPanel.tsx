"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Smile } from "lucide-react";

import type { EmailTileIconStyle } from "../types";
import {
  emailIconLucideProps,
  filterEmailIcons,
  resolveEmailIcon,
} from "../utils/emailIconCatalog";
import {
  loadRecentEmailIcons,
  pushRecentEmailIcon,
  type RecentEmailIcon,
} from "../utils/recentEmailIcons";
import { useBuilderStore } from "../store/builderStore";
import {
  findEmailTile,
  getActiveEmailTileTree,
  isEmailTileSlotStack,
} from "../utils/emailTiles";

function resolveIconTargetId(
  tree: ReturnType<typeof getActiveEmailTileTree>,
  selectedId: string | null
): string | null {
  if (!selectedId) return null;
  const node = findEmailTile(tree, selectedId);
  if (!node) return null;
  if (node.kind === "content") return node.id;
  if (isEmailTileSlotStack(node) || node.slotStack) {
    const child = node.children.find((c) => c.kind === "content");
    return child?.id ?? null;
  }
  return null;
}

function IconGridButton({
  name,
  style,
  active,
  onPick,
}: {
  name: string;
  style: EmailTileIconStyle;
  active: boolean;
  onPick: (name: string, style: EmailTileIconStyle) => void;
}) {
  const Icon = resolveEmailIcon(name);
  if (!Icon) return null;
  const props = emailIconLucideProps(style, "#3f3f46", 16);
  return (
    <button
      type="button"
      title={`${name} (${style})`}
      aria-label={`${name} ${style}`}
      onClick={() => onPick(name, style)}
      className={`flex h-9 w-full items-center justify-center rounded-md transition ${
        active
          ? "bg-app-accent text-app-accent-fg"
          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      }`}
    >
      <Icon
        {...props}
        color={active ? "#ffffff" : props.color}
        fill={
          style === "solid" ? (active ? "#ffffff" : props.fill) : "none"
        }
      />
    </button>
  );
}

export default function IconsPanel() {
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<EmailTileIconStyle>("outline");
  const [recent, setRecent] = useState<RecentEmailIcon[]>([]);

  const document = useBuilderStore((s) => s.document);
  const selectedId = useBuilderStore((s) => s.selectedComponentId);
  const selectComponent = useBuilderStore((s) => s.selectComponent);
  const applyEmailTileIcon = useBuilderStore((s) => s.applyEmailTileIcon);

  const tree = getActiveEmailTileTree(document);
  const icons = useMemo(() => filterEmailIcons(query), [query]);

  const selectedNode = selectedId ? findEmailTile(tree, selectedId) : null;
  const selectedIcon =
    selectedNode?.kind === "content" && selectedNode.type === "icon"
      ? selectedNode
      : selectedNode &&
          (isEmailTileSlotStack(selectedNode) || selectedNode.slotStack)
        ? (() => {
            const child = selectedNode.children.find(
              (c) => c.kind === "content" && c.type === "icon"
            );
            return child && child.kind === "content" && child.type === "icon"
              ? child
              : null;
          })()
        : null;

  const activeIconName = selectedIcon?.iconName ?? null;
  const activeStyle = selectedIcon?.iconStyle ?? style;

  useEffect(() => {
    setRecent(loadRecentEmailIcons());
  }, []);

  // Keep Outline/Solid toggle in sync with the selected canvas icon.
  useEffect(() => {
    if (selectedIcon) {
      setStyle(selectedIcon.iconStyle);
      setRecent(
        pushRecentEmailIcon({
          name: selectedIcon.iconName,
          style: selectedIcon.iconStyle,
        })
      );
    }
  }, [selectedIcon?.id, selectedIcon?.iconName, selectedIcon?.iconStyle]);

  const pick = (iconName: string, iconStyle: EmailTileIconStyle = style) => {
    let targetId = resolveIconTargetId(tree, selectedId);
    if (!targetId) {
      const walk = (n: typeof tree): string | null => {
        if (n.kind === "content") return n.id;
        for (const c of n.children) {
          const id = walk(c);
          if (id) return id;
        }
        return null;
      };
      targetId = walk(tree);
    }
    if (!targetId) return;
    setStyle(iconStyle);
    applyEmailTileIcon(targetId, { iconName, iconStyle });
    selectComponent(targetId);
    setRecent(pushRecentEmailIcon({ name: iconName, style: iconStyle }));
  };

  const showRecent = !query.trim() && recent.length > 0;
  const catalog = icons.filter(
    (entry) =>
      !showRecent ||
      !recent.some((r) => r.name === entry.name && r.style === style)
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className="shrink-0 space-y-2 border-b border-zinc-100 px-2.5 py-2.5">
        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search icons…"
            className="h-8 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-[12px] text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
          />
        </div>
        <div className="flex rounded-lg bg-zinc-100 p-0.5">
          {(["outline", "solid"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStyle(s)}
              className={`h-7 flex-1 rounded-md text-[11px] font-medium capitalize transition ${
                style === s
                  ? "bg-white text-zinc-900 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 py-2">
        {!selectedId ? (
          <p className="mb-2 px-1 text-[11px] leading-snug text-zinc-400">
            Select a tile, then pick an icon — or pick now to fill the first
            content slot.
          </p>
        ) : null}

        {showRecent ? (
          <div className="mb-3">
            <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              Recent
            </div>
            <div
              className="w-full"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                gap: 4,
              }}
            >
              {recent.map((entry) => (
                <IconGridButton
                  key={`${entry.name}:${entry.style}`}
                  name={entry.name}
                  style={entry.style}
                  active={
                    activeIconName === entry.name &&
                    activeStyle === entry.style
                  }
                  onPick={pick}
                />
              ))}
            </div>
          </div>
        ) : null}

        {icons.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-2 py-10 text-center text-zinc-400">
            <Smile size={20} />
            <p className="text-[12px]">No icons match “{query.trim()}”</p>
          </div>
        ) : (
          <div>
            {showRecent ? (
              <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                All icons
              </div>
            ) : null}
            <div
              className="w-full"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                gap: 4,
              }}
            >
              {(showRecent ? catalog : icons).map(({ name }) => (
                <IconGridButton
                  key={name}
                  name={name}
                  style={style}
                  active={activeIconName === name && activeStyle === style}
                  onPick={pick}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
