"use client";

import {
  Copy,
  ImageIcon,
  Lock,
  MousePointer2,
  Shapes,
  Type,
  Trash2,
  Unlock,
} from "lucide-react";

import type { BuilderComponent } from "../types";
import { useBuilderStore } from "../store/builderStore";
import { shapeDisplayName } from "../utils/shapePresets";

function layerLabel(component: BuilderComponent) {
  if (component.type === "text") {
    const text = component.props.text.trim();
    return text ? text.slice(0, 28) : "Text";
  }
  if (component.type === "button") {
    const text = component.props.text.trim();
    return text ? text.slice(0, 28) : "Button";
  }
  if (component.type === "shape") {
    return shapeDisplayName(component.props.shape);
  }
  return component.props.alt?.trim() || "Image";
}

function LayerIcon({ type }: { type: BuilderComponent["type"] }) {
  if (type === "text") return <Type size={14} />;
  if (type === "image") return <ImageIcon size={14} />;
  if (type === "shape") return <Shapes size={14} />;
  return <MousePointer2 size={14} />;
}

export default function LayersPanel({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const components = useBuilderStore((state) => state.document.components);
  const selectedComponentId = useBuilderStore(
    (state) => state.selectedComponentId
  );
  const selectComponent = useBuilderStore((state) => state.selectComponent);
  const duplicateComponent = useBuilderStore(
    (state) => state.duplicateComponent
  );
  const removeComponent = useBuilderStore((state) => state.removeComponent);
  const toggleLock = useBuilderStore((state) => state.toggleLock);

  const sortedComponents = [...components].sort(
    (a, b) => b.layout.zIndex - a.layout.zIndex
  );

  const body = (
    <>
      <div className="flex h-11 items-center px-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          Layers
        </span>
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto px-2 pb-3">
        {sortedComponents.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs leading-relaxed text-zinc-400">
            Add text, image, or button from the left rail.
          </p>
        ) : (
          <div className="space-y-0.5">
            {sortedComponents.map((component) => {
              const selected = component.id === selectedComponentId;
              const locked = Boolean(component.locked);

              return (
                <div
                  key={component.id}
                  onClick={() => selectComponent(component.id)}
                  className={`group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 transition ${
                    selected
                      ? "bg-app-accent text-app-accent-fg"
                      : "text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <span
                    className={
                      selected ? "text-zinc-300" : "text-zinc-400"
                    }
                  >
                    <LayerIcon type={component.type} />
                  </span>

                  <span className="flex-1 truncate text-[13px]">
                    {layerLabel(component)}
                  </span>

                  {locked && (
                    <Lock size={11} className="text-zinc-400" />
                  )}

                  <div className="hidden items-center gap-0.5 group-hover:flex">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleLock(component.id);
                      }}
                      className={`rounded p-1 ${
                        selected ? "hover:bg-zinc-700" : "hover:bg-zinc-200"
                      }`}
                      title={locked ? "Unlock" : "Lock"}
                    >
                      {locked ? <Unlock size={12} /> : <Lock size={12} />}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        duplicateComponent(component.id);
                      }}
                      className={`rounded p-1 ${
                        selected ? "hover:bg-zinc-700" : "hover:bg-zinc-200"
                      }`}
                      title="Duplicate"
                    >
                      <Copy size={12} />
                    </button>

                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        removeComponent(component.id);
                      }}
                      className={`rounded p-1 ${
                        selected
                          ? "hover:bg-zinc-700"
                          : "text-red-500 hover:bg-red-50"
                      }`}
                      title="Delete"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex h-full flex-col">{body}</div>;
  }

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-white">
      {body}
    </aside>
  );
}
