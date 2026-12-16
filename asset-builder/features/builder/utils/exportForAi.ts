import type {
  BuilderComponent,
  BuilderDocument,
  BuilderPage,
} from "../types";
import type { AssetMetadata } from "./assetMetadata";
import { getArtboardBackgroundStyle } from "./artboardBackground";
import { pageUsesEmailBlocks } from "./emailBlocks";
import { pageUsesEmailTiles } from "./emailTiles";
import { downloadText, safeFilename } from "./download";
import { ensureDocumentPages } from "./pages";
import {
  clampPromptLimits,
  estimateBoxCapacity,
} from "./promptCharLimits";

export interface TemplateHubAiPageLayout {
  order: number;
  html: string;
  css: string;
  remixVariants: [];
}

export interface TemplateHubAiPage {
  id: number;
  description: string;
  layout: TemplateHubAiPageLayout;
}

export interface TemplateHubAiAsset {
  id: number;
  order: number;
  name: string;
  description: string;
  image: string;
  creatorId: string;
  type: string;
  pageSize: string;
  permissions: string[];
  powered: boolean;
  pages: TemplateHubAiPage[];
}

type TextRole = "headline" | "subhead" | "body";

const AI_EXPORT_ID_KEY = "asset-builder-ai-export-id";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value: string) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

function nextTemplateHubAssetId(): number {
  if (typeof window === "undefined") return 1000;
  const raw = window.localStorage.getItem(AI_EXPORT_ID_KEY);
  const current = raw ? Number.parseInt(raw, 10) : 999;
  const next = Number.isFinite(current) && current >= 1000 ? current + 1 : 1000;
  window.localStorage.setItem(AI_EXPORT_ID_KEY, String(next));
  return next;
}

function promptLimitAttrs(options: {
  markAsPrompt?: boolean;
  promptMinChars?: number;
  promptMaxChars?: number;
  width: number;
  height: number;
  fontSize: number;
  lineHeight?: number;
}): string {
  if (!options.markAsPrompt) return "";
  const capacity = estimateBoxCapacity({
    width: options.width,
    height: options.height,
    fontSize: options.fontSize,
    lineHeight: options.lineHeight,
  });
  const suggestedMax = options.promptMaxChars ?? capacity;
  const suggestedMin =
    options.promptMinChars ?? Math.round(suggestedMax * 0.6);
  const { min, max } = clampPromptLimits(
    suggestedMin,
    suggestedMax,
    capacity
  );
  return ` data-min="${min}" data-max="${max}"`;
}

function assignTextRoles(
  components: BuilderComponent[]
): Map<string, TextRole> {
  const map = new Map<string, TextRole>();
  const texts = components
    .filter((c): c is BuilderComponent & { type: "text" } => c.type === "text")
    .sort((a, b) => b.props.fontSize - a.props.fontSize);

  texts.forEach((component, index) => {
    if (index === 0) map.set(component.id, "headline");
    else if (index === 1) map.set(component.id, "subhead");
    else map.set(component.id, "body");
  });

  return map;
}

function cssDeclarations(style: Record<string, string | undefined>): string {
  return Object.entries(style)
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => {
      const prop = k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      return `${prop}:${v}`;
    })
    .join(";");
}

function artboardRootCss(theme: BuilderDocument["theme"]): string {
  const bg = getArtboardBackgroundStyle(theme);
  const decl: Record<string, string | undefined> = {
    position: "relative",
    overflow: "hidden",
    width: `${theme.contentWidth}px`,
    height: `${theme.contentHeight}px`,
    backgroundColor: bg.backgroundColor,
    backgroundImage: bg.backgroundImage,
    backgroundSize: bg.backgroundSize,
    backgroundPosition: bg.backgroundPosition,
    backgroundRepeat: bg.backgroundRepeat,
  };
  return `.ab-page-root{${cssDeclarations(decl)}}`;
}

function serializeTextLayer(
  component: BuilderComponent & { type: "text" },
  role: TextRole,
  className: string,
  cssRules: string[]
) {
  const { x, y, width, height, zIndex, rotation } = component.layout;
  const p = component.props;
  const transform = rotation ? `transform:rotate(${rotation}deg);` : "";
  const box = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px;z-index:${zIndex};${transform}overflow:hidden;white-space:pre-wrap;`;
  const limitAttrs = promptLimitAttrs({
    markAsPrompt: p.markAsPrompt,
    promptMinChars: p.promptMinChars,
    promptMaxChars: p.promptMaxChars,
    width,
    height,
    fontSize: p.fontSize,
    lineHeight: p.lineHeight,
  });

  cssRules.push(
    `.${className}{font-family:${escapeAttr(p.fontFamily)};font-size:${p.fontSize}px;color:${escapeAttr(p.color)};font-weight:${p.fontWeight};font-style:${p.fontStyle};text-decoration:${p.textDecoration};text-align:${p.textAlign};line-height:${p.lineHeight};letter-spacing:${p.letterSpacing}px;margin:0;}`
  );

  const tag = role === "headline" ? "h1" : role === "subhead" ? "h3" : "p";
  return `    <${tag} class="${className}"${limitAttrs} style="${box}">${escapeHtml(p.text)}</${tag}>`;
}

function serializeButtonLayer(
  component: BuilderComponent & { type: "button" },
  className: string,
  cssRules: string[]
) {
  const { x, y, width, height, zIndex, rotation } = component.layout;
  const p = component.props;
  const transform = rotation ? `transform:rotate(${rotation}deg);` : "";
  const box = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px;z-index:${zIndex};${transform}display:flex;align-items:center;justify-content:center;`;
  const limitAttrs = promptLimitAttrs({
    markAsPrompt: p.markAsPrompt,
    promptMinChars: p.promptMinChars,
    promptMaxChars: p.promptMaxChars,
    width,
    height,
    fontSize: p.fontSize ?? 16,
    lineHeight: 1.25,
  });

  cssRules.push(
    `.${className}{background:${escapeAttr(p.backgroundColor)};color:${escapeAttr(p.color)};text-decoration:${p.textDecoration ?? "none"};font-family:Arial,sans-serif;font-weight:600;font-size:${p.fontSize ?? 16}px;border-radius:${p.borderRadius ?? 12}px;padding:0 12px;box-sizing:border-box;}`
  );

  return `    <a class="${className}" href="${escapeAttr(p.href)}"${limitAttrs} style="${box}">${escapeHtml(p.text)}</a>`;
}

function serializeImageLayer(
  component: BuilderComponent & { type: "image" },
  className: string,
  cssRules: string[]
) {
  const { x, y, width, height, zIndex, rotation } = component.layout;
  const p = component.props;
  const transform = rotation ? `transform:rotate(${rotation}deg);` : "";
  const frameStyle = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px;z-index:${zIndex};${transform}overflow:hidden;border-radius:${p.borderRadius}px;`;

  cssRules.push(
    `.${className} img{width:100%;height:100%;object-fit:${p.objectFit};object-position:${escapeAttr(p.objectPosition)};display:block;}`
  );

  return `    <div class="${className} ab-image-frame image" style="${frameStyle}"><img class="banner-image image" src="${escapeAttr(p.src)}" alt="${escapeAttr(p.alt)}" /></div>`;
}

function serializeShapeLayer(component: BuilderComponent & { type: "shape" }) {
  const { x, y, width, height, zIndex, rotation } = component.layout;
  const transform = rotation ? `transform:rotate(${rotation}deg);` : "";
  const box = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px;z-index:${zIndex};${transform}opacity:${component.props.opacity};`;
  return `    <div class="ab-shape-layer constant" data-ab-shape="${escapeAttr(component.props.shape)}" style="${box}" aria-hidden="true"></div>`;
}

function buildPageLayout(
  doc: BuilderDocument,
  page: BuilderPage,
  order: number
): TemplateHubAiPageLayout {
  const { theme, name } = doc;
  const components = [...page.components].sort(
    (a, b) => a.layout.zIndex - b.layout.zIndex
  );
  const textRoles = assignTextRoles(components);
  const cssRules: string[] = [
    artboardRootCss(theme),
    `*{box-sizing:border-box;}`,
  ];

  let textIndex = 0;
  let ctaIndex = 0;
  let imageIndex = 0;

  const layers = components
    .map((component) => {
      if (component.type === "text") {
        const role = textRoles.get(component.id) ?? "body";
        textIndex += 1;
        const className = `ab-text-${role}-${textIndex}`;
        return serializeTextLayer(component, role, className, cssRules);
      }
      if (component.type === "button") {
        ctaIndex += 1;
        return serializeButtonLayer(
          component,
          `ab-cta-${ctaIndex}`,
          cssRules
        );
      }
      if (component.type === "image") {
        imageIndex += 1;
        return serializeImageLayer(
          component,
          `ab-image-${imageIndex}`,
          cssRules
        );
      }
      if (component.type === "shape") {
        return serializeShapeLayer(component);
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");

  const css = cssRules.join("\n");

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta content="width=device-width, initial-scale=1.0" name="viewport"/><title>${escapeHtml(name)}</title><link href="styles.css" rel="stylesheet"/></head><body style="margin:0px"><div id="firejet-html-app"><div class="ab-page-root">${layers}\n  </div></div></body></html>`;

  return {
    order,
    html,
    css,
    remixVariants: [],
  };
}

export function buildTemplateHubAiPayload(
  doc: BuilderDocument,
  metadata?: Pick<AssetMetadata, "description" | "title">
): TemplateHubAiAsset[] {
  const normalized = ensureDocumentPages(doc);
  const { theme } = normalized;
  const pages = (normalized.pages ?? []).filter(
    (page) => !pageUsesEmailBlocks(page) && !pageUsesEmailTiles(page)
  );

  const assetPages: TemplateHubAiPage[] = pages.map((page, index) => ({
    id: index + 1,
    description: "",
    layout: buildPageLayout(normalized, page, index + 1),
  }));

  const description =
    metadata?.description?.trim() ||
    "Marketing asset exported from Asset Builder for AI content generation.";

  const asset: TemplateHubAiAsset = {
    id: nextTemplateHubAssetId(),
    order: 0,
    name: normalized.name || metadata?.title || "Untitled asset",
    description,
    image: "",
    creatorId: "string",
    type: normalized.assetType ?? "",
    pageSize: `${theme.contentWidth}, ${theme.contentHeight}`,
    permissions: ["BuilderApp"],
    powered: false,
    pages: assetPages,
  };

  return [asset];
}

export function exportForAi(
  doc: BuilderDocument,
  metadata?: Pick<AssetMetadata, "description" | "title">
) {
  const payload = buildTemplateHubAiPayload(doc, metadata);
  const basename = safeFilename(doc.name || "asset");
  const filename = `${basename}_for_ai.json`;
  downloadText(JSON.stringify(payload, null, 2), filename, "application/json");
  return { format: "for-ai" as const, filename };
}
