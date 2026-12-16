"use client";

import { ArrowDown, ArrowRight } from "lucide-react";

import { useBuilderStore } from "../store/builderStore";

export default function PageOrientationControls() {
  const pageCount = useBuilderStore((state) =>
    Math.max(1, state.document.pages?.length ?? 1)
  );
  const pageArrangement = useBuilderStore(
    (state) => state.document.pageArrangement
  );
  const setPageArrangement = useBuilderStore(
    (state) => state.setPageArrangement
  );
  const arrangement =
    pageArrangement === "horizontal" ? "horizontal" : "vertical";

  if (pageCount < 2) return null;

  const iconBtnBase =
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition";

  return (
    <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-zinc-200 bg-white/95 p-1 text-zinc-900 shadow-xl backdrop-blur">
      <span className="hidden whitespace-nowrap px-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-500 lg:inline">
        Page orientation
      </span>
      <div className="mx-0.5 hidden h-5 w-px bg-zinc-200 lg:block" />
      <button
        type="button"
        title="Stack pages vertically"
        aria-label="Stack pages vertically"
        aria-pressed={arrangement === "vertical"}
        onClick={() => setPageArrangement("vertical")}
        className={`${iconBtnBase} ${
          arrangement === "vertical"
            ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
        }`}
      >
        <ArrowDown size={16} />
      </button>
      <button
        type="button"
        title="Arrange pages horizontally"
        aria-label="Arrange pages horizontally"
        aria-pressed={arrangement === "horizontal"}
        onClick={() => setPageArrangement("horizontal")}
        className={`${iconBtnBase} ${
          arrangement === "horizontal"
            ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
        }`}
      >
        <ArrowRight size={16} />
      </button>
    </div>
  );
}
