"use client";

import { useEffect, useRef, useState } from "react";
import {
  Image as ImageIcon,
  Layers,
  MousePointer2,
  PanelLeftClose,
  Palette,
  Shapes,
  Stamp,
  Type,
} from "lucide-react";

import { getCanvasInsertPoint } from "../canvasInsertBridge";
import { useBuilderStore } from "../store/builderStore";
import { type ButtonPreset } from "../utils/buttonPresets";
import { notifyBuilderChromeResized } from "../utils/builderChrome";
import { type ShapePreset } from "../utils/shapePresets";
import { TEXT_PRESETS, type TextPreset } from "../utils/textPresets";
import ButtonPresetPanel from "./ButtonPresetPanel";
import ImageLibraryPicker, {
  type LibraryImageItem,
} from "./ImageLibraryPicker";
import LogoLibraryPicker from "./LogoLibraryPicker";
import LayersPanel from "./LayersPanel";
import ShapePresetPanel from "./ShapePresetPanel";
import ThemePanel from "./ThemePanel";

type LeftTab = "layers" | "design" | "text" | "image" | "logo" | "button" | "shape";

const TAB_LABEL: Record<LeftTab, string> = {
  text: "Text",
  image: "Image",
  logo: "Logo",
  button: "Button",
  shape: "Shapes",
  layers: "Layers",
  design: "Design",
};

export default function BuilderSidebar() {
  const [tab, setTab] = useState<LeftTab>("layers");
  const [panelOpen, setPanelOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const addText = useBuilderStore((state) => state.addText);
  const addImage = useBuilderStore((state) => state.addImage);
  const addButton = useBuilderStore((state) => state.addButton);
  const addShape = useBuilderStore((state) => state.addShape);

  useEffect(() => {
    requestAnimationFrame(() => notifyBuilderChromeResized());
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-floating-popover]")
      ) {
        return;
      }
      setPanelOpen(false);
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [panelOpen]);

  const selectTab = (next: LeftTab) => {
    setTab(next);
    if (!panelOpen) setPanelOpen(true);
  };

  const togglePanel = () => {
    setPanelOpen((open) => !open);
  };

  const insertText = (preset: TextPreset) => {
    const point = getCanvasInsertPoint();
    addText(preset, point ?? undefined);
    setTab("layers");
  };

  const insertImage = (item: LibraryImageItem) => {
    const point = getCanvasInsertPoint();
    addImage(item.src, item.name, point ?? undefined);
    setTab("layers");
  };

  const insertButton = (preset: ButtonPreset) => {
    const point = getCanvasInsertPoint();
    addButton(preset, point ?? undefined);
    setTab("layers");
  };

  const insertShape = (preset: ShapePreset) => {
    const point = getCanvasInsertPoint();
    addShape(preset, point ?? undefined);
    setTab("layers");
  };

  return (
    <aside
      ref={rootRef}
      className="pointer-events-auto absolute left-2 top-2 bottom-2 z-40 flex max-h-[calc(100%-1rem)] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Icon rail */}
      <div className="flex w-11 shrink-0 flex-col items-center gap-0.5 border-r border-zinc-100 bg-zinc-50/80 py-2">
        <RailBtn
          title="Add text"
          active={tab === "text" && panelOpen}
          onClick={() => selectTab("text")}
        >
          <Type size={16} />
        </RailBtn>
        <RailBtn
          title="Add image"
          active={tab === "image" && panelOpen}
          onClick={() => selectTab("image")}
        >
          <ImageIcon size={16} />
        </RailBtn>
        <RailBtn
          title="Logos"
          active={tab === "logo" && panelOpen}
          onClick={() => selectTab("logo")}
        >
          <Stamp size={16} />
        </RailBtn>
        <RailBtn
          title="Add button"
          active={tab === "button" && panelOpen}
          onClick={() => selectTab("button")}
        >
          <MousePointer2 size={16} />
        </RailBtn>
        <RailBtn
          title="Add shape"
          active={tab === "shape" && panelOpen}
          onClick={() => selectTab("shape")}
        >
          <Shapes size={16} />
        </RailBtn>

        <div className="my-1 h-px w-5 bg-zinc-200" />

        <RailBtn
          title="Layers"
          active={tab === "layers" && panelOpen}
          onClick={() => selectTab("layers")}
        >
          <Layers size={16} />
        </RailBtn>
        <RailBtn
          title="Canvas design"
          active={tab === "design" && panelOpen}
          onClick={() => selectTab("design")}
        >
          <Palette size={16} />
        </RailBtn>

        <div className="mt-auto flex flex-col items-center gap-0.5 pb-1">
          <RailBtn
            title={panelOpen ? "Hide panel" : "Show panel"}
            active={false}
            onClick={togglePanel}
          >
            <PanelLeftClose
              size={16}
              className={panelOpen ? "" : "rotate-180"}
            />
          </RailBtn>
        </div>
      </div>

      {/* Content pane */}
      {panelOpen ? (
        <div
          className={`flex w-[250px] min-w-0 flex-col overflow-hidden sm:w-[270px] xl:w-[290px] ${
            tab === "image" || tab === "logo" ? "bg-app-surface text-app-fg" : "bg-white"
          }`}
        >
          {tab === "image" || tab === "logo" ? null : (
          <div className="flex h-10 shrink-0 items-center border-b border-zinc-100 px-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              {TAB_LABEL[tab]}
            </span>
          </div>
          )}

          <div
            className={`thin-scroll min-h-0 flex-1 overflow-x-hidden ${
              tab === "image" || tab === "logo" ? "overflow-hidden" : "overflow-y-auto"
            }`}
          >
            {tab === "text" ? (
              <div className="space-y-1 px-2 py-2">
                {(Object.keys(TEXT_PRESETS) as TextPreset[]).map((key) => {
                  const preset = TEXT_PRESETS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => insertText(key)}
                      className="flex w-full flex-col items-start rounded-lg px-3 py-2.5 text-left hover:bg-zinc-100"
                    >
                      <span className="text-sm font-medium text-zinc-900">
                        + {preset.label}
                      </span>
                      <span className="mt-0.5 text-[11px] text-zinc-400">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : tab === "image" ? (
              <ImageLibraryPicker
                variant="light"
                onSelect={insertImage}
                selectOnUpload
              />
            ) : tab === "logo" ? (
              <LogoLibraryPicker onSelect={insertImage} />
            ) : tab === "button" ? (
              <ButtonPresetPanel onInsert={insertButton} hideHeader />
            ) : tab === "shape" ? (
              <ShapePresetPanel onInsert={insertShape} hideHeader />
            ) : tab === "layers" ? (
              <LayersPanel embedded />
            ) : (
              <div className="min-w-0 px-3 py-3">
                <ThemePanel />
              </div>
            )}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

function RailBtn({
  children,
  title,
  onClick,
  active,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
        active
          ? "bg-app-accent text-app-accent-fg"
          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      }`}
    >
      {children}
    </button>
  );
}
