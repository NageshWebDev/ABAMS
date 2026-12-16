import type { ButtonProps } from "../types";

export type ButtonPreset = "primary" | "secondary" | "accent" | "link";

export type ButtonPresetDef = {
  id: ButtonPreset;
  label: string;
  description: string;
  width: number;
  height: number;
  props: ButtonProps;
};

export const BUTTON_PRESETS: Record<ButtonPreset, ButtonPresetDef> = {
  primary: {
    id: "primary",
    label: "Primary",
    description: "Dark filled CTA",
    width: 220,
    height: 52,
    props: {
      text: "Shop Now",
      href: "#",
      backgroundColor: "#111827",
      color: "#ffffff",
      borderRadius: 999,
      fontSize: 16,
      textDecoration: "none",
    },
  },
  secondary: {
    id: "secondary",
    label: "Secondary",
    description: "Light filled CTA",
    width: 220,
    height: 48,
    props: {
      text: "Shop Now",
      href: "#",
      backgroundColor: "#f3f4f6",
      color: "#111827",
      borderRadius: 10,
      fontSize: 15,
      textDecoration: "none",
    },
  },
  accent: {
    id: "accent",
    label: "Accent",
    description: "Brand blue CTA",
    width: 220,
    height: 52,
    props: {
      text: "Shop Now",
      href: "#",
      backgroundColor: "#2563eb",
      color: "#ffffff",
      borderRadius: 12,
      fontSize: 16,
      textDecoration: "none",
    },
  },
  link: {
    id: "link",
    label: "Link",
    description: "Underlined text link",
    width: 160,
    height: 36,
    props: {
      text: "Shop Now",
      href: "#",
      backgroundColor: "transparent",
      color: "#2563eb",
      borderRadius: 0,
      fontSize: 16,
      textDecoration: "underline",
    },
  },
};
