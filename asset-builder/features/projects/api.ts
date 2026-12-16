import { clearSession, readSession } from "@/features/auth/session";

import { API_BASE_URL } from "./constants";
import type {
  AssetPackage,
  FileNode,
  FileNodeTree,
  NodeType,
  Project,
} from "./types";

function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError;
}

async function requestOnce<T>(
  path: string,
  init?: RequestInit & { json?: unknown }
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.json !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  const token = readSession()?.token;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });

  if (res.status === 401 && typeof window !== "undefined") {
    clearSession();
    if (!window.location.pathname.startsWith("/login")) {
      window.location.assign("/login");
    }
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { detail?: string | { msg?: string }[] };
      if (typeof data.detail === "string") detail = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) {
        detail = data.detail[0].msg;
      }
    } catch {
      /* ignore parse errors */
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

async function request<T>(
  path: string,
  init?: RequestInit & { json?: unknown }
): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const attempts = method === "GET" || method === "HEAD" ? 2 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await requestOnce<T>(path, init);
    } catch (err) {
      lastError = err;
      if (attempt === attempts - 1 || !isNetworkError(err)) throw err;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw lastError;
}

export function fetchUserProjects(): Promise<Project[]> {
  return request("/api/me/projects");
}

export function createProject(name: string): Promise<Project> {
  return request("/api/projects", {
    method: "POST",
    json: { name },
  });
}

export function renameProject(projectId: number, name: string): Promise<Project> {
  return request(`/api/projects/${projectId}`, {
    method: "PATCH",
    json: { name },
  });
}

export function deleteProject(projectId: number): Promise<void> {
  return request(`/api/projects/${projectId}`, { method: "DELETE" });
}

export function fetchProjectTree(projectId: number): Promise<FileNodeTree[]> {
  return request(`/api/projects/${projectId}/files`);
}

export function createFileNode(
  projectId: number,
  payload: {
    name: string;
    type: Exclude<NodeType, "asset" | "source">;
    parent_id: number | null;
    content?: unknown;
  }
): Promise<FileNode> {
  return request(`/api/projects/${projectId}/files`, {
    method: "POST",
    json: payload,
  });
}

export function renameFileNode(fileId: number, name: string): Promise<FileNode> {
  return request(`/api/files/${fileId}`, {
    method: "PATCH",
    json: { name },
  });
}

export function deleteFileNode(fileId: number): Promise<void> {
  return request(`/api/files/${fileId}`, { method: "DELETE" });
}

export function moveFileNode(
  fileId: number,
  parentId: number | null
): Promise<FileNode> {
  return request(`/api/files/${fileId}/move`, {
    method: "PATCH",
    json: { parent_id: parentId },
  });
}

export function fetchFileNode(fileId: number): Promise<FileNode> {
  return request(`/api/files/${fileId}`);
}

export function putFileContent(
  fileId: number,
  content: unknown
): Promise<FileNode> {
  return request(`/api/files/${fileId}/content`, {
    method: "PUT",
    json: { content },
  });
}

export function createSourceFolder(
  projectId: number,
  parentId: number | null
): Promise<FileNode> {
  return request(`/api/projects/${projectId}/source-folders`, {
    method: "POST",
    json: { parent_id: parentId },
  });
}

export type SourceImageLink = {
  name: string;
  url: string;
};

export function fetchSourceLogos(packageId: number): Promise<SourceImageLink[]> {
  return request<{ logos: SourceImageLink[] }>(
    `/api/files/${packageId}/source-logos`
  ).then((data) => data.logos ?? []);
}

export function fetchSourceImages(packageId: number): Promise<SourceImageLink[]> {
  return request<{ images: SourceImageLink[] }>(
    `/api/files/${packageId}/source-images`
  ).then((data) => data.images ?? []);
}

export type SourceFontLink = {
  name: string;
  url?: string | null;
};

export function fetchSourceFonts(packageId: number): Promise<SourceFontLink[]> {
  return request<{ fonts: SourceFontLink[] }>(
    `/api/files/${packageId}/source-fonts`
  ).then((data) => data.fonts ?? []);
}

export type SourceColorLink = {
  name: string;
  value: string;
};

export function fetchSourceColors(packageId: number): Promise<SourceColorLink[]> {
  return request<{ colors: SourceColorLink[] }>(
    `/api/files/${packageId}/source-colors`
  ).then((data) => data.colors ?? []);
}

export function addSourceColor(
  packageId: number,
  color: SourceColorLink
): Promise<SourceColorLink[]> {
  return request<{ colors: SourceColorLink[] }>(
    `/api/files/${packageId}/source-colors`,
    { method: "POST", json: color }
  ).then((data) => data.colors ?? []);
}

export function addSourceImage(
  packageId: number,
  image: SourceImageLink
): Promise<SourceImageLink[]> {
  return request<{ images: SourceImageLink[] }>(
    `/api/files/${packageId}/source-images`,
    { method: "POST", json: image }
  ).then((data) => data.images ?? []);
}

export function createAssetPackage(
  projectId: number,
  payload: {
    name: string;
    parent_id: number | null;
    asset: unknown;
    metadata: unknown;
    html?: string | null;
  }
): Promise<AssetPackage> {
  return request(`/api/projects/${projectId}/asset-packages`, {
    method: "POST",
    json: payload,
  });
}

export function fetchAssetPackage(folderOrFileId: number): Promise<AssetPackage> {
  return request(`/api/files/${folderOrFileId}/asset-package`);
}

export type AssetComment = {
  id: number;
  package_id: number;
  body: string;
  created_at: string;
  author_id: number;
  author_name: string;
};

export function fetchAssetComments(packageId: number): Promise<AssetComment[]> {
  return request(`/api/asset-packages/${packageId}/comments`);
}

export function createAssetComment(
  packageId: number,
  body: string
): Promise<AssetComment> {
  return request(`/api/asset-packages/${packageId}/comments`, {
    method: "POST",
    json: { body },
  });
}

export type CommentReaction = {
  emoji: string;
  count: number;
  reacted: boolean;
};

export type CommentMessage = {
  id: number;
  body: string;
  created_at: string;
  updated_at?: string | null;
  author_id: number;
  author_name: string;
  reactions?: CommentReaction[];
};

export type CommentPin = {
  id: number;
  package_id: number;
  page_key: string | null;
  x: number;
  y: number;
  created_at: string;
  resolved?: boolean;
  comments: CommentMessage[];
};

export function fetchCommentPins(packageId: number): Promise<CommentPin[]> {
  return request(`/api/asset-packages/${packageId}/comment-pins`);
}

export function createCommentPin(
  packageId: number,
  payload: { x: number; y: number; page_key: string | null; body: string }
): Promise<CommentPin> {
  return request(`/api/asset-packages/${packageId}/comment-pins`, {
    method: "POST",
    json: payload,
  });
}

export function replyToCommentPin(
  packageId: number,
  pinId: number,
  body: string
): Promise<CommentMessage> {
  return request(
    `/api/asset-packages/${packageId}/comment-pins/${pinId}/comments`,
    {
      method: "POST",
      json: { body },
    }
  );
}

export function setCommentPinResolved(
  packageId: number,
  pinId: number,
  resolved: boolean
): Promise<CommentPin> {
  return request(`/api/asset-packages/${packageId}/comment-pins/${pinId}`, {
    method: "PATCH",
    json: { resolved },
  });
}

export function editCommentMessage(
  packageId: number,
  pinId: number,
  commentId: number,
  body: string
): Promise<CommentMessage> {
  return request(
    `/api/asset-packages/${packageId}/comment-pins/${pinId}/comments/${commentId}`,
    { method: "PATCH", json: { body } }
  );
}

export function deleteCommentMessage(
  packageId: number,
  pinId: number,
  commentId: number
): Promise<{ pin_removed: boolean }> {
  return request(
    `/api/asset-packages/${packageId}/comment-pins/${pinId}/comments/${commentId}`,
    { method: "DELETE" }
  );
}

export function toggleCommentReaction(
  packageId: number,
  pinId: number,
  commentId: number,
  emoji: string
): Promise<CommentMessage> {
  return request(
    `/api/asset-packages/${packageId}/comment-pins/${pinId}/comments/${commentId}/reactions`,
    { method: "POST", json: { emoji } }
  );
}

export function updateAssetPackage(
  folderId: number,
  payload: {
    name?: string;
    asset: unknown;
    metadata: unknown;
    html?: string | null;
  }
): Promise<AssetPackage> {
  return request(`/api/asset-packages/${folderId}`, {
    method: "PUT",
    json: payload,
  });
}
