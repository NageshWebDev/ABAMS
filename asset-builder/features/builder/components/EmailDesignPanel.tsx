"use client";

import { useBuilderStore } from "../store/builderStore";
import {
  clampEmailTemplateWidth,
  EMAIL_TEMPLATE_WIDTH_DEFAULT,
  EMAIL_TEMPLATE_WIDTH_MAX,
  EMAIL_TEMPLATE_WIDTH_MIN,
} from "../utils/emailBlocks";

const PRESETS = [400, 600, 800] as const;

/** Email Design tab — template width only (320–800). */
export default function EmailDesignPanel() {
  const contentWidth = useBuilderStore(
    (state) => state.document.theme.contentWidth
  );
  const setEmailTemplateWidth = useBuilderStore(
    (state) => state.setEmailTemplateWidth
  );
  const checkpointHistory = useBuilderStore((state) => state.checkpointHistory);

  const width = clampEmailTemplateWidth(contentWidth);
  const isDefault = width === EMAIL_TEMPLATE_WIDTH_DEFAULT;

  const applyWidth = (next: number) => {
    setEmailTemplateWidth(next, { recordHistory: false });
  };

  return (
    <div className="min-w-0 max-w-full space-y-4 overflow-x-hidden px-3 py-3">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
        Canvas
      </h3>

      <div className="min-w-0">
        <label className="mb-1.5 block text-xs text-zinc-500">
          Template width
        </label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={EMAIL_TEMPLATE_WIDTH_MIN}
            max={EMAIL_TEMPLATE_WIDTH_MAX}
            step={1}
            value={width}
            onFocus={() => checkpointHistory()}
            onChange={(event) =>
              applyWidth(clampEmailTemplateWidth(event.target.value))
            }
            className="box-border h-9 min-w-0 flex-1 rounded-md border border-zinc-200 px-2 text-sm"
          />
          <span className="shrink-0 text-xs text-zinc-400">px</span>
        </div>
        <p className="mt-1.5 text-[10px] leading-snug text-zinc-400">
          Sets the maximum width of the email content. 600px is recommended.
        </p>
        <div className="mt-2 grid grid-cols-3 gap-1">
          {PRESETS.map((preset) => {
            const active = width === preset;
            const recommended = preset === EMAIL_TEMPLATE_WIDTH_DEFAULT;
            return (
              <button
                key={preset}
                type="button"
                title={recommended ? "Recommended (default)" : `${preset}px`}
                onPointerDown={() => checkpointHistory()}
                onClick={() => applyWidth(preset)}
                className={`h-8 rounded-md text-[11px] font-medium tabular-nums ${
                  active
                    ? "bg-app-accent text-app-accent-fg"
                    : "bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={isDefault}
          onPointerDown={() => checkpointHistory()}
          onClick={() => applyWidth(EMAIL_TEMPLATE_WIDTH_DEFAULT)}
          className="mt-2 h-8 w-full rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:cursor-default disabled:opacity-40"
        >
          Reset to {EMAIL_TEMPLATE_WIDTH_DEFAULT}px
        </button>
      </div>
    </div>
  );
}
