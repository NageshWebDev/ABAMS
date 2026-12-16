/**
 * Estimate how many characters fit in a text/CTA box (for AI prompt limits).
 * Heuristic — not a hard font metric.
 */
export function estimateBoxCapacity(options: {
  width: number;
  height: number;
  fontSize: number;
  lineHeight?: number;
}): number {
  const { width, height, fontSize } = options;
  const lineHeight = options.lineHeight ?? 1.2;
  if (width <= 8 || height <= 8 || fontSize <= 0) return 10;
  const charWidth = Math.max(4, fontSize * 0.55);
  const charsPerLine = Math.max(1, Math.floor(width / charWidth));
  const linePx = Math.max(1, fontSize * lineHeight);
  const lines = Math.max(1, Math.floor(height / linePx));
  return Math.max(10, Math.round(charsPerLine * lines * 0.85));
}

/** Suggested defaults when user turns on "Mark as prompt". */
export function defaultPromptLimits(capacity: number): {
  min: number;
  max: number;
} {
  const max = Math.max(2, capacity);
  const min = Math.max(0, Math.min(max - 1, Math.round(max * 0.6)));
  return { min, max };
}

/**
 * Clamp user min/max so: 0 ≤ min < max ≤ capacity.
 */
export function clampPromptLimits(
  min: number,
  max: number,
  capacity: number
): { min: number; max: number } {
  const cap = Math.max(2, Math.floor(capacity));
  let nextMax = Math.min(cap, Math.max(1, Math.floor(max)));
  let nextMin = Math.max(0, Math.floor(min));
  if (nextMin >= nextMax) {
    nextMin = Math.max(0, nextMax - 1);
  }
  return { min: nextMin, max: nextMax };
}
