/** Canvas registers how to compute a visible-center insert point (UI-only). */

export type InsertPoint = { x: number; y: number };

let getInsertPoint: (() => InsertPoint | null) | null = null;

export function registerCanvasInsertPoint(
  fn: (() => InsertPoint | null) | null
) {
  getInsertPoint = fn;
}

export function getCanvasInsertPoint(): InsertPoint | null {
  return getInsertPoint?.() ?? null;
}
