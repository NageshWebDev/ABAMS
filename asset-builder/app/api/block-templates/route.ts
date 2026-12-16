import { NextResponse } from "next/server";

import {
  listBlockTemplates,
  readManifest,
  saveBlockTemplate,
} from "@/features/builder/blockTemplates/fsStore";
import type { EmailBlockTemplate } from "@/features/builder/blockTemplates/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("meta") === "1") {
      const manifest = await readManifest();
      return NextResponse.json(manifest);
    }
    const templates = await listBlockTemplates();
    return NextResponse.json({ templates });
  } catch (error) {
    console.error("[block-templates] GET", error);
    return NextResponse.json(
      { error: "Failed to load block templates" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as EmailBlockTemplate;
    if (!body?.id || !body?.name || !body?.block) {
      return NextResponse.json(
        { error: "id, name, and block are required" },
        { status: 400 }
      );
    }
    if (body.block.kind !== "split") {
      return NextResponse.json(
        { error: "block must be a split node" },
        { status: 400 }
      );
    }
    const saved = await saveBlockTemplate({
      ...body,
      createdAt: body.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      file: body.file || `data/${body.id}.json`,
    });
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    console.error("[block-templates] POST", error);
    return NextResponse.json(
      { error: "Failed to save block template" },
      { status: 500 }
    );
  }
}
