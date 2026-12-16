import type {
  BuilderComponent,
  BuilderDocument,
  BuilderTheme,
  TextProps,
} from "../types";
import { createDefaultMetadata } from "../utils/assetMetadata";
import { deepCloneComponents, variantKey } from "../utils/variants";
import { deepClonePages } from "../utils/pages";
import { useAssetMetadataStore } from "../store/assetMetadataStore";
import { useSavedDocumentsStore } from "../store/savedDocumentsStore";

/** Recreated from Downloads/final.html for the Assets library (Design mode). */
export const LENOVO_EMAIL_ASSET_ID = "seed-final-lenovo-email";

const CDN =
  "https://navigator-dev.lenovo.com/templatehub/blob/getFile?containerName=htmldata&fileName=";

const file = (name: string) => `${CDN}${name}`;

const W = 600;
const H = 2400;

const TEXT_BASE: Omit<TextProps, "text" | "fontSize" | "color"> = {
  fontWeight: "normal",
  fontStyle: "normal",
  textDecoration: "none",
  textAlign: "left",
  lineHeight: 1.25,
  letterSpacing: -0.3,
  fontFamily: "Arial",
};

function text(
  id: string,
  layout: { x: number; y: number; width: number; height: number; zIndex: number },
  props: Partial<TextProps> & Pick<TextProps, "text" | "fontSize" | "color">
): BuilderComponent {
  return {
    id,
    type: "text",
    layout: { ...layout, rotation: 0 },
    props: { ...TEXT_BASE, ...props },
  };
}

function image(
  id: string,
  layout: { x: number; y: number; width: number; height: number; zIndex: number },
  src: string,
  alt: string,
  objectFit: "cover" | "contain" | "fill" = "contain"
): BuilderComponent {
  return {
    id,
    type: "image",
    layout: { ...layout, rotation: 0 },
    props: {
      src,
      alt,
      objectFit,
      objectPosition: "center",
      borderRadius: 0,
    },
  };
}

function rect(
  id: string,
  layout: { x: number; y: number; width: number; height: number; zIndex: number },
  fill: string,
  cornerRadius = 0,
  opacity = 1
): BuilderComponent {
  return {
    id,
    type: "shape",
    layout: { ...layout, rotation: 0 },
    props: {
      shape: cornerRadius > 0 ? "rounded-rectangle" : "rectangle",
      fill,
      stroke: "transparent",
      strokeWidth: 0,
      opacity,
      cornerRadius,
      lineStyle: "solid",
      arrowHead: "none",
    },
  };
}

function theme(): BuilderTheme {
  return {
    backgroundColor: "#ffffff",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundFill: "solid",
    contentWidth: W,
    contentHeight: H,
  };
}

/**
 * Approximate absolute-layer recreation of the Lenovo email in final.html.
 * Flex/grid sections are flattened onto a 600×2400 Design canvas.
 */
export function createLenovoEmailDocument(): BuilderDocument {
  const pageId = "page-1";
  let z = 1;
  const nextZ = () => z++;

  // Section anchors (approximate from final.html CSS heights)
  const heroY = 0;
  const introY = 388;
  const benefitsY = 460;
  const techY = 844;
  const specsIntroY = 1264;
  const productY = 1424;
  const servicesY = 2000;
  const footerY = 2180;

  const components: BuilderComponent[] = [
    // —— Hero ——
    image(
      "email-hero-bg",
      { x: 0, y: heroY, width: W, height: 388, zIndex: nextZ() },
      file("et-bg1.webp"),
      "Hero background",
      "cover"
    ),
    image(
      "email-thinkpad-logo",
      { x: 40, y: 28, width: 51, height: 32, zIndex: nextZ() },
      file("thinkpad-logo.svg"),
      "ThinkPad logo"
    ),
    text(
      "email-partner-placeholder",
      { x: 107, y: 26, width: 72, height: 40, zIndex: nextZ() },
      {
        text: "{{pl",
        fontSize: 28,
        color: "#ffffff",
        fontWeight: "bold",
        textAlign: "center",
        lineHeight: 1,
      }
    ),
    image(
      "email-vpro-logo",
      { x: 461, y: 14, width: 99, height: 50, zIndex: nextZ() },
      file("core-ultra-7-vpro-lock-up-ondark-cmyk--1-.svg"),
      "Intel Core Ultra vPro"
    ),
    text(
      "email-tagline",
      { x: 390, y: 66, width: 170, height: 16, zIndex: nextZ() },
      {
        text: "Al PCs built for business",
        fontSize: 8,
        color: "#ffffff",
        fontWeight: "bold",
        textAlign: "right",
        lineHeight: 1.25,
      }
    ),
    text(
      "email-headline",
      { x: 40, y: 130, width: 268, height: 150, zIndex: nextZ() },
      {
        text: "Main email headline capturing attention with aspirational message about user potential and capabilities",
        fontSize: 28,
        color: "#ffffff",
        fontWeight: "bold",
        lineHeight: 0.95,
        letterSpacing: -1,
      }
    ),
    text(
      "email-subheadline",
      { x: 40, y: 290, width: 268, height: 70, zIndex: nextZ() },
      {
        text: "Supporting subheadline introducing the specific product and its AI capabilities for business teams",
        fontSize: 14,
        color: "#ffffff",
        lineHeight: 1.15,
      }
    ),
    image(
      "email-hero-laptop",
      { x: 332, y: 130, width: 220, height: 220, zIndex: nextZ() },
      file("et-img1.webp"),
      "Laptop Image",
      "cover"
    ),
    image(
      "email-side-logo",
      { x: 568, y: 110, width: 32, height: 96, zIndex: nextZ() },
      file("Logo2.svg"),
      "Lenovo mark"
    ),

    // —— Benefits intro ——
    text(
      "email-benefits-intro",
      { x: 40, y: introY + 28, width: 520, height: 48, zIndex: nextZ() },
      {
        text: "Benefits section introduction paragraph highlighting generalized product benefits.",
        fontSize: 14,
        color: "#1e0013",
        lineHeight: 1.25,
      }
    ),

    // —— Benefit rows ——
    image(
      "email-benefit-icon-1",
      { x: 40, y: benefitsY + 40, width: 80, height: 80, zIndex: nextZ() },
      file("laptop.svg"),
      "Benefit icon"
    ),
    text(
      "email-benefit-h1",
      { x: 140, y: benefitsY + 40, width: 420, height: 28, zIndex: nextZ() },
      {
        text: "Benefit section headline introducing a strong product specific business selling point (use AI Brief context)",
        fontSize: 15,
        color: "#1e0013",
        fontWeight: "bold",
        lineHeight: 1.1,
      }
    ),
    text(
      "email-benefit-p1",
      { x: 140, y: benefitsY + 72, width: 420, height: 48, zIndex: nextZ() },
      {
        text: "Description explaining a strong product specific business selling point to the end user (use AI Brief). Do not rely heavily on technical specs.",
        fontSize: 13,
        color: "#1e0013",
      }
    ),
    image(
      "email-benefit-icon-2",
      { x: 40, y: benefitsY + 152, width: 80, height: 80, zIndex: nextZ() },
      file("radar.svg"),
      "Benefit icon"
    ),
    text(
      "email-benefit-h2",
      { x: 140, y: benefitsY + 152, width: 420, height: 28, zIndex: nextZ() },
      {
        text: "Benefit section headline introducing a strong product specific business selling point (use AI Brief context)",
        fontSize: 15,
        color: "#1e0013",
        fontWeight: "bold",
        lineHeight: 1.1,
      }
    ),
    text(
      "email-benefit-p2",
      { x: 140, y: benefitsY + 184, width: 420, height: 48, zIndex: nextZ() },
      {
        text: "Description explaining a strong product specific business selling point to the end user (use AI Brief). Do not rely heavily on technical specs.",
        fontSize: 13,
        color: "#1e0013",
      }
    ),
    image(
      "email-benefit-icon-3",
      { x: 40, y: benefitsY + 264, width: 80, height: 80, zIndex: nextZ() },
      file("management.svg"),
      "Benefit icon"
    ),
    text(
      "email-benefit-h3",
      { x: 140, y: benefitsY + 264, width: 420, height: 28, zIndex: nextZ() },
      {
        text: "Benefit section headline introducing a strong product specific business selling point (use AI Brief context)",
        fontSize: 15,
        color: "#1e0013",
        fontWeight: "bold",
        lineHeight: 1.1,
      }
    ),
    text(
      "email-benefit-p3",
      { x: 140, y: benefitsY + 296, width: 420, height: 48, zIndex: nextZ() },
      {
        text: "Description explaining a strong product specific business selling point to the end user (use AI Brief). Do not rely heavily on technical specs.",
        fontSize: 13,
        color: "#1e0013",
      }
    ),

    // —— Technical capabilities ——
    image(
      "email-tech-bg",
      { x: 0, y: techY, width: W, height: 420, zIndex: nextZ() },
      file("et-bg2.webp"),
      "Technical section background",
      "cover"
    ),
    text(
      "email-tech-headline",
      { x: 40, y: techY + 40, width: 520, height: 48, zIndex: nextZ() },
      {
        text: "Transitional headline introducing technical capabilities section for business users",
        fontSize: 20,
        color: "#ffffff",
        fontWeight: "bold",
        textAlign: "center",
        lineHeight: 1.1,
      }
    ),
    ...([0, 1, 2, 3] as const).flatMap((i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cardW = 255;
      const cardH = 130;
      const gap = 10;
      const x = 40 + col * (cardW + gap);
      const y = techY + 108 + row * (cardH + gap);
      const n = i + 1;
      return [
        rect(
          `email-tech-card-${n}`,
          { x, y, width: cardW, height: cardH, zIndex: nextZ() },
          "#ffffff",
          8,
          0.2
        ),
        text(
          `email-tech-card-h-${n}`,
          { x: x + 16, y: y + 16, width: cardW - 32, height: 44, zIndex: nextZ() },
          {
            text: "Key technical advantage headline emphasizing strong product specific selling points based on technical capabilities",
            fontSize: 13,
            color: "#ffffff",
            fontWeight: "bold",
            lineHeight: 1.15,
          }
        ),
        text(
          `email-tech-card-p-${n}`,
          { x: x + 16, y: y + 64, width: cardW - 32, height: 50, zIndex: nextZ() },
          {
            text: "Supporting text emphasizing strong product specific selling points based on technical capabilities",
            fontSize: 12,
            color: "#ffffff",
            lineHeight: 1.2,
          }
        ),
      ];
    }),

    // —— Specs intro ——
    text(
      "email-specs-headline",
      { x: 64, y: specsIntroY + 40, width: 472, height: 56, zIndex: nextZ() },
      {
        text: "Transitional headline introducing product specifications section emphasizing both power and design aesthetics",
        fontSize: 20,
        color: "#1e0013",
        fontWeight: "bold",
        textAlign: "center",
        lineHeight: 1.1,
      }
    ),
    text(
      "email-specs-body",
      { x: 64, y: specsIntroY + 108, width: 472, height: 56, zIndex: nextZ() },
      {
        text: "Product introduction paragraph highlighting design qualities like sleek form factor quiet operation and transformation potential before listing technical specifications",
        fontSize: 14,
        color: "#1e0013",
        textAlign: "center",
      }
    ),

    // —— Product card ——
    image(
      "email-product-bg",
      { x: 40, y: productY, width: 520, height: 540, zIndex: nextZ() },
      file("email-device-bg.webp"),
      "Product card background",
      "cover"
    ),
    text(
      "email-product-title",
      { x: 80, y: productY + 40, width: 440, height: 36, zIndex: nextZ() },
      {
        text: "Lenovo ThinkPad® X9 14 Aura Edition",
        fontSize: 22,
        color: "#4d144a",
        fontWeight: "bold",
        textAlign: "center",
        lineHeight: 1.1,
      }
    ),
    text(
      "email-product-subtitle",
      { x: 80, y: productY + 80, width: 440, height: 28, zIndex: nextZ() },
      {
        text: "Sleek design. Uncompromising performance.",
        fontSize: 15,
        color: "#4d144a",
        fontWeight: "bold",
        textAlign: "center",
      }
    ),
    image(
      "email-product-image",
      { x: 130, y: productY + 130, width: 340, height: 240, zIndex: nextZ() },
      file("thinkpad.webp"),
      "ThinkPad X9",
      "contain"
    ),
    ...(
      [
        ["CPU", "Not defined"],
        ["RAM", "Not defined"],
        ["Storage", "Not defined"],
        ["Security", "Not defined"],
        ["Display", "Not defined"],
        ["Weight", "Not defined"],
      ] as const
    ).map(([label, value], i) =>
      text(
        `email-spec-${label.toLowerCase()}`,
        {
          x: 80,
          y: productY + 390 + i * 22,
          width: 440,
          height: 20,
          zIndex: nextZ(),
        },
        {
          text: `${label}: ${value}`,
          fontSize: 13,
          color: "#1e0013",
          textAlign: "center",
          fontWeight: "bold",
        }
      )
    ),

    // —— Services ——
    image(
      "email-services-bg",
      { x: 0, y: servicesY, width: W, height: 160, zIndex: nextZ() },
      file("et-bg4.webp"),
      "Services background",
      "cover"
    ),
    text(
      "email-services-headline",
      { x: 64, y: servicesY + 40, width: 472, height: 40, zIndex: nextZ() },
      {
        text: "Section headline introducing services and support offerings that enhance the product value",
        fontSize: 18,
        color: "#ffffff",
        fontWeight: "bold",
        textAlign: "center",
        lineHeight: 1.1,
      }
    ),
    text(
      "email-services-body",
      { x: 64, y: servicesY + 88, width: 472, height: 48, zIndex: nextZ() },
      {
        text: "Description of available services explaining how they support customers maximize product value and accelerate business outcomes",
        fontSize: 13,
        color: "#ffffff",
        textAlign: "center",
      }
    ),

    // —— Footer / partner ——
    text(
      "email-value-prop",
      { x: 40, y: footerY + 20, width: 520, height: 36, zIndex: nextZ() },
      {
        text: "{{value_proposition}}",
        fontSize: 20,
        color: "#4d144a",
        fontWeight: "bold",
        textAlign: "center",
      }
    ),
    text(
      "email-phone",
      { x: 40, y: footerY + 64, width: 520, height: 22, zIndex: nextZ() },
      {
        text: "{{phone_number}}",
        fontSize: 14,
        color: "#231f20",
        textAlign: "center",
      }
    ),
    text(
      "email-website",
      { x: 40, y: footerY + 90, width: 520, height: 22, zIndex: nextZ() },
      {
        text: "{{website_url}}",
        fontSize: 14,
        color: "#231f20",
        textAlign: "center",
      }
    ),
    text(
      "email-cta-placeholder",
      { x: 40, y: footerY + 116, width: 520, height: 22, zIndex: nextZ() },
      {
        text: "{{CTA_Button}}",
        fontSize: 14,
        color: "#231f20",
        textAlign: "center",
        fontWeight: "bold",
      }
    ),
    text(
      "email-legal",
      { x: 40, y: footerY + 150, width: 520, height: 56, zIndex: nextZ() },
      {
        text: "Lenovo,the Lenovo logo, Smarter Technology for All and ThinkPad are trademarks or registered trademarks of Lenovo. Intel, Intel Core, and Intel vPro are trademarks of intel Corporation or its subsidiaries in the U.S. and/or other countries. All other trademarks are the property of their respective owners. @2026 Lenovo Group Limited",
        fontSize: 10,
        color: "#000000",
        textAlign: "left",
        lineHeight: 1.3,
      }
    ),
  ];

  const pages = [
    {
      id: pageId,
      name: "Page 1",
      components: deepCloneComponents(components),
    },
  ];

  const region = "US";
  const language = "English";
  const key = variantKey(region, language);

  return {
    id: LENOVO_EMAIL_ASSET_ID,
    name: "Final Lenovo Email",
    assetType: "email",
    region,
    language,
    theme: theme(),
    pages,
    activePageId: pageId,
    pageArrangement: "vertical",
    components: deepCloneComponents(components),
    variants: {
      [key]: {
        region,
        language,
        pages: deepClonePages(pages),
        components: deepCloneComponents(components),
      },
    },
  };
}

/**
 * Upsert the Lenovo email sample into the local Assets library.
 * Safe to call on app mount after persist rehydration.
 */
export function seedLenovoEmailAsset() {
  if (typeof window === "undefined") return;

  const docs = useSavedDocumentsStore.getState();
  if (docs.byId[LENOVO_EMAIL_ASSET_ID]) return;

  const document = createLenovoEmailDocument();
  docs.upsert(document);

  const now = new Date().toISOString();
  const meta = {
    ...createDefaultMetadata({
      assetId: LENOVO_EMAIL_ASSET_ID,
      title: "Final Lenovo Email",
      resourceType: "email",
      language: "English",
      geo: "NA",
    }),
    description:
      "Design-mode recreation of final.html (600×2400 Lenovo marketer email).",
    usageRights: "Internal only",
    tags: ["lenovo", "email", "sample"],
    status: "Draft",
    createdAt: now,
    updatedAt: now,
  };

  useAssetMetadataStore.setState((state) => ({
    byDocumentId: {
      ...state.byDocumentId,
      [LENOVO_EMAIL_ASSET_ID]: meta,
    },
  }));
}
