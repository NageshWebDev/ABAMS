"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Image as ImageIcon, Link2, Loader2, Plus, Search, Upload, X } from "lucide-react";

import { assets } from "@/mocks/assets";
import { addSourceImage, fetchSourceImages } from "@/features/projects/api";
import { getProjectAssetContext } from "@/features/projects/projectAssetContext";
import { useBuilderStore } from "../store/builderStore";
import { appAlert } from "../store/uiDialogStore";
import { probeImageUrl } from "../utils/probeImageUrl";

export type LibraryImageItem = {
  id: string;
  name: string;
  src: string;
  thumbnailUrl: string;
};

let sourceImageRevision = 0;
const sourceImageListeners = new Set<() => void>();

function refreshSourceImages() {
  sourceImageRevision += 1;
  sourceImageListeners.forEach((listener) => listener());
}

function useSourceImageRevision() {
  const [revision, setRevision] = useState(sourceImageRevision);
  useEffect(() => {
    const listener = () => setRevision(sourceImageRevision);
    sourceImageListeners.add(listener);
    return () => {
      sourceImageListeners.delete(listener);
    };
  }, []);
  return revision;
}

function useSourceLibraryImages(): LibraryImageItem[] {
  const assetType = useBuilderStore((state) => state.document.assetType);
  const revision = useSourceImageRevision();
  const [items, setItems] = useState<LibraryImageItem[]>([]);

  useEffect(() => {
    if (!assetType || assetType.startsWith("email")) {
      setItems([]);
      return;
    }
    const packageId = getProjectAssetContext()?.packageFolderId;
    if (packageId == null) {
      setItems([]);
      return;
    }
    let cancelled = false;
    void fetchSourceImages(packageId)
      .then((images) => {
        if (cancelled) return;
        setItems(
          images.map((image, index) => ({
            id: `source-${index}-${image.url}`,
            name: image.name,
            src: image.url,
            thumbnailUrl: image.url,
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [assetType, revision]);

  return items;
}

export function useImageLibraryItems(): LibraryImageItem[] {
  const sessionImages = useBuilderStore((state) => state.sessionImages);
  const components = useBuilderStore((state) => state.document.components);
  const sourceImages = useSourceLibraryImages();

  return useMemo(() => {
    const altBySrc = new Map<string, string>();
    for (const component of components) {
      if (component.type !== "image") continue;
      const alt = component.props.alt?.trim();
      if (alt) altBySrc.set(component.props.src, alt);
    }

    const session = sessionImages.map((image) => {
      const alt = altBySrc.get(image.src);
      return alt && alt !== image.name ? { ...image, name: alt } : image;
    });

    const mock = assets
      .filter((asset) => asset.type === "image")
      .map((asset) => ({
        id: asset.id,
        name: asset.name,
        src: asset.thumbnailUrl,
        thumbnailUrl: asset.thumbnailUrl,
      }));

    const seen = new Set<string>();
    const merged = [...sourceImages, ...session, ...mock].filter((item) => {
      if (seen.has(item.src)) return false;
      seen.add(item.src);
      return true;
    });
    return merged;
  }, [sessionImages, components, sourceImages]);
}

function readImageFile(file: File): Promise<{ name: string; src: string }> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Not an image file"));
      return;
    }
    const src = URL.createObjectURL(file);
    resolve({ name: file.name.replace(/\.[^.]+$/, "") || file.name, src });
  });
}

function nameFromUrl(url: string) {
  try {
    const parsed = new URL(url);
    const fileName = parsed.searchParams.get("fileName");
    if (fileName) {
      return decodeURIComponent(fileName.replace(/\.[^.]+$/, "")) || fileName;
    }
    const path = parsed.pathname;
    const base = path.split("/").filter(Boolean).pop() || "CDN image";
    return decodeURIComponent(base.replace(/\.[^.]+$/, "")) || "CDN image";
  } catch {
    return "CDN image";
  }
}

function libraryThumbSrc(item: LibraryImageItem) {
  const src = item.thumbnailUrl || item.src;
  if (
    src.startsWith("blob:") ||
    src.startsWith("data:") ||
    !/images\.unsplash\.com/i.test(src)
  ) {
    return src;
  }
  // Unsplash supports these crop params; other CDNs must use the raw URL.
  return `${src}${src.includes("?") ? "&" : "?"}auto=format&fit=crop&w=160&h=100`;
}

const POPOVER_WIDTH = 292;
const POPOVER_HEIGHT = 392;

type PreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; width: number; height: number }
  | { status: "error" };

function imageFormatLabel(url: string): string {
  const clean = url.split("?")[0]?.split("#")[0] ?? "";
  const ext = clean.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpeg" || ext === "jpg") return "JPG";
  if (["png", "gif", "webp", "svg", "avif"].includes(ext)) return ext.toUpperCase();
  return "";
}

function placeAddPopover(anchor: DOMRect, height: number) {
  const gap = 12;
  const spaceLeft = anchor.left;
  const spaceRight = window.innerWidth - anchor.right;
  const side: "left" | "right" =
    spaceRight >= POPOVER_WIDTH + gap + 8
      ? "right"
      : spaceLeft >= POPOVER_WIDTH + gap + 8
        ? "left"
        : spaceRight >= spaceLeft
          ? "right"
          : "left";
  const left =
    side === "right"
      ? Math.min(window.innerWidth - POPOVER_WIDTH - 8, anchor.right + gap)
      : Math.max(8, anchor.left - gap - POPOVER_WIDTH);
  const top = Math.max(
    8,
    Math.min(
      anchor.top + anchor.height / 2 - height / 2,
      window.innerHeight - height - 8
    )
  );
  return {
    left,
    top,
    side,
    arrow: anchor.top + anchor.height / 2 - top,
    height,
  };
}

type ImageLibraryPickerProps = {
  variant?: "light" | "dark";
  onSelect: (item: LibraryImageItem) => void;
  /** When true, upload also calls onSelect with the new item. */
  selectOnUpload?: boolean;
  /** When true, adding a CDN URL also calls onSelect (apply immediately). */
  selectOnCdnAdd?: boolean;
};

function isHttpImageUrl(value: string) {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const fieldClass =
  "h-9 w-full rounded-lg border border-app-border bg-app-surface text-[13px] text-app-fg outline-none placeholder:text-app-subtle focus:border-app-accent focus:ring-2 focus:ring-app-accent/25 disabled:opacity-60";

export default function ImageLibraryPicker({
  onSelect,
  selectOnUpload = true,
  selectOnCdnAdd = false,
}: ImageLibraryPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLFormElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const focusedOnce = useRef(false);
  const addSessionImage = useBuilderStore((state) => state.addSessionImage);
  const assetType = useBuilderStore((state) => state.document.assetType);
  const items = useImageLibraryItems();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [cdnName, setCdnName] = useState("");
  const [cdnUrl, setCdnUrl] = useState("");
  const [cdnError, setCdnError] = useState<string | null>(null);
  const [cdnLoading, setCdnLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewState>({ status: "idle" });
  const savesToSource = Boolean(assetType) && !assetType.startsWith("email");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  const closeAdd = () => {
    setAdding(false);
    setAnchor(null);
    setCdnName("");
    setCdnUrl("");
    setCdnError(null);
    setPreview({ status: "idle" });
  };

  const openAdd = () => {
    setCdnName("");
    setCdnUrl("");
    setCdnError(null);
    setPreview({ status: "idle" });
    setAdding(true);
  };

  useLayoutEffect(() => {
    if (!adding) return;
    const update = () => {
      const el = addBtnRef.current;
      if (!el) return;
      const next = el.getBoundingClientRect();
      setAnchor((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [adding]);

  useEffect(() => {
    if (!adding) {
      focusedOnce.current = false;
      return;
    }
    if (!anchor || focusedOnce.current) return;
    focusedOnce.current = true;
    urlRef.current?.focus();
  }, [adding, anchor]);

  useEffect(() => {
    if (!adding) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        target instanceof Element &&
        target.closest("[data-floating-popover]")
      ) {
        return;
      }
      if (popRef.current?.contains(target)) return;
      if (addBtnRef.current?.contains(target)) return;
      closeAdd();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAdd();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [adding]);

  useEffect(() => {
    const src = cdnUrl.trim();
    if (!adding || !isHttpImageUrl(src)) {
      setPreview((prev) => (prev.status === "idle" ? prev : { status: "idle" }));
      return;
    }
    let cancelled = false;
    setPreview({ status: "loading" });
    const timer = window.setTimeout(() => {
      void probeImageUrl(src).then(
        (size) => {
          if (!cancelled) {
            setPreview({
              status: "ready",
              width: size.width,
              height: size.height,
            });
          }
        },
        () => {
          if (!cancelled) setPreview({ status: "error" });
        }
      );
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [adding, cdnUrl]);

  const handleUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const { name, src } = await readImageFile(file);
      const entry = addSessionImage({
        name,
        src,
        thumbnailUrl: src,
      });
      if (selectOnUpload) {
        onSelect(entry);
      }
    } catch {
      await appAlert(
        "That file could not be used as an image. Try a PNG, JPG, WEBP, or SVG.",
        "Upload image"
      );
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleAddFromUrl = async () => {
    const src = cdnUrl.trim();
    const name = cdnName.trim() || (savesToSource ? "" : nameFromUrl(src));
    if (savesToSource && !name) {
      setCdnError("Enter a name for this image.");
      return;
    }
    if (!isHttpImageUrl(src)) {
      setCdnError("Enter a valid http(s) CDN link.");
      return;
    }
    if (preview.status !== "ready") {
      setCdnError("Could not load that image. Check the CDN link, or try another URL.");
      return;
    }

    setCdnError(null);
    setCdnLoading(true);
    try {
      if (savesToSource) {
        const packageId = getProjectAssetContext()?.packageFolderId;
        if (packageId == null) {
          throw new Error("Open this asset from a project folder before adding a CDN image.");
        }
        await addSourceImage(packageId, { name, url: src });
        refreshSourceImages();
      } else {
        addSessionImage({
          name,
          src,
          thumbnailUrl: src,
        });
      }
      const entry = {
        id: `cdn-${src}`,
        name,
        src,
        thumbnailUrl: src,
      };
      if (selectOnCdnAdd) {
        onSelect(entry);
      }
      closeAdd();
    } catch (err) {
      const message =
        err instanceof Error && err.message && !err.message.startsWith("Could not")
          ? err.message
          : "Could not load that image. Check the CDN link, or try another URL.";
      setCdnError(message);
    } finally {
      setCdnLoading(false);
    }
  };

  const format = imageFormatLabel(cdnUrl);
  const previewError =
    preview.status === "error"
      ? "Could not load that image. Check the CDN link, or try another URL."
      : null;
  const canSave =
    preview.status === "ready" &&
    !cdnLoading &&
    (!savesToSource || cdnName.trim() !== "");
  const namePlaceholder = isHttpImageUrl(cdnUrl)
    ? nameFromUrl(cdnUrl)
    : "Image name";

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-app-surface text-app-fg">
      <div className="space-y-2.5 px-3 pb-2 pt-3">
        <div className="flex items-baseline gap-1.5">
          <h2 className="text-sm font-semibold text-app-fg">Images</h2>
          <span className="text-sm tabular-nums text-app-subtle">{shown.length}</span>
        </div>
        {savesToSource ? null : (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void handleUpload(e.target.files)}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-app-border bg-app-surface text-[12px] font-medium text-app-fg hover:bg-app-hover"
            >
              <Upload size={13} />
              Upload image
            </button>
          </>
        )}
        <div className="flex items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-app-subtle"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search images"
              className={`${fieldClass} pr-2.5 pl-8`}
            />
          </label>
          <button
            ref={addBtnRef}
            type="button"
            title="Add image from URL"
            aria-label="Add image from URL"
            aria-expanded={adding}
            onClick={() => (adding ? closeAdd() : openAdd())}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-app-accent text-app-accent-fg shadow-sm hover:bg-app-accent-hover"
          >
            <Plus size={16} strokeWidth={2.25} />
          </button>
        </div>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {shown.length === 0 ? (
          <p className="px-1 py-6 text-center text-[12px] text-app-subtle">
            {query.trim()
              ? "No images match that search."
              : "No images yet. Add one from a CDN link."}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-x-2 gap-y-3">
            {shown.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.name}
                onClick={() => onSelect(item)}
                className="text-left"
              >
                <span className="block overflow-hidden rounded-lg bg-app-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={libraryThumbSrc(item)}
                    alt={item.name}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </span>
                <span className="mt-1 block truncate px-0.5 text-[11px] text-app-fg-secondary">
                  {item.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {adding && anchor
        ? createPortal(
            <AddImagePopover
              anchor={anchor}
              popRef={popRef}
              urlRef={urlRef}
              url={cdnUrl}
              name={cdnName}
              namePlaceholder={namePlaceholder}
              nameRequired={savesToSource}
              error={cdnError ?? previewError}
              preview={preview}
              format={format}
              canSave={canSave}
              saving={cdnLoading}
              savedLabel={
                savesToSource ? "Saved to the source file" : "Saved to your library"
              }
              onUrl={(value) => {
                setCdnUrl(value);
                if (cdnError) setCdnError(null);
              }}
              onName={(value) => {
                setCdnName(value);
                if (cdnError) setCdnError(null);
              }}
              onClose={closeAdd}
              onSave={() => void handleAddFromUrl()}
            />,
            document.body
          )
        : null}
    </div>
  );
}

function AddImagePopover({
  anchor,
  popRef,
  urlRef,
  url,
  name,
  namePlaceholder,
  nameRequired,
  error,
  preview,
  format,
  canSave,
  saving,
  savedLabel,
  onUrl,
  onName,
  onClose,
  onSave,
}: {
  anchor: DOMRect;
  popRef: RefObject<HTMLFormElement | null>;
  urlRef: RefObject<HTMLInputElement | null>;
  url: string;
  name: string;
  namePlaceholder: string;
  nameRequired: boolean;
  error: string | null;
  preview: PreviewState;
  format: string;
  canSave: boolean;
  saving: boolean;
  savedLabel: string;
  onUrl: (value: string) => void;
  onName: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const urlId = useId();
  const nameId = useId();
  const [spot, setSpot] = useState(() => placeAddPopover(anchor, POPOVER_HEIGHT));

  useLayoutEffect(() => {
    const height = popRef.current?.offsetHeight ?? POPOVER_HEIGHT;
    const next = placeAddPopover(anchor, height);
    setSpot((prev) =>
      prev.left === next.left &&
      prev.top === next.top &&
      prev.side === next.side &&
      prev.arrow === next.arrow &&
      prev.height === next.height
        ? prev
        : next
    );
  }, [anchor, error, preview.status, popRef]);

  const sizeLabel =
    preview.status === "ready"
      ? [
          preview.width > 0 && preview.height > 0
            ? `${preview.width} × ${preview.height}`
            : "",
          format,
        ]
          .filter(Boolean)
          .join(" · ")
      : "";

  return (
    <form
      ref={popRef}
      className="fixed z-[150] rounded-xl border border-app-border bg-app-surface p-3 text-app-fg shadow-xl shadow-[var(--app-shadow)]"
      data-floating-popover=""
      style={{ left: spot.left, top: spot.top, width: POPOVER_WIDTH }}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <span
        aria-hidden
        className="absolute h-2.5 w-2.5 rotate-45 border-app-border bg-app-surface"
        style={
          spot.side === "right"
            ? {
                left: -6,
                top: Math.max(14, Math.min(spot.arrow - 5, spot.height - 24)),
                borderBottomWidth: 1,
                borderLeftWidth: 1,
              }
            : {
                right: -6,
                top: Math.max(14, Math.min(spot.arrow - 5, spot.height - 24)),
                borderTopWidth: 1,
                borderRightWidth: 1,
              }
        }
      />
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-app-fg">Add image from URL</h3>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center rounded-md text-app-subtle hover:bg-app-hover hover:text-app-fg"
        >
          <X size={14} />
        </button>
      </div>
      <label className="mb-1 block text-[11px] text-app-muted-fg" htmlFor={urlId}>
        Image URL
      </label>
      <div className="relative">
        <Link2
          size={14}
          className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-app-subtle"
        />
        <input
          id={urlId}
          ref={urlRef}
          type="url"
          value={url}
          disabled={saving}
          placeholder="https://cdn.example.com/image.jpg"
          spellCheck={false}
          onChange={(event) => onUrl(event.target.value)}
          className={`${fieldClass} pr-2.5 pl-8`}
        />
      </div>
      <div className="relative mt-2 flex h-28 items-center justify-center overflow-hidden rounded-lg bg-app-muted">
        {preview.status === "ready" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url.trim()} alt="" className="h-full w-full object-contain" />
        ) : preview.status === "loading" ? (
          <Loader2 size={18} className="animate-spin text-app-subtle" />
        ) : (
          <ImageIcon size={22} className="text-app-faint" />
        )}
        {sizeLabel ? (
          <span className="absolute bottom-2 left-2 rounded-full border border-app-border bg-app-surface/95 px-2 py-0.5 text-[11px] text-app-fg-secondary shadow-sm">
            {sizeLabel}
          </span>
        ) : null}
      </div>
      <label className="mt-3 mb-1 block text-[11px] text-app-muted-fg" htmlFor={nameId}>
        Name
      </label>
      <input
        id={nameId}
        value={name}
        disabled={saving}
        placeholder={namePlaceholder}
        onChange={(event) => onName(event.target.value)}
        className={`${fieldClass} px-2.5`}
        aria-required={nameRequired}
      />
      {error ? <p className="mt-2 text-[11px] text-app-danger">{error}</p> : null}
      <div className="mt-3 flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[11px] leading-tight text-app-subtle">{savedLabel}</p>
        <button
          type="button"
          onClick={onClose}
          className="h-8 shrink-0 rounded-lg px-2 text-[12px] font-medium text-app-fg-secondary hover:bg-app-hover"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSave}
          className="h-8 shrink-0 rounded-lg bg-app-accent px-3 text-[12px] font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:cursor-default disabled:opacity-40"
        >
          {saving ? "Saving…" : "Add image"}
        </button>
      </div>
    </form>
  );
}
