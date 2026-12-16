import type {
  BuilderComponent,
  BuilderDocument,
  BuilderPage,
  BuilderTheme,
  DocumentVariant,
  EmailBlock,
  StarterTemplate,
} from "../types";
import { deepCloneComponents, variantKey } from "../utils/variants";
import { deepClonePages } from "../utils/pages";
import { createStarterEmailBlocks } from "../utils/emailBlocks";

function canvasTheme(
  backgroundColor: string,
  contentWidth: number,
  contentHeight: number
): BuilderTheme {
  return {
    backgroundColor,
    backgroundImage: "",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundFill: "solid",
    gradientDirection: "left-right",
    gradientFrom: backgroundColor,
    gradientTo: "#38bdf8",
    contentWidth,
    contentHeight,
  };
}

function asPagedDoc(
  doc: Omit<BuilderDocument, "variants" | "pages" | "activePageId"> & {
    pages?: BuilderPage[];
    activePageId?: string;
  }
): Omit<BuilderDocument, "variants"> {
  const pageId = doc.activePageId ?? "page-1";
  const pages =
    doc.pages?.length
      ? doc.pages
      : [
          {
            id: pageId,
            name: "Page 1",
            components: deepCloneComponents(doc.components),
          },
        ];
  const activePageId = pages.some((page) => page.id === pageId)
    ? pageId
    : pages[0].id;
  const active =
    pages.find((page) => page.id === activePageId) ?? pages[0];
  return {
    ...doc,
    pages,
    activePageId,
    components: deepCloneComponents(active.components),
  };
}

function withBaseVariant(
  doc: Omit<BuilderDocument, "variants" | "pages" | "activePageId"> & {
    pages?: BuilderPage[];
    activePageId?: string;
  }
): BuilderDocument {
  const paged = asPagedDoc(doc);
  const key = variantKey(paged.region, paged.language);
  return {
    ...paged,
    variants: {
      [key]: {
        region: paged.region,
        language: paged.language,
        pages: deepClonePages(paged.pages),
        components: deepCloneComponents(paged.components),
      },
    },
  };
}

/** Overlay text/button labels onto a cloned component tree (same IDs). */
function patchCopy(
  components: BuilderComponent[],
  patches: Record<string, string>
): BuilderComponent[] {
  const cloned = deepCloneComponents(components);
  const result: BuilderComponent[] = [];

  for (const component of cloned) {
    const text = patches[component.id];
    if (!text) {
      result.push(component);
      continue;
    }

    if (component.type === "text") {
      result.push({
        id: component.id,
        type: "text",
        layout: component.layout,
        props: { ...component.props, text },
      });
      continue;
    }

    if (component.type === "button") {
      result.push({
        id: component.id,
        type: "button",
        layout: component.layout,
        props: { ...component.props, text },
      });
      continue;
    }

    result.push(component);
  }

  return result;
}

function withLocalizedVariants(
  doc: Omit<BuilderDocument, "variants" | "pages" | "activePageId"> & {
    pages?: BuilderPage[];
    activePageId?: string;
  },
  extras: {
    region: string;
    language: string;
    patches: Record<string, string>;
  }[]
): BuilderDocument {
  const base = withBaseVariant(doc);
  const variants: Record<string, DocumentVariant> = { ...base.variants };

  for (const extra of extras) {
    const key = variantKey(extra.region, extra.language);
    const patched = patchCopy(base.components, extra.patches);
    const pages = base.pages.map((page, index) =>
      index === 0
        ? { ...page, components: patched }
        : { ...page, components: deepCloneComponents(page.components) }
    );
    variants[key] = {
      region: extra.region,
      language: extra.language,
      pages: deepClonePages(pages),
      components: deepCloneComponents(patched),
    };
  }

  return { ...base, variants };
}

const emailPromo: BuilderDocument = withBaseVariant({
  id: "tpl-email-promo",
  name: "Summer Promo Email",
  assetType: "email",
  region: "US",
  language: "English",
  theme: canvasTheme("#f1f5f9", 600, 900),
  components: [],
  pages: [
    {
      id: "page-1",
      name: "Page 1",
      components: [],
      emailBlocks: (() => {
        const blocks = createStarterEmailBlocks() as EmailBlock[];
        return blocks.map((block) => {
          if (block.type === "header") {
            return {
              ...block,
              logoText: "Summer Co",
              backgroundColor: "#0f172a",
              textColor: "#f8fafc",
            };
          }
          if (block.type === "hero") {
            return {
              ...block,
              headline: "Summer Sale is On",
              support: "Save up to 40% on seasonal essentials. Limited time only.",
              imageSrc:
                "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=80",
              imageAlt: "Summer fashion",
              backgroundColor: "#0f172a",
              textColor: "#f8fafc",
            };
          }
          if (block.type === "text") {
            return {
              ...block,
              text: "Free shipping on orders over $50. Shop dresses, essentials, and more.",
              align: "center" as const,
              color: "#334155",
              backgroundColor: "#ffffff",
            };
          }
          if (block.type === "button") {
            return {
              ...block,
              label: "Shop the Sale",
              href: "#",
              buttonColor: "#f59e0b",
              textColor: "#0f172a",
            };
          }
          if (block.type === "footer") {
            return {
              ...block,
              text: "You received this email because you subscribed to Summer Co offers.",
              backgroundColor: "#0f172a",
              textColor: "#94a3b8",
            };
          }
          return block;
        });
      })(),
    },
  ],
  activePageId: "page-1",
});

const emailWelcome: BuilderDocument = withBaseVariant({
  id: "tpl-email-welcome",
  name: "Welcome Series",
  assetType: "email",
  region: "US",
  language: "English",
  theme: canvasTheme("#f8fafc", 600, 900),
  components: [],
  pages: [
    {
      id: "page-1",
      name: "Page 1",
      components: [],
      emailBlocks: (() => {
        const blocks = createStarterEmailBlocks() as EmailBlock[];
        return blocks.map((block) => {
          if (block.type === "header") {
            return {
              ...block,
              logoText: "Welcome",
              backgroundColor: "#2563eb",
              textColor: "#ffffff",
            };
          }
          if (block.type === "hero") {
            return {
              ...block,
              headline: "Welcome aboard",
              support: "Thanks for joining. Here’s how to get the most from your account.",
              imageSrc:
                "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80",
              imageAlt: "Team welcome",
              backgroundColor: "#ffffff",
              textColor: "#0f172a",
            };
          }
          if (block.type === "text") {
            return {
              ...block,
              text: "Explore your dashboard, set preferences, and invite teammates when you’re ready.",
              align: "left" as const,
              color: "#334155",
            };
          }
          if (block.type === "button") {
            return {
              ...block,
              label: "Get started",
              href: "#",
              buttonColor: "#2563eb",
              textColor: "#ffffff",
            };
          }
          if (block.type === "footer") {
            return {
              ...block,
              text: "Questions? Reply to this email — we’re happy to help.",
              backgroundColor: "#f1f5f9",
              textColor: "#64748b",
            };
          }
          return block;
        });
      })(),
    },
  ],
  activePageId: "page-1",
});

const flyerEvent: BuilderDocument = withBaseVariant({
  id: "tpl-flyer-event",
  name: "Event Flyer",
  assetType: "flyer",
  region: "US",
  language: "English",
  theme: canvasTheme("#fef3c7", 1080, 1350),
  components: [
    {
      id: "flyer-event-title",
      type: "text",
      layout: { x: 60, y: 80, width: 960, height: 140, zIndex: 2, rotation: 0 },
      props: {
        text: "OPEN HOUSE",
        fontSize: 72,
        color: "#78350f",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        lineHeight: 1.1,
        letterSpacing: 4,
        fontFamily: "Georgia",
      },
    },
    {
      id: "flyer-event-image",
      type: "image",
      layout: { x: 60, y: 260, width: 960, height: 520, zIndex: 1, rotation: 0 },
      props: {
        src: "https://images.unsplash.com/photo-1441986300917-64674bd600d8",
        alt: "Store interior",
        objectFit: "cover",
        objectPosition: "center",
        borderRadius: 8,
      },
    },
    {
      id: "flyer-event-detail",
      type: "text",
      layout: { x: 60, y: 820, width: 960, height: 100, zIndex: 2, rotation: 0 },
      props: {
        text: "Saturday · 10am–4pm · Main Street Flagship",
        fontSize: 28,
        color: "#92400e",
        fontWeight: "semibold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        lineHeight: 1.3,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "flyer-event-cta",
      type: "button",
      layout: { x: 340, y: 980, width: 400, height: 64, zIndex: 3, rotation: 0 },
      props: {
        text: "RSVP Now",
        href: "#",
        backgroundColor: "#78350f",
        color: "#fffbeb",
        borderRadius: 12,
        fontSize: 16,
      textDecoration: "none",
      },
    },
  ],
});

const flyerProduct: BuilderDocument = withBaseVariant({
  id: "tpl-flyer-product",
  name: "Product Spotlight Flyer",
  assetType: "flyer",
  region: "US",
  language: "English",
  theme: canvasTheme("#ffffff", 1080, 1350),
  components: [
    {
      id: "flyer-product-image",
      type: "image",
      layout: { x: 0, y: 0, width: 1080, height: 720, zIndex: 1, rotation: 0 },
      props: {
        src: "https://images.unsplash.com/photo-1445205170230-053b83016050",
        alt: "Product lifestyle",
        objectFit: "cover",
        objectPosition: "center",
        borderRadius: 0,
      },
    },
    {
      id: "flyer-product-title",
      type: "text",
      layout: { x: 60, y: 780, width: 960, height: 100, zIndex: 2, rotation: 0 },
      props: {
        text: "Crafted for every day",
        fontSize: 48,
        color: "#111827",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "left",
        lineHeight: 1.15,
        letterSpacing: 0,
        fontFamily: "Georgia",
      },
    },
    {
      id: "flyer-product-cta",
      type: "button",
      layout: { x: 60, y: 960, width: 280, height: 56, zIndex: 3, rotation: 0 },
      props: {
        text: "Explore collection",
        href: "#",
        backgroundColor: "#111827",
        color: "#ffffff",
        borderRadius: 12,
        fontSize: 16,
      textDecoration: "none",
      },
    },
  ],
});

const bannerHero: BuilderDocument = withLocalizedVariants(
  {
    id: "tpl-banner-hero",
    name: "Web Hero Banner",
    assetType: "banner",
    region: "US",
    language: "English",
    theme: canvasTheme("#1e293b", 1200, 400),
    components: [
      {
        id: "banner-hero-title",
        type: "text",
        layout: { x: 60, y: 100, width: 560, height: 100, zIndex: 2, rotation: 0 },
        props: {
          text: "New season, new looks",
          fontSize: 44,
          color: "#f8fafc",
          fontWeight: "bold",
          fontStyle: "normal",
          textDecoration: "none",
          textAlign: "left",
          lineHeight: 1.15,
          letterSpacing: 0,
          fontFamily: "Arial",
        },
      },
      {
        id: "banner-hero-cta",
        type: "button",
        layout: { x: 60, y: 240, width: 200, height: 48, zIndex: 3, rotation: 0 },
        props: {
          text: "Shop now",
          href: "#",
          backgroundColor: "#38bdf8",
          color: "#0f172a",
          borderRadius: 12,
          fontSize: 16,
        textDecoration: "none",
        },
      },
      {
        id: "banner-hero-image",
        type: "image",
        layout: { x: 700, y: 40, width: 440, height: 320, zIndex: 1, rotation: 0 },
        props: {
          src: "https://images.unsplash.com/photo-1525507119028-ed4c629a60a3",
          alt: "Hero product",
          objectFit: "cover",
          objectPosition: "center",
          borderRadius: 16,
        },
      },
    ],
  },
  [
    {
      region: "DE",
      language: "German",
      patches: {
        "banner-hero-title": "Neue Saison, neue Looks",
        "banner-hero-cta": "Jetzt shoppen",
      },
    },
    {
      region: "UK",
      language: "English",
      patches: {
        "banner-hero-title": "New season, new looks",
        "banner-hero-cta": "Shop now — UK",
      },
    },
  ]
);

const bannerSlim: BuilderDocument = withBaseVariant({
  id: "tpl-banner-slim",
  name: "Promo Strip Banner",
  assetType: "banner",
  region: "US",
  language: "English",
  theme: canvasTheme("#7c3aed", 1200, 400),
  components: [
    {
      id: "banner-slim-title",
      type: "text",
      layout: { x: 80, y: 140, width: 800, height: 70, zIndex: 2, rotation: 0 },
      props: {
        text: "Free shipping this weekend",
        fontSize: 48,
        color: "#ffffff",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "left",
        lineHeight: 1.1,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "banner-slim-cta",
      type: "button",
      layout: { x: 900, y: 160, width: 200, height: 56, zIndex: 3, rotation: 0 },
      props: {
        text: "Claim offer",
        href: "#",
        backgroundColor: "#ffffff",
        color: "#7c3aed",
        borderRadius: 12,
        fontSize: 16,
      textDecoration: "none",
      },
    },
  ],
});

const infographicStats: BuilderDocument = withBaseVariant({
  id: "tpl-infographic-stats",
  name: "Impact Stats",
  assetType: "infographic",
  region: "US",
  language: "English",
  theme: canvasTheme("#ecfdf5", 800, 2000),
  components: [
    {
      id: "info-stats-title",
      type: "text",
      layout: { x: 40, y: 60, width: 720, height: 80, zIndex: 2, rotation: 0 },
      props: {
        text: "2026 Impact at a glance",
        fontSize: 36,
        color: "#064e3b",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        lineHeight: 1.2,
        letterSpacing: 0,
        fontFamily: "Georgia",
      },
    },
    {
      id: "info-stats-1",
      type: "text",
      layout: { x: 40, y: 220, width: 720, height: 120, zIndex: 2, rotation: 0 },
      props: {
        text: "2.4M\nCustomers reached",
        fontSize: 40,
        color: "#047857",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        lineHeight: 1.25,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "info-stats-2",
      type: "text",
      layout: { x: 40, y: 420, width: 720, height: 120, zIndex: 2, rotation: 0 },
      props: {
        text: "38%\nFaster campaign launch",
        fontSize: 40,
        color: "#047857",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        lineHeight: 1.25,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "info-stats-cta",
      type: "button",
      layout: { x: 220, y: 620, width: 360, height: 56, zIndex: 3, rotation: 0 },
      props: {
        text: "Download full report",
        href: "#",
        backgroundColor: "#047857",
        color: "#ecfdf5",
        borderRadius: 12,
        fontSize: 16,
      textDecoration: "none",
      },
    },
  ],
});

const infographicSteps: BuilderDocument = withBaseVariant({
  id: "tpl-infographic-steps",
  name: "How It Works",
  assetType: "infographic",
  region: "US",
  language: "English",
  theme: canvasTheme("#f8fafc", 800, 2000),
  components: [
    {
      id: "info-steps-title",
      type: "text",
      layout: { x: 40, y: 60, width: 720, height: 70, zIndex: 2, rotation: 0 },
      props: {
        text: "How Asset Builder works",
        fontSize: 34,
        color: "#0f172a",
        fontWeight: "bold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        lineHeight: 1.2,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "info-steps-1",
      type: "text",
      layout: { x: 40, y: 200, width: 720, height: 90, zIndex: 2, rotation: 0 },
      props: {
        text: "1. Pick a template",
        fontSize: 28,
        color: "#334155",
        fontWeight: "semibold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "left",
        lineHeight: 1.3,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "info-steps-2",
      type: "text",
      layout: { x: 40, y: 320, width: 720, height: 90, zIndex: 2, rotation: 0 },
      props: {
        text: "2. Localize for each market",
        fontSize: 28,
        color: "#334155",
        fontWeight: "semibold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "left",
        lineHeight: 1.3,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
    {
      id: "info-steps-3",
      type: "text",
      layout: { x: 40, y: 440, width: 720, height: 90, zIndex: 2, rotation: 0 },
      props: {
        text: "3. Export and ship",
        fontSize: 28,
        color: "#334155",
        fontWeight: "semibold",
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "left",
        lineHeight: 1.3,
        letterSpacing: 0,
        fontFamily: "Arial",
      },
    },
  ],
});

export const starterTemplates: StarterTemplate[] = [
  {
    id: "tpl-email-promo",
    name: "Summer Promo Email",
    description: "Block-based promo email that exports as table HTML",
    category: "email",
    thumbnailColor: "#0f172a",
    document: emailPromo,
  },
  {
    id: "tpl-email-welcome",
    name: "Welcome Series",
    description: "Block-based onboarding email for new subscribers",
    category: "email",
    thumbnailColor: "#2563eb",
    document: emailWelcome,
  },
  {
    id: "tpl-flyer-event",
    name: "Event Flyer",
    description: "Warm open-house flyer with headline and details",
    category: "flyer",
    thumbnailColor: "#f59e0b",
    document: flyerEvent,
  },
  {
    id: "tpl-flyer-product",
    name: "Product Spotlight",
    description: "Full-bleed product flyer with lifestyle shot",
    category: "flyer",
    thumbnailColor: "#111827",
    document: flyerProduct,
  },
  {
    id: "tpl-banner-hero",
    name: "Web Hero Banner",
    description: "1200×400 site hero with image and CTA",
    category: "banner",
    thumbnailColor: "#1e293b",
    document: bannerHero,
  },
  {
    id: "tpl-banner-slim",
    name: "Promo Strip Banner",
    description: "Bold strip for free-shipping style offers",
    category: "banner",
    thumbnailColor: "#7c3aed",
    document: bannerSlim,
  },
  {
    id: "tpl-infographic-stats",
    name: "Impact Stats",
    description: "Tall stats layout for campaign results",
    category: "infographic",
    thumbnailColor: "#047857",
    document: infographicStats,
  },
  {
    id: "tpl-infographic-steps",
    name: "How It Works",
    description: "Simple three-step story board",
    category: "infographic",
    thumbnailColor: "#0f172a",
    document: infographicSteps,
  },
];

export function getTemplateById(id: string) {
  return starterTemplates.find((t) => t.id === id);
}
