"use client";

import type { BackgroundFill, GradientDirection } from "../types";
import { useBuilderStore } from "../store/builderStore";
import {
  DEFAULT_GRADIENT_FROM,
  DEFAULT_GRADIENT_TO,
  resolveBackgroundFill,
  resolveGradientDirection,
  resolveGradientFrom,
  resolveGradientTo,
} from "../utils/artboardBackground";
import SourceColorSwatches, { NamedHexInput } from "./SourceColorSwatches";

/** HTML color inputs only accept #rrggbb */
function toColorInputValue(value: string) {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;

  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
    return withHash.toLowerCase();
  }

  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, a, b, c] = withHash;
    return `#${a}${a}${b}${b}${c}${c}`.toLowerCase();
  }

  return "#ffffff";
}

const FILL_OPTIONS: { id: BackgroundFill; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradient" },
];

const DIRECTION_OPTIONS: { id: GradientDirection; label: string }[] = [
  { id: "center", label: "Center" },
  { id: "left-right", label: "Left → Right" },
  { id: "right-left", label: "Right → Left" },
  { id: "corner", label: "Corner" },
];

function ColorField({
  label,
  value,
  onChange,
  onCheckpoint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onCheckpoint: () => void;
}) {
  const swatch = toColorInputValue(value || "#ffffff");

  return (
    <div className="min-w-0">
      <label className="mb-1.5 block text-xs text-zinc-500">{label}</label>
      <div className="flex min-w-0 items-center gap-2">
        <label
          className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-md border border-zinc-300 shadow-sm"
          title="Pick color"
          style={{ backgroundColor: swatch }}
        >
          <input
            type="color"
            value={swatch}
            onPointerDown={onCheckpoint}
            onChange={(event) => onChange(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>

        <NamedHexInput
          value={value}
          onFocus={onCheckpoint}
          onChange={onChange}
          onBlur={(raw) => {
            const normalized = toColorInputValue(raw);
            if (normalized !== raw.toLowerCase()) {
              onChange(normalized);
            }
          }}
          className="h-9 min-w-0 flex-1 rounded-md border border-zinc-200 px-2 text-sm"
          placeholder="#ffffff"
        />
      </div>
      <SourceColorSwatches
        value={value}
        onPick={(hex) => {
          onCheckpoint();
          onChange(hex);
        }}
      />
    </div>
  );
}

export default function ThemePanel() {
  const theme = useBuilderStore((state) => state.document.theme);
  const assetType = useBuilderStore((state) => state.document.assetType);
  const updateTheme = useBuilderStore((state) => state.updateTheme);
  const checkpointHistory = useBuilderStore(
    (state) => state.checkpointHistory
  );

  const fill = resolveBackgroundFill(theme);
  const direction = resolveGradientDirection(theme);
  const gradientFrom = resolveGradientFrom(theme);
  const gradientTo = resolveGradientTo(theme);

  return (
    <div className="min-w-0 max-w-full space-y-4 overflow-x-hidden">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
        Canvas
      </h3>

      <div className="min-w-0">
        <label className="mb-1.5 block text-xs text-zinc-500">Fill</label>
        <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
          {FILL_OPTIONS.map((option) => {
            const active = fill === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  if (option.id === "gradient") {
                    updateTheme({
                      backgroundFill: "gradient",
                      gradientDirection: direction,
                      gradientFrom:
                        theme.gradientFrom ||
                        theme.backgroundColor ||
                        DEFAULT_GRADIENT_FROM,
                      gradientTo: theme.gradientTo || DEFAULT_GRADIENT_TO,
                    });
                  } else {
                    updateTheme({ backgroundFill: "solid" });
                  }
                }}
                className={`h-8 rounded-[5px] text-xs font-medium transition ${
                  active
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {fill === "solid" ? (
        <div className="min-w-0">
          <ColorField
            label="Background color"
            value={theme.backgroundColor}
            onCheckpoint={() => checkpointHistory()}
            onChange={(value) =>
              updateTheme({ backgroundColor: value }, { recordHistory: false })
            }
          />
          <p className="mt-1.5 break-words text-[10px] leading-snug text-zinc-400">
            Applies to every page on the artboard (not the dark stage behind it).
          </p>
        </div>
      ) : (
        <div className="min-w-0 space-y-3">
          <div className="min-w-0">
            <label className="mb-1.5 block text-xs text-zinc-500">
              Direction
            </label>
            <div className="grid grid-cols-2 gap-1">
              {DIRECTION_OPTIONS.map((option) => {
                const active = direction === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() =>
                      updateTheme({ gradientDirection: option.id })
                    }
                    className={`h-8 rounded-md border text-[11px] font-medium transition ${
                      active
                        ? "border-app-accent bg-app-accent text-app-accent-fg"
                        : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <ColorField
            label="From"
            value={gradientFrom}
            onCheckpoint={() => checkpointHistory()}
            onChange={(value) =>
              updateTheme(
                {
                  gradientFrom: value,
                  backgroundColor: value,
                },
                { recordHistory: false }
              )
            }
          />

          <ColorField
            label="To"
            value={gradientTo}
            onCheckpoint={() => checkpointHistory()}
            onChange={(value) =>
              updateTheme({ gradientTo: value }, { recordHistory: false })
            }
          />

          <p className="break-words text-[10px] leading-snug text-zinc-400">
            Applies to every page on the artboard (not the dark stage behind it).
          </p>
        </div>
      )}

      <div className="min-w-0">
        <label className="mb-1.5 block text-xs text-zinc-500">
          Background image
        </label>
        <input
          value={theme.backgroundImage || ""}
          onFocus={() => checkpointHistory()}
          onChange={(event) =>
            updateTheme(
              { backgroundImage: event.target.value },
              { recordHistory: false }
            )
          }
          placeholder="https://..."
          className="box-border w-full min-w-0 max-w-full rounded-md border border-zinc-200 p-2 text-sm"
        />
      </div>

      <div className="min-w-0">
        <label className="mb-1.5 block text-xs text-zinc-500">
          Background size
        </label>
        <select
          value={theme.backgroundSize}
          onChange={(event) =>
            updateTheme({
              backgroundSize: event.target.value as
                | "cover"
                | "contain"
                | "auto",
            })
          }
          className="box-border w-full min-w-0 max-w-full rounded-md border border-zinc-200 p-2 text-sm"
        >
          <option value="cover">Cover</option>
          <option value="contain">Contain</option>
          <option value="auto">Original</option>
        </select>
      </div>

      <div className="min-w-0">
        <label className="mb-1.5 block text-xs text-zinc-500">
          Content width
        </label>
        <input
          type="number"
          min={1}
          value={theme.contentWidth}
          onFocus={() => checkpointHistory()}
          onChange={(event) =>
            updateTheme(
              { contentWidth: Math.max(1, Number(event.target.value) || 1) },
              { recordHistory: false }
            )
          }
          className="box-border w-full min-w-0 max-w-full rounded-md border border-zinc-200 p-2 text-sm"
        />
      </div>

      <div className="min-w-0">
        <label className="mb-1.5 block text-xs text-zinc-500">
          Content height
        </label>
        <input
          type="number"
          min={1}
          value={theme.contentHeight}
          onFocus={() => checkpointHistory()}
          onChange={(event) =>
            updateTheme(
              { contentHeight: Math.max(1, Number(event.target.value) || 1) },
              { recordHistory: false }
            )
          }
          className="box-border w-full min-w-0 max-w-full rounded-md border border-zinc-200 p-2 text-sm"
        />
        {assetType === "html" && (
          <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
            HTML assets can use any custom width and height.
          </p>
        )}
      </div>
    </div>
  );
}
