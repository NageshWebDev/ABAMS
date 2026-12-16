"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

import { fetchSourceLogos } from "@/features/projects/api";
import { getProjectAssetContext } from "@/features/projects/projectAssetContext";
import { useBuilderStore } from "../store/builderStore";
import type { LibraryImageItem } from "./ImageLibraryPicker";

const fieldClass =
  "h-9 w-full rounded-lg border border-app-border bg-app-surface pr-2.5 pl-8 text-[13px] text-app-fg outline-none placeholder:text-app-subtle focus:border-app-accent focus:ring-2 focus:ring-app-accent/25";

export default function LogoLibraryPicker({
  onSelect,
}: {
  onSelect: (item: LibraryImageItem) => void;
}) {
  const assetType = useBuilderStore((state) => state.document.assetType);
  const [items, setItems] = useState<LibraryImageItem[]>([]);
  const [query, setQuery] = useState("");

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
    void fetchSourceLogos(packageId)
      .then((logos) => {
        if (cancelled) return;
        setItems(
          logos.map((logo, index) => ({
            id: `logo-${index}-${logo.url}`,
            name: logo.name,
            src: logo.url,
            thumbnailUrl: logo.url,
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [assetType]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-app-surface text-app-fg">
      <div className="space-y-2.5 px-3 pb-2 pt-3">
        <div className="flex items-baseline gap-1.5">
          <h2 className="text-sm font-semibold text-app-fg">Logos</h2>
          <span className="text-sm tabular-nums text-app-subtle">{shown.length}</span>
        </div>
        <label className="relative block">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-app-subtle"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search logos"
            className={fieldClass}
          />
        </label>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {shown.length === 0 ? (
          <p className="px-1 py-6 text-center text-[12px] text-app-subtle">
            {query.trim()
              ? "No logos match that search."
              : "No logos yet. Add them in the source folder."}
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
                    src={item.thumbnailUrl || item.src}
                    alt={item.name}
                    className="aspect-[4/3] w-full object-contain p-2"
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
    </div>
  );
}
