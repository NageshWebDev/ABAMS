import type { AssetType } from "../types";

export interface AssetMetadata {
  /** Basic */
  title: string;
  description: string;
  resourceType: AssetType | "";
  tags: string[];

  /** Classification */
  businessUnit: string;
  vertical: string;
  solution: string;
  rolePersona: string;
  contentTheme: string;

  /** Localization */
  language: string;
  geo: string;
  countryMarket: string;

  /** Rights & lifecycle */
  usageRights: string;
  expirationDate: string;
  coBranded: boolean;
  campaignAsset: boolean;

  /** Publishing (system) */
  assetId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export const METADATA_LANGUAGES = [
  "English",
  "German",
  "French",
  "Spanish",
  "Portuguese",
  "Japanese",
  "Chinese",
] as const;

export const METADATA_GEOS = [
  "NA",
  "EMEA",
  "APAC",
  "LATAM",
  "Global",
] as const;

export const METADATA_COUNTRIES = [
  "United States",
  "United Kingdom",
  "Germany",
  "India",
  "Canada",
  "France",
  "Australia",
  "Brazil",
  "Japan",
] as const;

export const METADATA_BUSINESS_UNITS = [
  "Marketing",
  "Sales",
  "Product",
  "Customer Success",
  "Partners",
] as const;

export const METADATA_VERTICALS = [
  "Enterprise",
  "Mid-market",
  "SMB",
  "Public sector",
  "Healthcare",
  "Retail",
] as const;

export const METADATA_SOLUTIONS = [
  "Brand",
  "Demand gen",
  "Lifecycle",
  "Events",
  "Enablement",
] as const;

export const METADATA_PERSONAS = [
  "CMO",
  "Marketing manager",
  "Designer",
  "Developer",
  "Sales rep",
  "Partner",
] as const;

export const METADATA_THEMES = [
  "Product launch",
  "Seasonal",
  "Thought leadership",
  "Case study",
  "Webinar",
  "General",
] as const;

export const METADATA_USAGE_RIGHTS = [
  "Internal only",
  "External unrestricted",
  "Partner limited",
  "Embargoed",
  "Licensed third-party",
] as const;

export function createDefaultMetadata(seed?: {
  assetId?: string;
  title?: string;
  resourceType?: AssetType | null;
  language?: string;
  geo?: string;
}): AssetMetadata {
  const now = new Date().toISOString();
  return {
    title: seed?.title ?? "Untitled Asset",
    description: "",
    resourceType: seed?.resourceType ?? "",
    tags: [],
    businessUnit: "",
    vertical: "",
    solution: "",
    rolePersona: "",
    contentTheme: "",
    language: seed?.language ?? "English",
    geo: seed?.geo ?? "NA",
    countryMarket: "",
    usageRights: "Internal only",
    expirationDate: "",
    coBranded: false,
    campaignAsset: false,
    assetId: seed?.assetId ?? `asset-${Date.now()}`,
    status: "Draft",
    createdAt: now,
    updatedAt: now,
  };
}

export function validateAssetMetadata(meta: AssetMetadata): string[] {
  const errors: string[] = [];
  if (!meta.title.trim()) errors.push("Asset title is required.");
  if (!meta.language.trim()) errors.push("Language is required.");
  if (!meta.usageRights.trim()) errors.push("Usage rights is required.");
  return errors;
}

export function isMetadataEqual(a: AssetMetadata, b: AssetMetadata): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Region code stored on the builder document, derived from metadata language and GEO. */
export function languageToRegion(language: string, geo: string): string {
  if (language === "German") return "DE";
  if (geo === "EMEA") return "UK";
  if (geo === "APAC") return "IN";
  if (geo === "LATAM") return "US";
  return "US";
}
