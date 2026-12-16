import type { HtmlParseIssue } from "./utils/htmlDocumentBridge";

type FlushFn = () => {
  ok: boolean;
  issues: HtmlParseIssue[];
};

let flushFn: FlushFn | null = null;

/** Code mode registers a flush so Design switch can commit HTML first. */
export function registerCodeModeFlush(fn: FlushFn | null) {
  flushFn = fn;
}

export function flushCodeModeToDocument() {
  if (!flushFn) {
    return { ok: true as const, issues: [] as HtmlParseIssue[] };
  }
  return flushFn();
}
