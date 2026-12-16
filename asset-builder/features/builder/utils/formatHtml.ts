/**
 * Pretty-print HTML for Code mode / export readability.
 * Zero-dependency; preserves comments, <style>, and <script> blocks.
 */

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

function tagName(tag: string): string {
  const match = tag.match(/^<\/?\s*([a-zA-Z0-9:-]+)/);
  return (match?.[1] ?? "").toLowerCase();
}

function isClosingTag(tag: string): boolean {
  return /^<\//.test(tag);
}

function isDoctype(tag: string): boolean {
  return /^<!doctype/i.test(tag);
}

function isSelfClosingTag(tag: string): boolean {
  if (/\/>\s*$/.test(tag)) return true;
  return VOID_TAGS.has(tagName(tag));
}

/**
 * Indent nested tags so tabular email HTML is readable in the editor.
 */
export function formatHtmlForEditor(
  html: string,
  indentStr = "  "
): string {
  const placeholders: string[] = [];
  const protect = (source: string, pattern: RegExp) =>
    source.replace(pattern, (match) => {
      const index = placeholders.length;
      placeholders.push(match.trim());
      return `\u0000${index}\u0000`;
    });

  let work = html.replace(/^\uFEFF/, "").trim();
  // Keep comment / style / script interiors intact (MSO conditionals, media CSS).
  work = protect(work, /<!--[\s\S]*?-->/g);
  work = protect(work, /<style\b[^>]*>[\s\S]*?<\/style>/gi);
  work = protect(work, /<script\b[^>]*>[\s\S]*?<\/script>/gi);
  work = work.replace(/>\s+</g, "><");

  // Text must stop at a placeholder so two adjacent <style> blocks are
  // restored separately. [^<]+ would swallow "\0 1 \0 \n \0 2 \0" as one token.
  const tokens = work.match(/\u0000\d+\u0000|<[^>]+>|[^<\u0000]+/g) ?? [];
  const lines: string[] = [];
  let depth = 0;

  for (const raw of tokens) {
    const token = raw.trim();
    if (!token) continue;

    const placeholder = token.match(/^\u0000(\d+)\u0000$/);
    if (placeholder) {
      const block = placeholders[Number(placeholder[1])] ?? "";
      const pad = indentStr.repeat(depth);
      for (const line of block.split("\n")) {
        lines.push(pad + line);
      }
      continue;
    }

    if (token.startsWith("<")) {
      if (isClosingTag(token)) {
        depth = Math.max(0, depth - 1);
      }
      lines.push(indentStr.repeat(depth) + token);
      if (
        !isClosingTag(token) &&
        !isSelfClosingTag(token) &&
        !isDoctype(token)
      ) {
        depth += 1;
      }
      continue;
    }

    lines.push(indentStr.repeat(depth) + token);
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Collapse whitespace between tags so table email HTML does not pick up
 * phantom gaps from pretty-print newlines (Design parity in preview).
 */
export function compactHtmlForRender(html: string): string {
  const placeholders: string[] = [];
  const protect = (source: string, pattern: RegExp) =>
    source.replace(pattern, (match) => {
      const index = placeholders.length;
      placeholders.push(match);
      return `\u0000${index}\u0000`;
    });

  let work = html.replace(/^\uFEFF/, "");
  work = protect(work, /<!--[\s\S]*?-->/g);
  work = protect(work, /<style\b[^>]*>[\s\S]*?<\/style>/gi);
  work = protect(work, /<script\b[^>]*>[\s\S]*?<\/script>/gi);
  work = work.replace(/>\s+</g, "><");
  // Missing placeholder must become "" — never the string "undefined".
  work = work.replace(
    /\u0000(\d+)\u0000/g,
    (_, n) => placeholders[Number(n)] ?? ""
  );
  return work.trim();
}
