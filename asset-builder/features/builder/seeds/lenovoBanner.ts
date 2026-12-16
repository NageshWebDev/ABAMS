import type { BuilderDocument, BuilderTheme } from "../types";
import { createDefaultMetadata } from "../utils/assetMetadata";
import { deepCloneComponents, variantKey } from "../utils/variants";
import { deepClonePages } from "../utils/pages";
import { useAssetMetadataStore } from "../store/assetMetadataStore";
import { useSavedDocumentsStore } from "../store/savedDocumentsStore";

export const LENOVO_BANNER_ASSET_ID = "seed-final-lenovo-banner";

const BG =
  "https://navigator.lenovo.com/templatehub/blob/getFile?containerName=htmldata&fileName=banner-bg.svg";
const HERO =
  "https://navigator-dev.lenovo.com/templatehub/blob/getFile?containerName=htmldata&fileName=img.webp";
const LOGO =
  "https://navigator-dev.lenovo.com/templatehub/blob/getFile?containerName=htmldata&fileName=Logo.svg";

function theme(): BuilderTheme {
  return {
    backgroundColor: "#1a0a2e",
    // Optional texture from Lenovo CDN; CSS gradient is the reliable fill.
    backgroundImage: BG,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundFill: "gradient",
    gradientDirection: "left-right",
    gradientFrom: "#1a0a2e",
    gradientTo: "#5b2a6e",
    contentWidth: 1200,
    contentHeight: 627,
  };
}

/** Recreated from Downloads/final_lenovo_banner.html for the Assets library. */
export function createLenovoBannerDocument(): BuilderDocument {
  const pageId = "page-1";
  const components = [
    {
      id: "lenovo-hero-image",
      type: "image" as const,
      layout: {
        x: 590,
        y: 0,
        width: 610,
        height: 627,
        zIndex: 1,
        rotation: 0,
      },
      props: {
        src: HERO,
        alt: "Header Image",
        objectFit: "cover" as const,
        objectPosition: "center",
        borderRadius: 0,
      },
    },
    {
      id: "lenovo-offering",
      type: "text" as const,
      layout: {
        x: 50,
        y: 140,
        width: 490,
        height: 36,
        zIndex: 3,
        rotation: 0,
      },
      props: {
        text: "Identify name of the offering and place it here. Do not add anything else.",
        fontSize: 17,
        color: "#D9C1D8",
        fontWeight: "bold" as const,
        fontStyle: "normal" as const,
        textDecoration: "none" as const,
        textAlign: "left" as const,
        lineHeight: 0.9,
        letterSpacing: -0.7,
        fontFamily: "Arial",
      },
    },
    {
      id: "lenovo-headline",
      type: "text" as const,
      layout: {
        x: 50,
        y: 190,
        width: 490,
        height: 120,
        zIndex: 3,
        rotation: 0,
      },
      props: {
        text: "First straightforward engaging headline highlighting product benefits",
        fontSize: 48,
        color: "#ffffff",
        fontWeight: "bold" as const,
        fontStyle: "normal" as const,
        textDecoration: "none" as const,
        textAlign: "left" as const,
        lineHeight: 0.95,
        letterSpacing: -1.5,
        fontFamily: "Arial",
      },
    },
    {
      id: "lenovo-support",
      type: "text" as const,
      layout: {
        x: 50,
        y: 330,
        width: 490,
        height: 70,
        zIndex: 3,
        rotation: 0,
      },
      props: {
        text: "Supporting description emphasizing specific benefits and value",
        fontSize: 28,
        color: "#ffffff",
        fontWeight: "normal" as const,
        fontStyle: "normal" as const,
        textDecoration: "none" as const,
        textAlign: "left" as const,
        lineHeight: 1.05,
        letterSpacing: -0.5,
        fontFamily: "Arial",
      },
    },
    {
      id: "lenovo-cta",
      type: "button" as const,
      layout: {
        x: 50,
        y: 430,
        width: 160,
        height: 44,
        zIndex: 4,
        rotation: 0,
      },
      props: {
        text: "Learn more",
        href: "https://www.lenovo.com",
        backgroundColor: "#E1251B",
        color: "#ffffff",
        borderRadius: 0,
        fontSize: 18,
        textDecoration: "none" as const,
      },
    },
    {
      id: "lenovo-logo",
      type: "image" as const,
      layout: {
        x: 945,
        y: 417,
        width: 235,
        height: 160,
        zIndex: 5,
        rotation: 0,
      },
      props: {
        src: LOGO,
        alt: "Lenovo logo",
        objectFit: "contain" as const,
        objectPosition: "center",
        borderRadius: 0,
      },
    },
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
    id: LENOVO_BANNER_ASSET_ID,
    name: "Final Lenovo Banner",
    assetType: "banner",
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
 * Upsert the Lenovo banner sample into the local Assets library.
 * Safe to call on app mount after persist rehydration.
 */
export function seedLenovoBannerAsset() {
  if (typeof window === "undefined") return;

  const docs = useSavedDocumentsStore.getState();
  const document = createLenovoBannerDocument();
  const existing = docs.byId[LENOVO_BANNER_ASSET_ID];

  // Insert once; repair older solid-only seeds so Code/Design share a real gradient fill.
  if (
    existing &&
    existing.theme.backgroundFill === "gradient"
  ) {
    return;
  }

  docs.upsert(
    existing
      ? {
          ...existing,
          theme: document.theme,
        }
      : document
  );

  const now = new Date().toISOString();
  const meta = {
    ...createDefaultMetadata({
      assetId: LENOVO_BANNER_ASSET_ID,
      title: "Final Lenovo Banner",
      resourceType: "banner",
      language: "English",
      geo: "NA",
    }),
    description:
      "Recreated from final_lenovo_banner.html (1200×627 Lenovo marketer banner).",
    usageRights: "Internal only",
    tags: ["lenovo", "banner", "sample"],
    status: "Draft",
    createdAt:
      useAssetMetadataStore.getState().byDocumentId[LENOVO_BANNER_ASSET_ID]
        ?.createdAt || now,
    updatedAt: now,
  };

  useAssetMetadataStore.setState((state) => ({
    byDocumentId: {
      ...state.byDocumentId,
      [LENOVO_BANNER_ASSET_ID]: meta,
    },
  }));
}
