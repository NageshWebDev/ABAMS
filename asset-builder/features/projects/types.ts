export type NodeType = "file" | "folder" | "asset" | "source";

export type Project = {
  id: number;
  name: string;
  user_id: number;
};

export type FileNodeTree = {
  id: number;
  name: string;
  type: NodeType | string;
  /** Present on asset packages. Comes from asset.json. */
  asset_type?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  size_bytes?: number | null;
  children: FileNodeTree[];
};

export type FileNode = {
  id: number;
  name: string;
  type: NodeType | string;
  project_id: number;
  parent_id: number | null;
  content?: unknown;
};

/** Folder package: asset.json + metadata.json + asset.html blobs in Postgres. */
export type AssetPackage = {
  id: number;
  name: string;
  project_id: number;
  parent_id: number | null;
  asset_file_id: number;
  metadata_file_id: number;
  html_file_id?: number | null;
  asset: Record<string, unknown>;
  metadata: Record<string, unknown>;
  html?: string | null;
};

export type ProjectAssetContext = {
  projectId: number;
  packageFolderId: number;
  /** Folder to restore in Projects after Save & exit / Exit (package parent, or null = project root). */
  returnFolderId: number | null;
};
