import type { BuilderComponent, VariantKey } from "../types";

export function variantKey(
  region: string,
  language: string
): VariantKey {
  return `${region}:${language}`;
}

export function deepCloneComponents(
  components: BuilderComponent[]
): BuilderComponent[] {
  return JSON.parse(JSON.stringify(components)) as BuilderComponent[];
}

/** Compare active components to a base variant; return changed layer labels. */
export function getVariantChanges(
  base: BuilderComponent[],
  current: BuilderComponent[]
): { id: string; label: string }[] {
  const baseById = new Map(base.map((c) => [c.id, c]));
  const changes: { id: string; label: string }[] = [];

  for (const component of current) {
    const original = baseById.get(component.id);

    if (!original) {
      changes.push({
        id: component.id,
        label: `Added ${component.type}`,
      });
      continue;
    }

    if (JSON.stringify(original) !== JSON.stringify(component)) {
      let label = `${component.type} updated`;

      if (
        component.type === "text" &&
        original.type === "text" &&
        component.props.text !== original.props.text
      ) {
        label = `Text: “${truncate(component.props.text)}”`;
      } else if (
        component.type === "button" &&
        original.type === "button" &&
        component.props.text !== original.props.text
      ) {
        label = `Button: “${truncate(component.props.text)}”`;
      } else if (
        component.type === "image" &&
        original.type === "image" &&
        component.props.src !== original.props.src
      ) {
        label = "Image source changed";
      } else if (
        component.type === "shape" &&
        original.type === "shape" &&
        component.props.shape !== original.props.shape
      ) {
        label = `Shape: ${component.props.shape}`;
      }

      changes.push({ id: component.id, label });
    }
  }

  for (const original of base) {
    if (!current.some((c) => c.id === original.id)) {
      changes.push({
        id: original.id,
        label: `Removed ${original.type}`,
      });
    }
  }

  return changes;
}

function truncate(text: string, max = 28) {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…`;
}
