import { promises as fs } from "fs";
import path from "path";

import type {
  EmailBlockTemplate,
  EmailBlockTemplateManifest,
  EmailBlockTemplateMeta,
} from "@/features/builder/blockTemplates/types";

const ROOT = path.join(
  process.cwd(),
  "features",
  "builder",
  "blockTemplates"
);
const MANIFEST_PATH = path.join(ROOT, "manifest.json");
const DATA_DIR = path.join(ROOT, "data");

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(MANIFEST_PATH);
  } catch {
    await fs.writeFile(
      MANIFEST_PATH,
      JSON.stringify({ templates: [] }, null, 2),
      "utf8"
    );
  }
}

export async function readManifest(): Promise<EmailBlockTemplateManifest> {
  await ensureDirs();
  const raw = await fs.readFile(MANIFEST_PATH, "utf8");
  const parsed = JSON.parse(raw) as EmailBlockTemplateManifest;
  if (!parsed.templates || !Array.isArray(parsed.templates)) {
    return { templates: [] };
  }
  return parsed;
}

async function writeManifest(manifest: EmailBlockTemplateManifest) {
  await ensureDirs();
  await fs.writeFile(
    MANIFEST_PATH,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );
}

function dataPathFor(file: string) {
  const safe = path.normalize(file).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = path.join(ROOT, safe);
  if (!full.startsWith(ROOT)) {
    throw new Error("Invalid template path");
  }
  return full;
}

export async function listBlockTemplates(): Promise<EmailBlockTemplate[]> {
  const manifest = await readManifest();
  const out: EmailBlockTemplate[] = [];
  for (const meta of manifest.templates) {
    try {
      const full = await readBlockTemplateFile(meta);
      out.push(full);
    } catch {
      // skip missing files
    }
  }
  return out;
}

export async function readBlockTemplateFile(
  meta: EmailBlockTemplateMeta
): Promise<EmailBlockTemplate> {
  const raw = await fs.readFile(dataPathFor(meta.file), "utf8");
  const body = JSON.parse(raw) as EmailBlockTemplate;
  return {
    ...meta,
    ...body,
    id: meta.id,
    name: body.name || meta.name,
    file: meta.file,
  };
}

export async function saveBlockTemplate(
  template: EmailBlockTemplate
): Promise<EmailBlockTemplate> {
  await ensureDirs();
  const file = template.file?.startsWith("data/")
    ? template.file
    : `data/${template.id}.json`;
  const payload: EmailBlockTemplate = {
    ...template,
    file,
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(
    dataPathFor(file),
    `${JSON.stringify(payload, null, 2)}\n`,
    "utf8"
  );

  const manifest = await readManifest();
  const meta: EmailBlockTemplateMeta = {
    id: payload.id,
    name: payload.name,
    description: payload.description,
    thumbnailUrl: payload.thumbnailUrl,
    createdAt: payload.createdAt,
    updatedAt: payload.updatedAt,
    file,
  };
  const idx = manifest.templates.findIndex((t) => t.id === payload.id);
  if (idx >= 0) manifest.templates[idx] = meta;
  else manifest.templates.push(meta);
  await writeManifest(manifest);
  return payload;
}

export async function removeBlockTemplate(id: string): Promise<boolean> {
  const manifest = await readManifest();
  const meta = manifest.templates.find((t) => t.id === id);
  if (!meta) return false;
  try {
    await fs.unlink(dataPathFor(meta.file));
  } catch {
    /* file may already be gone */
  }
  manifest.templates = manifest.templates.filter((t) => t.id !== id);
  await writeManifest(manifest);
  return true;
}
