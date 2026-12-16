"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Braces,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  File as FileIcon,
  FileCode2,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  GitBranch,
  Image as ImageIcon,
  Info,
  LayoutTemplate,
  ListTree,
  Loader2,
  MoreHorizontal,
  MoreVertical,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Settings2,
  Stamp,
  Trash2,
  Type,
  X,
} from "lucide-react";
import Editor from "@monaco-editor/react";

import PackageMetadataDrawer from "./PackageMetadataDrawer";
import SourceLibraryDrawer, {
  type SourceLibraryKind,
} from "./SourceLibraryDrawer";
import { useTheme } from "@/components/theme/ThemeProvider";
import JSZip from "jszip";

import { downloadBlob, safeFilename } from "@/features/builder/utils/download";
import { useUiDialogStore } from "@/features/builder/store/uiDialogStore";
import { assetTypes } from "@/features/builder/assetTypes";
import type { AssetType, BuilderDocument } from "@/features/builder/types";
import { createUniqueAssetId } from "@/features/builder/utils/assetIds";
import { emailDadArtboardSize } from "@/features/builder/utils/emailDad";

import {
  createAssetPackage,
  createFileNode,
  createProject,
  createSourceFolder,
  putFileContent,
  deleteFileNode,
  deleteProject,
  fetchAssetPackage,
  fetchFileNode,
  fetchProjectTree,
  fetchUserProjects,
  renameFileNode,
  renameProject,
} from "./api";
import {
  createProjectAssetPackage,
  openAssetPackageInBuilder,
  renderDocumentHtml,
} from "./assetPackages";
import { useAuth } from "@/features/auth/AuthProvider";
import type { AssetPackage, FileNode, FileNodeTree, Project } from "./types";

const SOURCE_IMAGE_FILE = "srcImageCDN.json";
const SOURCE_FONT_FILE = "srcFonts.json";
const SOURCE_COLOR_FILE = "srcColors.json";
const SOURCE_LOGO_FILE = "srcLogos.json";

/** Folders, source folders, and asset packages can be entered in the browser. */
function isBrowseContainer(node: { type: string }): boolean {
  return node.type === "folder" || node.type === "asset" || node.type === "source";
}

function isSourceFolder(node: { type: string }): boolean {
  return node.type === "source";
}

function isSourceImageFile(node: { type: string; name: string }): boolean {
  return node.type === "file" && node.name === SOURCE_IMAGE_FILE;
}

function isSourceFontFile(node: { type: string; name: string }): boolean {
  return node.type === "file" && node.name === SOURCE_FONT_FILE;
}

function isSourceColorFile(node: { type: string; name: string }): boolean {
  return node.type === "file" && node.name === SOURCE_COLOR_FILE;
}

function isSourceLogoFile(node: { type: string; name: string }): boolean {
  return node.type === "file" && node.name === SOURCE_LOGO_FILE;
}

function isSourceDataFile(node: { type: string; name: string }): boolean {
  return (
    isSourceImageFile(node) ||
    isSourceFontFile(node) ||
    isSourceColorFile(node) ||
    isSourceLogoFile(node)
  );
}

const SOURCE_LIBRARIES: {
  match: (node: { type: string; name: string }) => boolean;
  title: string;
  description: string;
  icon: typeof Palette;
}[] = [
  {
    match: isSourceColorFile,
    title: "Color palette",
    description: "Named colors for assets in this folder.",
    icon: Palette,
  },
  {
    match: isSourceFontFile,
    title: "Fonts",
    description: "Typefaces for text in non-email assets.",
    icon: Type,
  },
  {
    match: isSourceImageFile,
    title: "Images",
    description: "CDN images for non-email assets.",
    icon: ImageIcon,
  },
  {
    match: isSourceLogoFile,
    title: "Logos",
    description: "Logo files from a CDN link.",
    icon: Stamp,
  },
];

function sourceLibraryFor(node: { type: string; name: string }) {
  return SOURCE_LIBRARIES.find((entry) => entry.match(node)) ?? null;
}

function isPackageJsonFile(node: { type: string; name: string }): boolean {
  return (
    node.type === "file" &&
    (node.name === "asset.json" || node.name === "metadata.json")
  );
}

function isPackageHtmlFile(node: { type: string; name: string }): boolean {
  return node.type === "file" && node.name === "asset.html";
}

function extractHtmlContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (
    content &&
    typeof content === "object" &&
    "html" in content &&
    typeof (content as { html: unknown }).html === "string"
  ) {
    return (content as { html: string }).html;
  }
  return "";
}

/** Display node for the main grid / tree. */
type DisplayNode = FileNodeTree & {
  displayName?: string;
  /** Grid click behavior for asset tiles. */
  action?: "browse" | "open-builder" | "view-json";
};

/** Package file children shown in the asset detail panel. */
function listPackageFiles(pkg: FileNodeTree): DisplayNode[] {
  return (pkg.children ?? [])
    .filter((n) => n.type === "file")
    .map((child) => ({
      ...child,
      children: [],
      displayName: child.name,
      action:
        isPackageJsonFile(child) || isSourceDataFile(child)
          ? ("view-json" as const)
          : ("browse" as const),
    }));
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Children of a normal folder / project root (packages appear as single entries). */
function listFolderChildren(nodes: FileNodeTree[]): DisplayNode[] {
  return nodes.map((n) => ({
    ...n,
    displayName: n.name,
    action:
      n.type === "asset" || n.type === "folder" || n.type === "source"
        ? "browse"
        : isPackageJsonFile(n) || isSourceDataFile(n)
          ? "view-json"
          : "browse",
  }));
}

/** Explorer palette — follows app light/dark via CSS variables */
const C = {
  bg: "var(--explorer-bg)",
  bgHover: "var(--explorer-bg-hover)",
  bgActive: "var(--explorer-bg-active)",
  border: "var(--explorer-border)",
  text: "var(--explorer-text)",
  textDim: "var(--explorer-text-dim)",
  textBright: "var(--explorer-text-bright)",
  accent: "var(--explorer-accent)",
  icon: "var(--explorer-icon)",
  iconHoverBg: "var(--explorer-icon-hover)",
};

/** Side panel width — change this number to resize the explorer. */
const EXPLORER_WIDTH_PX = 320;

/** Folder/file tile size in the main browser grid. */
const FOLDER_CARD_WIDTH_PX = 220;

function itemCountLabel(node: FileNodeTree): string {
  const n = node.children?.length ?? 0;
  return n === 1 ? "1 item" : `${n} items`;
}

function assetTypeMeta(assetType: string | null | undefined) {
  if (!assetType) return null;
  return assetTypes.find((entry) => entry.type === assetType) ?? null;
}

type AssetSortKey = "type" | "name" | "created" | "updated" | "size";
type SortDir = "asc" | "desc";

function assetTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function compareAssets(a: DisplayNode, b: DisplayNode, key: AssetSortKey, dir: SortDir): number {
  const sign = dir === "asc" ? 1 : -1;
  const nameA = (a.displayName ?? a.name).toLocaleLowerCase();
  const nameB = (b.displayName ?? b.name).toLocaleLowerCase();
  if (key === "name" || key === "type") {
    if (key === "type") {
      const typeA = assetTypeMeta(a.asset_type)?.name ?? "";
      const typeB = assetTypeMeta(b.asset_type)?.name ?? "";
      const byType = typeA.localeCompare(typeB);
      if (byType !== 0) return byType * sign;
    }
    return nameA.localeCompare(nameB) * (key === "name" ? sign : 1);
  }
  if (key === "size") {
    const sizeA = a.size_bytes ?? -1;
    const sizeB = b.size_bytes ?? -1;
    if (sizeA < 0 && sizeB < 0) return nameA.localeCompare(nameB);
    if (sizeA < 0) return 1;
    if (sizeB < 0) return -1;
    if (sizeA !== sizeB) return (sizeA - sizeB) * sign;
    return nameA.localeCompare(nameB);
  }
  const timeA = assetTimestamp(key === "created" ? a.created_at : a.updated_at);
  const timeB = assetTimestamp(key === "created" ? b.created_at : b.updated_at);
  if (timeA == null && timeB == null) return nameA.localeCompare(nameB);
  if (timeA == null) return 1;
  if (timeB == null) return -1;
  if (timeA !== timeB) return (timeA - timeB) * sign;
  return nameA.localeCompare(nameB);
}

function SourceFolderButton({
  busy,
  source,
  onOpen,
  onCreate,
}: {
  busy?: boolean;
  source: FileNodeTree | null;
  onOpen: (node: FileNodeTree) => void;
  onCreate: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => (source ? onOpen(source) : onCreate())}
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-app-border bg-app-surface px-3.5 text-[13px] font-medium text-app-fg shadow-sm hover:bg-app-hover disabled:cursor-default disabled:opacity-50"
    >
      <FolderInput size={15} strokeWidth={2} />
      {source ? "Source" : "New source"}
    </button>
  );
}

function NewAssetDropdown({
  busy,
  onPick,
}: {
  busy?: boolean;
  onPick: (type: AssetType) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-app-accent px-3.5 text-[13px] font-medium text-app-accent-fg shadow-sm hover:bg-app-accent-hover disabled:cursor-default disabled:opacity-50"
      >
        <Plus size={15} strokeWidth={2.25} />
        New asset
        <ChevronDown size={14} className="opacity-70" />
      </button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-10 z-50 max-h-[min(24rem,70vh)] w-56 overflow-y-auto overflow-x-hidden rounded-xl border border-app-border bg-app-surface py-1 shadow-lg shadow-[var(--app-shadow)]">
            {assetTypes
              .filter((item) => !item.beta)
              .map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setOpen(false);
                      onPick(item.type);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-[13px] text-app-fg hover:bg-app-hover disabled:opacity-50"
                  >
                    <Icon size={16} className="shrink-0 text-app-muted-fg" strokeWidth={1.75} />
                    {item.name}
                  </button>
                );
              })}
            <div className="mx-3 my-1 h-px bg-app-border" role="separator" />
            {assetTypes
              .filter((item) => item.beta)
              .map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setOpen(false);
                      onPick(item.type);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-[13px] text-app-fg hover:bg-app-hover disabled:opacity-50"
                  >
                    <Icon size={16} className="shrink-0 text-app-muted-fg" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="shrink-0 rounded-full bg-app-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-app-accent-soft-fg">
                      Beta
                    </span>
                  </button>
                );
              })}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Collapsed middle path segments for deep breadcrumbs. */
function BreadcrumbOverflow({
  crumbs,
  onOpen,
}: {
  crumbs: FileNodeTree[];
  onOpen: (node: FileNodeTree) => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const el = buttonRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, left: rect.left });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  return (
    <span className="relative flex shrink-0 items-center gap-1.5">
      <ChevronRight size={14} className="shrink-0 text-app-faint" />
      <button
        ref={buttonRef}
        type="button"
        aria-label="Show hidden path"
        title="Show hidden folders"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-app-muted-fg hover:bg-app-muted hover:text-app-fg"
      >
        <MoreHorizontal size={14} />
      </button>
      {open && menuPos
        ? createPortal(
            <>
              <button
                type="button"
                aria-label="Close menu"
                className="fixed inset-0 z-[60] cursor-default"
                onClick={() => setOpen(false)}
              />
              <div
                className="fixed z-[70] max-h-[min(20rem,50vh)] min-w-[12rem] max-w-[18rem] overflow-y-auto rounded-xl border border-app-border bg-app-surface py-1 shadow-lg shadow-[var(--app-shadow)]"
                style={{ top: menuPos.top, left: menuPos.left }}
              >
                {crumbs.map((crumb) => (
                  <button
                    key={crumb.id}
                    type="button"
                    title={crumb.name}
                    onClick={() => {
                      setOpen(false);
                      onOpen(crumb);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[13px] text-app-fg-secondary hover:bg-app-hover"
                  >
                    <Folder size={14} className="shrink-0 text-app-subtle" />
                    <span className="truncate">{crumb.name}</span>
                  </button>
                ))}
              </div>
            </>,
            document.body
          )
        : null}
    </span>
  );
}

function nextCopyName(name: string, existing: string[]): string {
  const taken = new Set(existing.map((entry) => entry.trim().toLowerCase()));
  const base = `${name} copy`;
  if (!taken.has(base.toLowerCase())) return base;
  let index = 2;
  while (taken.has(`${base} ${index}`.toLowerCase())) index += 1;
  return `${base} ${index}`;
}

function formatAssetDate(value: string | null | undefined): string {
  const time = assetTimestamp(value);
  if (time == null) return "—";
  const date = new Date(time);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function AssetRowMenu({
  label,
  busy,
  onDuplicate,
  onDelete,
}: {
  label: string;
  busy: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const el = buttonRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = 160;
      setMenuPos({
        top: rect.bottom + 4,
        left: Math.max(8, rect.right - width),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  return (
    <span
      className={`flex w-8 shrink-0 items-center justify-end ${
        open ? "opacity-100" : "opacity-0 group-hover:opacity-100"
      }`}
    >
      <button
        ref={buttonRef}
        type="button"
        title="Asset actions"
        aria-label={`Actions for ${label}`}
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-app-subtle hover:bg-app-muted hover:text-app-fg disabled:cursor-default disabled:opacity-40"
      >
        <MoreVertical size={16} />
      </button>
      {open && menuPos
        ? createPortal(
            <>
              <button
                type="button"
                aria-label="Close menu"
                className="fixed inset-0 z-[60] cursor-default"
                onClick={() => setOpen(false)}
              />
              <div
                className="fixed z-[70] w-40 overflow-hidden rounded-xl border border-app-border bg-app-surface py-1 shadow-lg shadow-[var(--app-shadow)]"
                style={{ top: menuPos.top, left: menuPos.left }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onDuplicate();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[13px] text-app-fg-secondary hover:bg-app-hover"
                >
                  <Copy size={14} />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onDelete();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[13px] text-app-accent hover:bg-app-hover"
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </div>
            </>,
            document.body
          )
        : null}
    </span>
  );
}

function AssetDetailsList({
  assets,
  sortKey,
  sortDir,
  busy,
  onSort,
  onOpen,
  onDuplicate,
  onDelete,
}: {
  assets: DisplayNode[];
  sortKey: AssetSortKey;
  sortDir: SortDir;
  busy: boolean;
  onSort: (key: AssetSortKey) => void;
  onOpen: (node: DisplayNode) => void;
  onDuplicate: (node: DisplayNode) => void;
  onDelete: (node: DisplayNode) => void;
}) {
  const rows = [...assets].sort((a, b) => compareAssets(a, b, sortKey, sortDir));
  const dateKey: AssetSortKey = sortKey === "created" ? "created" : "updated";
  const columns: { key: AssetSortKey; label: string; className: string }[] = [
    { key: "name", label: "Name", className: "min-w-0 flex-1" },
    {
      key: dateKey,
      label: dateKey === "created" ? "Date created" : "Date modified",
      className: "w-44 shrink-0",
    },
    { key: "type", label: "Type", className: "w-36 shrink-0" },
    { key: "size", label: "Size", className: "w-24 shrink-0 text-right" },
  ];

  return (
    <section>
      <p className="mb-2.5 text-[12px] font-medium text-app-subtle">
        {assets.length} {assets.length === 1 ? "asset" : "assets"}
      </p>
      <div className="overflow-x-auto rounded-xl border border-app-border bg-app-surface shadow-sm shadow-[var(--app-shadow)]">
        <div className="min-w-[720px]">
        <div className="flex items-center gap-3 border-b border-app-border px-3 py-2 text-[12px] font-medium text-app-subtle">
          {columns.map((column) => {
            const active = sortKey === column.key;
            return (
              <button
                key={column.label}
                type="button"
                onClick={() => onSort(column.key)}
                className={`inline-flex cursor-pointer items-center gap-1 text-left hover:text-app-fg ${column.className} ${
                  column.key === "name" ? "pl-[26px]" : ""
                } ${column.key === "size" ? "justify-end" : ""}`}
              >
                <span>{column.label}</span>
                {active ? (
                  sortDir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />
                ) : null}
              </button>
            );
          })}
          <span className="w-8 shrink-0" aria-hidden />
        </div>
        <ul>
          {rows.map((node) => {
            const meta = assetTypeMeta(node.asset_type);
            const TypeIcon = meta?.icon ?? LayoutTemplate;
            const dateValue = dateKey === "created" ? node.created_at : node.updated_at;
            const label = node.displayName ?? node.name;
            return (
              <li
                key={node.id}
                className="group flex items-center gap-3 border-t border-app-border-subtle px-3 first:border-t-0 hover:bg-app-hover"
              >
                <button
                  type="button"
                  onClick={() => onOpen(node)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 text-left"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <TypeIcon size={16} className="shrink-0 text-app-accent" strokeWidth={1.75} />
                    <span className="truncate text-[13px] font-medium text-app-fg">
                      {label}
                    </span>
                  </span>
                  <span className="w-44 shrink-0 truncate text-[12px] text-app-muted-fg">
                    {formatAssetDate(dateValue)}
                  </span>
                  <span className="w-36 shrink-0 truncate text-[12px] text-app-muted-fg">
                    {meta?.name ?? "Asset"}
                  </span>
                  <span className="w-24 shrink-0 text-right text-[12px] text-app-muted-fg">
                    {node.size_bytes != null ? formatBytes(node.size_bytes) : "—"}
                  </span>
                </button>
                <AssetRowMenu
                  label={label}
                  busy={busy}
                  onDuplicate={() => onDuplicate(node)}
                  onDelete={() => onDelete(node)}
                />
              </li>
            );
          })}
        </ul>
        </div>
      </div>
    </section>
  );
}

function FolderBrowserGrid({
  items,
  onOpenFolder,
  onViewJson,
  onDuplicateAsset,
  onDeleteAsset,
  sortKey,
  sortDir,
  onSort,
  busy = false,
  emptyTitle = "This folder is empty",
  emptyHint = "Use New asset in the toolbar to get started",
}: {
  items: DisplayNode[];
  onOpenFolder: (node: FileNodeTree) => void;
  onViewJson: (node: FileNodeTree) => void;
  onDuplicateAsset: (node: FileNodeTree) => void;
  onDeleteAsset: (node: FileNodeTree) => void;
  sortKey: AssetSortKey;
  sortDir: SortDir;
  onSort: (key: AssetSortKey) => void;
  busy?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 py-10 text-center">
        <p className="text-[14px] font-medium text-app-fg-secondary">{emptyTitle}</p>
        {emptyHint ? (
          <p className="mt-1 text-[13px] text-app-subtle">{emptyHint}</p>
        ) : null}
      </div>
    );
  }

  const folders = items.filter((n) => n.type === "folder" || n.type === "source");
  const assets = items.filter((n) => n.type === "asset");
  const files = items.filter(
    (n) => n.type !== "folder" && n.type !== "asset" && n.type !== "source"
  );

  const cardClass =
    "group flex w-full max-w-full cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-app-border bg-app-surface px-3.5 py-3 text-left shadow-sm shadow-[var(--app-shadow)] transition hover:border-app-border-strong hover:bg-app-hover/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-subtle";

  const cardStyle = {
    width: FOLDER_CARD_WIDTH_PX,
    maxWidth: FOLDER_CARD_WIDTH_PX,
  } as const;

  const cardGridClass =
    "flex flex-row flex-wrap content-start items-start gap-3";

  return (
    <div className="flex flex-col gap-6 p-5">
      {folders.length > 0 ? (
        <section>
          <p className="mb-2.5 text-[12px] font-medium text-app-subtle">
            {folders.length} {folders.length === 1 ? "folder" : "folders"}
          </p>
          <div className={cardGridClass}>
            {folders.map((node) => (
              <button
                key={node.id}
                type="button"
                title={node.displayName ?? node.name}
                onClick={() => onOpenFolder(node)}
                className={cardClass}
                style={cardStyle}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-app-accent-soft text-app-accent">
                  {node.type === "source" ? (
                    <FolderInput size={22} strokeWidth={1.75} />
                  ) : (
                    <Folder size={22} strokeWidth={1.75} />
                  )}
                </span>
                <span className="min-w-0 flex-1 overflow-hidden">
                  <span className="block truncate text-[13px] font-semibold text-app-fg">
                    {node.displayName ?? node.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] text-app-subtle">
                    {node.type === "source" ? "Source folder" : itemCountLabel(node)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {assets.length > 0 ? (
        <AssetDetailsList
          assets={assets}
          sortKey={sortKey}
          sortDir={sortDir}
          busy={busy}
          onSort={onSort}
          onOpen={onOpenFolder}
          onDuplicate={onDuplicateAsset}
          onDelete={onDeleteAsset}
        />
      ) : null}

      {files.length > 0 ? (
        <section>
          <p className="mb-2.5 text-[12px] font-medium text-app-subtle">
            {files.length} {files.length === 1 ? "file" : "files"}
          </p>
          <div className={cardGridClass}>
            {files.map((node) => (
              <button
                key={node.id}
                type="button"
                title={node.displayName ?? node.name}
                onClick={() => {
                  if (isPackageJsonFile(node) || isSourceDataFile(node)) {
                    onViewJson(node);
                  }
                }}
                className={cardClass}
                style={cardStyle}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-app-muted text-app-muted-fg">
                  <FileTypeIcon name={node.name} />
                </span>
                <span className="min-w-0 flex-1 overflow-hidden">
                  <span className="block truncate font-mono text-[13px] font-medium text-app-fg">
                    {node.displayName ?? node.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] text-app-subtle">
                    {isSourceColorFile(node)
                      ? "Color palette"
                      : isSourceFontFile(node)
                        ? "Font list"
                        : isSourceImageFile(node)
                          ? "CDN image links"
                          : isSourceLogoFile(node)
                            ? "Logo links"
                            : "Read only"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SourceLibraryGrid({
  items,
  onOpen,
}: {
  items: DisplayNode[];
  onOpen: (node: FileNodeTree) => void;
}) {
  const libraries = SOURCE_LIBRARIES.flatMap((entry) => {
    const node = items.find((item) => entry.match(item));
    return node ? [{ ...entry, node }] : [];
  });

  if (libraries.length === 0) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 py-10 text-center">
        <p className="text-[14px] font-medium text-app-fg-secondary">This source folder is empty</p>
      </div>
    );
  }

  return (
    <div className="p-5">
      <div className="grid max-w-5xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {libraries.map(({ node, title, description, icon: Icon }) => (
          <button
            key={node.id}
            type="button"
            onClick={() => onOpen(node)}
            className="flex flex-col rounded-2xl border border-app-border bg-app-surface p-4 text-left shadow-sm transition hover:border-app-border-strong hover:bg-app-hover/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-subtle"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-app-accent-soft text-app-accent">
              <Icon size={20} strokeWidth={1.75} />
            </span>
            <span className="mt-4 text-[14px] font-semibold text-app-fg">{title}</span>
            <span className="mt-1 text-[12px] leading-snug text-app-muted-fg">{description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Asset package detail: preview + metadata + package files. */
function AssetPackageDetail({
  pkg,
  parentFolderName,
  busy,
  onViewJson,
}: {
  pkg: FileNodeTree;
  parentFolderName: string | null;
  busy?: boolean;
  onViewJson: (node: DisplayNode) => void;
}) {
  const [pkgData, setPkgData] = useState<AssetPackage | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadFromChildFiles = async (): Promise<AssetPackage | null> => {
      const files = listPackageFiles(pkg);
      const assetNode = files.find((f) => f.name === "asset.json");
      const metaNode = files.find((f) => f.name === "metadata.json");
      const htmlNode = files.find((f) => f.name === "asset.html");
      if (!assetNode || !metaNode) return null;

      const [assetFile, metaFile, htmlFile] = await Promise.all([
        fetchFileNode(assetNode.id),
        fetchFileNode(metaNode.id),
        htmlNode ? fetchFileNode(htmlNode.id) : Promise.resolve(null),
      ]);

      const asset =
        assetFile.content && typeof assetFile.content === "object"
          ? (assetFile.content as Record<string, unknown>)
          : {};
      const metadata =
        metaFile.content && typeof metaFile.content === "object"
          ? (metaFile.content as Record<string, unknown>)
          : {};
      const html = htmlFile ? extractHtmlContent(htmlFile.content) : null;

      return {
        id: pkg.id,
        name: pkg.name,
        project_id: assetFile.project_id,
        parent_id: assetFile.parent_id,
        asset_file_id: assetNode.id,
        metadata_file_id: metaNode.id,
        html_file_id: htmlNode?.id ?? null,
        asset,
        metadata,
        html: html || null,
      };
    };

    const load = async () => {
      setLoadingMeta(true);
      setLoadError(null);
      try {
        const data = await fetchAssetPackage(pkg.id);
        if (cancelled) return;
        // If the package endpoint returned no HTML, try reading asset.html directly.
        if (!data.html?.trim() && (pkg.children?.length ?? 0) > 0) {
          const fallback = await loadFromChildFiles();
          if (!cancelled && fallback?.html?.trim()) {
            setPkgData({ ...data, html: fallback.html, html_file_id: fallback.html_file_id });
            return;
          }
        }
        if (!cancelled) setPkgData(data);
      } catch (err) {
        try {
          const fallback = await loadFromChildFiles();
          if (!cancelled && fallback) {
            setPkgData(fallback);
            setLoadError(null);
            return;
          }
        } catch {
          /* ignore secondary failure */
        }
        if (!cancelled) {
          setPkgData(null);
          setLoadError(
            err instanceof Error ? err.message : "Failed to load package details"
          );
        }
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
    // Re-load when package id or its file children change (e.g. after save).
  }, [pkg.id, pkg.children]);

  const packageFiles = (() => {
    const files = listPackageFiles(pkg);
    if (
      pkgData?.html_file_id != null &&
      !files.some((f) => f.name === "asset.html")
    ) {
      files.push({
        id: pkgData.html_file_id,
        name: "asset.html",
        type: "file",
        children: [],
        displayName: "asset.html",
        action: "browse",
      });
    }
    return files;
  })();
  const assetDoc = pkgData?.asset as
    | { assetType?: AssetType; name?: string; width?: number; height?: number }
    | undefined;
  const storedAsset = pkgData?.asset;
  const storedDocument = isStoredBuilderDocument(storedAsset)
    ? storedAsset
    : null;
  const dadSize =
    storedDocument?.assetType === "email-dad"
      ? emailDadArtboardSize(storedDocument)
      : null;
  const typeMeta = assetTypes.find((t) => t.type === assetDoc?.assetType);
  const TypeIcon = typeMeta?.icon ?? LayoutTemplate;
  const typeLabel = typeMeta?.name ?? "Asset";
  const previewW = dadSize?.width ?? assetDoc?.width ?? typeMeta?.width ?? null;
  const previewH = dadSize?.height ?? assetDoc?.height ?? typeMeta?.height ?? null;
  const storedHtml =
    typeof pkgData?.html === "string" && pkgData.html.trim()
      ? pkgData.html
      : null;
  const previewHtml =
    storedDocument?.assetType === "email-dad"
      ? renderDocumentHtml(storedDocument)
      : storedHtml;
  const rawStatus =
    typeof pkgData?.metadata?.status === "string" &&
    pkgData.metadata.status.trim()
      ? pkgData.metadata.status.trim()
      : "Draft";
  const statusLabel = rawStatus.toLowerCase();
  const statusPillClass =
    statusLabel === "published" || statusLabel === "ready"
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
      : statusLabel === "archived"
        ? "bg-app-muted text-app-muted-fg"
        : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300";

  const sizeForFile = (name: string): string => {
    if (!pkgData) return "—";
    if (name === "asset.json") {
      return formatBytes(new Blob([JSON.stringify(pkgData.asset ?? {})]).size);
    }
    if (name === "metadata.json") {
      return formatBytes(
        new Blob([JSON.stringify(pkgData.metadata ?? {})]).size
      );
    }
    if (name === "asset.html" && previewHtml) {
      return formatBytes(new Blob([previewHtml]).size);
    }
    return "—";
  };

  const downloadFile = async (node: DisplayNode) => {
    setDownloadingId(node.id);
    try {
      if (isPackageHtmlFile(node)) {
        let html = previewHtml ?? "";
        if (!html) {
          const file = await fetchFileNode(node.id);
          html = extractHtmlContent(file.content);
        }
        const blob = new Blob([html], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = node.name || "asset.html";
        a.click();
        URL.revokeObjectURL(url);
        return;
      }

      const file = await fetchFileNode(node.id);
      const text = JSON.stringify(file.content ?? {}, null, 2);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = node.name || "file.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore — viewer path remains available
    } finally {
      setDownloadingId(null);
    }
  };

  const emptyHint = loadingMeta
    ? "Loading…"
    : loadError
      ? loadError
      : packageFiles.some((f) => f.name === "asset.html")
        ? "Preview could not be loaded from asset.html"
        : "Save the asset in Builder to generate HTML preview";

  return (
    <div
      className="grid h-full min-h-0 gap-4 overflow-hidden p-5"
      style={{ gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)" }}
    >
      {/* Preview — 60% */}
      <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-app-border bg-app-surface shadow-sm shadow-[var(--app-shadow)]">
        <div className="shrink-0 px-4 py-2.5 text-[12px] font-medium text-app-subtle">
          Preview
        </div>
        <div
          className={`relative min-h-0 flex-1 overflow-hidden ${
            previewHtml ? "package-preview-stage" : "package-preview-stage-empty"
          }`}
        >
          {previewHtml ? (
            <ScaledHtmlPreview
              html={previewHtml}
              width={previewW}
              height={previewH}
              title={`${pkg.name} preview`}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <div className="mx-6 flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-app-accent/25 bg-app-accent-soft px-10 py-9 text-center shadow-sm">
                <TypeIcon
                  size={28}
                  className="text-app-accent"
                  strokeWidth={1.75}
                />
                <p className="text-[14px] font-medium text-app-fg">
                  {pkg.name} preview
                </p>
                <p className="text-[12px] text-app-muted-fg">
                  {emptyHint}
                </p>
                {busy || loadingMeta ? (
                  <Loader2
                    size={16}
                    className="animate-spin text-app-accent"
                  />
                ) : null}
              </div>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center border-t border-app-border-subtle px-4 py-2.5 text-[12px] text-app-subtle">
          <span>
            {previewW != null && previewH != null
              ? `${previewW} × ${previewH}`
              : "—"}
          </span>
        </div>
      </section>

      {/* Details + files — 40% */}
      <aside className="flex min-h-0 min-w-0 flex-col gap-4 overflow-hidden">
        <section className="shrink-0 rounded-xl border border-app-border bg-app-surface p-4 shadow-sm shadow-[var(--app-shadow)]">
          <h2 className="truncate text-[15px] font-semibold tracking-tight text-app-fg">
            {pkg.name}
          </h2>
          <p className="mt-0.5 text-[12px] text-app-subtle">Asset package</p>
          <dl className="mt-4 space-y-2.5 text-[13px]">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-app-subtle">Type</dt>
              <dd className="truncate text-right font-medium text-app-fg">
                {loadingMeta ? "…" : typeLabel}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-app-subtle">Folder</dt>
              <dd className="truncate text-right font-medium text-app-fg">
                {parentFolderName ?? "Project root"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="shrink-0 text-app-subtle">Status</dt>
              <dd className="text-right">
                {loadingMeta ? (
                  <span className="text-app-subtle">…</span>
                ) : (
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${statusPillClass}`}
                  >
                    {statusLabel}
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </section>

        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-app-border bg-app-surface shadow-sm shadow-[var(--app-shadow)]">
          <div className="shrink-0 border-b border-app-border-subtle px-4 py-3 text-[13px] font-semibold text-app-fg">
            Package files ({packageFiles.length})
          </div>
          {packageFiles.length === 0 ? (
            <p className="px-4 py-6 text-[13px] text-app-subtle">No files</p>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {packageFiles.map((node, i) => {
                const canView =
                  isPackageJsonFile(node) || isPackageHtmlFile(node);
                const canDownload = canView;
                return (
                  <li
                    key={node.id}
                    className={
                      i > 0 ? "border-t border-app-border-subtle" : undefined
                    }
                  >
                    <div className="flex items-center gap-2.5 px-3 py-2.5">
                      <button
                        type="button"
                        disabled={!canView}
                        onClick={() => canView && onViewJson(node)}
                        className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${
                          canView
                            ? "cursor-pointer hover:opacity-90"
                            : "cursor-default"
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-app-muted text-app-muted-fg">
                          <FileTypeIcon name={node.name} />
                        </span>
                        <span className="min-w-0 flex-1 overflow-hidden">
                          <span className="block truncate font-mono text-[12px] font-medium text-app-fg">
                            {node.displayName ?? node.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-app-subtle">
                            {sizeForFile(node.name)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Download"
                        disabled={downloadingId === node.id || !canDownload}
                        onClick={() => void downloadFile(node)}
                        className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-app-subtle hover:bg-app-hover hover:text-app-fg-secondary disabled:cursor-default disabled:opacity-40"
                      >
                        {downloadingId === node.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Download size={14} />
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function isStoredBuilderDocument(value: unknown): value is BuilderDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as BuilderDocument;
  return (
    typeof doc.assetType === "string" &&
    Array.isArray(doc.pages) &&
    !!doc.theme &&
    typeof doc.theme.contentWidth === "number"
  );
}

/** Inject CSS so the package HTML never shows scrollbars in the preview iframe. */
function htmlForScaledPreview(html: string): string {
  const lockStyle =
    "<style data-preview-lock>" +
    "html,body{margin:0!important;padding:0!important;width:100%!important;height:auto!important;overflow:hidden!important;}" +
    "*,*::before,*::after{scrollbar-width:none!important;}" +
    "*::-webkit-scrollbar{display:none!important;width:0!important;height:0!important;}" +
    "</style>";

  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${lockStyle}</head>`);
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${lockStyle}</head>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>${lockStyle}</head><body style="margin:0;overflow:hidden">${html}</body></html>`;
}

/** Fit rendered HTML inside the preview pane (no scrollbars). */
function ScaledHtmlPreview({
  html,
  width,
  height,
  title,
}: {
  html: string;
  width: number | null;
  height: number | null;
  title: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const docW = width && width > 0 ? width : 1200;
  const docH = height && height > 0 ? height : 630;
  const [frameH, setFrameH] = useState(docH);
  const srcDoc = useMemo(() => htmlForScaledPreview(html), [html]);

  useEffect(() => {
    setFrameH(docH);
  }, [docH, html]);

  const measureFrame = () => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    const next = Math.max(
      doc.documentElement?.scrollHeight ?? 0,
      doc.body?.scrollHeight ?? 0,
      docH
    );
    if (next > 0) {
      setFrameH((prev) => (Math.abs(prev - next) > 2 ? next : prev));
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const pad = 24;
      const cw = Math.max(0, el.clientWidth - pad * 2);
      const ch = Math.max(0, el.clientHeight - pad * 2);
      if (cw <= 0 || ch <= 0) return;
      setScale(Math.min(cw / docW, ch / frameH));
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [docW, frameH, html]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden"
    >
      <div
        className="absolute left-1/2 top-1/2 overflow-hidden bg-white shadow-lg shadow-black/25 ring-1 ring-black/20 dark:bg-zinc-900 dark:ring-white/10"
        style={{
          width: docW,
          height: frameH,
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: "center center",
          overflow: "hidden",
        }}
      >
        <iframe
          ref={iframeRef}
          title={title}
          sandbox="allow-same-origin"
          srcDoc={srcDoc}
          width={docW}
          height={frameH}
          onLoad={() => {
            measureFrame();
            const doc = iframeRef.current?.contentDocument;
            doc?.querySelectorAll("img").forEach((img) => {
              if (img.complete) return;
              img.addEventListener("load", measureFrame);
              img.addEventListener("error", measureFrame);
            });
          }}
          className="pointer-events-none block border-0 bg-app-surface"
          style={{
            width: docW,
            height: frameH,
            border: 0,
            overflow: "hidden",
            display: "block",
          }}
        />
      </div>
    </div>
  );
}

function findNode(list: FileNodeTree[], id: number): FileNodeTree | null {
  for (const n of list) {
    if (n.id === id) return n;
    const hit = findNode(n.children ?? [], id);
    if (hit) return hit;
  }
  return null;
}

/** Path from project root to the node (inclusive). */
function findNodePath(
  list: FileNodeTree[],
  id: number,
  trail: FileNodeTree[] = []
): FileNodeTree[] | null {
  for (const n of list) {
    const next = [...trail, n];
    if (n.id === id) return next;
    const hit = findNodePath(n.children ?? [], id, next);
    if (hit) return hit;
  }
  return null;
}

function JsonFileViewer({
  fileName,
  content,
  language = "json",
  loading,
  error,
  editable = false,
  saving = false,
  onCopy,
  onDownload,
  onSave,
  onClose,
}: {
  fileName: string;
  content: string;
  language?: "json" | "html";
  loading: boolean;
  error: string | null;
  editable?: boolean;
  saving?: boolean;
  onCopy: () => void;
  onDownload: () => void;
  onSave?: (text: string) => void;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const [draft, setDraft] = useState(content);

  useEffect(() => {
    setDraft(content);
  }, [content]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-app-surface">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-app-border px-3">
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-app-muted-fg">
          {fileName}
          <span className="ml-2 inline-block rounded bg-app-muted px-1.5 py-0.5 align-middle text-[10px] font-medium uppercase tracking-wide text-app-muted-fg">
            {editable ? "Editable" : "Read only"}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          {editable ? (
            <button
              type="button"
              title="Save"
              onClick={() => onSave?.(draft)}
              disabled={loading || !!error || saving}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-app-accent px-2 text-[12px] font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:cursor-default disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          ) : null}
          <button
            type="button"
            title="Copy"
            onClick={onCopy}
            disabled={loading || !!error}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-app-fg-secondary hover:bg-app-muted disabled:cursor-default disabled:opacity-40"
          >
            <Copy size={14} />
            Copy
          </button>
          <button
            type="button"
            title="Download"
            onClick={onDownload}
            disabled={loading || !!error}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-app-fg-secondary hover:bg-app-muted disabled:cursor-default disabled:opacity-40"
          >
            <Download size={14} />
            Download
          </button>
          <button
            type="button"
            title="Close"
            onClick={onClose}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-app-fg-secondary hover:bg-app-muted"
          >
            <X size={14} />
            Close
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-[13px] text-app-subtle">
            <Loader2 size={16} className="animate-spin" />
            Loading…
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-[13px] text-app-danger">
            {error}
          </div>
        ) : (
          <Editor
            height="100%"
            language={language}
            theme={theme === "dark" ? "vs-dark" : "light"}
            value={editable ? draft : content}
            onChange={editable ? (value) => setDraft(value ?? "") : undefined}
            options={{
              readOnly: !editable,
              domReadOnly: !editable,
              minimap: { enabled: false },
              fontSize: 13,
              lineNumbers: "on",
              scrollBeyondLastLine: false,
              wordWrap: "on",
              automaticLayout: true,
              tabSize: 2,
              renderLineHighlight: "none",
              contextmenu: false,
            }}
          />
        )}
      </div>
    </div>
  );
}

function extOf(name: string): string {
  const base = name.split("/").pop() ?? name;
  if (base.startsWith(".") && !base.slice(1).includes(".")) {
    return base.toLowerCase(); // .gitignore, .env
  }
  const i = base.lastIndexOf(".");
  return i >= 0 ? base.slice(i + 1).toLowerCase() : "";
}

function FileTypeIcon({ name }: { name: string }) {
  const n = name.toLowerCase();
  const ext = extOf(name);

  if (n === ".env" || n.startsWith(".env.") || n.endsWith(".env")) {
    return <Settings2 size={14} className="shrink-0 text-[#89d185]" />;
  }
  if (n === ".gitignore" || n === ".gitattributes") {
    return <GitBranch size={14} className="shrink-0 text-[#f05133]" />;
  }
  if (ext === "md") {
    return <Info size={14} className="shrink-0 text-[#519aba]" />;
  }
  if (ext === "json" || ext === "jsonc") {
    return <Braces size={14} className="shrink-0 text-[#cbcb41]" />;
  }
  if (ext === "ts" || ext === "tsx") {
    return (
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] bg-[#3178c6] text-[8px] font-bold leading-none text-white">
        TS
      </span>
    );
  }
  if (ext === "js" || ext === "jsx" || ext === "mjs" || ext === "cjs") {
    return (
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] bg-[#f7df1e] text-[8px] font-bold leading-none text-black">
        JS
      </span>
    );
  }
  if (ext === "py") {
    return <FileCode2 size={14} className="shrink-0 text-[#3572a5]" />;
  }
  if (ext === "yml" || ext === "yaml" || ext === "toml" || ext === "ini") {
    return <FileText size={14} className="shrink-0 text-[#6d8086]" />;
  }
  if (ext === "txt" || ext === "log") {
    return <FileText size={14} className="shrink-0 text-[#6d8086]" />;
  }
  if (n === "dockerfile" || n.startsWith("docker-compose")) {
    return <FileCode2 size={14} className="shrink-0 text-[#2496ed]" />;
  }
  if (ext === "css" || ext === "scss") {
    return <FileCode2 size={14} className="shrink-0 text-[#563d7c]" />;
  }
  if (ext === "html") {
    return <FileCode2 size={14} className="shrink-0 text-[#e34c26]" />;
  }
  return <FileIcon size={14} className="shrink-0 text-[#6d8086]" />;
}

function IconBtn({
  title,
  disabled,
  onClick,
  children,
}: {
  title: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-sm disabled:cursor-default disabled:opacity-40"
      style={{ color: C.icon }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = C.iconHoverBg;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = "transparent";
      }}
    >
      {children}
    </button>
  );
}

function RowActions({
  isFolder,
  isAsset,
  canManageTree,
  busy,
  onCreateFolder,
  onOpenAsset,
  onRename,
  onDelete,
}: {
  isFolder: boolean;
  isAsset: boolean;
  canManageTree: boolean;
  busy: boolean;
  onCreateFolder: () => void;
  onOpenAsset?: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  // Always mounted + fixed width so hover opacity doesn't shift layout.
  return (
    <span
      className="ml-1 flex h-5 w-[68px] shrink-0 items-center justify-end gap-0 opacity-0 transition-opacity group-hover:opacity-100"
      onClick={(e) => e.stopPropagation()}
    >
      {isFolder && canManageTree ? (
        <IconBtn title="New Folder" disabled={busy} onClick={onCreateFolder}>
          <FolderPlus size={13} />
        </IconBtn>
      ) : isAsset ? (
        <IconBtn title="Open in Builder" disabled={busy} onClick={() => onOpenAsset?.()}>
          <LayoutTemplate size={13} />
        </IconBtn>
      ) : (
        <span className="w-5 shrink-0" aria-hidden />
      )}
      {canManageTree || isAsset ? (
        <>
          <IconBtn title="Rename" disabled={busy} onClick={onRename}>
            <Pencil size={12} />
          </IconBtn>
          <IconBtn title="Delete" disabled={busy} onClick={onDelete}>
            <Trash2 size={12} />
          </IconBtn>
        </>
      ) : null}
    </span>
  );
}

function TreeRow({
  node,
  depth,
  expanded,
  selectedId,
  busy,
  canManageTree,
  onToggle,
  onSelect,
  onCreate,
  onOpenAsset,
  onViewJson,
  onRename,
  onDelete,
}: {
  node: DisplayNode;
  depth: number;
  expanded: Set<number>;
  selectedId: number | null;
  busy: boolean;
  canManageTree: boolean;
  onToggle: (id: number) => void;
  onSelect: (id: number) => void;
  onCreate: (parentId: number) => void;
  onOpenAsset: (node: FileNodeTree) => void;
  onViewJson: (node: FileNodeTree) => void;
  onRename: (node: FileNodeTree) => void;
  onDelete: (node: FileNodeTree) => void;
}) {
  const isFolder = node.type === "folder";
  const isSource = isSourceFolder(node);
  const isAsset = node.type === "asset";
  const isJson = isPackageJsonFile(node) || isSourceDataFile(node);
  const sourceLibrary = sourceLibraryFor(node);
  /** Packages are leaves in the tree — internals only in the main panel. */
  const isExpandable = isFolder || isSource;
  const isOpen = expanded.has(node.id);
  const selected = selectedId === node.id;
  const label = sourceLibrary?.title ?? node.displayName ?? node.name;
  const LibraryIcon = sourceLibrary?.icon;

  return (
    <div>
      <div
        className="group flex h-7 cursor-pointer items-center pr-1 text-[13px] leading-[1.4]"
        style={{
          paddingLeft: 4 + depth * 12,
          backgroundColor: selected ? C.bgActive : "transparent",
          color: selected ? C.textBright : C.text,
        }}
        onMouseEnter={(e) => {
          if (!selected) e.currentTarget.style.backgroundColor = C.bgHover;
        }}
        onMouseLeave={(e) => {
          if (!selected) e.currentTarget.style.backgroundColor = "transparent";
        }}
        onClick={() => {
          if (isJson) {
            onViewJson(node);
            return;
          }
          onSelect(node.id);
          if (isExpandable) onToggle(node.id);
        }}
        onDoubleClick={() => {
          if (isAsset) onOpenAsset(node);
        }}
      >
        <span
          className="flex h-7 w-4 shrink-0 items-center justify-center"
          style={{ color: C.icon }}
        >
          {isExpandable ? (
            isOpen ? (
              <ChevronDown size={14} strokeWidth={2} />
            ) : (
              <ChevronRight size={14} strokeWidth={2} />
            )
          ) : (
            <span className="w-3.5" />
          )}
        </span>

        <span className="mr-1.5 flex h-7 w-3.5 shrink-0 items-center justify-center">
          {isFolder ? null : isSource ? (
            <FolderInput size={14} className="shrink-0 text-app-accent" />
          ) : isAsset ? (
            <LayoutTemplate size={14} className="shrink-0 text-app-accent" />
          ) : LibraryIcon ? (
            <LibraryIcon size={14} className="shrink-0 text-app-accent" />
          ) : (
            <FileTypeIcon name={node.name} />
          )}
        </span>

        <span className="min-w-0 flex-1 truncate leading-[1.4]">{label}</span>

        <RowActions
          isFolder={isFolder}
          isAsset={isAsset}
          canManageTree={canManageTree}
          busy={busy}
          onCreateFolder={() => onCreate(node.id)}
          onOpenAsset={() => onOpenAsset(node)}
          onRename={() => onRename(node)}
          onDelete={() => onDelete(node)}
        />
      </div>

      {isExpandable && isOpen
        ? (node.children ?? []).map((child) => (
            <TreeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              selectedId={selectedId}
              busy={busy}
              canManageTree={canManageTree}
              onToggle={onToggle}
              onSelect={onSelect}
              onCreate={onCreate}
              onOpenAsset={onOpenAsset}
              onViewJson={onViewJson}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))
        : null}
    </div>
  );
}

export default function ProjectsExplorer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const confirm = useUiDialogStore((s) => s.confirm);
  const alert = useUiDialogStore((s) => s.alert);
  const { session } = useAuth();
  const displayName = session?.user.name || session?.user.username || "Projects";
  const canManageTree = session?.user.role === "ADMIN";

  const [projects, setProjects] = useState<Project[]>([]);
  const [trees, setTrees] = useState<Record<number, FileNodeTree[]>>({});
  const [expandedProjects, setExpandedProjects] = useState<Set<number>>(
    new Set()
  );
  const [expandedFolders, setExpandedFolders] = useState<Set<number>>(
    new Set()
  );
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    null
  );
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingTrees, setLoadingTrees] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [sourceZipBusy, setSourceZipBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [locationReady, setLocationReady] = useState(false);
  const skipUrlSyncRef = useRef(true);

  const [nameDialog, setNameDialog] = useState<{
    title: string;
    label: string;
    initial: string;
    confirmLabel: string;
    onSubmit: (value: string) => Promise<void>;
  } | null>(null);
  const [nameValue, setNameValue] = useState("");
  const [jsonView, setJsonView] = useState<{
    fileId: number;
    fileName: string;
    text: string;
    language: "json" | "html";
    mimeType: string;
    loading: boolean;
    error: string | null;
    editable: boolean;
    returnToFolderId: number | null;
  } | null>(null);
  const [jsonSaving, setJsonSaving] = useState(false);
  const [sourceEditor, setSourceEditor] = useState<{
    fileId: number;
    fileName: string;
    kind: SourceLibraryKind;
    returnToFolderId: number | null;
  } | null>(null);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [assetSortKey, setAssetSortKey] = useState<AssetSortKey>("type");
  const [assetSortDir, setAssetSortDir] = useState<SortDir>("asc");

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const writeLocationToUrl = useCallback(
    (projectId: number | null, folderId: number | null) => {
      const params = new URLSearchParams();
      if (projectId != null) params.set("project", String(projectId));
      if (folderId != null) params.set("folder", String(folderId));
      const qs = params.toString();
      const next = qs ? `${pathname}?${qs}` : pathname;
      const curProject = searchParams.get("project");
      const curFolder = searchParams.get("folder");
      const nextProject = projectId != null ? String(projectId) : null;
      const nextFolder = folderId != null ? String(folderId) : null;
      if (curProject === nextProject && curFolder === nextFolder) return;
      router.replace(next, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const loadTree = useCallback(async (projectId: number) => {
    setLoadingTrees((prev) => new Set(prev).add(projectId));
    try {
      const nodes = await fetchProjectTree(projectId);
      setTrees((prev) => ({ ...prev, [projectId]: nodes }));
      // Do not auto-expand the whole tree (VS Code–style: collapsed by default).
      return nodes;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load files");
      setTrees((prev) => ({ ...prev, [projectId]: [] }));
      return [] as FileNodeTree[];
    } finally {
      setLoadingTrees((prev) => {
        const next = new Set(prev);
        next.delete(projectId);
        return next;
      });
    }
  }, []);

  const applyFolderSelection = useCallback(
    (tree: FileNodeTree[], folderId: number | null) => {
      if (folderId == null) {
        setSelectedNodeId(null);
        return;
      }
      const node = findNode(tree, folderId);
      if (!node || !isBrowseContainer(node)) {
        setSelectedNodeId(null);
        return;
      }
      setSelectedNodeId(node.id);
      // Expand ancestor folders only (packages are leaves in the tree).
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        const path = findNodePath(tree, node.id) ?? [];
        for (const p of path) {
          if (p.type === "folder" || p.type === "source") next.add(p.id);
        }
        return next;
      });
    },
    []
  );

  const loadProjects = useCallback(
    async (preferId?: number | null, preferFolderId?: number | null) => {
      setLoadingProjects(true);
      setError(null);
      try {
        const list = await fetchUserProjects();
        setProjects(list);

        const nextSelected = (() => {
          if (preferId != null && list.some((p) => p.id === preferId)) {
            return preferId;
          }
          if (
            selectedProjectId != null &&
            list.some((p) => p.id === selectedProjectId)
          ) {
            return selectedProjectId;
          }
          return list[0]?.id ?? null;
        })();

        setSelectedProjectId(nextSelected);

        if (nextSelected != null) {
          setExpandedProjects(new Set([nextSelected]));
          const nodes = await loadTree(nextSelected);
          applyFolderSelection(nodes, preferFolderId ?? null);
          setTrees((prev) => {
            const keep = new Set(list.map((p) => p.id));
            const next: Record<number, FileNodeTree[]> = {};
            for (const [k, v] of Object.entries(prev)) {
              const id = Number(k);
              if (keep.has(id)) next[id] = v;
            }
            // Always keep the tree we just loaded (avoids a wipe if the
            // previous setState from loadTree hasn't landed in `prev` yet).
            next[nextSelected] = nodes;
            return next;
          });
        } else {
          setExpandedProjects(new Set());
          setTrees({});
          setSelectedNodeId(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load projects");
        setProjects([]);
        setSelectedProjectId(null);
        setSelectedNodeId(null);
      } finally {
        setLoadingProjects(false);
        setLocationReady(true);
        skipUrlSyncRef.current = false;
      }
    },
    [applyFolderSelection, loadTree, selectedProjectId]
  );

  useEffect(() => {
    const projectRaw = searchParams.get("project");
    const folderRaw = searchParams.get("folder");
    const projectParam = projectRaw != null && projectRaw !== "" ? Number(projectRaw) : NaN;
    const folderParam = folderRaw != null && folderRaw !== "" ? Number(folderRaw) : NaN;
    const preferProject = Number.isFinite(projectParam) ? projectParam : null;
    const preferFolder = Number.isFinite(folderParam) ? folderParam : null;
    skipUrlSyncRef.current = true;
    void loadProjects(preferProject, preferFolder);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bootstrap from URL once
  }, []);

  // Keep ?project=&folder= in sync with the current browse location.
  const selectedTreeForSync =
    selectedProjectId != null ? (trees[selectedProjectId] ?? []) : [];
  const selectedNodeForSync =
    selectedNodeId != null
      ? findNode(selectedTreeForSync, selectedNodeId)
      : null;
  const selectedPathForSync =
    selectedNodeId != null
      ? findNodePath(selectedTreeForSync, selectedNodeId) ?? []
      : [];
  const browseFolderIdForUrl = (() => {
    if (selectedNodeForSync == null) return null;
    if (isBrowseContainer(selectedNodeForSync)) return selectedNodeForSync.id;
    if (selectedPathForSync.length >= 2) {
      const parent = selectedPathForSync[selectedPathForSync.length - 2];
      if (parent && isBrowseContainer(parent)) return parent.id;
    }
    return null;
  })();

  useEffect(() => {
    if (!locationReady || loadingProjects || skipUrlSyncRef.current) return;
    writeLocationToUrl(selectedProjectId, browseFolderIdForUrl);
  }, [
    locationReady,
    loadingProjects,
    selectedProjectId,
    browseFolderIdForUrl,
    writeLocationToUrl,
  ]);

  const openNameDialog = (opts: {
    title: string;
    label: string;
    initial: string;
    confirmLabel: string;
    onSubmit: (value: string) => Promise<void>;
  }) => {
    setNameValue(opts.initial);
    setNameDialog(opts);
  };

  const submitNameDialog = async () => {
    if (!nameDialog) return;
    const value = nameValue.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await nameDialog.onSubmit(value);
      setNameDialog(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Action failed";
      setError(msg);
      await alert(msg, "Error");
    } finally {
      setBusy(false);
    }
  };

  const toggleProject = async (projectId: number) => {
    setSelectedProjectId(projectId);
    setSelectedNodeId(null);
    const isOpen = expandedProjects.has(projectId);
    setExpandedProjects((prev) => {
      const next = new Set(prev);
      if (isOpen) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
    if (!isOpen && trees[projectId] === undefined) {
      await loadTree(projectId);
    }
  };

  const collapseAll = () => {
    setExpandedProjects(new Set());
    setExpandedFolders(new Set());
  };

  const handleCreateProject = () => {
    setMenuOpen(false);
    openNameDialog({
      title: "New Project",
      label: "Project name",
      initial: "Untitled project",
      confirmLabel: "Create",
      onSubmit: async (name) => {
        const created = await createProject(name);
        await loadProjects(created.id);
      },
    });
  };

  const handleRenameProject = (project: Project) => {
    openNameDialog({
      title: "Rename Project",
      label: "Project name",
      initial: project.name,
      confirmLabel: "Save",
      onSubmit: async (name) => {
        await renameProject(project.id, name);
        await loadProjects(
          project.id,
          project.id === selectedProjectId ? browseFolderIdForUrl : null
        );
      },
    });
  };

  const handleDeleteProject = async (project: Project) => {
    const ok = await confirm(
      `Delete “${project.name}” and all of its files? This cannot be undone.`,
      { title: "Delete Project", confirmLabel: "Delete", tone: "danger" }
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await deleteProject(project.id);
      await loadProjects(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFolder = (
    projectId: number,
    parentId: number | null
  ) => {
    openNameDialog({
      title: "New Folder",
      label: "Folder name",
      initial: "new-folder",
      confirmLabel: "Create",
      onSubmit: async (name) => {
        await createFileNode(projectId, {
          name,
          type: "folder",
          parent_id: parentId,
        });
        setExpandedProjects((prev) => new Set(prev).add(projectId));
        if (parentId != null) {
          setExpandedFolders((prev) => new Set(prev).add(parentId));
        }
        await loadTree(projectId);
      },
    });
  };

  const handleCreateSource = async (
    projectId: number,
    parentId: number | null
  ) => {
    setBusy(true);
    setError(null);
    try {
      const created = await createSourceFolder(projectId, parentId);
      setExpandedProjects((prev) => new Set(prev).add(projectId));
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        if (parentId != null) next.add(parentId);
        next.add(created.id);
        return next;
      });
      await loadTree(projectId);
      setSelectedNodeId(created.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create source folder";
      setError(message);
      await alert(message, "New source");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAsset = (
    projectId: number,
    parentId: number | null,
    assetType: AssetType
  ) => {
    const typeMeta = assetTypes.find((t) => t.type === assetType);
    const label = typeMeta?.name ?? "Asset";
    openNameDialog({
      title: `New ${label}`,
      label: "Asset name",
      initial: label,
      confirmLabel: "Create",
      onSubmit: async (name) => {
        const created = await createProjectAssetPackage({
          projectId,
          parentId,
          name,
          assetType,
        });
        setExpandedProjects((prev) => new Set(prev).add(projectId));
        if (parentId != null) {
          setExpandedFolders((prev) => new Set(prev).add(parentId));
        }
        await loadTree(projectId);
        router.push(
          `/builder/${encodeURIComponent(created.documentId)}?packageId=${created.packageFolderId}`
        );
      },
    });
  };

  const handleOpenAsset = async (node: FileNodeTree) => {
    setJsonView(null);
    setSourceEditor(null);
    setBusy(true);
    setError(null);
    try {
      const opened = await openAssetPackageInBuilder(node.id, {
        // Return to the package the user had selected (e.g. folder=42).
        returnFolderId: node.id,
      });
      router.push(
        `/builder/${encodeURIComponent(opened.documentId)}?packageId=${opened.packageFolderId}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open asset");
      await alert(
        err instanceof Error ? err.message : "Failed to open asset",
        "Open asset"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleViewJson = useCallback(
    async (node: DisplayNode) => {
      const label = node.displayName ?? node.name;
      const tree =
        selectedProjectId != null ? (trees[selectedProjectId] ?? []) : [];
      const path = findNodePath(tree, node.id) ?? [];
      const current =
        selectedNodeId != null ? findNode(tree, selectedNodeId) : null;
      let returnToFolderId: number | null = null;
      if (path.length >= 2 && isBrowseContainer(path[path.length - 2]!)) {
        returnToFolderId = path[path.length - 2]!.id;
      } else if (current && isBrowseContainer(current)) {
        returnToFolderId = current.id;
      }

      if (isSourceDataFile(node)) {
        const kind: SourceLibraryKind = isSourceColorFile(node)
          ? "colors"
          : isSourceFontFile(node)
            ? "fonts"
            : isSourceLogoFile(node)
              ? "logos"
              : "images";
        setJsonView(null);
        setSelectedNodeId(node.id);
        setSourceEditor({
          fileId: node.id,
          fileName: label,
          kind,
          returnToFolderId,
        });
        return;
      }

      const editable = false;
      const isHtml = isPackageHtmlFile(node);
      const language: "json" | "html" = isHtml ? "html" : "json";
      const mimeType = isHtml ? "text/html;charset=utf-8" : "application/json";

      setSourceEditor(null);
      setSelectedNodeId(node.id);
      setJsonView({
        fileId: node.id,
        fileName: label,
        text: "",
        language,
        mimeType,
        loading: true,
        error: null,
        editable,
        returnToFolderId,
      });
      try {
        const file: FileNode = await fetchFileNode(node.id);
        const text = isHtml
          ? extractHtmlContent(file.content)
          : JSON.stringify(file.content ?? {}, null, 2);
        setJsonView({
          fileId: node.id,
          fileName: label,
          text,
          language,
          mimeType,
          loading: false,
          error: null,
          editable,
          returnToFolderId,
        });
      } catch (err) {
        setJsonView({
          fileId: node.id,
          fileName: label,
          text: "",
          language,
          mimeType,
          loading: false,
          error: err instanceof Error ? err.message : "Failed to load file",
          editable,
          returnToFolderId,
        });
      }
    },
    [selectedProjectId, selectedNodeId, trees]
  );

  const closeJsonView = useCallback(() => {
    setJsonView((prev) => {
      setSelectedNodeId(prev?.returnToFolderId ?? null);
      return null;
    });
  }, []);

  const copyJsonView = async () => {
    if (!jsonView?.text) return;
    try {
      await navigator.clipboard.writeText(jsonView.text);
      await alert("Copied to clipboard", "Copy");
    } catch {
      await alert("Could not copy to clipboard", "Copy");
    }
  };

  const saveJsonView = async (text: string) => {
    if (!jsonView?.editable) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await alert(
        "This file must be valid JSON.",
        "Save"
      );
      return;
    }
    setJsonSaving(true);
    try {
      await putFileContent(jsonView.fileId, parsed);
      setJsonView((prev) => (prev ? { ...prev, text } : prev));
      await alert(
        jsonView.fileName.endsWith(SOURCE_COLOR_FILE)
          ? "Colors saved."
          : jsonView.fileName.endsWith(SOURCE_FONT_FILE)
            ? "Fonts saved."
            : "Image links saved.",
        "Save"
      );
    } catch (err) {
      await alert(err instanceof Error ? err.message : "Could not save", "Save");
    } finally {
      setJsonSaving(false);
    }
  };

  const downloadJsonView = () => {
    if (!jsonView?.text) return;
    const blob = new Blob([jsonView.text], { type: jsonView.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = jsonView.fileName.includes(" / ")
      ? jsonView.fileName.split(" / ").pop()!
      : jsonView.fileName;
    a.download =
      base || (jsonView.language === "html" ? "asset.html" : "file.json");
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRenameNode = (projectId: number, node: FileNodeTree) => {
    openNameDialog({
      title:
        node.type === "folder"
          ? "Rename Folder"
          : node.type === "source"
            ? "Rename Source Folder"
            : node.type === "asset"
              ? "Rename Asset"
              : "Rename File",
      label: "Name",
      initial: node.name,
      confirmLabel: "Save",
      onSubmit: async (name) => {
        await renameFileNode(node.id, name);
        await loadTree(projectId);
      },
    });
  };

  const handleDeleteNode = async (projectId: number, node: FileNodeTree) => {
    const ok = await confirm(
      node.type === "folder" || node.type === "asset" || node.type === "source"
        ? `Delete “${node.name}” and everything inside it?`
        : `Delete file “${node.name}”?`,
      { title: "Delete", confirmLabel: "Delete", tone: "danger" }
    );
    if (!ok) return;
    const path = findNodePath(trees[projectId] ?? [], node.id) ?? [];
    const parent = path.length >= 2 ? path[path.length - 2] : null;
    setBusy(true);
    setError(null);
    try {
      await deleteFileNode(node.id);
      if (selectedNodeId === node.id) {
        setSelectedNodeId(parent?.id ?? null);
      }
      await loadTree(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicateAsset = async (projectId: number, node: FileNodeTree) => {
    setBusy(true);
    setError(null);
    try {
      const pkg = await fetchAssetPackage(node.id);
      const tree = trees[projectId] ?? [];
      const parent = pkg.parent_id != null ? findNode(tree, pkg.parent_id) : null;
      const siblings = (parent ? parent.children ?? [] : tree).filter(
        (entry) => entry.type === "asset"
      );
      const name = nextCopyName(
        node.name,
        siblings.map((entry) => entry.name)
      );
      const asset = structuredClone(pkg.asset);
      const metadata = structuredClone(pkg.metadata ?? {});
      const id = createUniqueAssetId();
      asset.id = id;
      asset.name = name;
      metadata.title = name;
      metadata.assetId = id;
      await createAssetPackage(projectId, {
        name,
        parent_id: pkg.parent_id,
        asset,
        metadata,
        html: pkg.html ?? null,
      });
      await loadTree(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not duplicate this asset");
    } finally {
      setBusy(false);
    }
  };

  const toggleFolder = (id: number) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedTree =
    selectedProjectId != null ? (trees[selectedProjectId] ?? []) : [];

  const selectedNode =
    selectedNodeId != null ? findNode(selectedTree, selectedNodeId) : null;

  const selectedPath =
    selectedNodeId != null
      ? findNodePath(selectedTree, selectedNodeId) ?? []
      : [];

  // Folder browser: enter folders and asset packages.
  // Package JSON files resolve to the containing package as the browse target.
  const browseFolder: FileNodeTree | null = (() => {
    if (selectedNode == null) return null;
    if (isBrowseContainer(selectedNode)) return selectedNode;
    if (selectedPath.length >= 2) {
      const parent = selectedPath[selectedPath.length - 2];
      if (isBrowseContainer(parent)) return parent;
    }
    return null;
  })();

  useEffect(() => {
    if (browseFolder?.type !== "asset") setMetadataOpen(false);
  }, [browseFolder?.id, browseFolder?.type]);

  const downloadSourceZip = async () => {
    if (browseFolder?.type !== "source") return;
    const files = (browseFolder.children ?? []).filter((child) => isSourceDataFile(child));
    if (files.length === 0) {
      await alert("This source folder has nothing to download.", "Download");
      return;
    }
    setSourceZipBusy(true);
    setError(null);
    try {
      const zip = new JSZip();
      const loaded = await Promise.all(files.map((file) => fetchFileNode(file.id)));
      for (const file of loaded) {
        const text =
          typeof file.content === "string"
            ? file.content
            : JSON.stringify(file.content ?? {}, null, 2);
        zip.file(file.name, text);
      }
      downloadBlob(
        await zip.generateAsync({ type: "blob" }),
        `${safeFilename(browseFolder.name)}.zip`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not download this source folder.";
      setError(message);
      await alert(message, "Download");
    } finally {
      setSourceZipBusy(false);
    }
  };

  const browseItems: DisplayNode[] =
    browseFolder?.type === "asset"
      ? []
      : listFolderChildren(
          browseFolder != null
            ? browseFolder.children ?? []
            : selectedProjectId != null
              ? selectedTree
              : []
        );

  const breadcrumbFolders =
    browseFolder != null
      ? (findNodePath(selectedTree, browseFolder.id) ?? []).filter((n) =>
          isBrowseContainer(n)
        )
      : [];

  /** Keep the selected crumb visible on deep paths by collapsing the middle. */
  const MAX_INLINE_CRUMBS = 4;
  const breadcrumbSegments = (() => {
    const crumbs = breadcrumbFolders;
    if (crumbs.length <= MAX_INLINE_CRUMBS) {
      return { head: crumbs, middle: [] as FileNodeTree[], tail: [] as FileNodeTree[] };
    }
    const headCount = 1;
    const tailCount = 2;
    return {
      head: crumbs.slice(0, headCount),
      middle: crumbs.slice(headCount, crumbs.length - tailCount),
      tail: crumbs.slice(crumbs.length - tailCount),
    };
  })();

  const openFolderInBrowser = (node: FileNodeTree) => {
    if (!selectedProjectId || !isBrowseContainer(node)) return;
    setJsonView(null);
    setSourceEditor(null);
    setSelectedProjectId(selectedProjectId);
    setSelectedNodeId(node.id);
    setExpandedProjects((prev) => new Set(prev).add(selectedProjectId));
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      next.add(node.id);
      const path = findNodePath(selectedTree, node.id) ?? [];
      for (const p of path) {
        if (isBrowseContainer(p)) next.add(p.id);
      }
      return next;
    });
  };

  const openProjectRoot = () => {
    setJsonView(null);
    setSourceEditor(null);
    setSelectedNodeId(null);
  };

  const toolbarProjectId = selectedProjectId ?? projects[0]?.id ?? null;

  const explorerPanel = (
    <aside
      className="flex h-full shrink-0 flex-col border-r"
      style={{
        width: EXPLORER_WIDTH_PX,
        minWidth: EXPLORER_WIDTH_PX,
        backgroundColor: C.bg,
        color: C.text,
        borderColor: C.border,
        fontFamily:
          "var(--font-sans, ui-sans-serif, system-ui, sans-serif)",
      }}
    >
      {/* Workspace root + toolbar */}
      <div
        className="group flex h-7 shrink-0 items-center gap-1 px-2"
        style={{ color: C.textBright }}
      >
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-0.5 text-left"
          onClick={() => {
            if (expandedProjects.size === 0 && projects[0]) {
              void toggleProject(projects[0].id);
            } else {
              collapseAll();
            }
          }}
        >
          {expandedProjects.size > 0 ? (
            <ChevronDown size={14} className="shrink-0 text-app-subtle" />
          ) : (
            <ChevronRight size={14} className="shrink-0 text-app-subtle" />
          )}
          <span className="truncate text-[11px] font-bold uppercase tracking-wide">
            {displayName} · Projects
          </span>
        </button>

        <div className="flex shrink-0 items-center opacity-70 group-hover:opacity-100">
          {canManageTree ? (
            <IconBtn
              title="New Project"
              disabled={busy}
              onClick={handleCreateProject}
            >
              <FolderPlus size={14} />
            </IconBtn>
          ) : null}
          <IconBtn
            title="Refresh Explorer"
            disabled={loadingProjects || busy}
            onClick={() =>
              void loadProjects(selectedProjectId, browseFolderIdForUrl)
            }
          >
            <RefreshCw
              size={14}
              className={loadingProjects ? "animate-spin" : ""}
            />
          </IconBtn>
          <IconBtn title="Collapse Folders in Explorer" onClick={collapseAll}>
            <ListTree size={14} />
          </IconBtn>
          {canManageTree ? (
          <div className="relative">
            <IconBtn title="More actions" onClick={() => setMenuOpen((v) => !v)}>
              <MoreHorizontal size={16} />
            </IconBtn>
            {menuOpen ? (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-40 cursor-default"
                  aria-label="Close menu"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-7 z-50 min-w-[180px] overflow-hidden rounded-md border border-app-border bg-app-surface py-1 shadow-lg">
                  <button
                    type="button"
                    className="flex w-full cursor-pointer px-3 py-1.5 text-left text-[13px] text-app-fg-secondary hover:bg-app-muted"
                    onClick={handleCreateProject}
                  >
                    New Project…
                  </button>
                  <button
                    type="button"
                    className="flex w-full cursor-pointer px-3 py-1.5 text-left text-[13px] text-app-fg-secondary hover:bg-app-muted"
                    disabled={toolbarProjectId == null}
                    onClick={() => {
                      setMenuOpen(false);
                      if (selectedProject) handleRenameProject(selectedProject);
                    }}
                  >
                    Rename Project…
                  </button>
                  <button
                    type="button"
                    className="flex w-full cursor-pointer px-3 py-1.5 text-left text-[13px] text-app-danger hover:bg-app-danger-soft"
                    disabled={toolbarProjectId == null}
                    onClick={() => {
                      setMenuOpen(false);
                      if (selectedProject)
                        void handleDeleteProject(selectedProject);
                    }}
                  >
                    Delete Project…
                  </button>
                </div>
              </>
            ) : null}
          </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="mx-2 mb-2 rounded border border-app-danger-border bg-app-danger-soft px-2 py-1.5 text-[12px] text-app-danger-soft-fg">
          {error}
        </div>
      ) : null}

      {/* Tree */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {loadingProjects ? (
          <div
            className="flex items-center gap-2 px-4 py-3 text-[12px]"
            style={{ color: C.textDim }}
          >
            <Loader2 size={13} className="animate-spin" />
            Loading…
          </div>
        ) : projects.length === 0 ? (
          <div className="px-4 py-6 text-[12px]" style={{ color: C.textDim }}>
            {canManageTree
              ? "No projects yet. Use New Project."
              : "No projects yet."}
          </div>
        ) : (
          projects.map((project) => {
            const open = expandedProjects.has(project.id);
            const loading = loadingTrees.has(project.id);
            const nodes = trees[project.id];
            const isActive =
              selectedProjectId === project.id && selectedNodeId == null;

            return (
              <div key={project.id}>
                <div
                  className="group flex h-7 cursor-pointer items-center pr-1 text-[13px] leading-[1.4]"
                  style={{
                    paddingLeft: 16,
                    backgroundColor: isActive ? C.bgActive : "transparent",
                    color: isActive ? C.accent : C.text,
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive)
                      e.currentTarget.style.backgroundColor = C.bgHover;
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive)
                      e.currentTarget.style.backgroundColor = "transparent";
                  }}
                  onClick={() => void toggleProject(project.id)}
                >
                  <span className="flex h-7 w-4 shrink-0 items-center justify-center text-app-subtle">
                    {open ? (
                      <ChevronDown size={14} />
                    ) : (
                      <ChevronRight size={14} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium leading-[1.4]">
                    {project.name}
                  </span>
                  {canManageTree ? (
                    <span
                      className="ml-1 flex h-5 w-[68px] shrink-0 items-center justify-end gap-0 opacity-0 transition-opacity group-hover:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <IconBtn
                        title="New Folder"
                        disabled={busy}
                        onClick={() => {
                          setSelectedProjectId(project.id);
                          handleCreateFolder(project.id, null);
                        }}
                      >
                        <FolderPlus size={13} />
                      </IconBtn>
                      <IconBtn
                        title="Rename"
                        disabled={busy}
                        onClick={() => handleRenameProject(project)}
                      >
                        <Pencil size={12} />
                      </IconBtn>
                      <IconBtn
                        title="Delete"
                        disabled={busy}
                        onClick={() => void handleDeleteProject(project)}
                      >
                        <Trash2 size={12} />
                      </IconBtn>
                    </span>
                  ) : null}
                </div>

                {open ? (
                  loading && nodes === undefined ? (
                    <div
                      className="flex items-center gap-2 py-1 text-[12px]"
                      style={{ paddingLeft: 32, color: C.textDim }}
                    >
                      <Loader2 size={12} className="animate-spin" />
                      Loading…
                    </div>
                  ) : (nodes ?? []).length === 0 ? (
                    <div
                      className="py-1 text-[12px] italic"
                      style={{ paddingLeft: 32, color: C.textDim }}
                    >
                      Empty project
                    </div>
                  ) : (
                    (nodes ?? []).map((node) => (
                      <TreeRow
                        key={node.id}
                        node={node}
                        depth={2}
                        expanded={expandedFolders}
                        selectedId={selectedNodeId}
                        busy={busy}
                        canManageTree={canManageTree}
                        onToggle={toggleFolder}
                        onSelect={(id) => {
                          setJsonView(null);
                          setSourceEditor(null);
                          setSelectedProjectId(project.id);
                          setSelectedNodeId(id);
                        }}
                        onCreate={(parentId) =>
                          handleCreateFolder(project.id, parentId)
                        }
                        onOpenAsset={(n) => void handleOpenAsset(n)}
                        onViewJson={(n) => void handleViewJson(n)}
                        onRename={(n) => handleRenameNode(project.id, n)}
                        onDelete={(n) => void handleDeleteNode(project.id, n)}
                      />
                    ))
                  )
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );

  return (
    <div className="flex h-full min-h-0 w-full">
      {explorerPanel}

      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-app-surface">
        <div className="flex shrink-0 items-center gap-3 border-b border-app-border px-5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto text-[13px] [scrollbar-width:thin]">
            {selectedProject ? (
              <>
                <button
                  type="button"
                  onClick={openProjectRoot}
                  title={selectedProject.name}
                  className={`max-w-[9rem] shrink-0 cursor-pointer truncate rounded px-0.5 py-0.5 hover:text-app-fg ${
                    browseFolder == null
                      ? "font-semibold text-app-fg"
                      : "text-app-muted-fg hover:text-app-fg"
                  }`}
                >
                  {selectedProject.name}
                </button>
                {breadcrumbSegments.head.map((crumb) => (
                  <span
                    key={crumb.id}
                    className="flex min-w-0 shrink-0 items-center gap-1.5"
                  >
                    <ChevronRight size={14} className="shrink-0 text-app-faint" />
                    <button
                      type="button"
                      title={crumb.name}
                      onClick={() => openFolderInBrowser(crumb)}
                      className={`max-w-[9rem] cursor-pointer truncate rounded px-0.5 py-0.5 hover:text-app-fg ${
                        browseFolder?.id === crumb.id
                          ? "font-semibold text-app-fg"
                          : "text-app-muted-fg hover:text-app-fg"
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </span>
                ))}
                {breadcrumbSegments.middle.length > 0 ? (
                  <BreadcrumbOverflow
                    crumbs={breadcrumbSegments.middle}
                    onOpen={openFolderInBrowser}
                  />
                ) : null}
                {breadcrumbSegments.tail.map((crumb) => (
                  <span
                    key={crumb.id}
                    className="flex min-w-0 shrink-0 items-center gap-1.5"
                  >
                    <ChevronRight size={14} className="shrink-0 text-app-faint" />
                    <button
                      type="button"
                      title={crumb.name}
                      onClick={() => openFolderInBrowser(crumb)}
                      className={`max-w-[12rem] cursor-pointer truncate rounded px-0.5 py-0.5 hover:text-app-fg ${
                        browseFolder?.id === crumb.id
                          ? "font-semibold text-app-fg"
                          : "text-app-muted-fg hover:text-app-fg"
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </span>
                ))}
              </>
            ) : (
              <span className="text-app-subtle">No selection</span>
            )}
          </div>
          {selectedProject &&
          (browseFolder == null || browseFolder.type === "folder") ? (
            <div className="flex shrink-0 items-center gap-2">
              <SourceFolderButton
                busy={busy}
                source={
                  (browseFolder?.children ??
                    (selectedProjectId != null
                      ? trees[selectedProjectId] ?? []
                      : [])
                  ).find((node) => node.type === "source") ?? null
                }
                onOpen={(node) => {
                  setExpandedFolders((prev) => {
                    const next = new Set(prev);
                    if (browseFolder) next.add(browseFolder.id);
                    next.add(node.id);
                    return next;
                  });
                  setSelectedNodeId(node.id);
                }}
                onCreate={() =>
                  void handleCreateSource(
                    selectedProject.id,
                    browseFolder?.type === "folder" ? browseFolder.id : null
                  )
                }
              />
              <NewAssetDropdown
                busy={busy}
                onPick={(assetType) => {
                  handleCreateAsset(
                    selectedProject.id,
                    browseFolder?.type === "folder" ? browseFolder.id : null,
                    assetType
                  );
                }}
              />
            </div>
          ) : selectedProject && browseFolder?.type === "source" ? (
            <button
              type="button"
              disabled={sourceZipBusy}
              onClick={() => void downloadSourceZip()}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-app-border bg-app-surface px-3.5 text-[13px] font-medium text-app-fg shadow-sm hover:bg-app-hover disabled:cursor-default disabled:opacity-50"
            >
              {sourceZipBusy ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Download size={15} strokeWidth={2} />
              )}
              Download
            </button>
          ) : selectedProject && browseFolder?.type === "asset" ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setMetadataOpen(true)}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-app-border bg-app-surface px-3.5 text-[13px] font-medium text-app-fg shadow-sm hover:bg-app-hover disabled:cursor-default disabled:opacity-50"
              >
                <ScrollText size={15} strokeWidth={2} />
                Metadata
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOpenAsset(browseFolder)}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-app-accent px-3.5 text-[13px] font-medium text-app-accent-fg shadow-sm hover:bg-app-accent-hover disabled:cursor-default disabled:opacity-50"
              >
                <LayoutTemplate size={15} strokeWidth={2} />
                Open in Builder
              </button>
            </div>
          ) : null}
        </div>

        <div
          className={`min-h-0 flex-1 bg-app-hover/80 ${
            jsonView ? "flex flex-col overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {!selectedProject ? (
            <div className="flex h-full min-h-[240px] items-center justify-center text-[13px] text-app-subtle">
              Select a project in the side panel
            </div>
          ) : jsonView ? (
            <JsonFileViewer
              fileName={jsonView.fileName}
              content={jsonView.text}
              language={jsonView.language}
              loading={jsonView.loading}
              error={jsonView.error}
              editable={jsonView.editable}
              saving={jsonSaving}
              onCopy={() => void copyJsonView()}
              onDownload={downloadJsonView}
              onSave={(text) => void saveJsonView(text)}
              onClose={closeJsonView}
            />
          ) : browseFolder?.type === "source" ? (
            <SourceLibraryGrid
              items={browseItems}
              onOpen={(node) => void handleViewJson(node)}
            />
          ) : browseFolder?.type === "asset" ? (
            <AssetPackageDetail
              pkg={browseFolder}
              parentFolderName={(() => {
                const path =
                  findNodePath(selectedTree, browseFolder.id) ?? [];
                if (path.length >= 2) return path[path.length - 2]!.name;
                return selectedProject?.name ?? null;
              })()}
              busy={busy}
              onViewJson={(node) => void handleViewJson(node)}
            />
          ) : (
            <FolderBrowserGrid
              items={browseItems}
              sortKey={assetSortKey}
              sortDir={assetSortDir}
              onSort={(key) => {
                if (key === assetSortKey) {
                  setAssetSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
                  return;
                }
                setAssetSortKey(key);
                setAssetSortDir(
                  key === "created" || key === "updated" || key === "size" ? "desc" : "asc"
                );
              }}
              onOpenFolder={openFolderInBrowser}
              onViewJson={(node) => void handleViewJson(node)}
              busy={busy}
              onDuplicateAsset={(node) => {
                if (selectedProject) void handleDuplicateAsset(selectedProject.id, node);
              }}
              onDeleteAsset={(node) => {
                if (selectedProject) void handleDeleteNode(selectedProject.id, node);
              }}
            />
          )}
        </div>
      </section>

      {metadataOpen && browseFolder?.type === "asset" && selectedProject ? (
        <PackageMetadataDrawer
          packageId={browseFolder.id}
          onClose={() => setMetadataOpen(false)}
          onSaved={() => {
            void loadTree(selectedProject.id);
          }}
        />
      ) : null}

      {sourceEditor ? (
        <SourceLibraryDrawer
          fileId={sourceEditor.fileId}
          fileName={sourceEditor.fileName}
          kind={sourceEditor.kind}
          onClose={() => {
            setSelectedNodeId(sourceEditor.returnToFolderId);
            setSourceEditor(null);
          }}
        />
      ) : null}

      {nameDialog
        ? createPortal(
            <div
              className="fixed inset-0 flex items-center justify-center p-4"
              style={{ zIndex: 10000 }}
            >
              <button
                type="button"
                aria-label="Dismiss"
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
                disabled={busy}
                onClick={() => !busy && setNameDialog(null)}
              />
              <form
                role="dialog"
                aria-modal="true"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitNameDialog();
                }}
                className="relative overflow-hidden rounded-xl border border-app-border bg-app-surface shadow-2xl shadow-[var(--app-shadow)]"
                style={{
                  width: "min(100%, 400px)",
                  maxWidth: 400,
                  boxSizing: "border-box",
                }}
              >
                <div className="px-5 pt-5 pb-3">
                  <h2 className="text-[15px] font-semibold tracking-tight text-app-fg">
                    {nameDialog.title}
                  </h2>
                  <label className="mt-3 block text-[12px] font-medium text-app-muted-fg">
                    {nameDialog.label}
                    <input
                      autoFocus
                      value={nameValue}
                      onChange={(e) => setNameValue(e.target.value)}
                      disabled={busy}
                      className="mt-1.5 h-10 w-full rounded-lg border border-app-border bg-app-hover px-3 text-[13px] text-app-fg outline-none transition focus:border-app-border-strong focus:bg-app-surface"
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2 border-t border-app-border-subtle px-5 py-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setNameDialog(null)}
                    className="h-9 rounded-lg border border-app-border px-3.5 text-[13px] font-medium text-app-fg-secondary hover:bg-app-hover"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !nameValue.trim()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-app-accent px-3.5 text-[13px] font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : null}
                    {nameDialog.confirmLabel}
                  </button>
                </div>
              </form>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
