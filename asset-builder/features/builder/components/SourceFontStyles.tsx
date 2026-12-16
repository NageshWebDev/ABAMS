"use client";

import { useEffect, useMemo, useState } from "react";

import {
  fetchSourceFonts,
  type SourceFontLink,
} from "@/features/projects/api";
import { getProjectAssetContext } from "@/features/projects/projectAssetContext";
import { useBuilderStore } from "../store/builderStore";

const BUILTIN_FONTS = [
  "Arial",
  "Helvetica",
  "Georgia",
  "Times New Roman",
  "Verdana",
];

function useSourceFonts(): SourceFontLink[] {
  const assetType = useBuilderStore((state) => state.document.assetType);
  const [fonts, setFonts] = useState<SourceFontLink[]>([]);

  useEffect(() => {
    if (!assetType || assetType.startsWith("email")) {
      setFonts([]);
      return;
    }
    const packageId = getProjectAssetContext()?.packageFolderId;
    if (packageId == null) {
      setFonts([]);
      return;
    }
    let cancelled = false;
    void fetchSourceFonts(packageId)
      .then((next) => {
        if (!cancelled) setFonts(next);
      })
      .catch(() => {
        if (!cancelled) setFonts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [assetType]);

  return fonts;
}

export function useSourceFontNames(currentFamily?: string): string[] {
  const fonts = useSourceFonts();
  return useMemo(() => {
    const fromSource = fonts
      .map((font) => font.name.trim())
      .filter((name) => name && !/["';{}<>\\]/.test(name));
    const names = fromSource.length > 0 ? fromSource : BUILTIN_FONTS;
    const unique = [...new Set(names)];
    if (currentFamily && !unique.includes(currentFamily)) {
      unique.push(currentFamily);
    }
    unique.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    return unique;
  }, [fonts, currentFamily]);
}

function fontFaceCss(fonts: SourceFontLink[]): string {
  const rules: string[] = [];
  const seen = new Set<string>();
  for (const font of fonts) {
    const name = font.name.trim();
    const url = font.url?.trim() ?? "";
    if (!name || seen.has(name) || /["';{}<>\\]/.test(name)) continue;
    if (!/^https?:\/\/[^\s"'()<>\\]+$/i.test(url)) continue;
    seen.add(name);
    rules.push(
      `@font-face{font-family:"${name}";src:url("${url}") format("woff2");font-display:swap;}`
    );
  }
  return rules.join("");
}

/** Loads hosted faces from the parent source folder onto canvas text. */
export default function SourceFontStyles() {
  const fonts = useSourceFonts();
  const css = fontFaceCss(fonts);
  if (!css) return null;
  return <style>{css}</style>;
}
