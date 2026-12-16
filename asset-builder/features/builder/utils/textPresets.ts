import type { TextProps } from "../types";

export type TextPreset = "heading" | "subheading" | "body";

export type TextPresetDef = {
  id: TextPreset;
  label: string;
  description: string;
  widthRatio: number;
  height: number;
  props: TextProps;
};

export const TEXT_PRESETS: Record<TextPreset, TextPresetDef> = {
  heading: {
    id: "heading",
    label: "Add heading",
    description: "Large title text",
    widthRatio: 0.7,
    height: 72,
    props: {
      text: "Your headline goes here",
      fontSize: 48,
      color: "#111827",
      fontWeight: "bold",
      fontStyle: "normal",
      textDecoration: "none",
      textAlign: "center",
      lineHeight: 1.15,
      letterSpacing: 0,
      fontFamily: "Arial",
    },
  },
  subheading: {
    id: "subheading",
    label: "Add subheading",
    description: "Supporting title",
    widthRatio: 0.65,
    height: 48,
    props: {
      text: "Add a subheading",
      fontSize: 28,
      color: "#374151",
      fontWeight: "semibold",
      fontStyle: "normal",
      textDecoration: "none",
      textAlign: "center",
      lineHeight: 1.25,
      letterSpacing: 0,
      fontFamily: "Arial",
    },
  },
  body: {
    id: "body",
    label: "Add body text",
    description: "Paragraph copy",
    widthRatio: 0.6,
    height: 64,
    props: {
      text: "Add body text. Double-click to edit.",
      fontSize: 16,
      color: "#4b5563",
      fontWeight: "normal",
      fontStyle: "normal",
      textDecoration: "none",
      textAlign: "left",
      lineHeight: 1.45,
      letterSpacing: 0,
      fontFamily: "Arial",
    },
  },
};

/** Measure wrapped text height for a given box width (no font-size change). */
export function measureTextBlockHeight(
  props: TextProps,
  width: number
): number {
  if (typeof document === "undefined") {
    return Math.max(24, Math.ceil(props.fontSize * props.lineHeight));
  }

  const el = document.createElement("div");
  el.style.cssText = [
    "position:absolute",
    "visibility:hidden",
    "pointer-events:none",
    `width:${Math.max(24, width)}px`,
    `font-size:${props.fontSize}px`,
    `font-family:${props.fontFamily}`,
    `font-weight:${props.fontWeight}`,
    `font-style:${props.fontStyle}`,
    `line-height:${props.lineHeight}`,
    `letter-spacing:${props.letterSpacing}px`,
    "white-space:pre-wrap",
    "word-break:break-word",
    "padding:0",
    "margin:0",
  ].join(";");
  el.textContent = props.text || " ";
  document.body.appendChild(el);
  const height = Math.ceil(el.getBoundingClientRect().height);
  el.remove();
  return Math.max(24, height);
}
