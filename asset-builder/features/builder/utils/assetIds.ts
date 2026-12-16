/** Placeholder id used by the blank create document before a type is chosen. */
export const PLACEHOLDER_ASSET_ID = "new-asset";

/** True when the document still needs a durable unique asset id. */
export function needsUniqueAssetId(id: string | null | undefined): boolean {
  return !id || id === PLACEHOLDER_ASSET_ID;
}

/** Mint a unique asset / document id. */
export function createUniqueAssetId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `asset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
