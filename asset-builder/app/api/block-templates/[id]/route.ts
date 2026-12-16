import { NextResponse } from "next/server";

import {
  listBlockTemplates,
  removeBlockTemplate,
  saveBlockTemplate,
} from "@/features/builder/blockTemplates/fsStore";
import type { EmailBlockTemplate } from "@/features/builder/blockTemplates/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const templates = await listBlockTemplates();
    const hit = templates.find((t) => t.id === id);
    if (!hit) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(hit);
  } catch (error) {
    console.error("[block-templates] GET id", error);
    return NextResponse.json({ error: "Failed to load" }, { status: 500 });
  }
}

export async function PUT(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const templates = await listBlockTemplates();
    const existing = templates.find((t) => t.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const patch = (await request.json()) as Partial<
      Pick<EmailBlockTemplate, "name" | "description" | "block">
    >;
    const next: EmailBlockTemplate = {
      ...existing,
      name: patch.name?.trim() || existing.name,
      description:
        patch.description !== undefined
          ? patch.description
          : existing.description,
      block: patch.block ?? existing.block,
      updatedAt: new Date().toISOString(),
    };
    const saved = await saveBlockTemplate(next);
    return NextResponse.json(saved);
  } catch (error) {
    console.error("[block-templates] PUT", error);
    return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const ok = await removeBlockTemplate(id);
    if (!ok) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[block-templates] DELETE", error);
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
  }
}
