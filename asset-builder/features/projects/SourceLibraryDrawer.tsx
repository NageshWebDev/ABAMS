"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Image as ImageIcon, Loader2, Pencil, Pipette, Plus, Trash2, X } from "lucide-react";

import { fetchFileNode, putFileContent } from "./api";

export type SourceLibraryKind = "colors" | "fonts" | "images" | "logos";

type ColorItem = { name: string; value: string };
type FontItem = { name: string; url?: string };
type ImageItem = { name: string; url: string };
type LibraryEditor = { mode: "add" } | { mode: "edit"; index: number } | null;

const BAD_NAME = /["';{}<>]/;

function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [r, g, b] = withHash.slice(1).split("");
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) return withHash.toLowerCase();
  return null;
}

type Hsv = { h: number; s: number; v: number };

function hsvToHex(hsv: Hsv): string {
  const c = hsv.v * hsv.s;
  const x = c * (1 - Math.abs(((hsv.h / 60) % 2) - 1));
  const m = hsv.v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hsv.h < 60) [r, g, b] = [c, x, 0];
  else if (hsv.h < 120) [r, g, b] = [x, c, 0];
  else if (hsv.h < 180) [r, g, b] = [0, c, x];
  else if (hsv.h < 240) [r, g, b] = [0, x, c];
  else if (hsv.h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const part = (n: number) =>
    Math.max(0, Math.min(255, Math.round((n + m) * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

function hsvFromHex(hex: string): Hsv {
  const n = Number.parseInt(hex.slice(1), 16);
  const rn = ((n >> 16) & 255) / 255;
  const gn = ((n >> 8) & 255) / 255;
  const bn = (n & 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseColors(content: unknown): ColorItem[] {
  if (!content || typeof content !== "object") return [];
  const list = (content as { colors?: unknown }).colors;
  if (!Array.isArray(list)) return [];
  const colors: ColorItem[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const name = "name" in item && typeof item.name === "string" ? item.name.trim() : "";
    const value =
      "value" in item && typeof item.value === "string" ? normalizeHex(item.value) : null;
    if (!name || BAD_NAME.test(name) || !value) continue;
    colors.push({ name: name.slice(0, 80), value });
  }
  return colors;
}

function parseFonts(content: unknown): FontItem[] {
  if (!content || typeof content !== "object") return [];
  const list = (content as { fonts?: unknown }).fonts;
  if (!Array.isArray(list)) return [];
  const fonts: FontItem[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const name = "name" in item && typeof item.name === "string" ? item.name.trim() : "";
    if (!name || BAD_NAME.test(name)) continue;
    const rawUrl = "url" in item && typeof item.url === "string" ? item.url.trim() : "";
    const font: FontItem = { name: name.slice(0, 80) };
    if (rawUrl && isHttpUrl(rawUrl)) font.url = rawUrl.slice(0, 2000);
    fonts.push(font);
  }
  return fonts;
}

function parseImages(content: unknown, key: "images" | "logos" = "images"): ImageItem[] {
  if (!content || typeof content !== "object") return [];
  const list = (content as Record<string, unknown>)[key];
  if (!Array.isArray(list)) return [];
  const images: ImageItem[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const name = "name" in item && typeof item.name === "string" ? item.name.trim() : "";
    const url = "url" in item && typeof item.url === "string" ? item.url.trim() : "";
    if (!name || !isHttpUrl(url)) continue;
    images.push({ name: name.slice(0, 200), url: url.slice(0, 2000) });
  }
  return images;
}

const TITLES: Record<SourceLibraryKind, string> = {
  colors: "Color palette",
  fonts: "Fonts",
  images: "Images",
  logos: "Logos",
};

const BLURBS: Record<SourceLibraryKind, string> = {
  colors: "Named colors for assets in this folder. Changes are saved to the source file.",
  fonts: "Fonts for text in non-email assets. Leave the link blank for fonts already on the computer.",
  images: "CDN images for non-email assets. Each one needs a name and a link.",
  logos: "Logo files for non-email assets. Each one needs a name and a CDN link.",
};

export default function SourceLibraryDrawer({
  fileId,
  fileName,
  kind,
  onClose,
}: {
  fileId: number;
  fileName: string;
  kind: SourceLibraryKind;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [colors, setColors] = useState<ColorItem[]>([]);
  const [fonts, setFonts] = useState<FontItem[]>([]);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [editor, setEditor] = useState<LibraryEditor>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setEditor(null);
    void fetchFileNode(fileId)
      .then((file) => {
        if (cancelled) return;
        setColors(parseColors(file.content));
        setFonts(parseFonts(file.content));
        setImages(parseImages(file.content, kind === "logos" ? "logos" : "images"));
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not open this file.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fileId, kind]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (editor) {
        setEditor(null);
        return;
      }
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, editor]);

  const persist = async (content: unknown, apply: () => void, previous: () => void) => {
    setSaving(true);
    setSaved(false);
    setError(null);
    apply();
    try {
      await putFileContent(fileId, content);
      setSaved(true);
      return true;
    } catch (err) {
      previous();
      setError(err instanceof Error ? err.message : "Could not save.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const dropEditedIndex = (index: number) => {
    setEditor((current) => {
      if (current?.mode !== "edit") return current;
      if (current.index === index) return null;
      if (current.index > index) return { mode: "edit", index: current.index - 1 };
      return current;
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex justify-end">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-zinc-950/25"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-labelledby="source-library-title"
        className="relative flex h-full w-full flex-col border-l border-app-border bg-app-surface text-app-fg shadow-2xl sm:w-[50vw] sm:min-w-[480px]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-app-border px-6 py-5">
          <div className="min-w-0">
            <h2 id="source-library-title" className="text-lg font-semibold tracking-tight">
              {TITLES[kind]}
            </h2>
            <p className="mt-1.5 max-w-xl text-[13px] leading-snug text-app-muted-fg">{BLURBS[kind]}</p>
            <p className="mt-1 truncate font-mono text-[11px] text-app-subtle">{fileName}</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-app-subtle hover:bg-app-hover hover:text-app-fg"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative min-h-0 flex-1">
        <div className="h-full overflow-y-auto px-6 pt-6 pb-24">
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-[13px] text-app-subtle">
              <Loader2 size={14} className="animate-spin" />
              Loading…
            </div>
          ) : kind === "colors" ? (
            <ColorList
              items={colors}
              saving={saving}
              editingIndex={editor?.mode === "edit" ? editor.index : null}
              onEdit={(index) => setEditor({ mode: "edit", index })}
              onRemove={(index) => {
                dropEditedIndex(index);
                const previous = colors;
                const next = colors.filter((_, i) => i !== index);
                void persist({ colors: next }, () => setColors(next), () => setColors(previous));
              }}
            />
          ) : kind === "fonts" ? (
            <FontList
              items={fonts}
              saving={saving}
              editingIndex={editor?.mode === "edit" ? editor.index : null}
              onEdit={(index) => setEditor({ mode: "edit", index })}
              onRemove={(index) => {
                dropEditedIndex(index);
                const previous = fonts;
                const next = fonts.filter((_, i) => i !== index);
                void persist({ fonts: next }, () => setFonts(next), () => setFonts(previous));
              }}
            />
          ) : (
            <ImageList
              items={images}
              subject={kind === "logos" ? "logo" : "image"}
              saving={saving}
              editingIndex={editor?.mode === "edit" ? editor.index : null}
              onEdit={(index) => setEditor({ mode: "edit", index })}
              onRemove={(index) => {
                dropEditedIndex(index);
                const previous = images;
                const next = images.filter((_, i) => i !== index);
                const key = kind === "logos" ? "logos" : "images";
                void persist({ [key]: next }, () => setImages(next), () => setImages(previous));
              }}
            />
          )}
          {error ? <p className="mt-3 text-[12px] text-app-danger">{error}</p> : null}
        </div>
        {!loading ? (
          <LibrarySheet
            editor={editor}
            addLabel={
              kind === "colors"
                ? "Add color"
                : kind === "fonts"
                  ? "Add font"
                  : kind === "logos"
                    ? "Add logo"
                    : "Add image"
            }
            saving={saving}
            saved={saved}
            onOpenAdd={() => setEditor({ mode: "add" })}
            onClose={() => setEditor(null)}
          >
            {(active) =>
              kind === "colors" ? (
                <ColorForm
                  key={active.mode === "edit" ? `color-${active.index}` : "color-add"}
                  mode={active.mode}
                  initial={active.mode === "edit" ? (colors[active.index] ?? null) : null}
                  items={colors}
                  excludeIndex={active.mode === "edit" ? active.index : null}
                  saving={saving}
                  onSubmit={async (item) => {
                    const previous = colors;
                    const next =
                      active.mode === "edit"
                        ? colors.map((color, i) => (i === active.index ? item : color))
                        : [item, ...colors];
                    const ok = await persist(
                      { colors: next },
                      () => setColors(next),
                      () => setColors(previous)
                    );
                    if (ok) setEditor(null);
                  }}
                />
              ) : kind === "fonts" ? (
                <FontForm
                  key={active.mode === "edit" ? `font-${active.index}` : "font-add"}
                  mode={active.mode}
                  initial={active.mode === "edit" ? (fonts[active.index] ?? null) : null}
                  items={fonts}
                  excludeIndex={active.mode === "edit" ? active.index : null}
                  saving={saving}
                  onSubmit={async (item) => {
                    const previous = fonts;
                    const next =
                      active.mode === "edit"
                        ? fonts.map((font, i) => (i === active.index ? item : font))
                        : [item, ...fonts];
                    const ok = await persist(
                      { fonts: next },
                      () => setFonts(next),
                      () => setFonts(previous)
                    );
                    if (ok) setEditor(null);
                  }}
                />
              ) : (
                <ImageForm
                  key={active.mode === "edit" ? `image-${active.index}` : "image-add"}
                  mode={active.mode}
                  subject={kind === "logos" ? "logo" : "image"}
                  initial={active.mode === "edit" ? (images[active.index] ?? null) : null}
                  items={images}
                  excludeIndex={active.mode === "edit" ? active.index : null}
                  saving={saving}
                  onSubmit={async (item) => {
                    const previous = images;
                    const next =
                      active.mode === "edit"
                        ? images.map((image, i) => (i === active.index ? item : image))
                        : [item, ...images];
                    const key = kind === "logos" ? "logos" : "images";
                    const ok = await persist(
                      { [key]: next },
                      () => setImages(next),
                      () => setImages(previous)
                    );
                    if (ok) setEditor(null);
                  }}
                />
              )
            }
          </LibrarySheet>
        ) : null}
        </div>
      </aside>
    </div>,
    document.body
  );
}

function CardActions({
  name,
  saving,
  onEdit,
  onRemove,
}: {
  name: string;
  saving: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
      <button
        type="button"
        title={`Edit ${name}`}
        aria-label={`Edit ${name}`}
        disabled={saving}
        onClick={onEdit}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-app-surface/95 text-app-fg-secondary shadow-sm hover:text-app-fg disabled:opacity-40"
      >
        <Pencil size={14} />
      </button>
      <button
        type="button"
        title={`Remove ${name}`}
        aria-label={`Remove ${name}`}
        disabled={saving}
        onClick={onRemove}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-app-surface/95 text-app-subtle shadow-sm hover:text-app-danger disabled:opacity-40"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

const inputClass =
  "h-9 w-full rounded-lg border border-app-border bg-app-surface px-2.5 text-[13px] outline-none placeholder:text-app-subtle focus:border-app-accent focus:ring-2 focus:ring-app-accent/25";

function ColorList({
  items,
  saving,
  editingIndex,
  onEdit,
  onRemove,
}: {
  items: ColorItem[];
  saving: boolean;
  editingIndex: number | null;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  if (items.length === 0) {
    return <p className="py-6 text-[13px] text-app-subtle">No colors yet.</p>;
  }
  return (
    <ul className="grid grid-cols-2 gap-4">
      {items.map((item, index) => (
        <ColorCard
          key={`${item.name}-${item.value}-${index}`}
          item={item}
          saving={saving}
          active={editingIndex === index}
          onEdit={() => onEdit(index)}
          onRemove={() => onRemove(index)}
        />
      ))}
    </ul>
  );
}

function ColorCard({
  item,
  saving,
  active,
  onEdit,
  onRemove,
}: {
  item: ColorItem;
  saving: boolean;
  active: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li
      className={`group overflow-hidden rounded-2xl border bg-app-surface shadow-sm ${
        active ? "border-app-accent ring-2 ring-app-accent/30" : "border-app-border"
      }`}
    >
      <div
        className="relative h-36 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]"
        style={{ backgroundColor: item.value }}
      >
        <CardActions name={item.name} saving={saving} onEdit={onEdit} onRemove={onRemove} />
      </div>
      <div className="px-3.5 py-3">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="mt-0.5 font-mono text-[12px] tracking-wide text-app-muted-fg uppercase">
          {item.value}
        </p>
      </div>
    </li>
  );
}

function ColorForm({
  mode,
  initial,
  items,
  excludeIndex,
  saving,
  onSubmit,
}: {
  mode: "add" | "edit";
  initial: ColorItem | null;
  items: ColorItem[];
  excludeIndex: number | null;
  saving: boolean;
  onSubmit: (item: ColorItem) => void;
}) {
  const starting = normalizeHex(initial?.value ?? "") ?? "#2563eb";
  const [name, setName] = useState(initial?.name ?? "");
  const [hex, setHex] = useState(starting);
  const [hsv, setHsv] = useState<Hsv>(() => hsvFromHex(starting));
  const [formError, setFormError] = useState<string | null>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const parsed = normalizeHex(hex);
  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const others = items.filter((_, index) => index !== excludeIndex);

  const applyHsv = (next: Hsv) => {
    setHsv(next);
    setHex(hsvToHex(next));
    setFormError(null);
  };

  const dragPlane = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = planeRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const v = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
    applyHsv({ ...hsv, s, v });
  };

  const dragHue = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const h = Math.min(360, Math.max(0, ((event.clientX - rect.left) / rect.width) * 360));
    applyHsv({ ...hsv, h });
  };

  const eyedrop = async () => {
    const Ctor = (
      window as Window & {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }
    ).EyeDropper;
    if (!Ctor) return;
    try {
      const result = await new Ctor().open();
      const next = normalizeHex(result.sRGBHex);
      if (!next) return;
      setHex(next);
      setHsv(hsvFromHex(next));
      setFormError(null);
    } catch {
      /* The user dismissed the eyedropper. */
    }
  };

  const submit = () => {
    const cleaned = name.trim();
    if (!cleaned) {
      setFormError("Enter a name");
      return;
    }
    if (BAD_NAME.test(cleaned)) {
      setFormError("Name cannot include quotes or brackets.");
      return;
    }
    if (others.some((item) => item.name.trim().toLowerCase() === cleaned.toLowerCase())) {
      setFormError("Name already used.");
      return;
    }
    if (!parsed) {
      setFormError("Enter a code like #E1140A");
      return;
    }
    if (others.some((item) => item.value === parsed)) {
      setFormError("That color is already in the palette.");
      return;
    }
    setFormError(null);
    onSubmit({ name: cleaned.slice(0, 80), value: parsed });
  };

  return (
    <form
      id="source-library-form"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="text-sm font-medium">{mode === "edit" ? "Edit color" : "Add color"}</p>
      <div className="flex gap-3">
      <div
        ref={planeRef}
        className="relative h-36 min-w-0 flex-1 cursor-crosshair overflow-hidden rounded-xl"
        style={{
          backgroundColor: hueColor,
          backgroundImage:
            "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragPlane(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) dragPlane(event);
        }}
      >
        <span
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>
      <div
        aria-hidden
        className="h-36 w-36 shrink-0 rounded-xl border border-app-border shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
        style={{ backgroundColor: parsed ?? hsvToHex(hsv) }}
      />
      </div>
      <div
        ref={hueRef}
        className="relative h-3 w-full cursor-pointer rounded-full"
        style={{
          backgroundImage:
            "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragHue(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) dragHue(event);
        }}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hueColor }}
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          title="Pick a color from the screen"
          aria-label="Pick a color from the screen"
          onClick={() => void eyedrop()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-app-border text-app-fg-secondary hover:bg-app-hover"
        >
          <Pipette size={15} />
        </button>
        <input
          value={hex}
          onChange={(event) => {
            const next = event.target.value;
            setHex(next);
            const normalized = normalizeHex(next);
            if (normalized) setHsv(hsvFromHex(normalized));
            setFormError(null);
          }}
          spellCheck={false}
          placeholder="#E1140A"
          aria-label="Color code"
          className={`${inputClass} font-mono uppercase`}
        />
      </div>
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-app-fg-secondary">Name</span>
        <input
          value={name}
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setFormError(null);
          }}
          placeholder="Brand Red"
          aria-label="Name"
          className={inputClass}
        />
      </label>
      {formError ? <p className="text-[12px] text-app-danger">{formError}</p> : null}
    </form>
  );
}

function FontList({
  items,
  saving,
  editingIndex,
  onEdit,
  onRemove,
}: {
  items: FontItem[];
  saving: boolean;
  editingIndex: number | null;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  if (items.length === 0) {
    return <p className="py-6 text-[13px] text-app-subtle">No fonts yet.</p>;
  }
  return (
    <ul className="grid grid-cols-2 gap-4">
      {items.map((item, index) => (
        <FontCard
          key={`${item.name}-${index}`}
          item={item}
          saving={saving}
          active={editingIndex === index}
          onEdit={() => onEdit(index)}
          onRemove={() => onRemove(index)}
        />
      ))}
    </ul>
  );
}

function FontCard({
  item,
  saving,
  active,
  onEdit,
  onRemove,
}: {
  item: FontItem;
  saving: boolean;
  active: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li
      className={`group overflow-hidden rounded-2xl border bg-app-surface shadow-sm ${
        active ? "border-app-accent ring-2 ring-app-accent/30" : "border-app-border"
      }`}
    >
      <div className="relative flex h-28 items-end bg-app-muted px-4 pb-3">
        <span
          className="text-4xl leading-none tracking-tight text-app-fg"
          style={{ fontFamily: item.name }}
        >
          Aa
        </span>
        <CardActions name={item.name} saving={saving} onEdit={onEdit} onRemove={onRemove} />
      </div>
      <div className="px-3.5 py-3">
        <p className="truncate text-sm font-medium" style={{ fontFamily: item.name }}>
          {item.name}
        </p>
        <p className="mt-0.5 truncate text-[12px] text-app-muted-fg">
          {item.url ? item.url : "Already on the computer"}
        </p>
      </div>
    </li>
  );
}

function FontForm({
  mode,
  initial,
  items,
  excludeIndex,
  saving,
  onSubmit,
}: {
  mode: "add" | "edit";
  initial: FontItem | null;
  items: FontItem[];
  excludeIndex: number | null;
  saving: boolean;
  onSubmit: (item: FontItem) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const others = items.filter((_, index) => index !== excludeIndex);

  const submit = () => {
    const cleaned = name.trim();
    if (!cleaned) {
      setFormError("Enter a name");
      return;
    }
    if (BAD_NAME.test(cleaned)) {
      setFormError("Name cannot include quotes or brackets.");
      return;
    }
    if (others.some((item) => item.name.trim().toLowerCase() === cleaned.toLowerCase())) {
      setFormError("Name already used.");
      return;
    }
    const link = url.trim();
    if (link && !isHttpUrl(link)) {
      setFormError("Enter a link that starts with https://");
      return;
    }
    setFormError(null);
    const next: FontItem = { name: cleaned.slice(0, 80) };
    if (link) next.url = link.slice(0, 2000);
    onSubmit(next);
  };

  return (
    <form
      id="source-library-form"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="text-sm font-medium">{mode === "edit" ? "Edit font" : "Add font"}</p>
      <div className="relative flex h-28 items-center justify-center overflow-hidden rounded-xl border border-app-border bg-app-muted">
        <span
          className="text-5xl leading-none tracking-tight text-app-fg"
          style={name.trim() ? { fontFamily: name.trim() } : undefined}
        >
          Aa
        </span>
      </div>
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-app-fg-secondary">Name</span>
        <input
          value={name}
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setFormError(null);
          }}
          placeholder="Syne"
          aria-label="Name"
          className={inputClass}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-app-fg-secondary">Font link</span>
        <input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setFormError(null);
          }}
          placeholder="https:// — leave blank if already installed"
          spellCheck={false}
          aria-label="Font link"
          className={inputClass}
        />
      </label>
      {formError ? <p className="text-[12px] text-app-danger">{formError}</p> : null}
    </form>
  );
}

function ImageList({
  items,
  subject,
  saving,
  editingIndex,
  onEdit,
  onRemove,
}: {
  items: ImageItem[];
  subject: "image" | "logo";
  saving: boolean;
  editingIndex: number | null;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="py-6 text-[13px] text-app-subtle">
        {subject === "logo" ? "No logos yet." : "No images yet."}
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-4">
      {items.map((item, index) => (
        <ImageCard
          key={`${item.url}-${index}`}
          item={item}
          saving={saving}
          active={editingIndex === index}
          onEdit={() => onEdit(index)}
          onRemove={() => onRemove(index)}
        />
      ))}
    </ul>
  );
}

function ImageCard({
  item,
  saving,
  active,
  onEdit,
  onRemove,
}: {
  item: ImageItem;
  saving: boolean;
  active: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li
      className={`group overflow-hidden rounded-2xl border bg-app-surface shadow-sm ${
        active ? "border-app-accent ring-2 ring-app-accent/30" : "border-app-border"
      }`}
    >
      <div className="relative aspect-[4/3] bg-app-muted">
        <ImageThumb url={item.url} />
        <CardActions name={item.name} saving={saving} onEdit={onEdit} onRemove={onRemove} />
      </div>
      <div className="px-3.5 py-3">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="mt-0.5 truncate text-[12px] text-app-muted-fg">{item.url}</p>
      </div>
    </li>
  );
}

function ImageThumb({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [url]);
  if (failed) {
    return (
      <span className="absolute inset-0 flex items-center justify-center text-app-subtle">
        <ImageIcon size={16} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className="absolute inset-0 h-full w-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}

function LibrarySheet({
  editor,
  addLabel,
  saving,
  saved,
  onOpenAdd,
  onClose,
  children,
}: {
  editor: LibraryEditor;
  addLabel: string;
  saving: boolean;
  saved: boolean;
  onOpenAdd: () => void;
  onClose: () => void;
  children: (active: Exclude<LibraryEditor, null>) => ReactNode;
}) {
  const open = editor != null;
  const [sheetOn, setSheetOn] = useState(false);
  const [sheetIn, setSheetIn] = useState(false);
  const [shown, setShown] = useState<LibraryEditor>(null);

  useEffect(() => {
    if (editor) setShown(editor);
  }, [editor]);

  useEffect(() => {
    if (!open) {
      setSheetIn(false);
      const timer = window.setTimeout(() => setSheetOn(false), 220);
      return () => window.clearTimeout(timer);
    }
    setSheetOn(true);
    setSheetIn(false);
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setSheetIn(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [open]);

  const active = editor ?? shown;

  return (
    <>
      {sheetOn ? (
        <>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className={`absolute inset-0 z-10 bg-zinc-950/45 transition-opacity duration-200 ${
              sheetIn ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            className={`absolute inset-x-0 bottom-0 z-20 rounded-t-2xl border-t border-app-border bg-app-surface px-6 pt-5 pb-24 shadow-[0_-12px_40px_rgba(0,0,0,0.18)] transition-transform duration-200 ease-out ${
              sheetIn ? "translate-y-0" : "translate-y-full"
            }`}
          >
            {active ? children(active) : null}
          </div>
        </>
      ) : null}
      {!open && (saving || saved) ? (
        <p className="pointer-events-none absolute right-20 bottom-8 z-30 text-[11px] text-app-subtle">
          {saving ? "Saving…" : "Saved"}
        </p>
      ) : null}
      <div className="absolute right-5 bottom-5 z-30 flex items-center gap-2">
        {open ? (
          <button
            type="submit"
            form="source-library-form"
            disabled={saving}
            className="inline-flex h-12 items-center rounded-full bg-app-accent px-5 text-[13px] font-medium text-app-accent-fg shadow-lg hover:bg-app-accent-hover disabled:opacity-40"
          >
            {editor?.mode === "edit" ? "Save" : addLabel}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => (open ? onClose() : onOpenAdd())}
          aria-label={open ? "Close" : addLabel}
          className="group flex h-12 items-center overflow-hidden rounded-full bg-app-accent text-app-accent-fg shadow-lg"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center">
            <Plus size={18} className={`transition-transform duration-200 ${open ? "rotate-45" : ""}`} />
          </span>
          <span
            className={`overflow-hidden text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${
              open ? "max-w-0 opacity-0" : "max-w-0 opacity-0 group-hover:max-w-32 group-hover:pr-4 group-hover:opacity-100 group-focus-visible:max-w-32 group-focus-visible:pr-4 group-focus-visible:opacity-100"
            }`}
          >
            {addLabel}
          </span>
        </button>
      </div>
    </>
  );
}

function ImageForm({
  mode,
  subject,
  initial,
  items,
  excludeIndex,
  saving,
  onSubmit,
}: {
  mode: "add" | "edit";
  subject: "image" | "logo";
  initial: ImageItem | null;
  items: ImageItem[];
  excludeIndex: number | null;
  saving: boolean;
  onSubmit: (item: ImageItem) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const others = items.filter((_, index) => index !== excludeIndex);
  const previewUrl = isHttpUrl(url) ? url.trim() : "";

  const submit = () => {
    const cleaned = name.trim();
    const link = url.trim();
    if (!cleaned) {
      setFormError("Enter a name");
      return;
    }
    if (!isHttpUrl(link)) {
      setFormError("Enter a link that starts with https://");
      return;
    }
    if (others.some((item) => item.url === link)) {
      setFormError(
        subject === "logo"
          ? "That logo link is already in the list."
          : "That image link is already in the list."
      );
      return;
    }
    setFormError(null);
    onSubmit({ name: cleaned.slice(0, 200), url: link.slice(0, 2000) });
  };

  return (
    <form
      id="source-library-form"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="text-sm font-medium">
        {mode === "edit" ? `Edit ${subject}` : `Add ${subject}`}
      </p>
      <div className="relative h-28 overflow-hidden rounded-xl border border-app-border bg-app-muted">
        {previewUrl ? (
          <ImageThumb url={previewUrl} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-app-subtle">
            <ImageIcon size={18} />
          </span>
        )}
      </div>
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-app-fg-secondary">Name</span>
        <input
          value={name}
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setFormError(null);
          }}
          placeholder="Summer hero"
          aria-label="Name"
          className={inputClass}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-app-fg-secondary">
          {subject === "logo" ? "Logo link" : "Image link"}
        </span>
        <input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setFormError(null);
          }}
          placeholder="https://"
          spellCheck={false}
          aria-label={subject === "logo" ? "Logo link" : "Image link"}
          className={inputClass}
        />
      </label>
      {formError ? <p className="text-[12px] text-app-danger">{formError}</p> : null}
    </form>
  );
}
