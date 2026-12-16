"use client";

import { Type, Image, MousePointer2 } from "lucide-react";

import { useBuilderStore } from "../store/builderStore";

export default function BuilderToolbar() {
  const addComponent = useBuilderStore((state) => state.addComponent);

  const tools = [
    { type: "text" as const, label: "Text", icon: Type },
    { type: "image" as const, label: "Image", icon: Image },
    { type: "button" as const, label: "Button", icon: MousePointer2 },
  ];

  return (
    <aside className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-zinc-200 bg-zinc-50 py-3">
      {tools.map((tool) => {
        const Icon = tool.icon;
        return (
          <button
            key={tool.type}
            type="button"
            title={`Add ${tool.label}`}
            onClick={() => addComponent(tool.type)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-white hover:text-zinc-950 hover:shadow-sm"
          >
            <Icon size={18} />
          </button>
        );
      })}
    </aside>
  );
}
