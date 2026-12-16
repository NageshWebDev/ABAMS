"use client";

import {
  normalizeEmailHref,
  richHtmlToPlainText,
  sanitizeEmailTileHtml,
} from "../utils/emailTileRichText";

function runCommand(command: string, value?: string) {
  try {
    document.execCommand(command, false, value);
  } catch {
    /* ignore */
  }
}

export function getTileEditor(tileId: string): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null;
  if (
    active?.isContentEditable &&
    active.closest(`[data-email-tile-id="${tileId}"]`)
  ) {
    return active;
  }
  return document.querySelector(
    `[data-email-tile-id="${tileId}"] [data-tile-rich-text]`
  );
}

function commitEditor(
  el: HTMLElement,
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
) {
  onCommitStart();
  const cleaned = sanitizeEmailTileHtml(el.innerHTML);
  onChange({
    richHtml: cleaned,
    text: richHtmlToPlainText(cleaned),
  });
}

/** Saved range so color pickers don't wipe the canvas selection on focus. */
let savedRange: Range | null = null;

export function saveTileTextSelection(tileId: string) {
  const el = getTileEditor(tileId);
  const sel = window.getSelection();
  if (!el || !sel || sel.rangeCount === 0) {
    savedRange = null;
    return;
  }
  if (!el.contains(sel.anchorNode)) {
    savedRange = null;
    return;
  }
  savedRange = sel.getRangeAt(0).cloneRange();
}

function restoreSavedSelection(el: HTMLElement) {
  if (!savedRange) return false;
  try {
    if (!el.contains(savedRange.commonAncestorContainer)) return false;
    const sel = window.getSelection();
    if (!sel) return false;
    sel.removeAllRanges();
    sel.addRange(savedRange);
    return true;
  } catch {
    return false;
  }
}

function wrapSelectionWithSpan(style: Partial<CSSStyleDeclaration>) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return false;
  }

  const range = selection.getRangeAt(0);
  const span = document.createElement("span");
  if (style.fontSize) span.style.fontSize = String(style.fontSize);
  if (style.color) span.style.color = String(style.color);
  if (style.fontFamily) span.style.fontFamily = String(style.fontFamily);

  try {
    range.surroundContents(span);
  } catch {
    const frag = range.extractContents();
    span.appendChild(frag);
    range.insertNode(span);
  }
  selection.removeAllRanges();
  const nextRange = document.createRange();
  nextRange.selectNodeContents(span);
  selection.addRange(nextRange);
  savedRange = nextRange.cloneRange();
  return true;
}

export type TileTextEditScope = "entire" | "typing" | "selected";

export function getTileTextEditScope(tileId: string): TileTextEditScope {
  const el = getTileEditor(tileId);
  if (!el) return "entire";
  const active = document.activeElement;
  const editing =
    active === el || (active instanceof Node && el.contains(active));
  if (!editing) return "entire";
  const sel = window.getSelection();
  if (
    sel &&
    sel.rangeCount > 0 &&
    !sel.isCollapsed &&
    sel.anchorNode != null &&
    el.contains(sel.anchorNode)
  ) {
    return "selected";
  }
  return "typing";
}

export type SelectionFormatState = {
  bold: boolean | "mixed";
  italic: boolean | "mixed";
  underline: boolean | "mixed";
  unorderedList: boolean | "mixed";
  orderedList: boolean | "mixed";
  fontSize: number | "mixed";
  color: string | "mixed";
  fontFamily: string | "mixed";
};

function rgbToHex(color: string): string {
  const m = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) {
    if (color.startsWith("#")) return color.length === 4
      ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
      : color.slice(0, 7);
    return "#18181b";
  }
  const to = (n: string) => Number(n).toString(16).padStart(2, "0");
  return `#${to(m[1])}${to(m[2])}${to(m[3])}`;
}

/** Read formatting at caret / across selection (best-effort). */
export function querySelectionFormat(
  tileId: string,
  fallback: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    fontSize: number;
    color: string;
    fontFamily?: string;
  }
): SelectionFormatState {
  const el = getTileEditor(tileId);
  const defaults: SelectionFormatState = {
    bold: Boolean(fallback.bold),
    italic: Boolean(fallback.italic),
    underline: Boolean(fallback.underline),
    unorderedList: false,
    orderedList: false,
    fontSize: fallback.fontSize,
    color: fallback.color,
    fontFamily: fallback.fontFamily || "Arial",
  };
  if (!el) return defaults;

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return defaults;
  if (!el.contains(sel.anchorNode)) return defaults;

  try {
    const bold = document.queryCommandState("bold");
    const italic = document.queryCommandState("italic");
    const underline = document.queryCommandState("underline");
    const unorderedList = document.queryCommandState("insertUnorderedList");
    const orderedList = document.queryCommandState("insertOrderedList");
    const node =
      sel.anchorNode?.nodeType === Node.ELEMENT_NODE
        ? (sel.anchorNode as HTMLElement)
        : sel.anchorNode?.parentElement;
    const cs = node ? window.getComputedStyle(node) : null;
    const size = cs ? Math.round(parseFloat(cs.fontSize)) : fallback.fontSize;
    const color = cs ? rgbToHex(cs.color) : fallback.color;
    const family = cs
      ? (cs.fontFamily.split(",")[0] || "").replace(/["']/g, "").trim() ||
        fallback.fontFamily ||
        "Arial"
      : fallback.fontFamily || "Arial";

    return {
      bold,
      italic,
      underline,
      unorderedList,
      orderedList,
      fontSize: Number.isFinite(size) ? size : fallback.fontSize,
      color,
      fontFamily: family,
    };
  } catch {
    return defaults;
  }
}

type CommitHandlers = {
  onCommitStart: () => void;
  onChange: (next: { richHtml: string; text: string }) => void;
};

function withSelection(
  tileId: string,
  handlers: CommitHandlers,
  fn: (el: HTMLElement) => boolean
): boolean {
  const el = getTileEditor(tileId);
  if (!el) return false;
  if (document.activeElement !== el) el.focus();
  restoreSavedSelection(el);
  const sel = window.getSelection();
  const hasSelection =
    sel &&
    sel.rangeCount > 0 &&
    !sel.isCollapsed &&
    sel.anchorNode != null &&
    el.contains(sel.anchorNode);
  if (!hasSelection) return false;
  const ok = fn(el);
  if (ok) commitEditor(el, handlers.onCommitStart, handlers.onChange);
  return ok;
}

export function applyColorToTileSelection(
  tileId: string,
  color: string,
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  return withSelection(tileId, { onCommitStart, onChange }, () =>
    wrapSelectionWithSpan({ color })
  );
}

export function applyFontSizeToTileSelection(
  tileId: string,
  px: number,
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  const size = Math.max(10, Math.min(72, Math.round(px)));
  return withSelection(tileId, { onCommitStart, onChange }, () =>
    wrapSelectionWithSpan({ fontSize: `${size}px` })
  );
}

export function applyFontFamilyToTileSelection(
  tileId: string,
  family: string,
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  return withSelection(tileId, { onCommitStart, onChange }, () =>
    wrapSelectionWithSpan({ fontFamily: family })
  );
}

export function applyCommandToTileSelection(
  tileId: string,
  command: "bold" | "italic" | "underline",
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  return withSelection(tileId, { onCommitStart, onChange }, () => {
    runCommand(command);
    return true;
  });
}

/** Toggle bullet / numbered list. Works with caret or selection. */
export function applyListToTileEditor(
  tileId: string,
  list: "unordered" | "ordered",
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  const el = getTileEditor(tileId);
  if (!el) return false;
  if (document.activeElement !== el) el.focus();
  restoreSavedSelection(el);
  runCommand(
    list === "unordered" ? "insertUnorderedList" : "insertOrderedList"
  );
  commitEditor(el, onCommitStart, onChange);
  return true;
}

function findAnchorInSelection(el: HTMLElement): HTMLAnchorElement | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  if (!el.contains(sel.anchorNode)) return null;

  const fromNode = (node: Node | null): HTMLAnchorElement | null => {
    let cur: Node | null = node;
    while (cur && cur !== el) {
      if (cur.nodeType === Node.ELEMENT_NODE) {
        const tag = (cur as HTMLElement).tagName;
        if (tag === "A") return cur as HTMLAnchorElement;
      }
      cur = cur.parentNode;
    }
    return null;
  };

  const a = fromNode(sel.anchorNode);
  if (a) return a;
  if (!sel.isCollapsed && sel.focusNode) return fromNode(sel.focusNode);
  return null;
}

/** Href of the link under the caret / selection, if any. */
export function querySelectionLink(tileId: string): string | null {
  const el = getTileEditor(tileId);
  if (!el) return null;
  const a = findAnchorInSelection(el);
  return a?.getAttribute("href") || null;
}

/**
 * Apply or update a link on the current selection.
 * - Caret inside an existing link → updates that href
 * - Non-collapsed selection → wraps selection in a link
 */
export function applyLinkToTileSelection(
  tileId: string,
  rawUrl: string,
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  const href = normalizeEmailHref(rawUrl);
  if (!href) return false;

  const el = getTileEditor(tileId);
  if (!el) return false;
  if (document.activeElement !== el) el.focus();
  restoreSavedSelection(el);

  const existing = findAnchorInSelection(el);
  if (existing) {
    existing.setAttribute("href", href);
    commitEditor(el, onCommitStart, onChange);
    return true;
  }

  return withSelection(tileId, { onCommitStart, onChange }, () => {
    runCommand("createLink", href);
    // Prefer underline so linked text is visible in the editor.
    try {
      if (!document.queryCommandState("underline")) {
        runCommand("underline");
      }
    } catch {
      /* ignore */
    }
    return true;
  });
}

export function removeLinkFromTileSelection(
  tileId: string,
  onCommitStart: () => void,
  onChange: (next: { richHtml: string; text: string }) => void
): boolean {
  const el = getTileEditor(tileId);
  if (!el) return false;
  if (document.activeElement !== el) el.focus();
  restoreSavedSelection(el);

  const existing = findAnchorInSelection(el);
  if (!existing) return false;

  // Expand selection to the whole anchor so unlink is reliable.
  try {
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.selectNodeContents(existing);
      sel.removeAllRanges();
      sel.addRange(range);
      savedRange = range.cloneRange();
    }
  } catch {
    /* ignore */
  }

  runCommand("unlink");
  commitEditor(el, onCommitStart, onChange);
  return true;
}

function applySelectionFontSize(delta: number) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
  const node = selection.anchorNode;
  const el =
    node?.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node?.parentElement;
  let current = 16;
  if (el) {
    const px = parseFloat(window.getComputedStyle(el).fontSize);
    if (Number.isFinite(px)) current = px;
  }
  const next = Math.max(10, Math.min(72, Math.round(current + delta)));
  wrapSelectionWithSpan({ fontSize: `${next}px` });
}

type Props = {
  tileId: string;
  onCommitStart: () => void;
  onChange: (next: { richHtml: string; text: string }) => void;
  color?: string;
  variant?: "standalone" | "inline";
};

/** Compact format toolbar (panel). Selection-preserving via mousedown. */
export default function TileFormatToolbar({
  tileId,
  onCommitStart,
  onChange,
  color = "#18181b",
  variant = "standalone",
}: Props) {
  const withEditor = (fn: (el: HTMLElement) => void) => {
    const el = getTileEditor(tileId);
    if (!el) return;
    const sel = window.getSelection();
    const selectionInEditor =
      sel &&
      sel.rangeCount > 0 &&
      sel.anchorNode != null &&
      el.contains(sel.anchorNode);
    if (!selectionInEditor && document.activeElement !== el) {
      el.focus();
      restoreSavedSelection(el);
    }
    fn(el);
    commitEditor(el, onCommitStart, onChange);
  };

  const btn =
    "flex h-8 min-w-8 items-center justify-center rounded-md text-[12px] font-semibold text-zinc-700 hover:bg-zinc-100";
  const shell =
    variant === "inline"
      ? "flex items-center gap-0.5"
      : "flex flex-wrap items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-1";

  const swatch = color?.startsWith("#") ? color : `#${color || "18181b"}`;

  return (
    <div className={shell}>
      {(
        [
          ["bold", "B", "Bold"],
          ["italic", "I", "Italic"],
          ["underline", "U", "Underline"],
        ] as const
      ).map(([cmd, label, title]) => (
        <button
          key={cmd}
          type="button"
          title={title}
          className={`${btn} ${cmd === "italic" ? "italic" : ""} ${
            cmd === "underline" ? "underline" : ""
          }`}
          onMouseDown={(e) => {
            e.preventDefault();
            saveTileTextSelection(tileId);
            withEditor(() => runCommand(cmd));
          }}
        >
          {label}
        </button>
      ))}
      <span className="mx-0.5 h-4 w-px bg-zinc-200" />
      <button
        type="button"
        title="Bulleted list"
        className={btn}
        onMouseDown={(e) => {
          e.preventDefault();
          saveTileTextSelection(tileId);
          withEditor(() => runCommand("insertUnorderedList"));
        }}
      >
        •
      </button>
      <button
        type="button"
        title="Numbered list"
        className={btn}
        onMouseDown={(e) => {
          e.preventDefault();
          saveTileTextSelection(tileId);
          withEditor(() => runCommand("insertOrderedList"));
        }}
      >
        1.
      </button>
      <span className="mx-0.5 h-4 w-px bg-zinc-200" />
      <button
        type="button"
        title="Decrease size"
        className={btn}
        onMouseDown={(e) => {
          e.preventDefault();
          saveTileTextSelection(tileId);
          withEditor(() => applySelectionFontSize(-2));
        }}
      >
        A−
      </button>
      <button
        type="button"
        title="Increase size"
        className={btn}
        onMouseDown={(e) => {
          e.preventDefault();
          saveTileTextSelection(tileId);
          withEditor(() => applySelectionFontSize(2));
        }}
      >
        A+
      </button>
      <span className="mx-0.5 h-4 w-px bg-zinc-200" />
      <label
        title="Text color"
        className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-zinc-100"
        onMouseDown={() => saveTileTextSelection(tileId)}
      >
        <span
          className="h-3.5 w-3.5 rounded-sm border border-zinc-300 shadow-sm"
          style={{ backgroundColor: swatch }}
          aria-hidden
        />
        <input
          type="color"
          className="absolute inset-0 cursor-pointer opacity-0"
          value={/^#[0-9a-fA-F]{6}$/.test(swatch) ? swatch : "#18181b"}
          onChange={(e) => {
            applyColorToTileSelection(
              tileId,
              e.target.value,
              onCommitStart,
              onChange
            );
          }}
        />
      </label>
    </div>
  );
}
