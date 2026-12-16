"use client";

import {
  SHAPE_PRESET_ORDER,
  SHAPE_PRESETS,
  type ShapePreset,
} from "../utils/shapePresets";
import ShapeBlock from "./ShapeBlock";

type ShapePresetPanelProps = {
  onInsert: (preset: ShapePreset) => void;
  hideHeader?: boolean;
};

export default function ShapePresetPanel({
  onInsert,
  hideHeader = false,
}: ShapePresetPanelProps) {
  return (
    <div className="flex h-full flex-col">
      {!hideHeader && (
        <div className="flex h-11 shrink-0 items-center px-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
            Shapes
          </span>
        </div>
      )}

      <div
        className={`grid grid-cols-2 gap-1.5 px-2 ${hideHeader ? "py-2" : "pb-3"}`}
      >
        {SHAPE_PRESET_ORDER.map((key) => {
          const preset = SHAPE_PRESETS[key];
          const thumbW = 56;
          const thumbH = 40;
          const scale = Math.min(
            thumbW / preset.width,
            thumbH / preset.height
          );
          const drawW = Math.max(12, Math.round(preset.width * scale));
          const drawH = Math.max(8, Math.round(preset.height * scale));

          return (
            <button
              key={key}
              type="button"
              onClick={() => onInsert(key)}
              aria-label={`Add ${preset.label}`}
              title={preset.label}
              className="group flex flex-col items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-2.5 text-center outline-none transition hover:border-zinc-300 hover:bg-zinc-50 focus-visible:border-app-accent focus-visible:ring-2 focus-visible:ring-app-accent/35 active:scale-[0.98]"
            >
              <div className="flex h-11 w-full items-center justify-center rounded-md bg-zinc-100/90">
                <div style={{ width: drawW, height: drawH }}>
                  <ShapeBlock
                    {...preset.props}
                    width={drawW}
                    height={drawH}
                  />
                </div>
              </div>
              <span className="text-[11px] font-medium text-zinc-600 transition group-hover:text-zinc-900">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
