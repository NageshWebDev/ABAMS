/**
 * Lightweight regression checks for email-tiles export / weights.
 * Run: npx tsx features/builder/utils/emailTiles.regression.ts
 */
import {
  createEmailTileStarter,
  emailTilesToHtml,
  normalizeEmailTileTree,
  setEmailTileWeight,
  siblingMinPct,
  EMAIL_TILE_MIN_WEIGHT_PCT,
} from "./emailTiles";
import type { BuilderDocument } from "../types";

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}

const two = createEmailTileStarter("two-column");
assert(two.kind === "split" && two.children.length === 2, "50/50 starter");
assert(two.kind === "split" && two.stackOnMobile === true, "stack flag");

const resized = setEmailTileWeight(two, two.kind === "split" ? two.children[0].id : "", 60);
assert(resized.kind === "split", "resized is split");
if (resized.kind === "split") {
  const a = resized.children[0].weight;
  const b = resized.children[1].weight;
  assert(Math.abs(a - 60) < 0.6, `expected ~60 got ${a}`);
  assert(Math.abs(a + b - 100) < 0.5, "weights sum ~100");
  assert(a >= EMAIL_TILE_MIN_WEIGHT_PCT - 0.01, "min floor");
  assert(b >= siblingMinPct(2) - 0.01, "sibling min");
}

const doc = {
  id: "test",
  name: "Tiles regression",
  assetType: "email-tiles",
  theme: {
    contentWidth: 600,
    contentHeight: 800,
    backgroundColor: "#f1f5f9",
  },
  pages: [
    {
      id: "page-1",
      name: "Page 1",
      components: [],
      emailTileTree: createEmailTileStarter("hero-two-col"),
    },
  ],
  activePageId: "page-1",
  components: [],
} as unknown as BuilderDocument;

const html = emailTilesToHtml(doc);
assert(html.includes("<table"), "has table");
assert(html.includes("v:roundrect") || html.includes("Shop") || html.includes("Hero"), "has content");
assert(html.includes("ab-cols-stack") || html.includes("@media"), "mobile stack css when flagged");
assert(html.includes('xmlns:v="urn:schemas-microsoft-com:vml"'), "vml xmlns");

const normalized = normalizeEmailTileTree({
  id: "s",
  kind: "split",
  direction: "row",
  weight: 100,
  children: [
    {
      id: "a",
      kind: "content",
      type: "text",
      weight: 1,
      text: "a",
      align: "left",
      fontSize: 16,
      color: "#000",
    },
    {
      id: "b",
      kind: "content",
      type: "text",
      weight: 99,
      text: "b",
      align: "left",
      fontSize: 16,
      color: "#000",
    },
  ],
});
assert(normalized.kind === "split", "norm split");
if (normalized.kind === "split") {
  assert(
    normalized.children[0].weight >= EMAIL_TILE_MIN_WEIGHT_PCT - 0.01,
    "1% bumped to min"
  );
}

console.log("emailTiles.regression: ok");
