/**
 * Asset Builder — executive solution overview deck
 * Run: node presentation/build-pptx.mjs
 * Output: ../tool_solution_overview.pptx (AssetBuilder root)
 */
import PptxGenJS from "pptxgenjs";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(__dirname, "screenshots");
const outFile = path.resolve(__dirname, "../../tool_solution_overview.pptx");

const C = {
  bg: "0F1419",
  bgAlt: "161B22",
  card: "1C2330",
  cardSoft: "222A38",
  line: "2E3848",
  white: "F8FAFC",
  muted: "94A3B8",
  soft: "CBD5E1",
  accent: "38BDF8",
  accentDim: "0EA5E9",
  warn: "F59E0B",
  good: "34D399",
};

function shot(name) {
  const p = path.join(shots, name);
  return fs.existsSync(p) ? p : null;
}

function addBg(slide, pptx, dark = true) {
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: "100%",
    h: "100%",
    fill: { color: dark ? C.bg : "F4F6F8" },
  });
}

function footer(slide, pptx, n, total = 9) {
  slide.addText("Asset Builder  ·  Confidential", {
    x: 0.5,
    y: 5.15,
    w: 6,
    h: 0.25,
    fontSize: 10,
    color: C.muted,
    fontFace: "Calibri",
  });
  slide.addText(`${n} / ${total}`, {
    x: 8.6,
    y: 5.15,
    w: 0.9,
    h: 0.25,
    fontSize: 10,
    color: C.muted,
    fontFace: "Calibri",
    align: "right",
  });
}

function titleBar(slide, pptx, title, subtitle) {
  slide.addText(title, {
    x: 0.55,
    y: 0.28,
    w: 9,
    h: 0.55,
    fontSize: 26,
    bold: true,
    color: C.white,
    fontFace: "Calibri",
  });
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.55,
      y: 0.82,
      w: 9,
      h: 0.32,
      fontSize: 13,
      color: C.muted,
      fontFace: "Calibri",
    });
  }
}

async function build() {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "WIDE", width: 10, height: 5.625 });
  pptx.layout = "WIDE";
  pptx.author = "Asset Builder";
  pptx.title = "Asset Builder — Solution Overview";

  const imgTemplates = shot("01-templates.png");
  const imgBuilder = shot("03-builder.png");
  const imgExport = shot("04-export.png");
  const imgDash = shot("05-dashboard.png");

  // —— SLIDE 1: Title ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 0.12,
      h: "100%",
      fill: { color: C.accent },
    });
    s.addText("ASSET BUILDER", {
      x: 0.7,
      y: 1.55,
      w: 8.5,
      h: 0.4,
      fontSize: 14,
      bold: true,
      color: C.accent,
      fontFace: "Calibri",
      charSpacing: 4,
    });
    s.addText("Create. Localize. Ship.", {
      x: 0.7,
      y: 2.0,
      w: 8.5,
      h: 0.7,
      fontSize: 36,
      bold: true,
      color: C.white,
      fontFace: "Calibri",
    });
    s.addText(
      "A lightweight creative studio for multi-region marketing assets —\nfrom template to export — without heavy AEM overhead.",
      {
        x: 0.7,
        y: 2.85,
        w: 8,
        h: 0.7,
        fontSize: 15,
        color: C.soft,
        fontFace: "Calibri",
      }
    );
    s.addText("Solution overview  ·  Product stakeholders", {
      x: 0.7,
      y: 4.7,
      w: 8,
      h: 0.3,
      fontSize: 12,
      color: C.muted,
      fontFace: "Calibri",
    });
  }

  // —— SLIDE 2: Problem ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "Complex asset workflows slow teams down",
      "Pain points that motivated Asset Builder"
    );
    const pains = [
      {
        t: "Heavy enterprise tooling",
        d: "Traditional DAM/AEM-style workflows add overhead for everyday creative production.",
      },
      {
        t: "Slow time-to-asset",
        d: "Blank starts and fragmented tools delay the path from brief to shippable creative.",
      },
      {
        t: "Localization friction",
        d: "Adapting one design across regions and languages is repetitive and error-prone.",
      },
      {
        t: "Edit-only experiences",
        d: "Stakeholders need shippable outputs (PNG, HTML, PDF)—not just another canvas.",
      },
    ];
    pains.forEach((p, i) => {
      const y = 1.3 + i * 0.9;
      s.addShape(pptx.ShapeType.roundRect, {
        x: 0.55,
        y,
        w: 8.9,
        h: 0.78,
        fill: { color: C.card },
        rectRadius: 0.08,
      });
      s.addShape(pptx.ShapeType.ellipse, {
        x: 0.75,
        y: y + 0.24,
        w: 0.28,
        h: 0.28,
        fill: { color: C.warn },
      });
      s.addText(p.t, {
        x: 1.2,
        y: y + 0.1,
        w: 8,
        h: 0.3,
        fontSize: 15,
        bold: true,
        color: C.white,
        fontFace: "Calibri",
      });
      s.addText(p.d, {
        x: 1.2,
        y: y + 0.4,
        w: 8,
        h: 0.3,
        fontSize: 12,
        color: C.muted,
        fontFace: "Calibri",
      });
    });
    footer(s, pptx, 2);
  }

  // —— SLIDE 3: What we want to improve ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "From heavy and fragmented to guided and shippable",
      "What success looks like"
    );
    const rows = [
      ["Heavy AEM-style process", "Lightweight create → export loop"],
      ["Blank canvas friction", "Templates that jump-start production"],
      ["One-off local rewrites", "Region × language variants in one doc"],
      ["Editor without an exit", "Export-ready PNG, HTML, PDF, and more"],
    ];
    rows.forEach((r, i) => {
      const y = 1.35 + i * 0.85;
      s.addShape(pptx.ShapeType.roundRect, {
        x: 0.55,
        y,
        w: 4.0,
        h: 0.7,
        fill: { color: C.card },
        rectRadius: 0.08,
      });
      s.addText(r[0], {
        x: 0.7,
        y: y + 0.2,
        w: 3.7,
        h: 0.35,
        fontSize: 13,
        color: C.soft,
        fontFace: "Calibri",
      });
      s.addText("→", {
        x: 4.7,
        y: y + 0.18,
        w: 0.5,
        h: 0.35,
        fontSize: 18,
        bold: true,
        color: C.accent,
        fontFace: "Calibri",
        align: "center",
      });
      s.addShape(pptx.ShapeType.roundRect, {
        x: 5.35,
        y,
        w: 4.1,
        h: 0.7,
        fill: { color: "0D2A2A" },
        rectRadius: 0.08,
      });
      s.addText(r[1], {
        x: 5.5,
        y: y + 0.2,
        w: 3.8,
        h: 0.35,
        fontSize: 13,
        bold: true,
        color: C.good,
        fontFace: "Calibri",
      });
    });
    footer(s, pptx, 3);
  }

  // —— SLIDE 4: Our solution ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "One studio for marketing creatives",
      "What we built — and who it is for"
    );
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: 1.25,
      w: 4.5,
      h: 3.55,
      fill: { color: C.card },
      rectRadius: 0.1,
    });
    s.addText("Asset Builder", {
      x: 0.75,
      y: 1.45,
      w: 4,
      h: 0.35,
      fontSize: 18,
      bold: true,
      color: C.white,
      fontFace: "Calibri",
    });
    s.addText(
      "A visual workspace where marketing and creative ops teams create emails, flyers, banners, social cards, infographics, and HTML assets — then localize and export them.",
      {
        x: 0.75,
        y: 1.9,
        w: 4,
        h: 1.2,
        fontSize: 13,
        color: C.soft,
        fontFace: "Calibri",
      }
    );
    const bullets = [
      "Design, Code, and Preview in one place",
      "Templates + saved asset library",
      "Metadata before you ship",
      "Multi-format export for real handoffs",
    ];
    bullets.forEach((b, i) => {
      s.addText("▸  " + b, {
        x: 0.75,
        y: 3.2 + i * 0.35,
        w: 4,
        h: 0.32,
        fontSize: 12,
        color: C.soft,
        fontFace: "Calibri",
      });
    });
    if (imgBuilder) {
      s.addImage({
        path: imgBuilder,
        x: 5.2,
        y: 1.25,
        w: 4.4,
        h: 3.55,
        rounding: 0.06,
      });
    } else if (imgDash) {
      s.addImage({ path: imgDash, x: 5.2, y: 1.25, w: 4.4, h: 3.55 });
    }
    footer(s, pptx, 4);
  }

  // —— SLIDE 5: Visual builder ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "Visual builder turns briefs into editable creatives",
      "Core capability #1"
    );
    const steps = [
      { h: "PROBLEM", t: "Teams need a fast way to compose layout, copy, images, and CTAs without juggling disconnected tools." },
      { h: "FEATURE", t: "Canvas + layers + properties: text, image, button, and shape. Design / Code / Preview modes with undo and zoom." },
      { h: "BENEFIT", t: "One guided editor experience for each asset type — ready to localize and export." },
    ];
    steps.forEach((st, i) => {
      const x = 0.5 + i * 3.15;
      s.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 1.35,
        w: 3.0,
        h: 3.35,
        fill: { color: C.card },
        rectRadius: 0.1,
      });
      s.addText(st.h, {
        x: x + 0.2,
        y: 1.55,
        w: 2.6,
        h: 0.3,
        fontSize: 11,
        bold: true,
        color: C.accent,
        fontFace: "Calibri",
        charSpacing: 1,
      });
      s.addText(st.t, {
        x: x + 0.2,
        y: 2.0,
        w: 2.6,
        h: 2.4,
        fontSize: 14,
        color: C.soft,
        fontFace: "Calibri",
      });
    });
    footer(s, pptx, 5);
  }

  // —— SLIDE 6: Localization ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "Localization variants keep markets in one document",
      "Core capability #2 — a differentiator vs generic design tools"
    );
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: 1.3,
      w: 9.0,
      h: 3.4,
      fill: { color: C.card },
      rectRadius: 0.1,
    });
    const cols = [
      {
        t: "Before",
        d: "Separate files per market. Hard to see what changed. High risk of drift.",
      },
      {
        t: "What we built",
        d: "Region × language variants (e.g. US, UK, DE, IN) with snapshots and a clear “what changed” view vs US/English.",
      },
      {
        t: "After",
        d: "One creative, multiple locales — switch, compare, and keep shipping from the same workspace.",
      },
    ];
    cols.forEach((c, i) => {
      const x = 0.8 + i * 2.95;
      s.addText(c.t, {
        x,
        y: 1.6,
        w: 2.7,
        h: 0.4,
        fontSize: 16,
        bold: true,
        color: C.white,
        fontFace: "Calibri",
      });
      s.addText(c.d, {
        x,
        y: 2.2,
        w: 2.7,
        h: 2.0,
        fontSize: 13,
        color: C.soft,
        fontFace: "Calibri",
      });
      if (i < 2) {
        s.addText("→", {
          x: x + 2.55,
          y: 2.8,
          w: 0.4,
          h: 0.4,
          fontSize: 20,
          color: C.accent,
          fontFace: "Calibri",
        });
      }
    });
    footer(s, pptx, 6);
  }

  // —— SLIDE 7: Capabilities overview ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "Core capabilities simplify the full workflow",
      "Four more product strengths — value, not implementation"
    );
    const cards = [
      {
        t: "Starter templates",
        d: "Eight branded starters across email, flyer, banner, and infographic to cut blank-canvas time.",
      },
      {
        t: "Shippable exports",
        d: "PNG, JPG, PDF, HTML, JSON — plus email Gmail/.eml flows and Export for AI for downstream fill.",
      },
      {
        t: "Asset metadata",
        d: "Title, language, usage rights, and classification captured before export — lightweight governance.",
      },
      {
        t: "Library & reuse",
        d: "Saved creatives and image pickers keep design and library in one product story.",
      },
    ];
    cards.forEach((c, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 0.5 + col * 4.7;
      const y = 1.3 + row * 1.7;
      s.addShape(pptx.ShapeType.roundRect, {
        x,
        y,
        w: 4.45,
        h: 1.5,
        fill: { color: C.card },
        rectRadius: 0.1,
      });
      s.addShape(pptx.ShapeType.rect, {
        x,
        y,
        w: 0.1,
        h: 1.5,
        fill: { color: C.accent },
      });
      s.addText(c.t, {
        x: x + 0.35,
        y: y + 0.25,
        w: 3.9,
        h: 0.35,
        fontSize: 16,
        bold: true,
        color: C.white,
        fontFace: "Calibri",
      });
      s.addText(c.d, {
        x: x + 0.35,
        y: y + 0.7,
        w: 3.9,
        h: 0.6,
        fontSize: 12,
        color: C.soft,
        fontFace: "Calibri",
      });
    });
    footer(s, pptx, 7);
  }

  // —— SLIDE 8: Journey ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "From idea to export in one continuous path",
      "End-to-end user experience"
    );
    const steps = [
      "Choose type\nor template",
      "Design on\nthe canvas",
      "Localize\nvariants",
      "Complete\nmetadata",
      "Export &\nsave",
    ];
    steps.forEach((label, i) => {
      const x = 0.45 + i * 1.9;
      s.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 2.0,
        w: 1.7,
        h: 1.5,
        fill: { color: C.card },
        rectRadius: 0.1,
      });
      s.addShape(pptx.ShapeType.ellipse, {
        x: x + 0.6,
        y: 2.2,
        w: 0.5,
        h: 0.5,
        fill: { color: C.accentDim },
      });
      s.addText(String(i + 1), {
        x: x + 0.6,
        y: 2.28,
        w: 0.5,
        h: 0.4,
        fontSize: 14,
        bold: true,
        color: C.white,
        fontFace: "Calibri",
        align: "center",
      });
      s.addText(label, {
        x: x + 0.1,
        y: 2.85,
        w: 1.5,
        h: 0.55,
        fontSize: 12,
        color: C.soft,
        fontFace: "Calibri",
        align: "center",
      });
      if (i < steps.length - 1) {
        s.addText("→", {
          x: x + 1.55,
          y: 2.5,
          w: 0.4,
          h: 0.4,
          fontSize: 18,
          color: C.accent,
          fontFace: "Calibri",
        });
      }
    });
    s.addText(
      "Dashboard · Assets · Templates · Builder · Exports — one workspace tagline: Create · Localize · Export.",
      {
        x: 0.55,
        y: 3.85,
        w: 9,
        h: 0.35,
        fontSize: 13,
        color: C.muted,
        fontFace: "Calibri",
      }
    );
    if (imgTemplates) {
      s.addImage({
        path: imgTemplates,
        x: 1.5,
        y: 4.25,
        w: 7.0,
        h: 0.75,
      });
    }
    footer(s, pptx, 8);
  }

  // —— SLIDE 9: Value + next ——
  {
    const s = pptx.addSlide();
    addBg(s, pptx);
    titleBar(
      s,
      pptx,
      "Less friction. More shippable output.",
      "Value today — and where we can go next"
    );

    const values = [
      "Faster path from template to export",
      "Multi-region creatives without file sprawl",
      "Clearer handoffs with metadata and formats teams already use",
      "Lighter alternative to heavy enterprise asset suites for day-to-day production",
    ];
    values.forEach((v, i) => {
      const y = 1.25 + i * 0.48;
      s.addText("●   " + v, {
        x: 0.6,
        y,
        w: 8.8,
        h: 0.4,
        fontSize: 14,
        color: C.soft,
        fontFace: "Calibri",
      });
    });

    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: 3.3,
      w: 9.0,
      h: 1.5,
      fill: { color: C.card },
      rectRadius: 0.1,
    });
    s.addText("FUTURE OPPORTUNITIES  (not current product)", {
      x: 0.75,
      y: 3.45,
      w: 8.5,
      h: 0.3,
      fontSize: 11,
      bold: true,
      color: C.warn,
      fontFace: "Calibri",
      charSpacing: 1,
    });
    s.addText(
      "Brand kits & locked tokens  ·  Approval workflows  ·  Version history  ·  Collaboration / shared preview  ·  Deeper AI assist & smart resize  ·  ESP/CMS/DAM integrations  ·  Backend + roles",
      {
        x: 0.75,
        y: 3.85,
        w: 8.5,
        h: 0.7,
        fontSize: 12,
        color: C.muted,
        fontFace: "Calibri",
      }
    );
    footer(s, pptx, 9);
  }

  await pptx.writeFile({ fileName: outFile });
  console.log("Wrote", outFile);
}

build().catch((e) => {
  console.error(e);
  process.exit(1);
});
