"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FileCode2, Upload } from "lucide-react";

import { assetTypes } from "../assetTypes";
import { useBuilderStore } from "../store/builderStore";
import { useAssetMetadataStore } from "../store/assetMetadataStore";
import type { AssetType } from "../types";
import { importHtmlFilesToLibrary } from "../utils/importHtmlFiles";
import { appAlert } from "../store/uiDialogStore";

const PREVIEW: Record<
  AssetType,
  { color: string; frameClass: string }
> = {
  email: {
    color: "#2563eb",
    frameClass: "h-[72%] w-[42%]",
  },
  "email-tiles": {
    color: "#1d4ed8",
    frameClass: "h-[72%] w-[42%]",
  },
  "email-dnd": {
    color: "#2563eb",
    frameClass: "h-[72%] w-[42%]",
  },
  "email-dad": {
    color: "#b91c1c",
    frameClass: "h-[72%] w-[42%]",
  },
  flyer: {
    color: "#c2410c",
    frameClass: "h-[78%] w-[48%]",
  },
  banner: {
    color: "#0d9488",
    frameClass: "h-[28%] w-[82%]",
  },
  social: {
    color: "#7c3aed",
    frameClass: "h-[52%] w-[78%]",
  },
  infographic: {
    color: "#059669",
    frameClass: "h-[86%] w-[36%]",
  },
  html: {
    color: "#475569",
    frameClass: "h-[58%] w-[58%]",
  },
};

export default function AssetTypeSelector() {
  const router = useRouter();
  const setAssetType = useBuilderStore((state) => state.setAssetType);
  const ensureForDocument = useAssetMetadataStore(
    (state) => state.ensureForDocument
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadType, setUploadType] = useState<AssetType>("html");
  const [uploading, setUploading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const startAsset = (type: AssetType) => {
    setAssetType(type);
    const doc = useBuilderStore.getState().document;
    ensureForDocument({
      documentId: doc.id,
      title: doc.name,
      resourceType: doc.assetType,
      language: doc.language,
      region: doc.region,
    });
    router.replace(`/builder/${encodeURIComponent(doc.id)}`);
  };

  const onFilesPicked = (list: FileList | null) => {
    if (!list?.length) return;
    setSelectedFiles(Array.from(list));
  };

  const runUpload = async () => {
    if (selectedFiles.length === 0) {
      await appAlert("Choose one or more .html files first.", "Upload HTML");
      return;
    }
    setUploading(true);
    try {
      const results = await importHtmlFilesToLibrary(selectedFiles, uploadType);
      const ok = results.filter((r) => r.ok);
      const failed = results.filter((r) => !r.ok);

      if (ok.length === 0) {
        await appAlert(
          [
            "No files could be imported.",
            "",
            ...failed.map((f) => `• ${f.name}: ${f.error}`),
          ].join("\n"),
          "Upload HTML"
        );
        return;
      }

      if (failed.length > 0) {
        await appAlert(
          [
            `Imported ${ok.length} file(s). ${failed.length} failed:`,
            "",
            ...failed.map((f) => `• ${f.name}: ${f.error}`),
          ].join("\n"),
          "Upload HTML"
        );
      }

      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.push("/projects");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-app-muted">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mb-8 max-w-xl">
          <h1 className="text-2xl font-semibold tracking-tight text-app-fg sm:text-3xl">
            Create an asset
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-app-muted-fg sm:text-[15px]">
            Choose a format to open a blank canvas, or upload HTML into the
            library.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assetTypes.map((asset) => {
            const Icon = asset.icon;
            const preview = PREVIEW[asset.type] ?? {
              color: "#64748b",
              frameClass: "h-[58%] w-[58%]",
            };

            return (
              <button
                key={asset.type}
                type="button"
                onClick={() => startAsset(asset.type)}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-app-border bg-app-surface text-left shadow-sm outline-none transition duration-200 hover:-translate-y-0.5 hover:border-app-border-strong hover:shadow-md focus-visible:border-app-accent focus-visible:ring-2 focus-visible:ring-app-accent/35"
              >
                <div
                  className="relative flex h-28 shrink-0 items-center justify-center overflow-hidden sm:h-32"
                  style={{ backgroundColor: preview.color }}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-white/10" />
                  <div
                    className={`relative rounded-md border border-white/25 bg-app-surface/15 shadow-lg backdrop-blur-[2px] ${preview.frameClass}`}
                  />
                  <div className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg bg-black/20 text-white ring-1 ring-white/20 backdrop-blur-sm">
                    <Icon size={16} />
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-1.5 px-3.5 pb-3.5 pt-3">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-app-subtle">
                    {asset.width} × {asset.height}px
                  </span>
                  <div className="min-h-[2.75rem]">
                    <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-app-fg">
                      <span>{asset.name}</span>
                      {asset.beta ? (
                        <span className="rounded-full bg-app-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-app-accent-soft-fg">
                          Beta
                        </span>
                      ) : null}
                    </h2>
                    <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-app-muted-fg">
                      {asset.description}
                    </p>
                  </div>

                  <div className="mt-auto flex items-center justify-end pt-1">
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-app-subtle transition group-hover:text-app-fg">
                      Start blank
                      <ArrowRight
                        size={13}
                        className="transition group-hover:translate-x-0.5"
                      />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-8 rounded-2xl border border-app-border bg-app-surface p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app-muted text-app-fg-secondary">
              <FileCode2 size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-app-fg">
                Upload HTML
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-app-muted-fg">
                Import one or more `.html` files into Assets. Default type is
                HTML — change it below if needed. Best with HTML exported from
                Asset Builder.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 text-xs font-medium text-app-muted-fg">
              Resource type
              <select
                value={uploadType}
                onChange={(event) =>
                  setUploadType(event.target.value as AssetType)
                }
                className="mt-1.5 h-9 w-full rounded-md border border-app-border bg-app-surface px-2.5 text-sm text-app-fg outline-none"
              >
                {assetTypes.map((asset) => (
                  <option key={asset.type} value={asset.type}>
                    {asset.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,text/html"
                multiple
                className="hidden"
                onChange={(event) => onFilesPicked(event.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-app-border px-3 text-sm font-medium text-app-fg-secondary hover:bg-app-hover"
              >
                <Upload size={14} />
                Choose files
              </button>
              <button
                type="button"
                disabled={uploading || selectedFiles.length === 0}
                onClick={() => void runUpload()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-app-accent px-3.5 text-sm font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                {uploading
                  ? "Importing…"
                  : `Import${selectedFiles.length ? ` (${selectedFiles.length})` : ""}`}
              </button>
            </div>
          </div>

          {selectedFiles.length > 0 && (
            <ul className="mt-3 max-h-28 space-y-1 overflow-y-auto rounded-lg border border-app-border-subtle bg-app-hover/80 p-2 text-[12px] text-app-muted-fg">
              {selectedFiles.map((file) => (
                <li key={`${file.name}-${file.size}`} className="truncate px-1">
                  {file.name}
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-6 pb-4 text-center text-[12px] text-app-muted-fg">
          Or open{" "}
          <Link
            href="/projects"
            className="font-medium text-app-fg underline-offset-2 transition hover:text-app-fg hover:underline"
          >
            Projects
          </Link>{" "}
          to manage saved packages.
        </p>
      </div>
    </div>
  );
}
