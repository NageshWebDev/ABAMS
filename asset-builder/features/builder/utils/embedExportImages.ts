import type { BuilderDocument, BuilderPage, EmailTileNode } from "../types";

export type EmbedSizeEstimate = {
  remoteCount: number;
  failedCount: number;
  /** Exact UTF-8 file size without embedding. */
  withoutEmbedBytes: number;
  /** Exact UTF-8 file size after embedding (failed URLs left as-is). */
  withEmbedBytes: number;
};

const DATA_URL_RE = /^data:image\//i;
const HTTP_URL_RE = /^https?:\/\//i;
const BLOB_URL_RE = /^blob:/i;

const IMAGE_VALUE_KEYS = new Set([
  "src",
  "imageSrc",
  "logoSrc",
  "thumbnailUrl",
  "pngDataUrl",
  "backgroundImage",
]);

export function formatExportBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
}

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

function isEmbeddableImageUrl(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  if (DATA_URL_RE.test(v)) return true;
  if (BLOB_URL_RE.test(v)) return true;
  if (HTTP_URL_RE.test(v)) return true;
  return false;
}

function needsFetch(value: string): boolean {
  const v = value.trim();
  return HTTP_URL_RE.test(v) || BLOB_URL_RE.test(v);
}

function extractCssUrls(value: string): string[] {
  const out: string[] = [];
  const re = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(value))) {
    const inner = match[2]?.trim();
    if (inner && isEmbeddableImageUrl(inner)) out.push(inner);
  }
  return out;
}

function addUrl(into: Set<string>, value: string) {
  const trimmed = value.trim();
  if (!trimmed) return;
  if (isEmbeddableImageUrl(trimmed)) {
    into.add(trimmed);
    return;
  }
  for (const url of extractCssUrls(trimmed)) into.add(url);
}

/** Collect unique image URLs from an HTML string. */
export function collectImageUrlsFromHtml(html: string): string[] {
  const found = new Set<string>();
  const srcRe = /\bsrc\s*=\s*(["'])([^"']+)\1/gi;
  let match: RegExpExecArray | null;
  while ((match = srcRe.exec(html))) {
    const src = match[2]?.trim();
    if (src) addUrl(found, src);
  }
  for (const url of extractCssUrls(html)) found.add(url);
  return [...found];
}

function collectFromUnknown(value: unknown, into: Set<string>) {
  if (typeof value === "string") {
    addUrl(into, value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectFromUnknown(item, into);
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (IMAGE_VALUE_KEYS.has(key) && typeof child === "string") {
        addUrl(into, child);
      } else {
        collectFromUnknown(child, into);
      }
    }
  }
}

function walkEmailTile(node: EmailTileNode, into: Set<string>) {
  if (node.kind === "content") {
    if (node.type === "image" && node.src) addUrl(into, node.src);
    if (node.type === "icon" && node.pngDataUrl) addUrl(into, node.pngDataUrl);
    return;
  }
  for (const child of node.children) walkEmailTile(child, into);
}

function collectFromPage(page: BuilderPage, into: Set<string>) {
  collectFromUnknown(page.components, into);
  if (page.emailBlocks) collectFromUnknown(page.emailBlocks, into);
  if (page.emailTileTree) walkEmailTile(page.emailTileTree, into);
}

/** Collect unique image URLs from a builder document. */
export function collectImageUrlsFromDocument(doc: BuilderDocument): string[] {
  const found = new Set<string>();
  collectFromUnknown(doc.components, found);
  if (doc.theme?.backgroundImage) addUrl(found, doc.theme.backgroundImage);
  if (doc.pages?.length) {
    for (const page of doc.pages) collectFromPage(page, found);
  }
  return [...found];
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read image."));
    reader.readAsDataURL(blob);
  });
}

export async function urlToDataUrl(url: string): Promise<string> {
  const trimmed = url.trim();
  if (DATA_URL_RE.test(trimmed)) return trimmed;
  const res = await fetch(trimmed);
  if (!res.ok) {
    throw new Error(`Failed to fetch image (${res.status}).`);
  }
  const blob = await res.blob();
  if (!blob.size) throw new Error("Empty image response.");
  return blobToDataUrl(blob);
}

/** Rewrite HTML image URLs to data URLs where possible. */
export async function embedImagesInHtml(html: string): Promise<{
  html: string;
  embedded: number;
  failed: number;
}> {
  const urls = collectImageUrlsFromHtml(html).filter((u) => needsFetch(u));
  if (!urls.length) return { html, embedded: 0, failed: 0 };

  const map = new Map<string, string>();
  let failed = 0;
  await Promise.all(
    urls.map(async (url) => {
      try {
        map.set(url, await urlToDataUrl(url));
      } catch {
        failed += 1;
      }
    })
  );

  let out = html;
  // Longest first so partial overlaps don't break replacements.
  const ordered = [...map.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of ordered) {
    out = out.split(from).join(to);
  }
  return { html: out, embedded: map.size, failed };
}

function rewriteStringValue(
  value: string,
  map: Map<string, string>
): string {
  if (map.has(value)) return map.get(value)!;
  if (!value.includes("url(")) return value;
  let next = value;
  for (const [from, to] of map) {
    if (next.includes(from)) next = next.split(from).join(to);
  }
  return next;
}

function rewriteUnknown(
  value: unknown,
  map: Map<string, string>
): unknown {
  if (typeof value === "string") return rewriteStringValue(value, map);
  if (Array.isArray(value)) {
    return value.map((item) => rewriteUnknown(item, map));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (IMAGE_VALUE_KEYS.has(key) && typeof child === "string") {
        out[key] = rewriteStringValue(child, map);
      } else {
        out[key] = rewriteUnknown(child, map);
      }
    }
    return out;
  }
  return value;
}

/** Deep-clone document and rewrite image fields to data URLs. */
export async function embedImagesInDocument(doc: BuilderDocument): Promise<{
  document: BuilderDocument;
  embedded: number;
  failed: number;
}> {
  const urls = collectImageUrlsFromDocument(doc).filter((u) => needsFetch(u));
  if (!urls.length) {
    return {
      document: structuredClone(doc),
      embedded: 0,
      failed: 0,
    };
  }

  const map = new Map<string, string>();
  let failed = 0;
  await Promise.all(
    urls.map(async (url) => {
      try {
        map.set(url, await urlToDataUrl(url));
      } catch {
        failed += 1;
      }
    })
  );

  const cloned = structuredClone(doc);
  const rewritten = rewriteUnknown(cloned, map) as BuilderDocument;
  return { document: rewritten, embedded: map.size, failed };
}

/**
 * Exact file sizes: build without embed, then with real base64, measure both.
 */
export async function estimateHtmlEmbedSizes(
  html: string
): Promise<EmbedSizeEstimate> {
  const remotes = collectImageUrlsFromHtml(html).filter((u) => needsFetch(u));
  const withoutEmbedBytes = utf8Bytes(html);
  if (!remotes.length) {
    return {
      remoteCount: 0,
      failedCount: 0,
      withoutEmbedBytes,
      withEmbedBytes: withoutEmbedBytes,
    };
  }
  const { html: embedded, failed } = await embedImagesInHtml(html);
  return {
    remoteCount: remotes.length,
    failedCount: failed,
    withoutEmbedBytes,
    withEmbedBytes: utf8Bytes(embedded),
  };
}

export async function estimateDocumentEmbedSizes(
  doc: BuilderDocument,
  payload?: string
): Promise<EmbedSizeEstimate> {
  const remotes = collectImageUrlsFromDocument(doc).filter((u) =>
    needsFetch(u)
  );
  const without =
    payload ?? JSON.stringify(doc, null, 2);
  const withoutEmbedBytes = utf8Bytes(without);
  if (!remotes.length) {
    return {
      remoteCount: 0,
      failedCount: 0,
      withoutEmbedBytes,
      withEmbedBytes: withoutEmbedBytes,
    };
  }
  const { document: embeddedDoc, failed } = await embedImagesInDocument(doc);
  const withEmbedBytes = utf8Bytes(JSON.stringify(embeddedDoc, null, 2));
  return {
    remoteCount: remotes.length,
    failedCount: failed,
    withoutEmbedBytes,
    withEmbedBytes,
  };
}
