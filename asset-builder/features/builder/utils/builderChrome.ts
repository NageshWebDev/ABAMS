export const BUILDER_CHROME_RESIZED_EVENT = "ab-builder-chrome-resized";

/** Notify the canvas that app chrome width changed (main nav collapse/expand). */
export function notifyBuilderChromeResized() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(BUILDER_CHROME_RESIZED_EVENT));
}
