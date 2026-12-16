"use client";

import {
  BUTTON_PRESETS,
  type ButtonPreset,
} from "../utils/buttonPresets";

const PRESET_ORDER: ButtonPreset[] = [
  "primary",
  "secondary",
  "accent",
  "link",
];

type ButtonPresetPanelProps = {
  onInsert: (preset: ButtonPreset) => void;
  hideHeader?: boolean;
};

export default function ButtonPresetPanel({
  onInsert,
  hideHeader = false,
}: ButtonPresetPanelProps) {
  return (
    <div className="flex h-full flex-col">
      {!hideHeader && (
        <div className="flex h-11 shrink-0 items-center px-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
            Button
          </span>
        </div>
      )}

      <div className={`flex flex-col gap-2 px-2 ${hideHeader ? "py-2" : "pb-3"}`}>
        {PRESET_ORDER.map((key) => {
          const preset = BUTTON_PRESETS[key];
          const isLink = preset.props.textDecoration === "underline";

          return (
            <button
              key={key}
              type="button"
              onClick={() => onInsert(key)}
              aria-label={`Add ${preset.label} button`}
              title={`Add ${preset.label}`}
              className="group w-full rounded-xl border border-zinc-200 bg-white p-2 text-left outline-none transition hover:border-zinc-300 hover:bg-zinc-50 focus-visible:border-app-accent focus-visible:ring-2 focus-visible:ring-app-accent/35 active:scale-[0.99] active:bg-zinc-100"
            >
              <div className="flex h-11 items-center justify-center rounded-lg bg-zinc-200/90 px-2">
                <span
                  className={`inline-flex max-w-full items-center truncate ring-1 ring-black/5 ${
                    isLink
                      ? "h-auto px-0.5 text-[12px] font-medium underline underline-offset-2 ring-0"
                      : "h-8 justify-center px-3.5 text-[12px] font-semibold"
                  }`}
                  style={{
                    backgroundColor:
                      preset.props.backgroundColor === "transparent"
                        ? "transparent"
                        : preset.props.backgroundColor,
                    color: preset.props.color,
                    borderRadius: isLink
                      ? 0
                      : Math.min(preset.props.borderRadius, 999),
                    textDecoration: preset.props.textDecoration,
                  }}
                >
                  {preset.props.text}
                </span>
              </div>
              <div className="mt-1.5 px-0.5">
                <span className="block text-[11px] font-medium text-zinc-700 transition group-hover:text-zinc-900">
                  {preset.label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug text-zinc-400">
                  {preset.description}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
