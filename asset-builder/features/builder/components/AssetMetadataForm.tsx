"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { ChevronDown, X } from "lucide-react";

import { assetTypes } from "../assetTypes";
import type { AssetType } from "../types";
import type { AssetMetadata } from "../utils/assetMetadata";
import {
  METADATA_BUSINESS_UNITS,
  METADATA_COUNTRIES,
  METADATA_GEOS,
  METADATA_LANGUAGES,
  METADATA_PERSONAS,
  METADATA_SOLUTIONS,
  METADATA_THEMES,
  METADATA_USAGE_RIGHTS,
  METADATA_VERTICALS,
} from "../utils/assetMetadata";

function Section({
  title,
  description,
  children,
  defaultOpen = true,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="overflow-hidden rounded-xl bg-zinc-50/80 ring-1 ring-zinc-200/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-start gap-3 px-3.5 py-3.5 text-left transition hover:bg-zinc-100/80"
      >
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold tracking-tight text-zinc-900">
            {title}
          </div>
          {description ? (
            <div className="mt-0.5 text-[11px] leading-snug text-zinc-500">
              {description}
            </div>
          ) : null}
        </div>
        <span
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition group-hover:bg-white group-hover:text-zinc-600 ${
            open ? "rotate-0" : "-rotate-90"
          }`}
        >
          <ChevronDown size={16} />
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-zinc-200/60 bg-white px-3.5 py-4">
          {children}
        </div>
      )}
    </section>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-1 text-[12px] font-medium text-zinc-600">
        {label}
        {required ? (
          <span className="text-[11px] font-normal text-zinc-400" aria-hidden>
            *
          </span>
        ) : null}
      </span>
      {children}
      {hint ? (
        <span className="mt-1 block text-[11px] leading-snug text-zinc-400">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

const controlFocus =
  "outline-none transition focus:border-zinc-300 focus:ring-2 focus:ring-zinc-900/5";
const inputClass = `box-border h-10 w-full min-w-0 rounded-lg border border-zinc-200/90 bg-white px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 ${controlFocus}`;
const selectClass = `${inputClass} appearance-none pr-8`;
const areaClass = `box-border w-full min-w-0 resize-y rounded-lg border border-zinc-200/90 bg-white px-3 py-2.5 text-[13px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 ${controlFocus}`;
const readOnlyClass = `${inputClass} cursor-default border-transparent bg-zinc-50 text-zinc-500`;

export default function AssetMetadataForm({
  draft,
  errors,
  errorRef,
  onChange,
  onAddTag,
  onRemoveTag,
  onResourceTypeChange,
  lockResourceType = false,
}: {
  draft: AssetMetadata;
  errors: string[];
  errorRef?: RefObject<HTMLDivElement | null>;
  onChange: (patch: Partial<AssetMetadata>) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onResourceTypeChange?: (next: AssetType | "") => void;
  /** Asset type conversion resizes the canvas, so the projects page keeps it fixed. */
  lockResourceType?: boolean;
}) {
  const [tagInput, setTagInput] = useState("");

  return (
    <>
      {errors.length > 0 && (
        <div
          ref={errorRef}
          className="mb-4 rounded-xl bg-app-danger-soft px-3.5 py-3 text-[12px] leading-relaxed text-app-danger-soft-fg ring-1 ring-app-danger-border"
        >
          <div className="mb-1 font-medium">Fix required fields to save</div>
          {errors.map((e) => (
            <div key={e}>• {e}</div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <Section
          title="Basic information"
          description="Title, type, and discovery tags"
        >
          <Field label="Asset title" required>
            <input
              className={inputClass}
              value={draft.title}
              onChange={(e) => onChange({ title: e.target.value })}
            />
          </Field>
          <Field label="Description">
            <textarea
              rows={3}
              className={areaClass}
              value={draft.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Short summary of this asset"
            />
          </Field>
          <Field
            label="Asset / resource type"
            hint={
              lockResourceType
                ? "Open in Builder to change the asset type."
                : "Matches the builder type (toolbar badge). Changing it converts the asset."
            }
          >
            <select
              className={selectClass}
              value={draft.resourceType}
              disabled={lockResourceType}
              onChange={(e) =>
                onResourceTypeChange?.(e.target.value as AssetType | "")
              }
            >
              <option value="">Select type</option>
              {assetTypes.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tags" hint="Press Enter to add a tag">
            <div className="rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 transition focus-within:border-zinc-300 focus-within:ring-2 focus-within:ring-zinc-900/5">
              {draft.tags.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {draft.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onRemoveTag(tag)}
                      className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-200"
                      title="Remove tag"
                    >
                      {tag}
                      <X size={10} className="opacity-60" />
                    </button>
                  ))}
                </div>
              )}
              <input
                className="h-7 w-full border-0 bg-transparent px-0.5 text-[13px] text-zinc-900 outline-none placeholder:text-zinc-400"
                value={tagInput}
                placeholder="Add a tag…"
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onAddTag(tagInput);
                    setTagInput("");
                  }
                }}
              />
            </div>
          </Field>
        </Section>

        <Section
          title="Classification"
          description="Business context and audience"
          defaultOpen={false}
        >
          <Field label="Business unit">
            <select
              className={selectClass}
              value={draft.businessUnit}
              onChange={(e) => onChange({ businessUnit: e.target.value })}
            >
              <option value="">Select</option>
              {METADATA_BUSINESS_UNITS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vertical">
            <select
              className={selectClass}
              value={draft.vertical}
              onChange={(e) => onChange({ vertical: e.target.value })}
            >
              <option value="">Select</option>
              {METADATA_VERTICALS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Solution">
            <select
              className={selectClass}
              value={draft.solution}
              onChange={(e) => onChange({ solution: e.target.value })}
            >
              <option value="">Select</option>
              {METADATA_SOLUTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Role / Persona">
            <select
              className={selectClass}
              value={draft.rolePersona}
              onChange={(e) => onChange({ rolePersona: e.target.value })}
            >
              <option value="">Select</option>
              {METADATA_PERSONAS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Content theme">
            <select
              className={selectClass}
              value={draft.contentTheme}
              onChange={(e) => onChange({ contentTheme: e.target.value })}
            >
              <option value="">Select</option>
              {METADATA_THEMES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        </Section>

        <Section
          title="Localization"
          description="Language and market targeting"
        >
          <Field label="Language" required>
            <select
              className={selectClass}
              value={draft.language}
              onChange={(e) => onChange({ language: e.target.value })}
            >
              <option value="">Select language</option>
              {METADATA_LANGUAGES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="GEO">
              <select
                className={selectClass}
                value={draft.geo}
                onChange={(e) => onChange({ geo: e.target.value })}
              >
                <option value="">Select GEO</option>
                {METADATA_GEOS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Country / Market">
              <select
                className={selectClass}
                value={draft.countryMarket}
                onChange={(e) => onChange({ countryMarket: e.target.value })}
              >
                <option value="">Select market</option>
                {METADATA_COUNTRIES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Section>

        <Section
          title="Rights & lifecycle"
          description="Usage rules and campaign flags"
        >
          <Field label="Usage rights" required>
            <select
              className={selectClass}
              value={draft.usageRights}
              onChange={(e) => onChange({ usageRights: e.target.value })}
            >
              <option value="">Select usage rights</option>
              {METADATA_USAGE_RIGHTS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Expiration date">
            <input
              type="date"
              className={inputClass}
              value={draft.expirationDate}
              onChange={(e) => onChange({ expirationDate: e.target.value })}
            />
          </Field>
          <div className="flex flex-col gap-2.5 rounded-lg bg-zinc-50 px-3 py-3 ring-1 ring-zinc-100">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-zinc-700">
              <input
                type="checkbox"
                checked={draft.coBranded}
                onChange={(e) => onChange({ coBranded: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900/20"
              />
              Co-branded
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-zinc-700">
              <input
                type="checkbox"
                checked={draft.campaignAsset}
                onChange={(e) => onChange({ campaignAsset: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900/20"
              />
              Campaign asset
            </label>
          </div>
        </Section>

        <Section
          title="Publishing information"
          description="System-managed identifiers"
          defaultOpen={false}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Asset ID">
              <input className={readOnlyClass} value={draft.assetId} readOnly />
            </Field>
            <Field label="Status">
              <input className={readOnlyClass} value={draft.status} readOnly />
            </Field>
            <Field label="Created">
              <input
                className={readOnlyClass}
                value={
                  draft.createdAt
                    ? new Date(draft.createdAt).toLocaleString()
                    : ""
                }
                readOnly
              />
            </Field>
            <Field label="Last updated">
              <input
                className={readOnlyClass}
                value={
                  draft.updatedAt
                    ? new Date(draft.updatedAt).toLocaleString()
                    : ""
                }
                readOnly
              />
            </Field>
          </div>
        </Section>
      </div>
    </>
  );
}
