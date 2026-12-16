"use client";

import { useState } from "react";

import { assets } from "@/mocks/assets";

import { useBuilderStore } from "../store/builderStore";
import ThemePanel from "./ThemePanel";

export default function PropertiesPanel() {
  const [libraryOpen, setLibraryOpen] = useState(false);

  const component =
    useBuilderStore((state) =>
      state.document.components.find(
        (item) =>
          item.id ===
          state.selectedComponentId
      )
    );

  const updateComponent =
    useBuilderStore(
      (state) => state.updateComponent
    );

  const updateLayout =
    useBuilderStore(
      (state) => state.updateLayout
    );

  const bringForward =
    useBuilderStore(
      (state) => state.bringForward
    );

  const sendBackward =
    useBuilderStore(
      (state) => state.sendBackward
    );

  const bringToFront =
    useBuilderStore(
      (state) => state.bringToFront
    );

  const sendToBack =
    useBuilderStore(
      (state) => state.sendToBack
    );


  if (!component) {
    return (
      <aside className="flex w-72 shrink-0 flex-col overflow-y-auto border-l border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-4 py-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
            Inspector
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Select a layer, or edit canvas theme.
          </p>
        </div>
        <div className="p-4">
          <ThemePanel />
        </div>
      </aside>
    );
  }


  return (
    <aside className="w-72 shrink-0 overflow-y-auto border-l border-zinc-200 bg-white">

      <div className="border-b border-zinc-200 px-4 py-3">

        <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          {component.type}
        </h2>

      </div>


      <div className="space-y-5 p-4">

        {/* -------------------------------- */}
        {/* Position */}
        {/* -------------------------------- */}

        <section>

          <h3 className="mb-3 text-xs font-semibold uppercase text-slate-400">
            Position
          </h3>


          <div className="grid grid-cols-2 gap-3">

            <label className="text-xs">
              X

              <input
                type="number"
                value={component.layout.x}
                onChange={(event) =>
                  updateLayout(
                    component.id,
                    {
                      x: Number(
                        event.target.value
                      ),
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>


            <label className="text-xs">
              Y

              <input
                type="number"
                value={component.layout.y}
                onChange={(event) =>
                  updateLayout(
                    component.id,
                    {
                      y: Number(
                        event.target.value
                      ),
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

          </div>

        </section>


        {/* -------------------------------- */}
        {/* Size */}
        {/* -------------------------------- */}

        <section>

          <h3 className="mb-3 text-xs font-semibold uppercase text-slate-400">
            Size
          </h3>


          <div className="grid grid-cols-2 gap-3">

            <label className="text-xs">
              Width

              <input
                type="number"
                value={component.layout.width}
                onChange={(event) =>
                  updateLayout(
                    component.id,
                    {
                      width: Number(
                        event.target.value
                      ),
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>


            <label className="text-xs">
              Height

              <input
                type="number"
                value={component.layout.height}
                onChange={(event) =>
                  updateLayout(
                    component.id,
                    {
                      height: Number(
                        event.target.value
                      ),
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

          </div>

        </section>


        {/* -------------------------------- */}
        {/* Text */}
        {/* -------------------------------- */}

        {component.type === "text" && (
          <section>

            <h3 className="mb-3 text-xs font-semibold uppercase text-slate-400">
              Typography
            </h3>


            <textarea
              value={component.props.text}
              onChange={(event) =>
                updateComponent(
                  component.id,
                  {
                    text:
                      event.target.value,
                  }
                )
              }
              className="min-h-24 w-full rounded border p-2 text-sm"
            />


            <label className="mt-3 block text-xs">
              Font Size

              <input
                type="number"
                value={
                  component.props.fontSize
                }
                onChange={(event) =>
                  updateComponent(
                    component.id,
                    {
                      fontSize: Number(
                        event.target.value
                      ),
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>


            <label className="mt-3 block text-xs">
              Color

              <input
                type="color"
                value={
                  component.props.color
                }
                onChange={(event) =>
                  updateComponent(
                    component.id,
                    {
                      color:
                        event.target.value,
                    }
                  )
                }
                className="mt-1 h-10 w-full rounded border"
              />
            </label>

          </section>
        )}


        {/* -------------------------------- */}
        {/* Image */}
        {/* -------------------------------- */}

        {component.type === "image" && (
          <section>

            <h3 className="mb-3 text-xs font-semibold uppercase text-slate-400">
              Image
            </h3>


            <label className="block text-xs">
              Image URL

              <input
                value={component.props.src}
                onChange={(event) =>
                  updateComponent(
                    component.id,
                    {
                      src:
                        event.target.value,
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

            <button
              type="button"
              onClick={() => setLibraryOpen((open) => !open)}
              className="mt-3 w-full rounded border border-slate-200 px-2 py-2 text-xs font-medium hover:bg-slate-50"
            >
              {libraryOpen ? "Hide library" : "Pick from library"}
            </button>

            {libraryOpen && (
              <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded border border-slate-200 p-2">
                {assets
                  .filter((asset) => asset.type === "image")
                  .map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        updateComponent(component.id, {
                          src: asset.thumbnailUrl,
                          alt: asset.name,
                        });
                        setLibraryOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded p-1 text-left hover:bg-slate-50"
                    >
                      <img
                        src={`${asset.thumbnailUrl}?auto=format&fit=crop&w=80&h=60`}
                        alt=""
                        className="h-10 w-14 rounded object-cover"
                      />
                      <span className="truncate text-xs text-slate-700">
                        {asset.name}
                      </span>
                    </button>
                  ))}
              </div>
            )}


            <label className="mt-3 block text-xs">
              Fit

              <select
                value={
                  component.props.objectFit
                }
                onChange={(event) =>
                  updateComponent(
                    component.id,
                    {
                      objectFit:
                        event.target.value,
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              >
                <option value="cover">
                  Cover
                </option>

                <option value="contain">
                  Contain
                </option>

                <option value="fill">
                  Fill
                </option>
              </select>
            </label>


            <label className="mt-3 block text-xs">
              Border Radius

              <input
                type="number"
                value={
                  component.props
                    .borderRadius
                }
                onChange={(event) =>
                  updateComponent(
                    component.id,
                    {
                      borderRadius:
                        Number(
                          event.target.value
                        ),
                    }
                  )
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

          </section>
        )}


        {component.type === "button" && (
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase text-slate-400">
              Button
            </h3>

            <label className="block text-xs">
              Label
              <input
                value={component.props.text}
                onChange={(event) =>
                  updateComponent(component.id, {
                    text: event.target.value,
                  })
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

            <label className="mt-3 block text-xs">
              Link (href)
              <input
                value={component.props.href}
                onChange={(event) =>
                  updateComponent(component.id, {
                    href: event.target.value,
                  })
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

            <label className="mt-3 block text-xs">
              Background
              <input
                type="color"
                value={component.props.backgroundColor}
                onChange={(event) =>
                  updateComponent(component.id, {
                    backgroundColor: event.target.value,
                  })
                }
                className="mt-1 h-10 w-full rounded border"
              />
            </label>

            <label className="mt-3 block text-xs">
              Text color
              <input
                type="color"
                value={component.props.color}
                onChange={(event) =>
                  updateComponent(component.id, {
                    color: event.target.value,
                  })
                }
                className="mt-1 h-10 w-full rounded border"
              />
            </label>

            <label className="mt-3 block text-xs">
              Radius
              <input
                type="number"
                min={0}
                max={999}
                value={component.props.borderRadius ?? 12}
                onChange={(event) =>
                  updateComponent(component.id, {
                    borderRadius: Number(event.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>

            <label className="mt-3 block text-xs">
              Font size
              <input
                type="number"
                min={10}
                max={72}
                value={component.props.fontSize ?? 16}
                onChange={(event) =>
                  updateComponent(component.id, {
                    fontSize: Number(event.target.value) || 16,
                  })
                }
                className="mt-1 w-full rounded border p-2"
              />
            </label>
          </section>
        )}


        {/* -------------------------------- */}
        {/* Layers */}
        {/* -------------------------------- */}

        <section>

          <h3 className="mb-3 text-xs font-semibold uppercase text-slate-400">
            Layer
          </h3>


          <div className="grid grid-cols-2 gap-2">

            <button
              onClick={() =>
                bringForward(
                  component.id
                )
              }
              className="rounded border px-2 py-2 text-xs hover:bg-slate-50"
            >
              Bring Forward
            </button>


            <button
              onClick={() =>
                sendBackward(
                  component.id
                )
              }
              className="rounded border px-2 py-2 text-xs hover:bg-slate-50"
            >
              Send Backward
            </button>


            <button
              onClick={() =>
                bringToFront(
                  component.id
                )
              }
              className="rounded border px-2 py-2 text-xs hover:bg-slate-50"
            >
              Bring to Front
            </button>


            <button
              onClick={() =>
                sendToBack(
                  component.id
                )
              }
              className="rounded border px-2 py-2 text-xs hover:bg-slate-50"
            >
              Send to Back
            </button>

          </div>

        </section>

      </div>

    </aside>
  );
}
