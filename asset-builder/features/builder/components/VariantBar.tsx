"use client";

import { useMemo } from "react";
import { Globe2 } from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import {
  getVariantChanges,
  variantKey,
} from "../utils/variants";

const variants = [
  { region: "US", language: "English", short: "US" },
  { region: "UK", language: "English", short: "UK" },
  { region: "DE", language: "German", short: "DE" },
  { region: "IN", language: "English", short: "IN" },
];

export default function VariantBar() {
  const document = useBuilderStore((state) => state.document);
  const switchVariant = useBuilderStore((state) => state.switchVariant);

  const baseComponents =
    document.variants[variantKey("US", "English")]?.components ??
    document.variants[variantKey("US", "English")]?.pages?.[0]?.components ??
    document.components;

  const activeChanges = useMemo(
    () => getVariantChanges(baseComponents, document.components),
    [baseComponents, document.components]
  );

  const isBase =
    document.region === "US" && document.language === "English";

  const variantHasChanges = (region: string, language: string) => {
    const key = variantKey(region, language);
    if (region === "US" && language === "English") return false;
    const snapshot = document.variants[key];
    if (!snapshot) return false;
    return getVariantChanges(
      baseComponents,
      snapshot.components ??
        snapshot.pages?.[0]?.components ??
        []
    ).length > 0;
  };

  return (
    <div className="border-b border-zinc-200 bg-white">
      <div className="flex h-10 items-center gap-3 px-3">
        <div className="flex items-center gap-1.5 text-zinc-400">
          <Globe2 size={14} />
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">
            Locale
          </span>
        </div>

        <div className="flex items-center rounded-lg bg-zinc-100 p-0.5">
          {variants.map((variant) => {
            const active =
              document.region === variant.region &&
              document.language === variant.language;
            const key = variantKey(variant.region, variant.language);
            const dirty = variantHasChanges(variant.region, variant.language);

            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  switchVariant(variant.region, variant.language)
                }
                title={`${variant.region} / ${variant.language}`}
                className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-white text-zinc-950 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                {variant.short}
                {dirty ? (
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="ml-auto text-[11px] text-zinc-500">
          <span className="font-medium text-zinc-700">
            {document.region}/{document.language}
          </span>
          {!isBase && (
            <span className="ml-2 text-amber-700">
              {activeChanges.length} vs US
            </span>
          )}
        </div>
      </div>

      {!isBase && activeChanges.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 bg-amber-50/80 px-3 py-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
            Changed
          </span>
          {activeChanges.slice(0, 5).map((change) => (
            <span
              key={`${change.id}-${change.label}`}
              className="rounded-md bg-white px-1.5 py-0.5 text-[10px] text-amber-950 ring-1 ring-amber-200/80"
            >
              {change.label}
            </span>
          ))}
          {activeChanges.length > 5 && (
            <span className="text-[10px] text-amber-800">
              +{activeChanges.length - 5}
            </span>
          )}
        </div>
      )}

      {!isBase && activeChanges.length === 0 && (
        <div className="border-t border-zinc-100 bg-zinc-50 px-3 py-1.5 text-[10px] text-zinc-500">
          Same as US — edit copy to localize this market.
        </div>
      )}
    </div>
  );
}
