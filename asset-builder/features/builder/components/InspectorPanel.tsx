"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  ChevronDown,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  Italic,
  Lock,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Shapes,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Unlock,
} from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import { appAlert } from "../store/uiDialogStore";
import type { BuilderComponent } from "../types";
import { isLinearShape, shapeDisplayName } from "../utils/shapePresets";
import { probeImageUrl } from "../utils/probeImageUrl";
import {
  clampPromptLimits,
  defaultPromptLimits,
  estimateBoxCapacity,
} from "../utils/promptCharLimits";
import ImageLibraryPicker from "./ImageLibraryPicker";
import { useSourceFontNames } from "./SourceFontStyles";
import SourceColorSwatches, {
  normalizeHex,
  useMatchedSourceColor,
} from "./SourceColorSwatches";

const panelBg = "bg-white";
const inputBg =
  "h-7 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";
const selectBg =
  "h-7 w-full appearance-none rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";

function layerTitle(component: BuilderComponent) {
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

function TypeIcon({ type }: { type: BuilderComponent["type"] }) {
  if (type === "text") return <Type size={14} />;
  if (type === "image") return <ImageIcon size={14} />;
  if (type === "shape") return <Shapes size={14} />;
  return <MousePointer2 size={14} />;
}

function Section({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="border-b border-zinc-100">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center gap-1 px-3 text-left"
      >
        {open ? (
          <ChevronDown size={12} className="text-zinc-400" />
        ) : (
          <ChevronRight size={12} className="text-zinc-400" />
        )}
        <span className="text-[11px] font-semibold text-zinc-900">{title}</span>
      </button>
      {open && <div className="space-y-1.5 px-3 pb-3">{children}</div>}
    </section>
  );
}

function PropRow({
  label,
  children,
  align = "center",
}: {
  label: string;
  children: ReactNode;
  align?: "center" | "start";
}) {
  return (
    <div
      className={`grid grid-cols-[72px_minmax(0,1fr)] gap-2 ${
        align === "start" ? "items-start" : "items-center"
      }`}
    >
      <span className={`truncate text-[11px] text-zinc-500 ${align === "start" ? "pt-1.5" : ""}`}>
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ColorRow({
  label,
  value,
  onPointerDown,
  onChange,
}: {
  label: string;
  value: string;
  onPointerDown: () => void;
  onChange: (value: string) => void;
}) {
  const shown = normalizeHex(value);
  const match = useMatchedSourceColor(value);
  return (
    <PropRow label={label} align="start">
      <label
        title="Click to pick a color"
        className="flex h-7 cursor-pointer items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-1.5"
      >
        <span
          className="h-4 w-4 shrink-0 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)]"
          style={{ backgroundColor: shown ?? value }}
        />
        <span className="min-w-0 flex-1 truncate text-[11px] text-zinc-700">
          {match && shown ? (
            <>
              <span>{match.name}</span>
              <span className="text-zinc-400"> · </span>
              <span className="font-mono">{shown.toUpperCase()}</span>
            </>
          ) : (
            <span className="font-mono uppercase">{shown ? shown.toUpperCase() : value}</span>
          )}
        </span>
        <input
          type="color"
          value={shown ?? "#ffffff"}
          onPointerDown={onPointerDown}
          onChange={(e) => onChange(e.target.value)}
          className="sr-only"
        />
      </label>
      <SourceColorSwatches
        value={value}
        onPick={(hex) => {
          onPointerDown();
          onChange(hex);
        }}
      />
    </PropRow>
  );
}

function FontFamilyRow({
  value,
  onChange,
}: {
  value: string;
  onChange: (fontFamily: string) => void;
}) {
  const names = useSourceFontNames(value);
  return (
    <PropRow label="Font">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={selectBg}
      >
        {names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </PropRow>
  );
}

export function InspectorPanel() {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const selectedComponentId = useBuilderStore(
    (state) => state.selectedComponentId
  );
  const component = useBuilderStore((state) =>
    state.document.components.find(
      (item) => item.id === state.selectedComponentId
    )
  );
  const updateComponent = useBuilderStore((state) => state.updateComponent);
  const updateLayout = useBuilderStore((state) => state.updateLayout);
  const checkpointHistory = useBuilderStore((state) => state.checkpointHistory);
  const duplicateComponent = useBuilderStore(
    (state) => state.duplicateComponent
  );
  const removeComponent = useBuilderStore((state) => state.removeComponent);
  const toggleLock = useBuilderStore((state) => state.toggleLock);
  const bringForward = useBuilderStore((state) => state.bringForward);
  const sendBackward = useBuilderStore((state) => state.sendBackward);
  const bringToFront = useBuilderStore((state) => state.bringToFront);
  const sendToBack = useBuilderStore((state) => state.sendToBack);

  useEffect(() => {
    if (!selectedComponentId) {
      setCollapsed(false);
    }
  }, [selectedComponentId]);

  if (!component) {
    return null;
  }

  if (collapsed) {
    return (
      <aside className="pointer-events-auto absolute right-3 top-3 z-40">
        <button
          type="button"
          title="Expand inspector"
          onClick={() => setCollapsed(false)}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 shadow-xl hover:bg-zinc-50 hover:text-zinc-900"
        >
          <PanelRightOpen size={15} />
        </button>
      </aside>
    );
  }

  const update = (props: Record<string, unknown>) =>
    updateComponent(component.id, props);

  const beginContinuousEdit = () => {
    checkpointHistory();
  };

  const updateContinuous = (props: Record<string, unknown>) =>
    updateComponent(component.id, props, { recordHistory: false });

  const locked = Boolean(component.locked);

  return (
    <aside
      className={`pointer-events-auto absolute right-2 top-2 bottom-2 z-40 flex w-[min(330px,calc(100%-1rem))] max-w-[330px] max-h-[calc(100%-1rem)] flex-col overflow-hidden rounded-xl border border-zinc-200 text-zinc-900 shadow-xl lg:w-[310px] xl:w-[330px] ${panelBg}`}
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-zinc-100 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center text-zinc-400">
            <TypeIcon type={component.type} />
          </span>
          <span className="truncate text-[12px] font-medium text-zinc-900">
            {layerTitle(component)}
          </span>
          {locked && <Lock size={12} className="shrink-0 text-zinc-400" />}
        </div>
        <IconBtn
          title={locked ? "Unlock" : "Lock"}
          onClick={() => toggleLock(component.id)}
        >
          {locked ? <Unlock size={13} /> : <Lock size={13} />}
        </IconBtn>
        <IconBtn
          title="Duplicate"
          onClick={() => duplicateComponent(component.id)}
        >
          <Copy size={13} />
        </IconBtn>
        <IconBtn
          title="Delete"
          onClick={() => removeComponent(component.id)}
        >
          <Trash2 size={13} />
        </IconBtn>
        <IconBtn title="Collapse inspector" onClick={() => setCollapsed(true)}>
          <PanelRightClose size={13} />
        </IconBtn>
      </div>

      {locked && (
        <div className="border-b border-zinc-100 px-3 py-2 text-[11px] text-amber-700">
          Layer is locked. Unlock to edit properties or move.
        </div>
      )}

      <div
        className={`thin-scroll min-h-0 flex-1 overflow-y-auto ${
          locked ? "pointer-events-none opacity-50" : ""
        }`}
      >
        <Section title="Layout">
          <div className="grid grid-cols-2 gap-1.5">
            <CompactNumber
              prefix="X"
              value={component.layout.x}
              onFocus={beginContinuousEdit}
              onChange={(value) =>
                updateLayout(
                  component.id,
                  { x: value },
                  { recordHistory: false }
                )
              }
            />
            <CompactNumber
              prefix="Y"
              value={component.layout.y}
              onFocus={beginContinuousEdit}
              onChange={(value) =>
                updateLayout(
                  component.id,
                  { y: value },
                  { recordHistory: false }
                )
              }
            />
            <CompactNumber
              prefix="W"
              value={component.layout.width}
              onFocus={beginContinuousEdit}
              onChange={(value) =>
                updateLayout(
                  component.id,
                  { width: value },
                  { recordHistory: false }
                )
              }
            />
            <CompactNumber
              prefix="H"
              value={component.layout.height}
              onFocus={beginContinuousEdit}
              onChange={(value) =>
                updateLayout(
                  component.id,
                  { height: value },
                  { recordHistory: false }
                )
              }
            />
            <CompactNumber
              prefix="R"
              value={Math.round(component.layout.rotation || 0)}
              onFocus={beginContinuousEdit}
              onChange={(value) =>
                updateLayout(
                  component.id,
                  { rotation: value },
                  { recordHistory: false }
                )
              }
            />
          </div>
        </Section>

        {component.type === "text" && (
          <Section title="Typography">
            <FontFamilyRow
              value={component.props.fontFamily}
              onChange={(fontFamily) => update({ fontFamily })}
            />

            <PropRow label="Size">
              <select
                value={component.props.fontSize}
                onChange={(e) => update({ fontSize: Number(e.target.value) })}
                className={selectBg}
              >
                {[
                  12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96,
                ].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </PropRow>

            <PropRow label="Style">
              <div className="flex gap-0.5">
                <StyleBtn
                  active={component.props.fontWeight === "bold"}
                  title="Bold"
                  onClick={() =>
                    update({
                      fontWeight:
                        component.props.fontWeight === "bold"
                          ? "normal"
                          : "bold",
                    })
                  }
                >
                  <Bold size={13} />
                </StyleBtn>
                <StyleBtn
                  active={component.props.fontStyle === "italic"}
                  title="Italic"
                  onClick={() =>
                    update({
                      fontStyle:
                        component.props.fontStyle === "italic"
                          ? "normal"
                          : "italic",
                    })
                  }
                >
                  <Italic size={13} />
                </StyleBtn>
                <StyleBtn
                  active={component.props.textDecoration === "underline"}
                  title="Underline"
                  onClick={() =>
                    update({
                      textDecoration:
                        component.props.textDecoration === "underline"
                          ? "none"
                          : "underline",
                    })
                  }
                >
                  <Underline size={13} />
                </StyleBtn>
                <StyleBtn
                  active={component.props.textDecoration === "line-through"}
                  title="Strike"
                  onClick={() =>
                    update({
                      textDecoration:
                        component.props.textDecoration === "line-through"
                          ? "none"
                          : "line-through",
                    })
                  }
                >
                  <Strikethrough size={13} />
                </StyleBtn>
              </div>
            </PropRow>

            <PropRow label="Align">
              <div className="flex gap-0.5">
                <StyleBtn
                  active={component.props.textAlign === "left"}
                  title="Left"
                  onClick={() => update({ textAlign: "left" })}
                >
                  <AlignLeft size={13} />
                </StyleBtn>
                <StyleBtn
                  active={component.props.textAlign === "center"}
                  title="Center"
                  onClick={() => update({ textAlign: "center" })}
                >
                  <AlignCenter size={13} />
                </StyleBtn>
                <StyleBtn
                  active={component.props.textAlign === "right"}
                  title="Right"
                  onClick={() => update({ textAlign: "right" })}
                >
                  <AlignRight size={13} />
                </StyleBtn>
              </div>
            </PropRow>
          </Section>
        )}

        {component.type === "text" && (
          <Section title="Content">
            <textarea
              value={component.props.text}
              onFocus={beginContinuousEdit}
              onChange={(e) => updateContinuous({ text: e.target.value })}
              rows={3}
              className="w-full resize-none rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-[11px] text-zinc-900 outline-none focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5"
              placeholder="Edit text…"
            />
          </Section>
        )}

        {(component.type === "text" || component.type === "button") && (
          <MarkAsPromptSection
            component={component}
            onUpdate={update}
          />
        )}

        {(component.type === "text" || component.type === "button") && (
          <Section title="Fill">
            {component.type === "text" && (
              <ColorRow
                label="Color"
                value={component.props.color}
                onPointerDown={beginContinuousEdit}
                onChange={(value) => updateContinuous({ color: value })}
              />
            )}
            {component.type === "button" && (
              <>
                <PropRow label="Label">
                  <input
                    value={component.props.text}
                    onFocus={beginContinuousEdit}
                    onChange={(e) =>
                      updateContinuous({ text: e.target.value })
                    }
                    className={inputBg}
                  />
                </PropRow>
                <PropRow label="Link">
                  <input
                    value={component.props.href}
                    onFocus={beginContinuousEdit}
                    onChange={(e) =>
                      updateContinuous({ href: e.target.value })
                    }
                    className={inputBg}
                  />
                </PropRow>
                <ColorRow
                  label="Fill"
                  value={
                    component.props.backgroundColor === "transparent"
                      ? "#ffffff"
                      : component.props.backgroundColor
                  }
                  onPointerDown={beginContinuousEdit}
                  onChange={(value) =>
                    updateContinuous({ backgroundColor: value })
                  }
                />
                <ColorRow
                  label="Text"
                  value={component.props.color}
                  onPointerDown={beginContinuousEdit}
                  onChange={(value) => updateContinuous({ color: value })}
                />
                <PropRow label="Style">
                  <div className="flex gap-1">
                    <StyleBtn
                      title="Underline"
                      active={
                        (component.props.textDecoration ?? "none") ===
                        "underline"
                      }
                      onClick={() =>
                        update({
                          textDecoration:
                            (component.props.textDecoration ?? "none") ===
                            "underline"
                              ? "none"
                              : "underline",
                        })
                      }
                    >
                      <Underline size={13} />
                    </StyleBtn>
                  </div>
                </PropRow>
                <PropRow label="Radius">
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={component.props.borderRadius ?? 12}
                    onFocus={beginContinuousEdit}
                    onChange={(e) =>
                      updateContinuous({
                        borderRadius: Number(e.target.value) || 0,
                      })
                    }
                    className={inputBg}
                  />
                </PropRow>
                <PropRow label="Size">
                  <input
                    type="number"
                    min={10}
                    max={72}
                    value={component.props.fontSize ?? 16}
                    onFocus={beginContinuousEdit}
                    onChange={(e) =>
                      updateContinuous({
                        fontSize: Number(e.target.value) || 16,
                      })
                    }
                    className={inputBg}
                  />
                </PropRow>
              </>
            )}
          </Section>
        )}

        {component.type === "image" && (
          <Section title="Image">
            <PropRow label="URL">
              <input
                type="url"
                value={component.props.src}
                placeholder="https://…"
                onFocus={beginContinuousEdit}
                onChange={(e) =>
                  updateContinuous({
                    src: e.target.value,
                  })
                }
                onBlur={(e) => {
                  const previous = component.props.src;
                  const next = e.target.value.trim();
                  if (!next || next === previous) {
                    if (next !== component.props.src) {
                      update({ src: next || previous });
                    }
                    return;
                  }

                  void (async () => {
                    try {
                      await probeImageUrl(next);
                      if (next !== previous) {
                        update({ src: next });
                      }
                    } catch {
                      update({ src: previous });
                      await appAlert(
                        "Could not load that image. Check the CDN link, or try another URL.",
                        "Image URL"
                      );
                    }
                  })();
                }}
                className={inputBg}
              />
            </PropRow>
            <PropRow label="Alt">
              <input
                type="text"
                value={component.props.alt}
                placeholder="Describe the image"
                onFocus={beginContinuousEdit}
                onChange={(e) =>
                  updateContinuous({
                    alt: e.target.value,
                  })
                }
                className={inputBg}
              />
            </PropRow>

            <button
              type="button"
              onClick={() => setLibraryOpen((open) => !open)}
              className="h-7 w-full rounded-md bg-app-accent text-[11px] font-medium text-app-accent-fg hover:bg-app-accent-hover"
            >
              {libraryOpen ? "Hide library" : "Replace from library"}
            </button>

            {libraryOpen && (
              <div className="pt-1">
                <ImageLibraryPicker
                  variant="light"
                  selectOnUpload
                  selectOnCdnAdd
                  onSelect={(item) => {
                    update({
                      src: item.src,
                      alt: item.name,
                    });
                    setLibraryOpen(false);
                  }}
                />
              </div>
            )}

            <PropRow label="Fit">
              <select
                value={component.props.objectFit}
                onChange={(e) => update({ objectFit: e.target.value })}
                className={selectBg}
              >
                <option value="cover">Cover</option>
                <option value="contain">Contain</option>
                <option value="fill">Fill</option>
              </select>
            </PropRow>
          </Section>
        )}

        {component.type === "shape" && (
          <Section title="Shape">
            {!isLinearShape(component.props.shape) && (
              <ColorRow
                label="Fill"
                value={
                  component.props.fill === "transparent"
                    ? "#ffffff"
                    : component.props.fill
                }
                onPointerDown={beginContinuousEdit}
                onChange={(value) => updateContinuous({ fill: value })}
              />
            )}
            <ColorRow
              label="Stroke"
              value={component.props.stroke}
              onPointerDown={beginContinuousEdit}
              onChange={(value) => updateContinuous({ stroke: value })}
            />
            <PropRow label="Width">
              <input
                type="number"
                min={0}
                max={64}
                value={component.props.strokeWidth}
                onFocus={beginContinuousEdit}
                onChange={(e) =>
                  updateContinuous({
                    strokeWidth: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={inputBg}
              />
            </PropRow>
            {isLinearShape(component.props.shape) && (
              <>
                <PropRow label="Style">
                  <select
                    value={component.props.lineStyle}
                    onChange={(e) => update({ lineStyle: e.target.value })}
                    className={selectBg}
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </PropRow>
                {component.props.shape === "arrow" && (
                  <PropRow label="Heads">
                    <select
                      value={component.props.arrowHead}
                      onChange={(e) => update({ arrowHead: e.target.value })}
                      className={selectBg}
                    >
                      <option value="none">None</option>
                      <option value="end">End</option>
                      <option value="start">Start</option>
                      <option value="both">Both</option>
                    </select>
                  </PropRow>
                )}
              </>
            )}
            {(component.props.shape === "rectangle" ||
              component.props.shape === "rounded-rectangle") && (
              <PropRow label="Radius">
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={component.props.cornerRadius}
                  onFocus={beginContinuousEdit}
                  onChange={(e) =>
                    updateContinuous({
                      cornerRadius: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className={inputBg}
                />
              </PropRow>
            )}
            <PropRow label="Opacity">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((component.props.opacity ?? 1) * 100)}
                onPointerDown={beginContinuousEdit}
                onChange={(e) =>
                  updateContinuous({
                    opacity: Number(e.target.value) / 100,
                  })
                }
                className="h-7 w-full accent-[#0d99ff]"
              />
            </PropRow>
          </Section>
        )}

        <Section title="Arrange" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1">
            <ActionBtn onClick={() => bringForward(component.id)}>
              <ArrowUpToLine size={12} />
              Forward
            </ActionBtn>
            <ActionBtn onClick={() => sendBackward(component.id)}>
              <ArrowDownToLine size={12} />
              Backward
            </ActionBtn>
            <ActionBtn onClick={() => bringToFront(component.id)}>
              <ArrowUpToLine size={12} />
              Front
            </ActionBtn>
            <ActionBtn onClick={() => sendToBack(component.id)}>
              <ArrowDownToLine size={12} />
              Back
            </ActionBtn>
          </div>
        </Section>
      </div>
    </aside>
  );
}

function MarkAsPromptSection({
  component,
  onUpdate,
}: {
  component: Extract<BuilderComponent, { type: "text" | "button" }>;
  onUpdate: (props: Record<string, unknown>) => void;
}) {
  const { layout } = component;
  const fontSize =
    component.type === "text"
      ? component.props.fontSize
      : (component.props.fontSize ?? 16);
  const lineHeight =
    component.type === "text" ? component.props.lineHeight : 1.25;
  const capacity = estimateBoxCapacity({
    width: layout.width,
    height: layout.height,
    fontSize,
    lineHeight,
  });

  const marked = Boolean(component.props.markAsPrompt);
  const limits = clampPromptLimits(
    component.props.promptMinChars ?? defaultPromptLimits(capacity).min,
    component.props.promptMaxChars ?? defaultPromptLimits(capacity).max,
    capacity
  );

  const setMarked = (enabled: boolean) => {
    if (!enabled) {
      onUpdate({
        markAsPrompt: false,
        promptMinChars: undefined,
        promptMaxChars: undefined,
      });
      return;
    }
    const defaults = defaultPromptLimits(capacity);
    onUpdate({
      markAsPrompt: true,
      promptMinChars: component.props.promptMinChars ?? defaults.min,
      promptMaxChars: component.props.promptMaxChars ?? defaults.max,
    });
  };

  const setMin = (raw: number) => {
    const next = clampPromptLimits(raw, limits.max, capacity);
    onUpdate({
      markAsPrompt: true,
      promptMinChars: next.min,
      promptMaxChars: next.max,
    });
  };

  const setMax = (raw: number) => {
    const next = clampPromptLimits(limits.min, raw, capacity);
    onUpdate({
      markAsPrompt: true,
      promptMinChars: next.min,
      promptMaxChars: next.max,
    });
  };

  return (
    <Section title="AI prompt">
      <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-zinc-900">
              Mark as prompt
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-600">
              Use this layer’s text as the AI prompt. Turn on to set how long
              the AI reply can be.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={marked}
            aria-label="Mark as prompt"
            title={marked ? "Prompt enabled" : "Prompt disabled"}
            onClick={() => setMarked(!marked)}
            className={`relative mt-0.5 h-4 w-7 shrink-0 rounded-full transition-colors duration-200 ease-out ${
              marked ? "bg-zinc-900" : "bg-zinc-300"
            }`}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute top-0.5 left-0.5 block h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out"
              style={{
                transform: marked ? "translateX(12px)" : "translateX(0px)",
              }}
            />
          </button>
        </div>

        <p
          className={`mt-2 text-[11px] font-medium ${
            marked ? "text-zinc-800" : "text-zinc-400"
          }`}
        >
          {marked ? "On — limits apply on Export for AI" : "Off — no AI limits"}
        </p>
      </div>

      {marked && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-2">
            <span className="text-[11px] text-zinc-600">Box capacity</span>
            <span className="text-[12px] font-semibold tabular-nums text-zinc-900">
              ~{capacity} characters
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="block text-[11px] font-medium text-zinc-700">
                Minimum
              </span>
              <div className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2">
                <input
                  type="number"
                  min={0}
                  max={capacity - 1}
                  value={limits.min}
                  onChange={(e) => setMin(Number(e.target.value))}
                  className="min-w-0 flex-1 border-0 bg-transparent text-[12px] tabular-nums text-zinc-900 outline-none"
                />
                <span className="shrink-0 text-[10px] text-zinc-400">chars</span>
              </div>
            </label>
            <label className="block space-y-1">
              <span className="block text-[11px] font-medium text-zinc-700">
                Maximum
              </span>
              <div className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2">
                <input
                  type="number"
                  min={1}
                  max={capacity}
                  value={limits.max}
                  onChange={(e) => setMax(Number(e.target.value))}
                  className="min-w-0 flex-1 border-0 bg-transparent text-[12px] tabular-nums text-zinc-900 outline-none"
                />
                <span className="shrink-0 text-[10px] text-zinc-400">chars</span>
              </div>
            </label>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-500">
            Keep minimum below maximum, and maximum at most {capacity}. These
            limits only affect Export for AI.
          </p>
        </div>
      )}
    </Section>
  );
}

function CompactNumber({
  prefix,
  value,
  onChange,
  onFocus,
}: {
  prefix: string;
  value: number;
  onChange: (value: number) => void;
  onFocus: () => void;
}) {
  return (
    <label className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2">
      <span className="text-[11px] text-zinc-500">{prefix}</span>
      <input
        type="number"
        value={value}
        onFocus={onFocus}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-w-0 flex-1 border-0 bg-transparent text-[11px] tabular-nums text-zinc-900 outline-none"
      />
    </label>
  );
}

function StyleBtn({
  children,
  onClick,
  title,
  active,
}: {
  children: ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-7 flex-1 items-center justify-center rounded-md transition ${
        active
          ? "bg-app-accent text-app-accent-fg"
          : "border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      }`}
    >
      {children}
    </button>
  );
}

function IconBtn({
  children,
  onClick,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
    >
      {children}
    </button>
  );
}

function ActionBtn({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 text-[11px] text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
    >
      {children}
    </button>
  );
}

export default InspectorPanel;
