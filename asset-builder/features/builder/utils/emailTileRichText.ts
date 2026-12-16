/**
 * Lightweight rich-text helpers for email text tiles.
 * Allows inline bold / italic / underline / font-size / links / lists within one tile.
 */

const ALLOWED_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "BR",
  "SPAN",
  "DIV",
  "P",
  "A",
  "UL",
  "OL",
  "LI",
]);

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Normalize + allow only email-safe link schemes. */
export function normalizeEmailHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let href = trimmed;
  if (!/^(https?:|mailto:|#)/i.test(href)) {
    href = `https://${href}`;
  }
  if (!/^(https?:\/\/|mailto:|#)/i.test(href)) return null;
  if (/[\s<>"']/.test(href)) return null;
  if (/^(javascript|data|vbscript):/i.test(href)) return null;
  return href;
}

/** Plain text → minimal HTML for the editor. */
export function plainTextToRichHtml(text: string): string {
  if (!text) return "";
  return escapeHtml(text).replace(/\r\n|\n|\r/g, "<br>");
}

/** Strip tags for layers / fallback `text` field. */
export function richHtmlToPlainText(html: string): string {
  if (typeof document === "undefined") {
    return html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li)>/gi, "\n")
      .replace(/<\/?(ul|ol)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .trim();
  }
  const el = document.createElement("div");
  el.innerHTML = html;
  return (el.innerText || el.textContent || "").replace(/\u00a0/g, " ");
}

function sanitizeStyle(style: string): string {
  const kept: string[] = [];
  for (const part of style.split(";")) {
    const [rawProp, ...rest] = part.split(":");
    if (!rawProp || rest.length === 0) continue;
    const prop = rawProp.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (!value || /expression|url\s*\(/i.test(value)) continue;
    if (prop === "font-weight") {
      const w = value.toLowerCase();
      if (w === "bold" || w === "700" || w === "600" || w === "800" || w === "900") {
        kept.push("font-weight:700");
      } else if (w === "normal" || w === "400" || w === "500") {
        kept.push("font-weight:400");
      }
    } else if (prop === "font-style" && /^(italic|normal)$/i.test(value)) {
      kept.push(`font-style:${value.toLowerCase()}`);
    } else if (prop === "text-decoration" && /underline/i.test(value)) {
      kept.push("text-decoration:underline");
    } else if (prop === "font-size") {
      const px = parseFloat(value);
      if (Number.isFinite(px) && px >= 8 && px <= 96) {
        kept.push(`font-size:${Math.round(px)}px`);
      }
    } else if (prop === "color" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
      kept.push(`color:${value}`);
    } else if (prop === "font-family") {
      // Allow common email-safe font stacks (no url() / expression).
      const cleaned = value.replace(/["']/g, "").trim();
      if (
        cleaned &&
        cleaned.length < 120 &&
        !/expression|url\s*\(/i.test(cleaned)
      ) {
        kept.push(`font-family:${cleaned}`);
      }
    }
  }
  return kept.join(";");
}

/** Sanitize editor HTML for preview + email export. */
export function sanitizeEmailTileHtml(html: string): string {
  if (!html) return "";

  if (typeof document === "undefined") {
    // Node / SSR: allow a tight tag subset via regex pass
    let out = html
      .replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, "")
      .replace(/\son\w+="[^"]*"/gi, "")
      .replace(/\son\w+='[^']*'/gi, "")
      .replace(
        /<a\b[^>]*href\s*=\s*["']\s*(?:javascript|data|vbscript):[^"']*["'][^>]*>/gi,
        ""
      )
      .replace(/<\/?a\b[^>]*>/gi, (tag) => {
        if (/^<\/a/i.test(tag)) return "</a>";
        const m = tag.match(/href\s*=\s*["']([^"']*)["']/i);
        const href = m ? normalizeEmailHref(m[1]) : null;
        return href ? `<a href="${escapeHtml(href)}">` : "";
      });
    out = out.replace(
      /<(?!\/?(?:strong|b|em|i|u|br|span|a|p|div|ul|ol|li)\b)[^>]+>/gi,
      ""
    );
    return out;
  }

  const template = document.createElement("template");
  template.innerHTML = html;

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === "BR") return "<br/>";

    if (!ALLOWED_TAGS.has(tag)) {
      return Array.from(el.childNodes).map(walk).join("");
    }

    const inner = Array.from(el.childNodes).map(walk).join("");

    if (tag === "DIV" || tag === "P") {
      return inner ? `${inner}<br/>` : "<br/>";
    }
    if (tag === "B" || tag === "STRONG") {
      return `<strong>${inner}</strong>`;
    }
    if (tag === "I" || tag === "EM") {
      return `<em>${inner}</em>`;
    }
    if (tag === "U") {
      return `<u>${inner}</u>`;
    }
    if (tag === "A") {
      const href = normalizeEmailHref(el.getAttribute("href") || "");
      if (!href || !inner) return inner;
      return `<a href="${escapeHtml(href)}">${inner}</a>`;
    }
    if (tag === "UL") {
      return `<ul style="margin:0;padding-left:20px;list-style-type:disc;">${inner}</ul>`;
    }
    if (tag === "OL") {
      return `<ol style="margin:0;padding-left:20px;list-style-type:decimal;">${inner}</ol>`;
    }
    if (tag === "LI") {
      return `<li style="margin:0 0 4px 0;">${inner || "&nbsp;"}</li>`;
    }
    if (tag === "SPAN") {
      const style = sanitizeStyle(el.getAttribute("style") || "");
      return style ? `<span style="${style}">${inner}</span>` : inner;
    }
    return inner;
  };

  return Array.from(template.content.childNodes).map(walk).join("");
}

export function effectiveRichHtml(tile: {
  text: string;
  richHtml?: string;
}): string {
  if (tile.richHtml != null && tile.richHtml !== "") {
    return tile.richHtml;
  }
  return plainTextToRichHtml(tile.text || "");
}
