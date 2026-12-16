import { toJpeg, toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import JSZip from "jszip";

import type { BuilderDocument, BuilderPage } from "../types";
import { downloadBlob, downloadText, safeFilename } from "./download";
import {
  embedImagesInDocument,
  embedImagesInHtml,
} from "./embedExportImages";
import { documentToHtml, pageToHtml } from "./htmlDocumentBridge";
import { pageUsesEmailBlocks } from "./emailBlocks";
import { pageUsesEmailTiles } from "./emailTiles";
import { documentUsesEmailDad, emailDadToHtml, ensureDadImagePixels } from "./emailDad";
import { compactHtmlForRender } from "./formatHtml";

function exportBasename(doc: BuilderDocument) {
  return `${safeFilename(doc.name)}_${doc.region}_${doc.language}`;
}

function resolvePages(
  doc: BuilderDocument,
  pageIds?: string[]
): BuilderPage[] {
  const all =
    doc.pages?.length > 0
      ? doc.pages
      : [
          {
            id: doc.activePageId || "page-1",
            name: "Page 1",
            components: doc.components ?? [],
          },
        ];
  if (!pageIds?.length) return all;
  const idSet = new Set(pageIds);
  return all.filter((page) => idSet.has(page.id));
}

function pageNodeForId(pageId: string): HTMLElement | null {
  return window.document.querySelector(
    `[data-export-page="${CSS.escape(pageId)}"]`
  ) as HTMLElement | null;
}

function exportFilter(node: HTMLElement): boolean {
  return !node.hasAttribute?.("data-export-ignore");
}

/**
 * Capture an artboard outside the stage zoom/pan/overflow tree.
 * In-place html-to-image on transformed/clipped pages often returns the
 * wrong (usually first-visible) page pixels.
 */
async function rasterizeArtboard(
  source: HTMLElement,
  format: "png" | "jpg"
): Promise<Blob> {
  const host = window.document.createElement("div");
  host.setAttribute("data-export-ignore", "true");
  host.style.cssText = [
    "position:fixed",
    "left:-100000px",
    "top:0",
    "width:auto",
    "height:auto",
    "opacity:1",
    "pointer-events:none",
    "z-index:-1",
    "margin:0",
    "padding:0",
    "overflow:visible",
  ].join(";");

  const clone = source.cloneNode(true) as HTMLElement;
  clone.removeAttribute("data-export-root");
  clone.style.position = "relative";
  clone.style.top = "0";
  clone.style.left = "0";
  clone.style.right = "auto";
  clone.style.bottom = "auto";
  clone.style.transform = "none";
  clone.style.opacity = "1";
  clone.style.pointerEvents = "none";
  clone.style.margin = "0";
  clone.style.boxShadow = "none";
  // Prefer explicit artboard size from the live node (inset-0 clones collapse off-DOM).
  const width =
    source.offsetWidth ||
    Number.parseFloat(source.style.width) ||
    source.getBoundingClientRect().width;
  const height =
    source.offsetHeight ||
    Number.parseFloat(source.style.height) ||
    source.getBoundingClientRect().height;
  if (width > 0) clone.style.width = `${width}px`;
  if (height > 0) clone.style.height = `${height}px`;

  host.appendChild(clone);
  window.document.body.appendChild(host);

  try {
    // Allow layout + fonts to settle for the detached clone.
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    const dataUrl =
      format === "png"
        ? await toPng(clone, {
            cacheBust: true,
            pixelRatio: 2,
            width: width > 0 ? width : undefined,
            height: height > 0 ? height : undefined,
            filter: exportFilter,
          })
        : await toJpeg(clone, {
            cacheBust: true,
            pixelRatio: 2,
            quality: 0.92,
            width: width > 0 ? width : undefined,
            height: height > 0 ? height : undefined,
            filter: exportFilter,
          });
    if (!dataUrl?.startsWith("data:image/")) {
      throw new Error("Raster export returned an invalid image.");
    }
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    if (!blob.size) {
      throw new Error("Raster export produced an empty image.");
    }
    return blob;
  } finally {
    host.remove();
  }
}

async function rasterizePages(
  pageIds: string[],
  fallback: HTMLElement | null,
  format: "png" | "jpg",
  doc: BuilderDocument
): Promise<{ name: string; blob: Blob; index: number }[]> {
  const allPages =
    doc.pages?.length > 0
      ? doc.pages
      : [{ id: pageIds[0] ?? "page-1", name: "Page 1", components: [] }];

  const results: { name: string; blob: Blob; index: number }[] = [];

  for (let i = 0; i < pageIds.length; i += 1) {
    const id = pageIds[i];
    const node = pageNodeForId(id) ?? (i === 0 ? fallback : null);
    if (!node) {
      throw new Error(`Canvas page not ready for export (${id}).`);
    }
    const blob = await rasterizeArtboard(node, format);
    const pageIndex = allPages.findIndex((page) => page.id === id);
    const label = pageIndex >= 0 ? pageIndex + 1 : i + 1;
    results.push({
      name: `page-${label}.${format === "png" ? "png" : "jpg"}`,
      blob,
      index: i,
    });
  }

  if (results.length === 0) {
    throw new Error("Canvas not ready for export.");
  }
  return results;
}

export async function exportCanvasPng(
  element: HTMLElement | null,
  doc: BuilderDocument,
  pageIds?: string[]
) {
  const pages = resolvePages(doc, pageIds);
  const ids = pages.map((page) => page.id);
  const rasters = await rasterizePages(ids, element, "png", doc);

  if (rasters.length === 1) {
    const filename = `${exportBasename(doc)}.png`;
    downloadBlob(rasters[0].blob, filename);
    return { format: "png" as const, filename };
  }

  const zip = new JSZip();
  for (const item of rasters) {
    zip.file(item.name, item.blob);
  }
  const filename = `${exportBasename(doc)}_pages.zip`;
  downloadBlob(await zip.generateAsync({ type: "blob" }), filename);
  return { format: "png" as const, filename };
}

export async function exportCanvasJpg(
  element: HTMLElement | null,
  doc: BuilderDocument,
  pageIds?: string[]
) {
  const pages = resolvePages(doc, pageIds);
  const ids = pages.map((page) => page.id);
  const rasters = await rasterizePages(ids, element, "jpg", doc);

  if (rasters.length === 1) {
    const filename = `${exportBasename(doc)}.jpg`;
    downloadBlob(rasters[0].blob, filename);
    return { format: "jpg" as const, filename };
  }

  const zip = new JSZip();
  for (const item of rasters) {
    zip.file(item.name, item.blob);
  }
  const filename = `${exportBasename(doc)}_pages.zip`;
  downloadBlob(await zip.generateAsync({ type: "blob" }), filename);
  return { format: "jpg" as const, filename };
}

/** Rasterize selected artboards into a multi-page PDF (document page order). */
export async function exportCanvasPdf(
  element: HTMLElement | null,
  doc: BuilderDocument,
  pageIds?: string[]
) {
  const pages = resolvePages(doc, pageIds);
  const ids = pages.map((page) => page.id);
  if (ids.length === 0) {
    throw new Error("Canvas not ready for export.");
  }

  const widthPx = Math.max(1, doc.theme.contentWidth);
  const heightPx = Math.max(1, doc.theme.contentHeight);
  const orientation = widthPx >= heightPx ? "landscape" : "portrait";

  const pdf = new jsPDF({
    orientation,
    unit: "pt",
    format: [widthPx, heightPx],
    compress: true,
  });

  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    const node = pageNodeForId(id) ?? (i === 0 ? element : null);
    if (!node) {
      throw new Error(`Canvas page not ready for export (${id}).`);
    }
    const blob = await rasterizeArtboard(node, "png");
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (!dataUrl.startsWith("data:image/png")) {
      throw new Error("PDF export expected a PNG raster of the canvas.");
    }
    if (i > 0) {
      pdf.addPage([widthPx, heightPx], orientation);
    }
    pdf.addImage(dataUrl, "PNG", 0, 0, widthPx, heightPx, undefined, "FAST");
  }

  const filename = `${exportBasename(doc)}.pdf`;
  const blob = pdf.output("blob");
  downloadBlob(blob, filename);
  return { format: "pdf" as const, filename };
}

export type HtmlExportMode = "single" | "separate";

function isCompiledEmailPage(
  doc: BuilderDocument,
  page: BuilderPage | undefined | null
) {
  return (
    documentUsesEmailDad(doc) ||
    pageUsesEmailBlocks(page) ||
    pageUsesEmailTiles(page)
  );
}

export function buildAbsoluteHtml(
  doc: BuilderDocument,
  pageIds?: string[]
): string {
  if (!pageIds?.length) {
    const page = documentUsesEmailDad(doc)
      ? (doc.pages?.find((item) => item.id === doc.activePageId) ??
        doc.pages?.[0])
      : doc.pages?.[0];
    if (isCompiledEmailPage(doc, page)) {
      return pageToHtml(doc, page?.id);
    }
    return documentToHtml(doc);
  }
  const pages = resolvePages(doc, pageIds);
  if (pages.length === 1 && isCompiledEmailPage(doc, pages[0])) {
    return pageToHtml(doc, pages[0].id);
  }
  // Multi-page email block export: concatenate isn't ideal; use first page's
  // compiled HTML when all are block pages, else canvas document HTML.
  if (pages.every((page) => isCompiledEmailPage(doc, page))) {
    return pages.map((page) => pageToHtml(doc, page.id)).join("\n");
  }
  return documentToHtml({
    ...doc,
    pages,
    activePageId: pages[0]?.id ?? doc.activePageId,
    components: pages[0]?.components ?? doc.components,
  });
}

function buildPageHtml(doc: BuilderDocument, page: BuilderPage): string {
  if (isCompiledEmailPage(doc, page)) {
    return pageToHtml(doc, page.id);
  }
  return documentToHtml({
    ...doc,
    pages: [page],
    activePageId: page.id,
    components: page.components,
  });
}

export async function exportHtml(
  doc: BuilderDocument,
  pageIds?: string[],
  mode: HtmlExportMode = "single",
  options: { embedImages?: boolean } = {}
) {
  const pages = resolvePages(doc, pageIds);
  const allPages =
    doc.pages?.length > 0
      ? doc.pages
      : pages;
  const embed = Boolean(options.embedImages);

  const maybeEmbed = async (html: string) => {
    if (!embed) return html;
    const { html: next } = await embedImagesInHtml(html);
    return next;
  };

  if (mode === "separate" && pages.length > 1) {
    const zip = new JSZip();
    for (const page of pages) {
      const index = allPages.findIndex((p) => p.id === page.id);
      const label = index >= 0 ? index + 1 : pages.indexOf(page) + 1;
      zip.file(
        `page-${label}.html`,
        await maybeEmbed(buildPageHtml(doc, page))
      );
    }
    const filename = `${exportBasename(doc)}_pages.zip`;
    downloadBlob(await zip.generateAsync({ type: "blob" }), filename);
    return { format: "html" as const, filename };
  }

  if (mode === "separate" && pages.length === 1) {
    const page = pages[0];
    const index = allPages.findIndex((p) => p.id === page.id);
    const label = index >= 0 ? index + 1 : 1;
    const filename = `${exportBasename(doc)}_page-${label}.html`;
    downloadText(
      await maybeEmbed(buildPageHtml(doc, page)),
      filename,
      "text/html"
    );
    return { format: "html" as const, filename };
  }

  const html = await maybeEmbed(
    buildAbsoluteHtml(
      doc,
      pages.map((page) => page.id)
    )
  );
  const filename = `${exportBasename(doc)}.html`;
  downloadText(html, filename, "text/html");
  return { format: "html" as const, filename };
}

/** Compiled HTML for the active (or first) email page (compact for clients). */
export async function getEmailExportHtml(doc: BuilderDocument): Promise<string> {
  if (doc.assetType === "email-dad") {
    const page =
      doc.pages?.find((p) => p.id === doc.activePageId) ?? doc.pages?.[0];
    await ensureDadImagePixels((page?.emailDadCards ?? []).map((card) => card.imageSrc));
    return compactHtmlForRender(
      emailDadToHtml(doc, page, { layout: "email" })
    );
  }
  const page =
    doc.pages?.find((p) => p.id === doc.activePageId) ?? doc.pages?.[0];
  const html = page ? buildPageHtml(doc, page) : buildAbsoluteHtml(doc);
  // Pretty-print is for Code editor; clients need compact tables (no whitespace gaps).
  return compactHtmlForRender(html);
}

/** Extract inner body markup (kept for tests / future clipboard variants). */
export function emailBodyFragment(html: string): string {
  const match = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  return (match ? match[1] : html).trim();
}

function htmlToPlainFallback(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Copy as rich HTML so Gmail / Outlook compose paste the rendered email
 * (not the source code).
 */
export async function copyEmailHtmlRich(
  doc: BuilderDocument,
  options: { embedImages?: boolean } = {}
) {
  // Full document (same as .eml body) so Gmail paste matches Design / download.
  let full = await getEmailExportHtml(doc);
  if (options.embedImages) {
    full = (await embedImagesInHtml(full)).html;
  }
  const plain = htmlToPlainFallback(full) || " ";

  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([full], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
  } else {
    await navigator.clipboard.writeText(full);
  }

  return { format: "html" as const, filename: "clipboard-rich" };
}

/** Copy raw HTML source (for ESP / template code editors). */
export async function copyEmailHtmlSource(
  doc: BuilderDocument,
  options: { embedImages?: boolean } = {}
) {
  let html = await getEmailExportHtml(doc);
  if (options.embedImages) {
    html = (await embedImagesInHtml(html)).html;
  }
  await navigator.clipboard.writeText(html);
  return { format: "html" as const, filename: "clipboard-source" };
}

/** @deprecated Prefer copyEmailHtmlRich or copyEmailHtmlSource */
export async function copyEmailHtml(doc: BuilderDocument) {
  return copyEmailHtmlRich(doc);
}

/**
 * Download a simple .eml draft (HTML body).
 * Opens cleanly in Outlook desktop / Apple Mail; Gmail web does not open .eml as compose.
 */
export async function exportEmailEml(
  doc: BuilderDocument,
  options: { embedImages?: boolean } = {}
) {
  let html = await getEmailExportHtml(doc);
  if (options.embedImages) {
    html = (await embedImagesInHtml(html)).html;
  }
  const subject = (doc.name || "Email").replace(/[\r\n]+/g, " ").trim();
  const eml = [
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "X-Unsent: 1",
    "",
    html,
    "",
  ].join("\r\n");

  const filename = `${exportBasename(doc)}.eml`;
  downloadBlob(new Blob([eml], { type: "message/rfc822" }), filename);
  return { format: "eml" as const, filename };
}

/**
 * Email DAD view-only mail: the canvas as one image, not editable HTML.
 * No X-Unsent, so Outlook opens it as a message rather than a draft.
 */
export async function exportEmailDadImageEml(
  element: HTMLElement | null,
  doc: BuilderDocument
) {
  const pages = resolvePages(doc);
  const ids = pages.map((page) => page.id);
  const rasters = await rasterizePages(ids, element, "png", doc);
  const images = await Promise.all(
    rasters.map(async (item) => {
      const dataUrl = await blobToDataUrl(item.blob);
      const width = Math.max(1, Math.round(doc.theme.contentWidth || 600));
      return `<img src="${dataUrl}" alt="" width="${width}" style="display:block;border:0;outline:none;text-decoration:none;max-width:100%;height:auto;" />`;
    })
  );
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
<body style="margin:0;padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center" style="padding:0;">
        ${images.join("")}
      </td>
    </tr>
  </table>
</body>
</html>`;
  const subject = (doc.name || "Email").replace(/[\r\n]+/g, " ").trim();
  const eml = [
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    html,
    "",
  ].join("\r\n");
  const filename = `${exportBasename(doc)}_view.eml`;
  downloadBlob(new Blob([eml], { type: "message/rfc822" }), filename);
  return { format: "eml" as const, filename };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read the canvas image."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the canvas image."));
    reader.readAsDataURL(blob);
  });
}

export async function exportJson(
  doc: BuilderDocument,
  options: { embedImages?: boolean } = {}
) {
  let payload = doc;
  if (options.embedImages) {
    payload = (await embedImagesInDocument(doc)).document;
  }
  const filename = `${exportBasename(doc)}.json`;
  downloadText(JSON.stringify(payload, null, 2), filename, "application/json");
  return { format: "json" as const, filename };
}
