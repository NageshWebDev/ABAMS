export type AssetType = "image" | "video" | "document";

export type AssetStatus = "ready" | "draft" | "archived";

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  thumbnailUrl: string;
  region: string;
  language: string;
  size: string;
  width?: number;
  height?: number;
  tags: string[];
  status: AssetStatus;
  createdAt: string;
}
