import type {
  BackgroundFill,
  BuilderTheme,
  GradientDirection,
} from "../types";

export const DEFAULT_GRADIENT_FROM = "#0f172a";
export const DEFAULT_GRADIENT_TO = "#38bdf8";

export function resolveBackgroundFill(
  theme: Pick<BuilderTheme, "backgroundFill">
): BackgroundFill {
  return theme.backgroundFill === "gradient" ? "gradient" : "solid";
}

export function resolveGradientDirection(
  theme: Pick<BuilderTheme, "gradientDirection">
): GradientDirection {
  switch (theme.gradientDirection) {
    case "center":
    case "left-right":
    case "right-left":
    case "corner":
      return theme.gradientDirection;
    default:
      return "left-right";
  }
}

export function resolveGradientFrom(theme: BuilderTheme): string {
  return theme.gradientFrom || theme.backgroundColor || DEFAULT_GRADIENT_FROM;
}

export function resolveGradientTo(theme: BuilderTheme): string {
  return theme.gradientTo || DEFAULT_GRADIENT_TO;
}

export function gradientCss(
  direction: GradientDirection,
  from: string,
  to: string
): string {
  switch (direction) {
    case "center":
      return `radial-gradient(circle at center, ${from}, ${to})`;
    case "right-left":
      return `linear-gradient(to left, ${from}, ${to})`;
    case "corner":
      return `linear-gradient(to bottom right, ${from}, ${to})`;
    case "left-right":
    default:
      return `linear-gradient(to right, ${from}, ${to})`;
  }
}

type BackgroundLayer = {
  /** CSS background-image value (url(...) or gradient(...)) */
  image: string;
  size: string;
  position: string;
};

/**
 * Build ordered background layers (image first, then fill gradient).
 * Image layers use the theme size (cover/contain/auto).
 * Gradient fill layers always stretch to the artboard (100% 100%).
 */
export function getArtboardBackgroundLayers(
  theme: BuilderTheme,
  options?: { escapeUrl?: (url: string) => string }
): BackgroundLayer[] {
  const layers: BackgroundLayer[] = [];
  const imageUrl = theme.backgroundImage?.trim();
  const position = theme.backgroundPosition || "center";
  const imageSize = theme.backgroundSize || "cover";

  if (imageUrl) {
    const escaped = options?.escapeUrl
      ? options.escapeUrl(imageUrl)
      : imageUrl;
    layers.push({
      image: options?.escapeUrl ? `url('${escaped}')` : `url(${escaped})`,
      size: imageSize,
      position,
    });
  }

  if (resolveBackgroundFill(theme) === "gradient") {
    layers.push({
      image: gradientCss(
        resolveGradientDirection(theme),
        resolveGradientFrom(theme),
        resolveGradientTo(theme)
      ),
      size: "100% 100%",
      position: "center",
    });
  }

  return layers;
}

export type ArtboardBackgroundStyle = {
  backgroundColor: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
  backgroundRepeat?: string;
};

/**
 * CSS properties for the artboard (Design canvas, template preview).
 * Same layer rules as HTML export — keep Design and Code in sync.
 */
export function getArtboardBackgroundStyle(
  theme: BuilderTheme
): ArtboardBackgroundStyle {
  const fill = resolveBackgroundFill(theme);
  const layers = getArtboardBackgroundLayers(theme);

  const style: ArtboardBackgroundStyle = {
    backgroundColor:
      fill === "gradient"
        ? resolveGradientFrom(theme)
        : theme.backgroundColor || "#ffffff",
  };

  if (layers.length > 0) {
    style.backgroundImage = layers.map((layer) => layer.image).join(", ");
    style.backgroundSize = layers.map((layer) => layer.size).join(", ");
    style.backgroundPosition = layers
      .map((layer) => layer.position)
      .join(", ");
    style.backgroundRepeat = layers.map(() => "no-repeat").join(", ");
  }

  return style;
}

/** CSS declarations for `.canvas` in exported / Code-mode HTML. */
export function getArtboardBackgroundCssDeclarations(
  theme: BuilderTheme,
  escapeAttr: (value: string) => string
): string {
  const fill = resolveBackgroundFill(theme);
  const layers = getArtboardBackgroundLayers(theme, {
    escapeUrl: escapeAttr,
  });

  const color =
    fill === "gradient"
      ? escapeAttr(resolveGradientFrom(theme))
      : escapeAttr(theme.backgroundColor || "#ffffff");

  const parts = [`background-color: ${color};`];

  if (layers.length > 0) {
    parts.push(
      `background-image: ${layers.map((layer) => layer.image).join(", ")};`
    );
    parts.push(
      `background-size: ${layers.map((layer) => layer.size).join(", ")};`
    );
    parts.push(
      `background-position: ${layers
        .map((layer) => escapeAttr(layer.position))
        .join(", ")};`
    );
    parts.push(
      `background-repeat: ${layers.map(() => "no-repeat").join(", ")};`
    );
  }

  return parts.join(" ");
}

export function parseGradientDirectionFromCss(
  backgroundImage: string
): GradientDirection | null {
  const value = backgroundImage.toLowerCase();
  if (value.includes("radial-gradient")) return "center";
  if (/linear-gradient\s*\(\s*to\s+left\b/.test(value)) return "right-left";
  if (/linear-gradient\s*\(\s*to\s+bottom\s+right\b/.test(value))
    return "corner";
  if (/linear-gradient\s*\(\s*to\s+right\b/.test(value)) return "left-right";
  if (/linear-gradient\s*\(\s*to\s+bottom\s+left\b/.test(value))
    return "corner";
  if (value.includes("linear-gradient")) return "left-right";
  return null;
}

/** Extract first two color stops from a simple gradient CSS string. */
export function parseGradientStops(
  backgroundImage: string
): { from: string; to: string } | null {
  const match = backgroundImage.match(
    /(?:linear|radial)-gradient\([^,]+,\s*([^,]+),\s*([^)]+)\)/i
  );
  if (!match) return null;
  const from = match[1].trim();
  const to = match[2].trim().replace(/\s+\d+%\s*$/, "").trim();
  if (!from || !to) return null;
  return { from, to };
}
