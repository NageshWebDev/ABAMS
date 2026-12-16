import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

import type { EmailTileIcon } from "../types";
import {
  emailIconLucideProps,
  resolveEmailIcon,
} from "./emailIconCatalog";

/** Retina scale for emailed PNG icons. */
const PNG_SCALE = 2;

/**
 * Email-safe icon HTML: PNG data URL as &lt;img&gt; (Gmail + Outlook).
 * Falls back to a placeholder when not baked yet.
 */
export function renderEmailIconSvgHtml(
  tile: EmailTileIcon,
  align: "left" | "center" | "right" = "center"
): string {
  const margin =
    align === "center"
      ? "margin:0 auto;"
      : align === "right"
        ? "margin-left:auto;margin-right:0;"
        : "margin:0;";
  const src = tile.pngDataUrl?.trim();
  if (src?.startsWith("data:image/png")) {
    const s = Math.max(1, Math.round(tile.size));
    // display:block ignores text-align — use margin to honor Design align.
    return `<img src="${escapeAttr(src)}" alt="${escapeAttr(tile.iconName)}" width="${s}" height="${s}" style="display:block;${margin}width:${s}px;height:${s}px;border:0;outline:none;text-decoration:none;" />`;
  }
  return `<span style="display:block;${margin}width:${tile.size}px;height:${tile.size}px;background:${escapeAttr(tile.color)};border-radius:4px;opacity:0.35;" aria-label="${escapeAttr(tile.iconName)}"></span>`;
}

/** @deprecated Use bakeEmailIconPngDataUrl — kept name for store call sites. */
export function bakeEmailIconSvgMarkup(tile: EmailTileIcon): string {
  // Sync path cannot await canvas; return existing PNG or empty (async bake fills it).
  return tile.pngDataUrl?.trim() || "";
}

/**
 * Render Lucide to inline SVG markup (intermediate step for canvas → PNG).
 * Call only outside React render.
 */
function bakeLucideSvgMarkup(tile: EmailTileIcon): string | null {
  const Icon = resolveEmailIcon(tile.iconName);
  if (!Icon || typeof document === "undefined") return null;

  const props = emailIconLucideProps(tile.iconStyle, tile.color, tile.size);
  const holder = document.createElement("div");
  holder.style.cssText =
    "position:fixed;left:-9999px;top:0;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0;";
  document.body.appendChild(holder);
  const root = createRoot(holder);
  let html: string | null = null;
  try {
    flushSync(() => {
      root.render(
        createElement(Icon, {
          ...props,
          "aria-hidden": true,
        })
      );
    });
    html = holder.innerHTML.replace(/\sclass="[^"]*"/g, "") || null;
  } catch {
    html = null;
  } finally {
    try {
      root.unmount();
    } catch {
      /* ignore */
    }
    holder.remove();
  }
  return html;
}

function ensureSvgXmlns(svg: string): string {
  if (/xmlns=/.test(svg)) return svg;
  return svg.replace(
    /<svg\b/,
    '<svg xmlns="http://www.w3.org/2000/svg"'
  );
}

/**
 * Lucide → PNG data URL (`data:image/png;base64,...`).
 * Must run in the browser outside React render.
 */
export async function bakeEmailIconPngDataUrl(
  tile: EmailTileIcon
): Promise<string | null> {
  if (typeof document === "undefined") return null;
  const svgRaw = bakeLucideSvgMarkup({ ...tile, pngDataUrl: undefined });
  if (!svgRaw || !svgRaw.includes("<svg")) return null;

  const size = Math.max(1, Math.round(tile.size));
  const svg = ensureSvgXmlns(svgRaw);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = size * PNG_SCALE;
    canvas.height = size * PNG_SCALE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load icon SVG for PNG bake"));
    img.src = src;
  });
}

/** Attach baked PNG. Prefer async bakeEmailIconPngDataUrl from the store. */
export async function withSyncedIconPng(
  tile: EmailTileIcon
): Promise<EmailTileIcon> {
  const pngDataUrl = await bakeEmailIconPngDataUrl(tile);
  return {
    ...tile,
    pngDataUrl: pngDataUrl ?? tile.pngDataUrl,
    svgMarkup: undefined,
  };
}

function escapeAttr(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
