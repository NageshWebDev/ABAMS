"use client";

import type { CSSProperties } from "react";
import type { TextProps } from "../types";

interface TextBlockProps extends TextProps {
  editing?: boolean;
  onChangeText?: (text: string) => void;
  onFinishEditing?: () => void;
}

export default function TextBlock({
  text,
  fontSize,
  color,
  fontWeight,
  fontStyle,
  textDecoration,
  textAlign,
  lineHeight,
  letterSpacing,
  fontFamily,
  editing = false,
  onChangeText,
  onFinishEditing,
}: TextBlockProps) {
  const style: CSSProperties = {
    fontSize,
    color,
    fontWeight,
    fontStyle,
    textDecoration,
    textAlign,
    lineHeight,
    letterSpacing,
    fontFamily,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  };

  if (editing) {
    return (
      <textarea
        autoFocus
        value={text}
        onChange={(e) => onChangeText?.(e.target.value)}
        onBlur={() => onFinishEditing?.()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onFinishEditing?.();
          }
          e.stopPropagation();
        }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none"
        style={style}
      />
    );
  }

  return (
    <div className="h-full w-full overflow-hidden" style={style}>
      {text}
    </div>
  );
}
