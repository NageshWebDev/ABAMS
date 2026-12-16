export const API_BASE_URL =
  process.env.NEXT_PUBLIC_ASSET_BUILDER_API_URL?.replace(/\/$/, "") ||
  "http://127.0.0.1:8000";
