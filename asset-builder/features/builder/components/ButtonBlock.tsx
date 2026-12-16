"use client";

import type { CSSProperties } from "react";
import type { ButtonProps } from "../types";

interface ButtonBlockProps extends ButtonProps {
  editing?: boolean;
  onChangeText?: (text: string) => void;
  onFinishEditing?: () => void;
}

export default function ButtonBlock({
  text,
  backgroundColor,
  color,
  borderRadius = 12,
  fontSize = 16,
  textDecoration = "none",
  editing = false,
  onChangeText,
  onFinishEditing,
}: ButtonBlockProps) {
  const isLink = textDecoration === "underline" || backgroundColor === "transparent";
  const style: CSSProperties = {
    backgroundColor,
    color,
    borderRadius,
    fontSize,
    fontWeight: isLink ? 500 : 600,
    fontFamily: "Arial, sans-serif",
    textDecoration,
  };

  if (editing) {
    return (
      <input
        autoFocus
        type="text"
        value={text}
        onChange={(e) => onChangeText?.(e.target.value)}
        onBlur={() => onFinishEditing?.()}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            onFinishEditing?.();
          }
          e.stopPropagation();
        }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`h-full w-full border-0 bg-transparent outline-none ${
          isLink ? "px-1 text-left" : "px-5 text-center"
        }`}
        style={style}
      />
    );
  }

  return (
    <div
      className={`flex h-full w-full items-center overflow-hidden ${
        isLink ? "justify-start px-1" : "justify-center px-5"
      }`}
      style={style}
    >
      {text}
    </div>
  );
}
