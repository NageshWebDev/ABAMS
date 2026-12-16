import type {
  BuilderComponent,
  BuilderDocument,
  ButtonProps,
  ComponentLayout,
  ImageProps,
  ShapeArrowHead,
  ShapeKind,
  ShapeLineStyle,
  ShapeProps,
  TextProps,
} from "../types";
import { SHAPE_PRESETS } from "./shapePresets";
import {
  getArtboardBackgroundCssDeclarations,
  parseGradientDirectionFromCss,
  parseGradientStops,
  resolveBackgroundFill,
  resolveGradientDirection,
  resolveGradientFrom,
  resolveGradientTo,
} from "./artboardBackground";
import { variantKey } from "./variants";
import { emailBlocksToHtml, pageUsesEmailBlocks } from "./emailBlocks";
import { emailTilesToHtml, pageUsesEmailTiles } from "./emailTiles";
import { documentUsesEmailDad, emailDadToHtml } from "./emailDad";

export type HtmlParseIssue = {
  severity: "error" | "warning";
  message: string;
};

export type HtmlParseSuccess = {
  ok: true;
  document: BuilderDocument;
  issues: HtmlParseIssue[];
  sanitizedHtml: string;
  /** True when missing data-ab-id / data-ab-type were written back into the HTML. */
  repairedLayerMeta?: boolean;
};

export type HtmlParseFailure = {
  ok: false;
  issues: HtmlParseIssue[];
  sanitizedHtml: string;
};

export type HtmlParseResult = HtmlParseSuccess | HtmlParseFailure;

const ALLOWED_TAGS = new Set([
  "html",
  "head",
  "body",
  "meta",
  "title",
  "style",
  "div",
  "a",
  "img",
  "span",
  "br",
  "svg",
  "g",
  "path",
  "rect",
  "ellipse",
  "circle",
  "polygon",
  "line",
  "defs",
  "marker",
]);

const DANGEROUS_ATTR = /^(on|formaction)/i;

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

function parsePx(value: string | null | undefined, fallback = 0) {
  if (!value) return fallback;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseStyleMap(style: string | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!style) return map;
  for (const part of style.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = val;
  }
  return map;
}

function layoutFromStyle(style: Record<string, string>, zFallback: number): ComponentLayout {
  const transform = style.transform ?? "";
  const rotateMatch = transform.match(/rotate\((-?[\d.]+)deg\)/i);
  return {
    x: parsePx(style.left),
    y: parsePx(style.top),
    width: Math.max(1, parsePx(style.width, 100)),
    height: Math.max(1, parsePx(style.height, 40)),
    zIndex: Number.parseInt(style["z-index"] ?? String(zFallback), 10) || zFallback,
    rotation: rotateMatch ? Number.parseFloat(rotateMatch[1]) : 0,
  };
}

function safeUrl(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\s*javascript:/i.test(trimmed)) return "";
  if (/^\s*data:text\/html/i.test(trimmed)) return "";
  return trimmed;
}

function newId(type: string) {
  return `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultTextProps(overrides: Partial<TextProps> = {}): TextProps {
  return {
    text: "",
    fontSize: 16,
    color: "#111827",
    fontWeight: "normal",
    fontStyle: "normal",
    textDecoration: "none",
    textAlign: "left",
    lineHeight: 1.2,
    letterSpacing: 0,
    fontFamily: "Arial",
    ...overrides,
  };
}

function normalizeFontWeight(
  value: string | undefined
): TextProps["fontWeight"] {
  const v = (value ?? "normal").toLowerCase();
  if (v === "bold" || v === "700" || v === "800" || v === "900") return "bold";
  if (v === "semibold" || v === "600") return "semibold";
  if (v === "medium" || v === "500") return "medium";
  return "normal";
}

function shapeDash(
  lineStyle: ShapeLineStyle,
  strokeWidth: number
): string {
  if (lineStyle === "dashed") {
    return ` stroke-dasharray="${Math.max(8, strokeWidth * 3)} ${Math.max(5, strokeWidth * 2)}"`;
  }
  if (lineStyle === "dotted") {
    return ` stroke-dasharray="${strokeWidth} ${Math.max(4, strokeWidth * 1.5)}"`;
  }
  return "";
}

function shapeInnerSvg(p: ShapeProps, width: number, height: number): string {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const sw = Math.max(0, p.strokeWidth);
  const inset = sw / 2;
  const fill = escapeAttr(p.fill);
  const stroke = escapeAttr(p.stroke);
  const dash = shapeDash(p.lineStyle, Math.max(1, sw));
  const strokeAttr =
    sw > 0
      ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}`
      : ` stroke="none"`;

  let body = "";
  if (p.shape === "rectangle") {
    body = `<rect x="${inset}" y="${inset}" width="${Math.max(0, w - sw)}" height="${Math.max(0, h - sw)}" fill="${fill}"${strokeAttr} />`;
  } else if (p.shape === "rounded-rectangle") {
    body = `<rect x="${inset}" y="${inset}" width="${Math.max(0, w - sw)}" height="${Math.max(0, h - sw)}" rx="${Math.max(0, p.cornerRadius)}" ry="${Math.max(0, p.cornerRadius)}" fill="${fill}"${strokeAttr} />`;
  } else if (p.shape === "ellipse") {
    body = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(0, w / 2 - inset)}" ry="${Math.max(0, h / 2 - inset)}" fill="${fill}"${strokeAttr} />`;
  } else if (p.shape === "triangle") {
    body = `<polygon points="${w / 2},${inset} ${Math.max(inset, w - inset)},${Math.max(inset, h - inset)} ${inset},${Math.max(inset, h - inset)}" fill="${fill}"${strokeAttr} />`;
  } else {
    const y = h / 2;
    const x1 = Math.max(inset, sw * 2);
    const x2 = Math.max(inset, w - Math.max(inset, sw * 2));
    const markerSize = Math.max(6, sw * 3.5);
    const showEnd =
      p.shape === "arrow" && (p.arrowHead === "end" || p.arrowHead === "both");
    const showStart =
      p.shape === "arrow" &&
      (p.arrowHead === "start" || p.arrowHead === "both");
    const defs = `
      <defs>
        ${
          showEnd
            ? `<marker id="ab-arrow-end" markerWidth="${markerSize}" markerHeight="${markerSize}" refX="${markerSize * 0.85}" refY="${markerSize / 2}" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L${markerSize},${markerSize / 2} L0,${markerSize} Z" fill="${stroke}" /></marker>`
            : ""
        }
        ${
          showStart
            ? `<marker id="ab-arrow-start" markerWidth="${markerSize}" markerHeight="${markerSize}" refX="${markerSize * 0.15}" refY="${markerSize / 2}" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M${markerSize},0 L0,${markerSize / 2} L${markerSize},${markerSize} Z" fill="${stroke}" /></marker>`
            : ""
        }
      </defs>`;
    body = `${defs}<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" fill="none" stroke="${stroke}" stroke-width="${Math.max(1, sw)}" stroke-linecap="round"${dash}${showStart ? ' marker-start="url(#ab-arrow-start)"' : ""}${showEnd ? ' marker-end="url(#ab-arrow-end)"' : ""} />`;
  }

  return `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;overflow:visible;">${body}</svg>`;
}

/**
 * Serialize builder document to annotated HTML.
 * By default emits one `.canvas` per page (for full HTML export).
 * Pass `pageId` to emit a single-page HTML document (Code mode).
 */
export function documentToHtml(
  doc: BuilderDocument,
  options?: { pageId?: string }
): string {
  const { theme, name } = doc;
  const allPages =
    doc.pages?.length > 0
      ? doc.pages
      : [
          {
            id: doc.activePageId || "page-1",
            name: "Page 1",
            components: doc.components ?? [],
          },
        ];

  const pages = options?.pageId
    ? [
        allPages.find((page) => page.id === options.pageId) ??
          allPages.find((page) => page.id === doc.activePageId) ??
          allPages[0],
      ]
    : allPages;

  const bgCss = getArtboardBackgroundCssDeclarations(theme, escapeAttr);
  const fill = resolveBackgroundFill(theme);
  const fillAttrs =
    fill === "gradient"
      ? ` data-ab-bg-fill="gradient" data-ab-gradient-direction="${resolveGradientDirection(theme)}" data-ab-gradient-from="${escapeAttr(resolveGradientFrom(theme))}" data-ab-gradient-to="${escapeAttr(resolveGradientTo(theme))}"`
      : ` data-ab-bg-fill="solid"`;

  const canvasBlocks = pages
    .map((page) => {
      const layers = [...page.components]
        .sort((a, b) => a.layout.zIndex - b.layout.zIndex)
        .map((component) => serializeLayer(component))
        .join("\n");

      return `  <div class="canvas" data-ab-canvas="true" data-ab-page="${escapeAttr(page.id)}" data-ab-page-name="${escapeAttr(page.name)}"${fillAttrs}>
${layers}
  </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(name)}</title>
  <style>
    body { margin: 0; background: #e2e8f0; }
    .canvas {
      position: relative;
      width: ${theme.contentWidth}px;
      height: ${theme.contentHeight}px;
      margin: 24px auto;
      ${bgCss}
      overflow: hidden;
    }
  </style>
</head>
<body>
${canvasBlocks}
</body>
</html>`;
}

/** Single-page HTML for Code mode (one full document per artboard). */
export function pageToHtml(doc: BuilderDocument, pageId?: string): string {
  const id = pageId ?? doc.activePageId;
  const page = doc.pages?.find((p) => p.id === id) ?? doc.pages?.[0];
  if (documentUsesEmailDad(doc)) {
    return emailDadToHtml(doc, page, { layout: "email" });
  }
  if (pageUsesEmailBlocks(page)) {
    return emailBlocksToHtml(doc, page);
  }
  if (pageUsesEmailTiles(page)) {
    return emailTilesToHtml(doc, page);
  }
  return documentToHtml(doc, {
    pageId: id,
  });
}

function serializeLayer(component: BuilderComponent): string {
  const { x, y, width, height, zIndex, rotation } = component.layout;
  const transform = rotation ? `transform:rotate(${rotation}deg);` : "";
  const box = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px;z-index:${zIndex};${transform}`;
  const meta = `data-ab-id="${escapeAttr(component.id)}" data-ab-type="${component.type}"`;

  if (component.type === "text") {
    const p = component.props;
    return `    <div ${meta} style="${box}font-family:${escapeAttr(p.fontFamily)};font-size:${p.fontSize}px;color:${escapeAttr(p.color)};font-weight:${p.fontWeight};font-style:${p.fontStyle};text-decoration:${p.textDecoration};text-align:${p.textAlign};line-height:${p.lineHeight};letter-spacing:${p.letterSpacing}px;overflow:hidden;white-space:pre-wrap;">${escapeHtml(p.text)}</div>`;
  }

  if (component.type === "image") {
    const p = component.props;
    return `    <div ${meta} style="${box}overflow:hidden;border-radius:${p.borderRadius}px;"><img src="${escapeAttr(p.src)}" alt="${escapeAttr(p.alt)}" style="width:100%;height:100%;object-fit:${p.objectFit};object-position:${escapeAttr(p.objectPosition)};display:block;" /></div>`;
  }

  if (component.type === "shape") {
    const p = component.props;
    const shapeAttrs = [
      `data-ab-shape="${escapeAttr(p.shape)}"`,
      `data-ab-fill="${escapeAttr(p.fill)}"`,
      `data-ab-stroke="${escapeAttr(p.stroke)}"`,
      `data-ab-stroke-width="${p.strokeWidth}"`,
      `data-ab-opacity="${p.opacity}"`,
      `data-ab-corner-radius="${p.cornerRadius}"`,
      `data-ab-line-style="${escapeAttr(p.lineStyle)}"`,
      `data-ab-arrow-head="${escapeAttr(p.arrowHead)}"`,
    ].join(" ");
    return `    <div ${meta} ${shapeAttrs} style="${box}opacity:${p.opacity};">${shapeInnerSvg(p, width, height)}</div>`;
  }

  const p = component.props;
  return `    <a ${meta} href="${escapeAttr(p.href)}" style="${box}display:flex;align-items:center;justify-content:${(p.textDecoration ?? "none") === "underline" ? "flex-start" : "center"};background:${escapeAttr(p.backgroundColor)};color:${escapeAttr(p.color)};text-decoration:${p.textDecoration ?? "none"};font-family:Arial,sans-serif;font-weight:${(p.textDecoration ?? "none") === "underline" ? 500 : 600};font-size:${p.fontSize ?? 16}px;border-radius:${p.borderRadius ?? 12}px;">${escapeHtml(p.text)}</a>`;
}

/**
 * Strip scripts, event handlers, and disallowed tags. Returns sanitized HTML string.
 */
export function sanitizeHtml(html: string): { html: string; issues: HtmlParseIssue[] } {
  const issues: HtmlParseIssue[] = [];

  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return { html, issues };
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const root = doc.documentElement;

    if (!root) {
      return {
        html,
        issues: [
          {
            severity: "error",
            message: "HTML could not be sanitized — missing document root.",
          },
        ],
      };
    }

    // Walk from <html>, not the Document node (Document has no tagName).
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    const toRemove: Element[] = [];

    let node: Node | null = walker.currentNode;
    while (node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        const tag = el.tagName?.toLowerCase();
        if (!tag) {
          node = walker.nextNode();
          continue;
        }

        const forbidden =
          !ALLOWED_TAGS.has(tag) ||
          tag === "script" ||
          tag === "iframe" ||
          tag === "object" ||
          tag === "embed";

        if (forbidden && tag !== "html" && tag !== "head" && tag !== "body") {
          issues.push({
            severity: "warning",
            message: `Removed unsupported tag <${tag}>.`,
          });
          toRemove.push(el);
        } else if (!forbidden) {
          for (const attr of Array.from(el.attributes)) {
            if (
              DANGEROUS_ATTR.test(attr.name) ||
              attr.name.toLowerCase() === "srcdoc"
            ) {
              issues.push({
                severity: "warning",
                message: `Removed attribute ${attr.name} from <${tag}>.`,
              });
              el.removeAttribute(attr.name);
              continue;
            }
            if (
              (attr.name === "href" || attr.name === "src") &&
              /^\s*javascript:/i.test(attr.value)
            ) {
              issues.push({
                severity: "warning",
                message: `Removed javascript: URL on <${tag}>.`,
              });
              el.removeAttribute(attr.name);
            }
          }
        }
      }

      node = walker.nextNode();
    }

    for (const el of toRemove) {
      el.remove();
    }

    const serialized = "<!DOCTYPE html>\n" + root.outerHTML;
    return { html: serialized, issues };
  } catch {
    return {
      html,
      issues: [
        {
          severity: "error",
          message: "HTML sanitization failed. The last valid document was kept.",
        },
      ],
    };
  }
}

function inferType(el: Element): BuilderComponent["type"] | null {
  const declared = el.getAttribute("data-ab-type");
  if (
    declared === "text" ||
    declared === "image" ||
    declared === "button" ||
    declared === "shape"
  ) {
    return declared;
  }
  const tag = el.tagName.toLowerCase();
  if (tag === "a") return "button";
  if (tag === "div" && el.querySelector(":scope > img")) return "image";
  if (tag === "div" && el.getAttribute("data-ab-shape")) return "shape";
  if (tag === "div" && el.querySelector(":scope > svg")) return "shape";
  if (tag === "div") return "text";
  if (tag === "img") return "image";
  return null;
}

function parseTextComponent(
  el: Element,
  layout: ComponentLayout,
  id: string
): BuilderComponent {
  const style = parseStyleMap(el.getAttribute("style"));
  const props = defaultTextProps({
    text: el.textContent ?? "",
    fontSize: parsePx(style["font-size"], 16),
    color: style.color || "#111827",
    fontWeight: normalizeFontWeight(style["font-weight"]),
    fontStyle: style["font-style"] === "italic" ? "italic" : "normal",
    textDecoration:
      style["text-decoration"]?.includes("line-through")
        ? "line-through"
        : style["text-decoration"]?.includes("underline")
          ? "underline"
          : "none",
    textAlign:
      style["text-align"] === "center" || style["text-align"] === "right"
        ? style["text-align"]
        : "left",
    lineHeight: Number.parseFloat(style["line-height"] || "1.2") || 1.2,
    letterSpacing: parsePx(style["letter-spacing"]),
    fontFamily: (style["font-family"] || "Arial").replace(/['"]/g, "").split(",")[0].trim() || "Arial",
  });

  return { id, type: "text", layout, props };
}

function parseImageComponent(
  el: Element,
  layout: ComponentLayout,
  id: string,
  issues: HtmlParseIssue[]
): BuilderComponent | null {
  const img =
    el.tagName.toLowerCase() === "img"
      ? (el as HTMLImageElement)
      : el.querySelector("img");

  if (!img) {
    issues.push({
      severity: "warning",
      message: `Skipped image layer "${id}" — missing <img>.`,
    });
    return null;
  }

  const wrapStyle = parseStyleMap(el.getAttribute("style"));
  const imgStyle = parseStyleMap(img.getAttribute("style"));
  const src = safeUrl(img.getAttribute("src"));
  if (!src) {
    issues.push({
      severity: "warning",
      message: `Skipped image layer "${id}" — invalid or empty src.`,
    });
    return null;
  }

  const objectFitRaw = (imgStyle["object-fit"] || "cover") as ImageProps["objectFit"];
  const objectFit =
    objectFitRaw === "contain" || objectFitRaw === "fill" ? objectFitRaw : "cover";

  const props: ImageProps = {
    src,
    alt: img.getAttribute("alt") || "",
    objectFit,
    objectPosition: imgStyle["object-position"] || "center",
    borderRadius: parsePx(wrapStyle["border-radius"]),
  };

  return { id, type: "image", layout, props };
}

function parseButtonComponent(
  el: Element,
  layout: ComponentLayout,
  id: string
): BuilderComponent {
  const style = parseStyleMap(el.getAttribute("style"));
  const fontSize = Number.parseFloat(style["font-size"] || "");
  const borderRadius = Number.parseFloat(style["border-radius"] || "");
  const decoration = (style["text-decoration"] || "none").includes("underline")
    ? "underline"
    : "none";
  const props: ButtonProps = {
    text: (el.textContent ?? "").trim() || "Button",
    href: safeUrl(el.getAttribute("href")) || "#",
    backgroundColor: style.background || style["background-color"] || "#111827",
    color: style.color || "#ffffff",
    fontSize: Number.isFinite(fontSize) ? fontSize : 16,
    borderRadius: Number.isFinite(borderRadius) ? borderRadius : 12,
    textDecoration: decoration,
  };
  return { id, type: "button", layout, props };
}

function parseShapeKind(value: string | null): ShapeKind {
  const allowed: ShapeKind[] = [
    "rectangle",
    "rounded-rectangle",
    "ellipse",
    "line",
    "triangle",
    "arrow",
  ];
  if (value && (allowed as string[]).includes(value)) {
    return value as ShapeKind;
  }
  return "rectangle";
}

function parseShapeComponent(
  el: Element,
  layout: ComponentLayout,
  id: string
): BuilderComponent {
  const shape = parseShapeKind(el.getAttribute("data-ab-shape"));
  const defaults = SHAPE_PRESETS[shape].props;
  const lineStyleRaw = el.getAttribute("data-ab-line-style");
  const arrowHeadRaw = el.getAttribute("data-ab-arrow-head");
  const lineStyle: ShapeLineStyle =
    lineStyleRaw === "dashed" || lineStyleRaw === "dotted"
      ? lineStyleRaw
      : "solid";
  const arrowHead: ShapeArrowHead =
    arrowHeadRaw === "none" ||
    arrowHeadRaw === "end" ||
    arrowHeadRaw === "start" ||
    arrowHeadRaw === "both"
      ? arrowHeadRaw
      : defaults.arrowHead;

  const opacityRaw = Number(el.getAttribute("data-ab-opacity"));
  const strokeWidthRaw = Number(el.getAttribute("data-ab-stroke-width"));
  const cornerRadiusRaw = Number(el.getAttribute("data-ab-corner-radius"));

  const props: ShapeProps = {
    shape,
    fill: el.getAttribute("data-ab-fill") || defaults.fill,
    stroke: el.getAttribute("data-ab-stroke") || defaults.stroke,
    strokeWidth: Number.isFinite(strokeWidthRaw)
      ? Math.max(0, strokeWidthRaw)
      : defaults.strokeWidth,
    opacity: Number.isFinite(opacityRaw)
      ? Math.min(1, Math.max(0, opacityRaw))
      : defaults.opacity,
    cornerRadius: Number.isFinite(cornerRadiusRaw)
      ? Math.max(0, cornerRadiusRaw)
      : defaults.cornerRadius,
    lineStyle,
    arrowHead,
  };

  return { id, type: "shape", layout, props };
}

/**
 * Parse sanitized HTML into a BuilderDocument, preserving base metadata/variants.
 * When `targetPageId` is set (Code mode), only that page is updated; other pages are kept.
 */
export function htmlToDocument(
  html: string,
  base: BuilderDocument,
  options?: { targetPageId?: string }
): HtmlParseResult {
  const { html: sanitizedHtml, issues } = sanitizeHtml(html);

  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return {
      ok: false,
      sanitizedHtml,
      issues: [
        ...issues,
        {
          severity: "error",
          message: "HTML parsing is only available in the browser.",
        },
      ],
    };
  }

  const parser = new DOMParser();
  const dom = parser.parseFromString(sanitizedHtml, "text/html");

  if (dom.querySelector("parsererror")) {
    return {
      ok: false,
      sanitizedHtml,
      issues: [
        ...issues,
        {
          severity: "error",
          message: "HTML could not be parsed. The last valid document was kept.",
        },
      ],
    };
  }

  const canvasNodes = Array.from(
    dom.querySelectorAll("[data-ab-canvas], .canvas")
  );
  const canvasList =
    canvasNodes.length > 0
      ? canvasNodes
      : dom.body?.querySelector("div")
        ? [dom.body.querySelector("div")!]
        : [];

  if (canvasList.length === 0) {
    return {
      ok: false,
      sanitizedHtml,
      issues: [
        ...issues,
        {
          severity: "error",
          message:
            "No canvas root found. Expected a .canvas or [data-ab-canvas] element.",
        },
      ],
    };
  }

  const canvas = canvasList[0];
  const canvasStyle = parseStyleMap(canvas.getAttribute("style"));
  // Also read from <style> .canvas rules when inline style missing
  let contentWidth =
    parsePx(canvasStyle.width, 0) || base.theme.contentWidth;
  let contentHeight =
    parsePx(canvasStyle.height, 0) || base.theme.contentHeight;
  let backgroundColor =
    canvasStyle["background-color"] || base.theme.backgroundColor;
  let backgroundImage =
    canvasStyle["background-image"] || base.theme.backgroundImage || "";
  let backgroundFill = resolveBackgroundFill(base.theme);
  let gradientDirection = resolveGradientDirection(base.theme);
  let gradientFrom = resolveGradientFrom(base.theme);
  let gradientTo = resolveGradientTo(base.theme);

  const attrFill = canvas.getAttribute("data-ab-bg-fill");
  if (attrFill === "gradient" || attrFill === "solid") {
    backgroundFill = attrFill;
  }
  const attrDirection = canvas.getAttribute("data-ab-gradient-direction");
  if (
    attrDirection === "center" ||
    attrDirection === "left-right" ||
    attrDirection === "right-left" ||
    attrDirection === "corner"
  ) {
    gradientDirection = attrDirection;
  }
  const attrFrom = canvas.getAttribute("data-ab-gradient-from");
  const attrTo = canvas.getAttribute("data-ab-gradient-to");
  if (attrFrom) gradientFrom = attrFrom;
  if (attrTo) gradientTo = attrTo;

  const styleTag = dom.querySelector("style");
  if (styleTag?.textContent) {
    const css = styleTag.textContent;
    const widthMatch = css.match(/\.canvas\s*\{[^}]*width:\s*([\d.]+)px/i);
    const heightMatch = css.match(/\.canvas\s*\{[^}]*height:\s*([\d.]+)px/i);
    const bgMatch = css.match(
      /\.canvas\s*\{[^}]*background-color:\s*([^;}+]+)/i
    );
    const bgImageMatch = css.match(
      /\.canvas\s*\{[^}]*background-image:\s*([^;]+);/i
    );
    if (widthMatch) contentWidth = parsePx(widthMatch[1], contentWidth);
    if (heightMatch) contentHeight = parsePx(heightMatch[1], contentHeight);
    if (bgMatch) backgroundColor = bgMatch[1].trim() || backgroundColor;
    if (bgImageMatch) backgroundImage = bgImageMatch[1].trim();
  }

  // Prefer data attrs; otherwise infer gradient from CSS background-image.
  if (!attrFill && backgroundImage) {
    const direction = parseGradientDirectionFromCss(backgroundImage);
    if (direction) {
      backgroundFill = "gradient";
      gradientDirection = direction;
      const stops = parseGradientStops(backgroundImage);
      if (stops) {
        gradientFrom = stops.from;
        gradientTo = stops.to;
        backgroundColor = stops.from;
      }
    }
  }

  // Keep only url(...) for the image field when layered with a gradient.
  const urlMatch = backgroundImage.match(/url\(['"]?([^'")]+)['"]?\)/i);
  const imageOnly = urlMatch ? urlMatch[1] : "";
  if (backgroundFill === "gradient" || /gradient\s*\(/i.test(backgroundImage)) {
    backgroundImage = imageOnly;
  } else if (!urlMatch && /gradient\s*\(/i.test(backgroundImage)) {
    backgroundImage = "";
  } else if (urlMatch) {
    backgroundImage = urlMatch[1];
  } else if (!/^https?:\/\//i.test(backgroundImage)) {
    backgroundImage = base.theme.backgroundImage || "";
  }

  const title = dom.querySelector("title")?.textContent?.trim();
  const usedIds = new Set<string>();
  const existingPageIds = new Set(
    (base.pages ?? []).map((page) => page.id)
  );
  let repairedLayerMeta = false;

  const pages = canvasList.map((node, pageIndex) => {
    const pageComponents: BuilderComponent[] = [];
    const attrPageId = node.getAttribute("data-ab-page");
    const pageId =
      attrPageId && (existingPageIds.has(attrPageId) || !usedIds.has(attrPageId))
        ? attrPageId
        : base.pages?.[pageIndex]?.id ||
          `page-${pageIndex + 1}-${Math.random().toString(36).slice(2, 7)}`;
    const pageName =
      node.getAttribute("data-ab-page-name") ||
      base.pages?.[pageIndex]?.name ||
      `Page ${pageIndex + 1}`;

    Array.from(node.children).forEach((el, index) => {
      const tag = el.tagName.toLowerCase();
      if (tag !== "div" && tag !== "a" && tag !== "img") {
        issues.push({
          severity: "warning",
          message: `Skipped unsupported canvas child <${tag}>. Design mode only supports text, image, button, and shape layers.`,
        });
        return;
      }

      const hadAbType = el.hasAttribute("data-ab-type");
      const hadAbId = el.hasAttribute("data-ab-id");

      const type = inferType(el);
      if (!type) {
        issues.push({
          severity: "warning",
          message: `Skipped unrecognized layer <${tag}>.`,
        });
        return;
      }

      if (type === "text") {
        for (const nested of Array.from(el.children)) {
          const nt = nested.tagName.toLowerCase();
          if (nt !== "br" && nt !== "span") {
            issues.push({
              severity: "warning",
              message: `Unsupported nested <${nt}> inside a text layer — only plain text is kept in Design mode.`,
            });
          }
        }
      }
      if (type === "button") {
        for (const nested of Array.from(el.children)) {
          issues.push({
            severity: "warning",
            message: `Unsupported nested <${nested.tagName.toLowerCase()}> inside a button layer — label text only is kept.`,
          });
        }
      }
      if (type === "image") {
        for (const nested of Array.from(el.children)) {
          const nt = nested.tagName.toLowerCase();
          if (nt !== "img") {
            issues.push({
              severity: "warning",
              message: `Unsupported nested <${nt}> inside an image layer was ignored.`,
            });
          }
        }
      }
      if (type === "shape") {
        for (const nested of Array.from(el.children)) {
          const nt = nested.tagName.toLowerCase();
          if (nt !== "svg") {
            issues.push({
              severity: "warning",
              message: `Unsupported nested <${nt}> inside a shape layer was ignored.`,
            });
          }
        }
      }

      const style = parseStyleMap(el.getAttribute("style"));
      if (!style.position && !style.left && !style.top) {
        issues.push({
          severity: "warning",
          message: `Layer ${index + 1} on page ${pageIndex + 1} is missing absolute positioning; using defaults.`,
        });
      }

      let id = el.getAttribute("data-ab-id") || newId(type);
      if (usedIds.has(id)) {
        id = newId(type);
        repairedLayerMeta = true;
      }
      usedIds.add(id);

      // Persist Design-mode contract attrs so Code ↔ Design round-trips stay stable.
      el.setAttribute("data-ab-type", type);
      el.setAttribute("data-ab-id", id);
      if (!hadAbType || !hadAbId) {
        repairedLayerMeta = true;
      }

      const layout = layoutFromStyle(style, index + 1);
      let component: BuilderComponent | null = null;

      if (type === "text") {
        component = parseTextComponent(el, layout, id);
      } else if (type === "image") {
        component = parseImageComponent(el, layout, id, issues);
      } else if (type === "shape") {
        component = parseShapeComponent(el, layout, id);
      } else {
        component = parseButtonComponent(el, layout, id);
      }

      if (component) pageComponents.push(component);
    });

    return {
      id: pageId,
      name: pageName,
      components: pageComponents,
    };
  });

  // Hard failure only when canvas exists but HTML is empty of recoverable structure
  // and there were structural errors — empty canvas is valid
  const fatal = issues.some((i) => i.severity === "error");
  if (fatal) {
    return { ok: false, sanitizedHtml, issues };
  }

  const targetPageId = options?.targetPageId;
  let nextPages = pages;
  let activePageId = pages.some((page) => page.id === base.activePageId)
    ? base.activePageId
    : pages[0].id;

  if (targetPageId && base.pages?.length) {
    const parsedPage = pages[0];
    const baseHasTarget = base.pages.some((page) => page.id === targetPageId);
    if (baseHasTarget && parsedPage) {
      nextPages = base.pages.map((page) =>
        page.id === targetPageId
          ? {
              ...page,
              name: parsedPage.name || page.name,
              components: parsedPage.components,
            }
          : page
      );
      activePageId = targetPageId;
    } else if (parsedPage) {
      // Fallback: replace all if target missing
      nextPages = pages;
      activePageId = parsedPage.id;
    }
  }

  const active =
    nextPages.find((page) => page.id === activePageId) ?? nextPages[0];
  const components = active.components;

  const key = variantKey(base.region, base.language);
  const document: BuilderDocument = {
    ...base,
    name: title || base.name,
    theme: {
      ...base.theme,
      contentWidth,
      contentHeight,
      backgroundColor,
      backgroundImage,
      backgroundFill,
      gradientDirection,
      gradientFrom,
      gradientTo,
    },
    pages: nextPages,
    activePageId,
    components: JSON.parse(JSON.stringify(components)),
    variants: {
      ...base.variants,
      [key]: {
        region: base.region,
        language: base.language,
        pages: JSON.parse(JSON.stringify(nextPages)),
        components: JSON.parse(JSON.stringify(components)),
      },
    },
  };

  let outputHtml = sanitizedHtml;
  if (repairedLayerMeta && dom.documentElement) {
    outputHtml = "<!DOCTYPE html>\n" + dom.documentElement.outerHTML;
    issues.push({
      severity: "warning",
      message:
        "Added missing data-ab-id / data-ab-type on one or more layers so Design mode can round-trip them.",
    });
  }

  return {
    ok: true,
    document,
    issues,
    sanitizedHtml: outputHtml,
    repairedLayerMeta,
  };
}
