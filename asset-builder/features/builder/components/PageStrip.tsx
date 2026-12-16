"use client";

import { ChevronDown, Copy, FilePlus2, Trash2 } from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import { appAlert } from "../store/uiDialogStore";

export default function PageStrip() {
  const pages = useBuilderStore((state) => state.document.pages);
  const components = useBuilderStore((state) => state.document.components);
  const activePageId = useBuilderStore((state) => state.document.activePageId);
  const pageArrangement = useBuilderStore(
    (state) => state.document.pageArrangement
  );
  const setActivePage = useBuilderStore((state) => state.setActivePage);
  const addPage = useBuilderStore((state) => state.addPage);
  const duplicatePage = useBuilderStore((state) => state.duplicatePage);
  const removePage = useBuilderStore((state) => state.removePage);

  const safePages =
    pages?.length > 0
      ? pages
      : [
          {
            id: activePageId || "page-1",
            name: "Page 1",
            components: components ?? [],
          },
        ];
  const safeActiveId = safePages.some((page) => page.id === activePageId)
    ? activePageId
    : safePages[0].id;
  const arrangement =
    pageArrangement === "horizontal" ? "horizontal" : "vertical";
  const activeIndex = Math.max(
    0,
    safePages.findIndex((page) => page.id === safeActiveId)
  );

  const iconBtnBase =
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900";

  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white/95 p-1 text-zinc-900 shadow-xl backdrop-blur">
      <label className="relative flex h-8 min-w-0 cursor-pointer items-center rounded-md pl-2.5 pr-7 hover:bg-zinc-100">
        <select
          value={safeActiveId}
          onChange={(event) => setActivePage(event.target.value)}
          className="h-7 min-w-[4.75rem] cursor-pointer appearance-none border-0 bg-transparent text-xs font-semibold tabular-nums text-zinc-900 outline-none"
          aria-label="Select page"
        >
          {safePages.map((page, index) => (
            <option
              key={page.id}
              value={page.id}
              className="bg-white text-zinc-900"
            >
              {`Page ${index + 1}`}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500"
        />
      </label>

      <span className="min-w-[2.25rem] px-1 text-center text-xs font-semibold tabular-nums text-zinc-500">
        {activeIndex + 1}/{safePages.length}
      </span>

      <div className="mx-0.5 h-5 w-px bg-zinc-200" />

      <button
        type="button"
        title={
          arrangement === "horizontal"
            ? "Add page to the right"
            : "Add page below"
        }
        onClick={() =>
          addPage(arrangement === "horizontal" ? "right" : "below")
        }
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
      >
        <FilePlus2 size={14} />
        <span>Add</span>
      </button>
      <button
        type="button"
        title="Duplicate page"
        onClick={() => duplicatePage()}
        className={iconBtnBase}
      >
        <Copy size={16} />
      </button>
      <button
        type="button"
        title="Delete page"
        onClick={async () => {
          if (safePages.length <= 1) {
            await appAlert("You need at least one page.", "Pages");
            return;
          }
          removePage(safeActiveId);
        }}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-600 transition hover:bg-zinc-100 hover:text-red-600"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}
