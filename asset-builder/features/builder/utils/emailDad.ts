import type {
  BuilderComponent,
  BuilderDocument,
  BuilderPage,
  DadContentNode,
  EmailDadCard,
} from "../types";
import { layoutDadContent, leafAsCard } from "./emailDadContent";
import {
  contentFill,
  DAD_BUTTON_BACKGROUND,
  DAD_BUTTON_LABEL,
  DAD_BUTTON_RADIUS,
  DAD_BUTTON_TEXT,
  dadCardMetrics,
  dadCardMode,
  dadCardRadius,
  dadContentMetrics,
  dadImageFit,
  dadTextAlign,
  dadTextVAlign,
  ensureDadBoxes,
  flattenDadCards,
  resolvedImageContent,
  resolvedTextContent,
  syncDadBoxes,
} from "./emailDadLayout";
import { formatHtmlForEditor } from "./formatHtml";

const MAIL_WIDTH = 600;

const dadImagePixels = new Map<string, { width: number; height: number }>();

export function rememberDadImagePixels(src: string, width: number, height: number) {
  const key = src.trim();
  if (!key || width <= 0 || height <= 0) return;
  dadImagePixels.set(key, { width, height });
}

/** Measure each image so the .eml can crop or letterbox without object-fit. */
export async function ensureDadImagePixels(srcs: string[]): Promise<void> {
  const pending = [...new Set(srcs.map((src) => src.trim()).filter(Boolean))].filter(
    (src) => !dadImagePixels.has(src)
  );
  await Promise.all(pending.map((src) => measureDadImage(src)));
}

function measureDadImage(src: string): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    const done = () => resolve();
    const timer = setTimeout(done, 8000);
    img.onload = () => {
      clearTimeout(timer);
      rememberDadImagePixels(src, img.naturalWidth, img.naturalHeight);
      done();
    };
    img.onerror = () => {
      clearTimeout(timer);
      done();
    };
    img.src = src;
  });
}

/**
 * Code view, download, and send use the table layout. The absolute layout
 * remains available for a canvas-matched render.
 */
export function documentUsesEmailDad(doc: BuilderDocument): boolean {
  return doc.assetType === "email-dad";
}

/** Pixel size of the emailed table (600px wide, height is the stacked boxes). */
export function emailDadArtboardSize(
  doc: BuilderDocument,
  pageOverride?: BuilderPage
): { width: number; height: number } {
  const page =
    pageOverride ??
    doc.pages?.find((item) => item.id === doc.activePageId) ??
    doc.pages?.[0];
  const artboardWidth = Math.max(1, doc.theme?.contentWidth || MAIL_WIDTH);
  const scale = MAIL_WIDTH / artboardWidth;
  const boxes = syncDadBoxes(ensureDadBoxes(page ?? {}), artboardWidth);
  return {
    width: MAIL_WIDTH,
    height: Math.max(
      1,
      Math.round(boxes.reduce((sum, box) => sum + box.height, 0) * scale)
    ),
  };
}

export function emailDadToHtml(
  doc: BuilderDocument,
  pageOverride?: BuilderPage,
  options?: { layout?: "preview" | "email" }
): string {
  const page =
    pageOverride ??
    doc.pages?.find((item) => item.id === doc.activePageId) ??
    doc.pages?.[0];
  const components = page?.components?.length
    ? page.components
    : doc.components;
  const artboardWidth = Math.max(1, doc.theme.contentWidth || MAIL_WIDTH);
  const scale = MAIL_WIDTH / artboardWidth;
  const background = safeColor(doc.theme.backgroundColor, "#ffffff");
  const boxes = syncDadBoxes(ensureDadBoxes(page ?? {}), artboardWidth);
  const cards = [...flattenDadCards(boxes), ...loosePiecesAsCards(boxes, background)];
  const artboardHeight = emailDadArtboardSize(doc, page).height;
  const title = escapeHtml(doc.name || "Email");
  const forEmail = options?.layout === "email";
  const body = cards
    ? forEmail
      ? cardsToEmailTable(cards, scale, artboardHeight, background)
      : cardsToStage(cards, scale, artboardHeight)
    : wireframeToTable(components, scale);

  if (forEmail) {
    return formatHtmlForEditor(`<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${background};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${background};">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" width="${MAIL_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:${MAIL_WIDTH}px;background:${background};">
          <tr>
            <td style="padding:0;vertical-align:top;">${body}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`);
  }

  return formatHtmlForEditor(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${background};">
  <div style="position:relative;width:${MAIL_WIDTH}px;height:${artboardHeight}px;margin:0 auto;background:${background};overflow:hidden;">${body}</div>
</body>
</html>`);
}

type Placed = {
  component: BuilderComponent;
  top: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
};

function loosePiecesAsCards(
  boxes: ReturnType<typeof ensureDadBoxes>,
  background: string
): EmailDadCard[] {
  let top = 0;
  const cards: EmailDadCard[] = [];
  for (const box of boxes) {
    for (const piece of box.pieces ?? []) {
      cards.push({
        id: piece.id,
        x: piece.x ?? 0,
        y: top + (piece.y ?? 0),
        width: Math.max(1, piece.width ?? 48),
        height: Math.max(1, piece.height ?? 40),
        imageSrc: piece.imageSrc,
        imageAlt: piece.imageAlt,
        text: piece.text,
        href: piece.href,
        buttonColor: piece.buttonColor,
        textColor: piece.textColor,
        contentType: piece.type === "placeholder" ? undefined : piece.type,
        imageContent: piece.imageContent,
        textContent: piece.textContent,
        backgroundColor: background,
        marginTop: 0,
        marginRight: 0,
        marginBottom: 0,
        marginLeft: 0,
        paddingTop: 0,
        paddingRight: 0,
        paddingBottom: 0,
        paddingLeft: 0,
        borderRadius: 0,
      });
    }
    top += box.height;
  }
  return cards;
}

function cardsToStage(
  cards: EmailDadCard[],
  scale: number,
  artboardHeight: number
): string {
  return cards
    .map((card) => {
      const left = clamp(Math.round(card.x * scale), 0, MAIL_WIDTH - 1);
      const width = clamp(Math.round(card.width * scale), 1, MAIL_WIDTH - left);
      const top = clamp(Math.round(card.y * scale), 0, Math.max(0, artboardHeight - 1));
      const height = clamp(
        Math.round(card.height * scale),
        1,
        Math.max(1, artboardHeight - top)
      );
      return cardBoxHtml(card, left, top, width, height, scale);
    })
    .join("");
}

function cardBoxHtml(
  card: EmailDadCard,
  left: number,
  top: number,
  width: number,
  height: number,
  scale: number
): string {
  const metrics = dadCardMetrics(width, height, card, scale);
  const border = metrics.border > 0 ? `${metrics.border}px solid #c4b5fd` : "0";
  const radius = dadCardRadius(card.borderRadius);
  const mode = dadCardMode(card);
  const shell = `position:absolute;left:${metrics.marginLeft}px;top:${metrics.marginTop}px;width:${metrics.cardWidth}px;height:${metrics.cardHeight}px;box-sizing:border-box;border-radius:${radius}px;overflow:hidden;background:${metrics.background};`;
  if (card.content?.kind === "board" || card.content?.kind === "split") {
    const body =
      card.content.kind === "board"
        ? previewContentBoard(
            card.content,
            metrics.contentWidth,
            metrics.contentHeight,
            scale,
            metrics.background,
            card
          )
        : previewContentTree(
      card.content,
      metrics.contentWidth,
      metrics.contentHeight,
      scale,
      metrics.background,
      card
    );
    return `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;">
<div style="${shell}border:${border};">
<div style="position:absolute;left:${metrics.paddingLeft}px;top:${metrics.paddingTop}px;width:${metrics.contentWidth}px;height:${metrics.contentHeight}px;overflow:hidden;">${body}</div>
</div>
</div>`;
  }
  if (mode === "placeholder") {
    return `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;">
<div style="${shell}border:1px dashed #d4d4d8;">${placeholderHtml(metrics.cardWidth, metrics.cardHeight)}</div>
</div>`;
  }
  const body =
    mode === "split"
      ? `${previewContentSlot(card, metrics.contentWidth, metrics.imageHeight, scale, metrics.background, "image")}${previewContentSlot(card, metrics.contentWidth, metrics.textHeight, scale, metrics.background, "text")}`
      : previewContentSlot(
          card,
          metrics.contentWidth,
          metrics.contentHeight,
          scale,
          metrics.background,
          mode
        );

  return `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;">
<div style="${shell}border:${border};">
<div style="position:absolute;left:${metrics.paddingLeft}px;top:${metrics.paddingTop}px;width:${metrics.contentWidth}px;height:${metrics.contentHeight}px;overflow:hidden;">${body}</div>
</div>
</div>`;
}

function placeholderHtml(width: number, height: number): string {
  return `<table role="presentation" width="${width}" height="${height}" cellpadding="0" cellspacing="0" border="0" style="width:${width}px;height:${height}px;"><tr><td style="font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

function dadButtonParts(card: EmailDadCard) {
  return {
    label: escapeHtml(card.text.trim() || DAD_BUTTON_LABEL),
    href: escapeHtml(card.href?.trim() || "#"),
    background: escapeHtml(card.buttonColor?.trim() || DAD_BUTTON_BACKGROUND),
    color: escapeHtml(card.textColor?.trim() || DAD_BUTTON_TEXT),
  };
}

function previewButtonSlot(card: EmailDadCard, width: number, height: number): string {
  const button = dadButtonParts(card);
  return `<div style="box-sizing:border-box;width:${width}px;height:${height}px;border-radius:${DAD_BUTTON_RADIUS}px;background:${button.background};color:${button.color};font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;line-height:${height}px;text-align:center;overflow:hidden;">${button.label}</div>`;
}

function emailButtonSlot(card: EmailDadCard, width: number, height: number): string {
  const button = dadButtonParts(card);
  return `<table role="presentation" width="${width}" height="${height}" cellpadding="0" cellspacing="0" border="0" style="width:${width}px;height:${height}px;"><tr><td align="center" valign="middle" height="${height}" bgcolor="${button.background}" style="height:${height}px;background:${button.background};border-radius:${DAD_BUTTON_RADIUS}px;text-align:center;vertical-align:middle;"><a href="${button.href}" style="display:block;color:${button.color};font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;line-height:${height}px;text-align:center;text-decoration:none;border-radius:${DAD_BUTTON_RADIUS}px;">${button.label}</a></td></tr></table>`;
}

function previewContentSlot(
  card: EmailDadCard,
  slotWidth: number,
  slotHeight: number,
  scale: number,
  cardBackground: string,
  kind: "image" | "text" | "button"
): string {
  if (kind === "button") return previewButtonSlot(card, slotWidth, slotHeight);
  const style = kind === "image" ? resolvedImageContent(card) : resolvedTextContent(card);
  const fill = contentFill(style.backgroundColor, kind === "image" ? "#f4f4f5" : cardBackground);
  const metrics = dadContentMetrics(slotWidth, slotHeight, style, scale, fill);
  const inner =
    kind === "image"
      ? previewImageInner(card, metrics.innerWidth, metrics.innerHeight)
      : previewTextInner(card, style);
  return `<div style="position:relative;width:${slotWidth}px;height:${slotHeight}px;overflow:hidden;background:${cardBackground};">
<div style="position:absolute;left:${metrics.marginLeft}px;top:${metrics.marginTop}px;width:${metrics.boxWidth}px;height:${metrics.boxHeight}px;background:${metrics.background};overflow:hidden;">
<div style="position:absolute;left:${metrics.paddingLeft}px;top:${metrics.paddingTop}px;width:${metrics.innerWidth}px;height:${metrics.innerHeight}px;overflow:hidden;">${inner}</div>
</div>
</div>`;
}

function previewTextInner(card: EmailDadCard, style: ReturnType<typeof resolvedTextContent>): string {
  const align = dadTextAlign(style.textAlign);
  const vertical = dadTextVAlign(style.verticalAlign);
  const justify = vertical === "middle" ? "center" : vertical === "bottom" ? "flex-end" : "flex-start";
  const copy = escapeHtml(card.text || "").replace(/\r\n|\n|\r/g, "<br/>");
  return `<div style="display:flex;flex-direction:column;justify-content:${justify};height:100%;overflow:hidden;text-align:${align};font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.375;color:#18181b;"><div>${copy}</div></div>`;
}

function previewContentBoard(
  node: DadContentNode,
  width: number,
  height: number,
  scale: number,
  cardBackground: string,
  card: EmailDadCard
): string {
  const placed = layoutDadContent(node, width, height);
  const pieces = placed
    .map(({ leaf, rect }) => {
      const body =
        leaf.type === "placeholder"
          ? `<div style="box-sizing:border-box;width:${rect.width}px;height:${rect.height}px;border:1px dashed #d4d4d8;overflow:hidden;">${placeholderHtml(rect.width, rect.height)}</div>`
          : previewContentSlot(
              leafAsCard(card, leaf),
              rect.width,
              rect.height,
              scale,
              cardBackground,
              leaf.type
            );
      return `<div style="position:absolute;left:${rect.x}px;top:${rect.y}px;width:${rect.width}px;height:${rect.height}px;overflow:hidden;">${body}</div>`;
    })
    .join("");
  return `<div style="position:relative;width:${width}px;height:${height}px;overflow:hidden;">${pieces}</div>`;
}

type BandItem = {
  left: number;
  top: number;
  width: number;
  height: number;
  html: string;
};

/** Push a piece down when it would cover another. Touching edges stay put. */
function unstackBands(items: BandItem[]): BandItem[] {
  const ordered = [...items].sort((a, b) => a.top - b.top || a.left - b.left);
  const placed: BandItem[] = [];
  for (const item of ordered) {
    let top = item.top;
    let guard = 0;
    while (guard < ordered.length) {
      guard += 1;
      const hit = placed.find(
        (other) =>
          item.left < other.left + other.width &&
          item.left + item.width > other.left &&
          top < other.top + other.height &&
          top + item.height > other.top
      );
      if (!hit) break;
      top = other.top + other.height;
    }
    placed.push({ ...item, top });
  }
  return placed;
}

/**
 * Each horizontal band is its own fixed table. A shared column grid lets a
 * wide image stretch the row and slide the text out from under it.
 */
function stackToTables(
  items: BandItem[],
  totalWidth: number,
  totalHeight: number,
  background: string
): string {
  const bands: { top: number; bottom: number; items: BandItem[] }[] = [];
  for (const item of unstackBands(items).sort((a, b) => a.top - b.top || a.left - b.left)) {
    const last = bands[bands.length - 1];
    const bottom = item.top + item.height;
    if (!last || item.top >= last.bottom) {
      bands.push({ top: item.top, bottom, items: [item] });
    } else {
      last.items.push(item);
      last.bottom = Math.max(last.bottom, bottom);
    }
  }

  const gapRow = (height: number) =>
    `<tr><td width="${totalWidth}" height="${height}" bgcolor="${background}" style="width:${totalWidth}px;height:${height}px;padding:0;font-size:0;line-height:0;background:${background};">&nbsp;</td></tr>`;
  const rows: string[] = [];
  let cursor = 0;
  for (const band of bands) {
    const lead = band.top - cursor;
    if (lead > 0) rows.push(gapRow(lead));
    const rowHeight = Math.max(1, band.bottom - band.top);
    const cells: string[] = [];
    let x = 0;
    for (const item of [...band.items].sort((a, b) => a.left - b.left)) {
      const left = Math.max(item.left, x);
      if (left >= totalWidth) break;
      const width = Math.max(1, Math.min(item.width, totalWidth - left));
      const gap = left - x;
      if (gap > 0) {
        cells.push(
          `<td data-ab-cell="gap" width="${gap}" height="${rowHeight}" bgcolor="${background}" style="width:${gap}px;height:${rowHeight}px;padding:0;font-size:0;line-height:0;background:${background};">&nbsp;</td>`
        );
      }
      cells.push(
        `<td data-ab-cell="card" width="${width}" height="${rowHeight}" valign="top" bgcolor="${background}" style="width:${width}px;height:${rowHeight}px;padding:0;vertical-align:top;background:${background};">${item.html}</td>`
      );
      x = left + width;
    }
    const tail = totalWidth - x;
    if (tail > 0) {
      cells.push(
        `<td data-ab-cell="gap" width="${tail}" height="${rowHeight}" bgcolor="${background}" style="width:${tail}px;height:${rowHeight}px;padding:0;font-size:0;line-height:0;background:${background};">&nbsp;</td>`
      );
    }
    rows.push(
      `<tr><td width="${totalWidth}" style="width:${totalWidth}px;padding:0;"><table role="presentation" width="${totalWidth}" cellpadding="0" cellspacing="0" border="0" style="width:${totalWidth}px;border-collapse:collapse;border-spacing:0;"><tr>${cells.join("")}</tr></table></td></tr>`
    );
    cursor = band.bottom;
  }
  const rest = totalHeight - cursor;
  if (rest > 0) rows.push(gapRow(rest));
  return `<table role="presentation" data-ab-dad="1" width="${totalWidth}" cellpadding="0" cellspacing="0" border="0" style="width:${totalWidth}px;border-collapse:collapse;border-spacing:0;background:${background};"><tbody>${rows.join("")}</tbody></table>`;
}

function emailContentBoard(
  node: DadContentNode,
  width: number,
  height: number,
  scale: number,
  cardBackground: string,
  card: EmailDadCard
): string {
  if (node.kind === "board" && node.children.length === 0) return placeholderHtml(width, height);
  return previewContentBoard(node, width, height, scale, cardBackground, card);
}

function splitSizes(total: number, count: number): number[] {
  const safe = Math.max(1, count);
  const base = Math.floor(Math.max(0, total) / safe);
  let used = 0;
  return Array.from({ length: safe }, (_, index) => {
    const size = index === safe - 1 ? Math.max(0, total) - used : base;
    used += size;
    return size;
  });
}

function previewContentTree(
  node: DadContentNode,
  width: number,
  height: number,
  scale: number,
  cardBackground: string,
  card: EmailDadCard
): string {
  if (node.kind === "leaf") {
    if (node.type === "placeholder") {
      return `<div style="box-sizing:border-box;width:${width}px;height:${height}px;border:1px dashed #d4d4d8;overflow:hidden;">${placeholderHtml(width, height)}</div>`;
    }
    const view = leafAsCard(card, node);
    return previewContentSlot(view, width, height, scale, cardBackground, node.type);
  }
  if (node.kind === "board") {
    return previewContentBoard(node, width, height, scale, cardBackground, card);
  }
  const along = node.axis === "row" ? width : height;
  const sizes = splitSizes(along, node.children.length);
  const pieces = node.children.map((child, index) => {
    const childWidth = node.axis === "row" ? sizes[index] : width;
    const childHeight = node.axis === "row" ? height : sizes[index];
    const body = previewContentTree(child, childWidth, childHeight, scale, cardBackground, card);
    return `<div style="position:relative;width:${childWidth}px;height:${childHeight}px;overflow:hidden;">${body}</div>`;
  });
  const flow = node.axis === "row" ? "display:flex;flex-direction:row;" : "";
  return `<div style="width:${width}px;height:${height}px;overflow:hidden;${flow}">${pieces.join("")}</div>`;
}

function emailContentTree(
  node: DadContentNode,
  width: number,
  height: number,
  scale: number,
  cardBackground: string,
  card: EmailDadCard
): string {
  if (node.kind === "leaf") {
    if (node.type === "placeholder") {
      return `<div style="box-sizing:border-box;width:${width}px;height:${height}px;border:1px dashed #d4d4d8;overflow:hidden;">${placeholderHtml(width, height)}</div>`;
    }
    const view = leafAsCard(card, node);
    return emailContentSlot(view, width, height, scale, cardBackground, node.type);
  }
  if (node.kind === "board") {
    return emailContentBoard(node, width, height, scale, cardBackground, card);
  }
  const along = node.axis === "row" ? width : height;
  const sizes = splitSizes(along, node.children.length);
  if (node.axis === "column") {
    const rows = node.children
      .map((child, index) => {
        const childHeight = sizes[index];
        const body = emailContentTree(child, width, childHeight, scale, cardBackground, card);
        return `<tr><td width="${width}" height="${childHeight}" valign="top" style="width:${width}px;height:${childHeight}px;padding:0;vertical-align:top;">${body}</td></tr>`;
      })
      .join("");
    return `<table role="presentation" width="${width}" height="${height}" cellpadding="0" cellspacing="0" border="0" style="width:${width}px;height:${height}px;border-collapse:collapse;">${rows}</table>`;
  }
  const cells = node.children
    .map((child, index) => {
      const childWidth = sizes[index];
      const body = emailContentTree(child, childWidth, height, scale, cardBackground, card);
      return `<td width="${childWidth}" height="${height}" valign="top" style="width:${childWidth}px;height:${height}px;padding:0;vertical-align:top;">${body}</td>`;
    })
    .join("");
  return `<table role="presentation" width="${width}" height="${height}" cellpadding="0" cellspacing="0" border="0" style="width:${width}px;height:${height}px;border-collapse:collapse;"><tr>${cells}</tr></table>`;
}

function previewImageInner(card: EmailDadCard, width: number, height: number): string {
  const src = (card.imageSrc || "").trim();
  if (!src) {
    return `<div style="width:${width}px;height:${height}px;display:flex;align-items:center;justify-content:center;color:#71717a;font-family:Arial,Helvetica,sans-serif;font-size:12px;">Image</div>`;
  }
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(card.imageAlt || "")}" style="display:block;width:${width}px;height:${height}px;object-fit:${dadImageFit(card.imageContent?.objectFit)};object-position:center;border:0;" />`;
}

type EmailBox = {
  card: EmailDadCard;
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
};

function cardsToEmailTable(
  cards: EmailDadCard[],
  scale: number,
  artboardHeight: number,
  background: string
): string {
  const boxes = cards
    .map((card) => placeEmailBox(card, scale, artboardHeight))
    .filter((box) => box.width > 0 && box.height > 0)
    .sort((a, b) => a.top - b.top || a.left - b.left);

  if (boxes.length === 0) {
    return `<table role="presentation" width="${MAIL_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:${MAIL_WIDTH}px;background:${background};"><tr><td width="${MAIL_WIDTH}" height="${artboardHeight}" bgcolor="${background}" style="width:${MAIL_WIDTH}px;height:${artboardHeight}px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
  }

  const items: BandItem[] = boxes.map((box) => ({
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    html: emailCardBody(box, background, scale),
  }));
  return stackToTables(items, MAIL_WIDTH, artboardHeight, background);
}

function placeEmailBox(
  card: EmailDadCard,
  scale: number,
  artboardHeight: number
): EmailBox {
  const left = clamp(Math.round(card.x * scale), 0, MAIL_WIDTH - 1);
  const width = clamp(Math.round(card.width * scale), 1, MAIL_WIDTH - left);
  const top = clamp(Math.round(card.y * scale), 0, Math.max(0, artboardHeight - 1));
  const height = clamp(
    Math.round(card.height * scale),
    1,
    Math.max(1, artboardHeight - top)
  );
  return {
    card,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}

function emailCardBody(box: EmailBox, pageBackground: string, scale: number): string {
  const { width, height, card } = box;
  const metrics = dadCardMetrics(width, height, card, scale);
  const frame = emailCardFrame(metrics, card, scale);
  if (metrics.marginTop + metrics.marginRight + metrics.marginBottom + metrics.marginLeft === 0) {
    return frame;
  }
  return emailCardMarginWrap(frame, metrics, pageBackground, width, height);
}

function emailCardMarginWrap(
  frame: string,
  metrics: ReturnType<typeof dadCardMetrics>,
  pageBackground: string,
  width: number,
  height: number
): string {
  const columns =
    1 + (metrics.marginLeft > 0 ? 1 : 0) + (metrics.marginRight > 0 ? 1 : 0);
  const gap = (size: number, across: boolean) =>
    `<td ${across ? `colspan="${columns}" ` : ""}width="${across ? width : size}" height="${across ? size : metrics.cardHeight}" bgcolor="${pageBackground}" style="${across ? `height:${size}px` : `width:${size}px;height:${metrics.cardHeight}px`};padding:0;font-size:0;line-height:0;background:${pageBackground};">&nbsp;</td>`;
  const top =
    metrics.marginTop > 0 ? `<tr>${gap(metrics.marginTop, true)}</tr>` : "";
  const bottom =
    metrics.marginBottom > 0 ? `<tr>${gap(metrics.marginBottom, true)}</tr>` : "";
  const left = metrics.marginLeft > 0 ? gap(metrics.marginLeft, false) : "";
  const right = metrics.marginRight > 0 ? gap(metrics.marginRight, false) : "";
  return `<table role="presentation" width="${width}" height="${height}" cellpadding="0" cellspacing="0" border="0" bgcolor="${pageBackground}" style="width:${width}px;height:${height}px;background:${pageBackground};">${top}<tr>${left}<td width="${metrics.cardWidth}" height="${metrics.cardHeight}" valign="top" bgcolor="${pageBackground}" style="width:${metrics.cardWidth}px;height:${metrics.cardHeight}px;padding:0;vertical-align:top;">${frame}</td>${right}</tr>${bottom}</table>`;
}

function emailContentSlot(
  card: EmailDadCard,
  slotWidth: number,
  slotHeight: number,
  scale: number,
  cardBackground: string,
  kind: "image" | "text" | "button"
): string {
  if (kind === "button") return emailButtonSlot(card, slotWidth, slotHeight);
  const style = kind === "image" ? resolvedImageContent(card) : resolvedTextContent(card);
  const fill = contentFill(style.backgroundColor, kind === "image" ? "#f4f4f5" : cardBackground);
  const box = dadContentMetrics(slotWidth, slotHeight, style, scale, fill);
  const textAlign = dadTextAlign(style.textAlign);
  const textVAlign = dadTextVAlign(style.verticalAlign);
  const inner =
    kind === "image"
      ? emailImageInner(card, box.innerWidth, box.innerHeight)
      : `<div style="max-height:${box.innerHeight}px;overflow:hidden;text-align:${textAlign};font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#18181b;">${escapeHtml(card.text || "").replace(/\r\n|\n|\r/g, "<br/>")}</div>`;
  const columns = 1 + (box.marginLeft > 0 ? 1 : 0) + (box.marginRight > 0 ? 1 : 0);
  const gap = (size: number, across: boolean) =>
    `<td ${across ? `colspan="${columns}" ` : ""}width="${across ? slotWidth : size}" height="${across ? size : box.boxHeight}" bgcolor="${cardBackground}" style="${across ? `height:${size}px` : `width:${size}px;height:${box.boxHeight}px`};padding:0;font-size:0;line-height:0;background:${cardBackground};">&nbsp;</td>`;
  const padCols = 1 + (box.paddingLeft > 0 ? 1 : 0) + (box.paddingRight > 0 ? 1 : 0);
  const padRow = (size: number) =>
    `<tr><td colspan="${padCols}" height="${size}" bgcolor="${fill}" style="height:${size}px;font-size:0;line-height:0;background:${fill};">&nbsp;</td></tr>`;
  const padSide = (size: number) =>
    `<td width="${size}" height="${box.innerHeight}" bgcolor="${fill}" style="width:${size}px;height:${box.innerHeight}px;font-size:0;line-height:0;background:${fill};">&nbsp;</td>`;
  const padded = `<table role="presentation" width="${box.boxWidth}" height="${box.boxHeight}" cellpadding="0" cellspacing="0" border="0" bgcolor="${fill}" style="width:${box.boxWidth}px;height:${box.boxHeight}px;background:${fill};">${
    box.paddingTop > 0 ? padRow(box.paddingTop) : ""
  }<tr>${box.paddingLeft > 0 ? padSide(box.paddingLeft) : ""}<td width="${box.innerWidth}" height="${box.innerHeight}" valign="${kind === "image" ? "middle" : textVAlign}" align="${kind === "image" ? "center" : textAlign}" bgcolor="${fill}" style="width:${box.innerWidth}px;height:${box.innerHeight}px;padding:0;vertical-align:${kind === "image" ? "middle" : textVAlign};text-align:${kind === "image" ? "center" : textAlign};background:${fill};${kind === "image" ? "font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;color:#71717a;" : ""}">${inner}</td>${
    box.paddingRight > 0 ? padSide(box.paddingRight) : ""
  }</tr>${box.paddingBottom > 0 ? padRow(box.paddingBottom) : ""}</table>`;
  const top = box.marginTop > 0 ? `<tr>${gap(box.marginTop, true)}</tr>` : "";
  const bottom = box.marginBottom > 0 ? `<tr>${gap(box.marginBottom, true)}</tr>` : "";
  const left = box.marginLeft > 0 ? gap(box.marginLeft, false) : "";
  const right = box.marginRight > 0 ? gap(box.marginRight, false) : "";
  if (box.marginTop + box.marginRight + box.marginBottom + box.marginLeft === 0) return padded;
  return `<table role="presentation" width="${slotWidth}" height="${slotHeight}" cellpadding="0" cellspacing="0" border="0" bgcolor="${cardBackground}" style="width:${slotWidth}px;height:${slotHeight}px;background:${cardBackground};">${top}<tr>${left}<td width="${box.boxWidth}" height="${box.boxHeight}" valign="top" style="width:${box.boxWidth}px;height:${box.boxHeight}px;padding:0;vertical-align:top;">${padded}</td>${right}</tr>${bottom}</table>`;
}

function emailImageInner(card: EmailDadCard, width: number, height: number): string {
  const src = (card.imageSrc || "").trim();
  if (!src || width <= 0 || height <= 0) {
    return `<table role="presentation" width="${Math.max(width, 1)}" height="${Math.max(height, 1)}" cellpadding="0" cellspacing="0" border="0" style="width:${Math.max(width, 1)}px;height:${Math.max(height, 1)}px;"><tr><td height="${Math.max(height, 1)}" align="center" valign="middle" style="height:${Math.max(height, 1)}px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;color:#71717a;">Image</td></tr></table>`;
  }
  const fit = dadImageFit(card.imageContent?.objectFit);
  const alt = escapeHtml(card.imageAlt || "");
  const safeSrc = escapeHtml(src);
  const bg = contentFill(resolvedImageContent(card).backgroundColor, "#f4f4f5");
  const pixels = dadImagePixels.get(src);
  if (pixels && fit !== "fill") {
    const fitted = fitDadImage(fit, width, height, pixels.width, pixels.height);
    if (!fitted.clip) return emailLetterboxedImage(safeSrc, alt, width, height, bg, fitted);
  }
  return emailStretchImage(safeSrc, alt, width, height, fit);
}

function emailStretchImage(
  src: string,
  alt: string,
  width: number,
  height: number,
  fit: ReturnType<typeof dadImageFit> = "fill"
): string {
  return `<img src="${src}" alt="${alt}" width="${width}" height="${height}" style="display:block;width:${width}px;height:${height}px;max-width:${width}px;max-height:${height}px;object-fit:${fit};object-position:center;border:0;outline:none;text-decoration:none;" />`;
}

function emailLetterboxedImage(
  src: string,
  alt: string,
  boxWidth: number,
  boxHeight: number,
  background: string,
  fitted: FittedImage
): string {
  const columns = 1 + (fitted.left > 0 ? 1 : 0) + (fitted.right > 0 ? 1 : 0);
  const bar = (size: number) =>
    `<tr><td colspan="${columns}" height="${size}" bgcolor="${background}" style="height:${size}px;padding:0;font-size:0;line-height:0;background:${background};">&nbsp;</td></tr>`;
  const side = (size: number) =>
    `<td width="${size}" height="${fitted.height}" bgcolor="${background}" style="width:${size}px;height:${fitted.height}px;padding:0;font-size:0;line-height:0;background:${background};">&nbsp;</td>`;
  return `<table role="presentation" width="${boxWidth}" height="${boxHeight}" cellpadding="0" cellspacing="0" border="0" bgcolor="${background}" style="width:${boxWidth}px;height:${boxHeight}px;background:${background};">${
    fitted.top > 0 ? bar(fitted.top) : ""
  }<tr>${fitted.left > 0 ? side(fitted.left) : ""}<td width="${fitted.width}" height="${fitted.height}" bgcolor="${background}" style="width:${fitted.width}px;height:${fitted.height}px;padding:0;font-size:0;line-height:0;background:${background};">${emailStretchImage(src, alt, fitted.width, fitted.height)}</td>${
    fitted.right > 0 ? side(fitted.right) : ""
  }</tr>${fitted.bottom > 0 ? bar(fitted.bottom) : ""}</table>`;
}

type FittedImage = {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  clip: boolean;
  sourceWidth: number;
  sourceHeight: number;
};

function fitDadImage(
  fit: ReturnType<typeof dadImageFit>,
  boxWidth: number,
  boxHeight: number,
  sourceWidth: number,
  sourceHeight: number
): FittedImage {
  const natural =
    fit === "none" ||
    (fit === "scale-down" && sourceWidth <= boxWidth && sourceHeight <= boxHeight);
  const scale = natural
    ? 1
    : fit === "cover"
      ? Math.max(boxWidth / sourceWidth, boxHeight / sourceHeight)
      : Math.min(boxWidth / sourceWidth, boxHeight / sourceHeight);
  let width = natural ? sourceWidth : Math.round(sourceWidth * scale);
  let height = natural ? sourceHeight : Math.round(sourceHeight * scale);
  if (fit === "cover") {
    width = Math.max(boxWidth, width);
    height = Math.max(boxHeight, height);
  } else if (fit !== "none") {
    width = Math.max(1, Math.min(boxWidth, width));
    height = Math.max(1, Math.min(boxHeight, height));
  }
  const offsetX = Math.round((boxWidth - width) / 2);
  const offsetY = Math.round((boxHeight - height) / 2);
  const clip = width > boxWidth || height > boxHeight;
  return {
    width,
    height,
    offsetX,
    offsetY,
    left: Math.max(0, offsetX),
    top: Math.max(0, offsetY),
    right: Math.max(0, boxWidth - width - Math.max(0, offsetX)),
    bottom: Math.max(0, boxHeight - height - Math.max(0, offsetY)),
    clip,
    sourceWidth,
    sourceHeight,
  };
}

function emailCardFrame(
  metrics: ReturnType<typeof dadCardMetrics>,
  card: EmailDadCard,
  scale: number
): string {
  const bg = metrics.background;
  const innerW = metrics.cardWidth - metrics.border * 2;
  const innerH = metrics.cardHeight - metrics.border * 2;
  const mode = dadCardMode(card);
  const radius = dadCardRadius(card.borderRadius);
  if (
    mode === "placeholder" &&
    card.content?.kind !== "split" &&
    card.content?.kind !== "board"
  ) {
    return `<div style="width:${innerW}px;height:${innerH}px;border:1px dashed #d4d4d8;border-radius:${radius}px;overflow:hidden;background:${bg};">${placeholderHtml(innerW, innerH)}</div>`;
  }
  const stack =
    card.content?.kind === "board"
      ? emailContentBoard(
          card.content,
          metrics.contentWidth,
          metrics.contentHeight,
          scale,
          bg,
          card
        )
      : card.content?.kind === "split"
      ? emailContentTree(
          card.content,
          metrics.contentWidth,
          metrics.contentHeight,
          scale,
          bg,
          card
        )
      : mode === "split"
      ? `<table role="presentation" width="${metrics.contentWidth}" cellpadding="0" cellspacing="0" border="0" style="width:${metrics.contentWidth}px;"><tr><td height="${metrics.imageHeight}" style="height:${metrics.imageHeight}px;padding:0;">${emailContentSlot(card, metrics.contentWidth, metrics.imageHeight, scale, bg, "image")}</td></tr><tr><td height="${metrics.textHeight}" bgcolor="${bg}" style="height:${metrics.textHeight}px;padding:0;background:${bg};">${emailContentSlot(card, metrics.contentWidth, metrics.textHeight, scale, bg, "text")}</td></tr></table>`
      : mode === "image" || mode === "text" || mode === "button"
      ? emailContentSlot(card, metrics.contentWidth, metrics.contentHeight, scale, bg, mode)
      : "";
  const padCols =
    1 + (metrics.paddingLeft > 0 ? 1 : 0) + (metrics.paddingRight > 0 ? 1 : 0);
  const padRow = (size: number) =>
    `<tr><td colspan="${padCols}" height="${size}" bgcolor="${bg}" style="height:${size}px;font-size:0;line-height:0;background:${bg};">&nbsp;</td></tr>`;
  const padSide = (size: number) =>
    `<td width="${size}" height="${metrics.contentHeight}" bgcolor="${bg}" style="width:${size}px;height:${metrics.contentHeight}px;font-size:0;line-height:0;background:${bg};">&nbsp;</td>`;
  const padded = `<table role="presentation" width="${innerW}" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="width:${innerW}px;background:${bg};border-radius:${radius}px;overflow:hidden;">${
    metrics.paddingTop > 0 ? padRow(metrics.paddingTop) : ""
  }<tr>${metrics.paddingLeft > 0 ? padSide(metrics.paddingLeft) : ""}<td width="${metrics.contentWidth}" height="${metrics.contentHeight}" valign="top" bgcolor="${bg}" style="width:${metrics.contentWidth}px;height:${metrics.contentHeight}px;padding:0;vertical-align:top;background:${bg};">${stack}</td>${
    metrics.paddingRight > 0 ? padSide(metrics.paddingRight) : ""
  }</tr>${metrics.paddingBottom > 0 ? padRow(metrics.paddingBottom) : ""}</table>`;
  if (metrics.border === 0) return padded;
  return `<table role="presentation" width="${metrics.cardWidth}" cellpadding="0" cellspacing="0" border="0" bgcolor="#c4b5fd" style="width:${metrics.cardWidth}px;background:#c4b5fd;"><tr><td colspan="3" height="1" bgcolor="#c4b5fd" style="height:1px;font-size:0;line-height:0;background:#c4b5fd;">&nbsp;</td></tr><tr><td width="1" height="${innerH}" bgcolor="#c4b5fd" style="width:1px;height:${innerH}px;font-size:0;line-height:0;background:#c4b5fd;">&nbsp;</td><td width="${innerW}" height="${innerH}" valign="top" bgcolor="${bg}" style="width:${innerW}px;height:${innerH}px;padding:0;vertical-align:top;background:${bg};">${padded}</td><td width="1" height="${innerH}" bgcolor="#c4b5fd" style="width:1px;height:${innerH}px;font-size:0;line-height:0;background:#c4b5fd;">&nbsp;</td></tr><tr><td colspan="3" height="1" bgcolor="#c4b5fd" style="height:1px;font-size:0;line-height:0;background:#c4b5fd;">&nbsp;</td></tr></table>`;
}

function wireframeToTable(components: BuilderComponent[], scale: number): string {
  const boxes = components
    .filter(isExportable)
    .map((component) => place(component, scale))
    .sort((a, b) => a.top - b.top || a.left - b.left);

  if (boxes.length === 0) {
    return textRow("Add content on the canvas, then export again.");
  }

  const rows: { top: number; bottom: number; boxes: Placed[] }[] = [];
  for (const box of boxes) {
    const last = rows[rows.length - 1];
    if (!last || box.top >= last.bottom - 4) {
      rows.push({ top: box.top, bottom: box.bottom, boxes: [box] });
    } else {
      last.boxes.push(box);
      last.bottom = Math.max(last.bottom, box.bottom);
    }
  }

  const parts: string[] = [];
  let cursor = 0;
  rows.forEach((row) => {
    const gap = Math.round(row.top) - cursor;
    if (gap > 2) parts.push(spacerRow(gap));
    parts.push(layoutRow(row, scale));
    cursor = Math.round(row.bottom);
  });
  return parts.join("");
}

function place(component: BuilderComponent, scale: number): Placed {
  const left = clamp(Math.round(component.layout.x * scale), 0, MAIL_WIDTH - 1);
  const width = clamp(
    Math.round(component.layout.width * scale),
    1,
    MAIL_WIDTH - left
  );
  const top = Math.max(0, Math.round(component.layout.y * scale));
  const height = Math.max(1, Math.round(component.layout.height * scale));
  return {
    component,
    top,
    bottom: top + height,
    left,
    width,
    height,
  };
}

function layoutRow(
  row: { top: number; bottom: number; boxes: Placed[] },
  scale: number
): string {
  const ordered = [...row.boxes].sort((a, b) => a.left - b.left);
  const cells: string[] = [];
  let cursor = 0;
  for (const box of ordered) {
    const left = Math.max(box.left, cursor);
    const width = Math.max(1, Math.min(box.width, MAIL_WIDTH - left));
    const fitted = { ...box, left, width };
    const gap = left - cursor;
    if (gap > 0) cells.push(gapCell(gap));
    const offset = Math.max(0, fitted.top - Math.round(row.top));
    cells.push(contentCell(fitted, offset, scale));
    cursor = left + width;
  }
  const tail = MAIL_WIDTH - cursor;
  if (tail > 0) cells.push(gapCell(tail));

  return `<table role="presentation" width="${MAIL_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:${MAIL_WIDTH}px;border-collapse:collapse;border-spacing:0;"><tr>${cells.join("")}</tr></table>`;
}

function contentCell(box: Placed, offsetTop: number, scale: number): string {
  const { component, width, height } = box;
  const pad = offsetTop > 0 ? `padding-top:${offsetTop}px;` : "padding:0;";

  if (component.type === "image") {
    const src = escapeHtml(component.props.src || "");
    const alt = escapeHtml(component.props.alt || "");
    const radius = Math.max(
      0,
      Math.round((component.props.borderRadius || 0) * scale)
    );
    return `<td width="${width}" valign="top" style="width:${width}px;${pad}font-size:0;line-height:0;vertical-align:top;"><img src="${src}" alt="${alt}" width="${width}" height="${height}" style="display:block;width:${width}px;height:${height}px;border:0;outline:none;text-decoration:none;border-radius:${radius}px;" /></td>`;
  }

  if (component.type === "button") {
    return buttonCell(component, width, height, pad, scale);
  }

  if (component.type === "shape") {
    const fill = safeColor(component.props.fill, "#e4e4e7");
    const radius = Math.max(
      0,
      Math.round((component.props.cornerRadius || 0) * scale)
    );
    return `<td width="${width}" height="${height + offsetTop}" valign="top" style="width:${width}px;height:${height}px;${pad}background:${fill};border-radius:${radius}px;font-size:0;line-height:0;">&nbsp;</td>`;
  }

  const props = component.props;
  const family = escapeHtml(props.fontFamily || "Arial");
  const size = Math.max(10, Math.round(props.fontSize * scale));
  const lineHeight =
    typeof props.lineHeight === "number" && props.lineHeight > 0
      ? props.lineHeight
      : 1.3;
  const weight =
    props.fontWeight === "bold" || props.fontWeight === "semibold" ? "700" : "400";
  const color = safeColor(props.color, "#18181b");
  const align = props.textAlign || "left";
  const decoration =
    props.textDecoration === "underline"
      ? "underline"
      : props.textDecoration === "line-through"
        ? "line-through"
        : "none";
  const italic = props.fontStyle === "italic" ? "font-style:italic;" : "";
  const body = escapeHtml(props.text || "").replace(/\r\n|\n|\r/g, "<br/>");

  return `<td width="${width}" valign="top" style="width:${width}px;${pad}vertical-align:top;text-align:${align};font-family:${family},Helvetica,sans-serif;font-size:${size}px;line-height:${lineHeight};color:${color};font-weight:${weight};${italic}text-decoration:${decoration};">${body}</td>`;
}

function buttonCell(
  component: Extract<BuilderComponent, { type: "button" }>,
  width: number,
  height: number,
  pad: string,
  scale: number
): string {
  const props = component.props;
  const label = escapeHtml(props.text || "Button");
  const href = escapeHtml(normalizeHref(props.href));
  const bg = safeColor(props.backgroundColor, "#111827");
  const fg = safeColor(props.color, "#ffffff");
  const size = Math.max(10, Math.round((props.fontSize || 14) * scale));
  const radius = Math.max(0, Math.round((props.borderRadius || 0) * scale));
  const arc = Math.min(
    100,
    Math.round((radius / Math.max(1, Math.min(width, height) / 2)) * 100)
  );
  const decoration = props.textDecoration === "underline" ? "underline" : "none";

  return `<td width="${width}" valign="top" align="center" style="width:${width}px;${pad}vertical-align:top;text-align:center;">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:${height}px;v-text-anchor:middle;width:${width}px;" arcsize="${arc}%" stroke="f" fillcolor="${bg}">
<w:anchorlock/>
<center style="color:${fg};font-family:Arial,sans-serif;font-size:${size}px;font-weight:bold;text-decoration:${decoration};">${label}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-- -->
<a href="${href}" style="background:${bg};border-radius:${radius}px;color:${fg};display:inline-block;font-family:Arial,Helvetica,sans-serif;font-size:${size}px;font-weight:700;line-height:${height}px;text-align:center;text-decoration:${decoration};width:${width}px;height:${height}px;-webkit-text-size-adjust:none;">${label}</a>
<!--<![endif]-->
</td>`;
}

function gapCell(width: number): string {
  return `<td width="${width}" style="width:${width}px;font-size:0;line-height:0;padding:0;">&nbsp;</td>`;
}

function spacerRow(height: number): string {
  return `<table role="presentation" width="${MAIL_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:${MAIL_WIDTH}px;border-collapse:collapse;"><tr><td height="${height}" style="height:${height}px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

function textRow(text: string): string {
  return `<table role="presentation" width="${MAIL_WIDTH}" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;color:#18181b;">${escapeHtml(text)}</td></tr></table>`;
}

function isExportable(component: BuilderComponent): boolean {
  if (component.layout.rotation) return false;
  if (component.type !== "shape") return true;
  return (
    component.props.shape === "rectangle" ||
    component.props.shape === "rounded-rectangle"
  );
}

function normalizeHref(raw: string | undefined): string {
  const trimmed = (raw || "").trim();
  if (!trimmed || trimmed === "https://") return "#";
  if (/^(https?:|mailto:|#)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function safeColor(value: string | undefined, fallback: string): string {
  const color = (value || "").trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return color;
  if (/^(rgb|rgba|hsl)\([0-9.,%\s]+\)$/i.test(color)) return color;
  return fallback;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
