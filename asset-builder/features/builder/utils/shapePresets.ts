import type { ShapeKind, ShapeProps } from "../types";

export type ShapePreset = ShapeKind;

export type ShapePresetDef = {
  id: ShapePreset;
  label: string;
  width: number;
  height: number;
  /** Prefer square resize when Shift is held */
  lockAspectByDefault?: boolean;
  props: ShapeProps;
};

export const SHAPE_PRESETS: Record<ShapePreset, ShapePresetDef> = {
  rectangle: {
    id: "rectangle",
    label: "Rectangle",
    width: 200,
    height: 120,
    props: {
      shape: "rectangle",
      fill: "#94a3b8",
      stroke: "#334155",
      strokeWidth: 0,
      opacity: 1,
      cornerRadius: 0,
      lineStyle: "solid",
      arrowHead: "none",
    },
  },
  "rounded-rectangle": {
    id: "rounded-rectangle",
    label: "Rounded",
    width: 200,
    height: 120,
    props: {
      shape: "rounded-rectangle",
      fill: "#94a3b8",
      stroke: "#334155",
      strokeWidth: 0,
      opacity: 1,
      cornerRadius: 16,
      lineStyle: "solid",
      arrowHead: "none",
    },
  },
  ellipse: {
    id: "ellipse",
    label: "Ellipse",
    width: 160,
    height: 160,
    lockAspectByDefault: true,
    props: {
      shape: "ellipse",
      fill: "#94a3b8",
      stroke: "#334155",
      strokeWidth: 0,
      opacity: 1,
      cornerRadius: 0,
      lineStyle: "solid",
      arrowHead: "none",
    },
  },
  line: {
    id: "line",
    label: "Line",
    width: 220,
    height: 24,
    props: {
      shape: "line",
      fill: "transparent",
      stroke: "#334155",
      strokeWidth: 3,
      opacity: 1,
      cornerRadius: 0,
      lineStyle: "solid",
      arrowHead: "none",
    },
  },
  triangle: {
    id: "triangle",
    label: "Triangle",
    width: 180,
    height: 160,
    props: {
      shape: "triangle",
      fill: "#94a3b8",
      stroke: "#334155",
      strokeWidth: 0,
      opacity: 1,
      cornerRadius: 0,
      lineStyle: "solid",
      arrowHead: "none",
    },
  },
  arrow: {
    id: "arrow",
    label: "Arrow",
    width: 220,
    height: 40,
    props: {
      shape: "arrow",
      fill: "transparent",
      stroke: "#334155",
      strokeWidth: 3,
      opacity: 1,
      cornerRadius: 0,
      lineStyle: "solid",
      arrowHead: "end",
    },
  },
};

export const SHAPE_PRESET_ORDER: ShapePreset[] = [
  "rectangle",
  "rounded-rectangle",
  "ellipse",
  "line",
  "triangle",
  "arrow",
];

export function shapeDisplayName(shape: ShapeKind): string {
  return SHAPE_PRESETS[shape]?.label ?? "Shape";
}

export function isLinearShape(shape: ShapeKind): boolean {
  return shape === "line" || shape === "arrow";
}
