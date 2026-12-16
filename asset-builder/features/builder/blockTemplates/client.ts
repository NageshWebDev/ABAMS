import type {
  EmailBlockTemplate,
  EmailBlockTemplateManifest,
  EmailBlockTemplateMeta,
} from "./types";

const API = "/api/block-templates";

export async function fetchBlockTemplates(): Promise<EmailBlockTemplate[]> {
  const res = await fetch(API, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load block templates (${res.status})`);
  }
  const data = (await res.json()) as { templates: EmailBlockTemplate[] };
  return data.templates ?? [];
}

export async function fetchBlockTemplateManifest(): Promise<EmailBlockTemplateManifest> {
  const res = await fetch(`${API}?meta=1`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load template manifest (${res.status})`);
  }
  return res.json();
}

export async function createBlockTemplate(
  template: EmailBlockTemplate
): Promise<EmailBlockTemplate> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(template),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ||
        `Failed to save template (${res.status})`
    );
  }
  return res.json();
}

export async function updateBlockTemplate(
  id: string,
  patch: Partial<
    Pick<EmailBlockTemplate, "name" | "description" | "block" | "thumbnailUrl">
  >
): Promise<EmailBlockTemplate> {
  const res = await fetch(`${API}/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ||
        `Failed to update template (${res.status})`
    );
  }
  return res.json();
}

export async function deleteBlockTemplate(id: string): Promise<void> {
  const res = await fetch(`${API}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ||
        `Failed to delete template (${res.status})`
    );
  }
}

export type { EmailBlockTemplate, EmailBlockTemplateMeta };
