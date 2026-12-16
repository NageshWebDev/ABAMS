"use client";

import {
  Type,
  Image,
  MousePointer2,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import { ComponentType } from "../types";

const components: {
  type: ComponentType;
  label: string;
  icon: React.ElementType;
}[] = [
  {
    type: "text",
    label: "Text",
    icon: Type,
  },
  {
    type: "image",
    label: "Image",
    icon: Image,
  },
  {
    type: "button",
    label: "Button",
    icon: MousePointer2,
  },
];

export default function ComponentPalette() {
  const addComponent =
    useBuilderStore((state) => state.addComponent);

  return (
    <aside className="w-56 border-r border-slate-200 bg-white">
      <div className="border-b border-slate-200 p-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Components
        </h3>

        <p className="mt-1 text-xs text-slate-400">
          Add components to your asset
        </p>
      </div>

      <div className="space-y-2 p-3">
        {components.map((component) => {
          const Icon = component.icon;

          return (
            <button
              key={component.type}
              onClick={() => addComponent(component.type)}
              className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-left text-sm text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
            >
              <Icon size={18} />

              <span>{component.label}</span>

              <span className="ml-auto text-slate-300">
                +
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
