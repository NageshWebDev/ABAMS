import type { ProjectAssetContext } from "./types";

const STORAGE_KEY = "asset-builder-project-asset-context";

export function getProjectAssetContext(): ProjectAssetContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProjectAssetContext;
    if (
      typeof parsed?.projectId !== "number" ||
      typeof parsed?.packageFolderId !== "number"
    ) {
      return null;
    }
    const returnFolderId =
      parsed.returnFolderId == null
        ? null
        : typeof parsed.returnFolderId === "number"
          ? parsed.returnFolderId
          : null;
    return {
      projectId: parsed.projectId,
      packageFolderId: parsed.packageFolderId,
      returnFolderId,
    };
  } catch {
    return null;
  }
}

export function setProjectAssetContext(ctx: ProjectAssetContext): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(ctx));
}

export function clearProjectAssetContext(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
}

/** Projects URL that restores the folder the user left from. */
export function projectsReturnHref(ctx?: ProjectAssetContext | null): string {
  const active = ctx ?? getProjectAssetContext();
  if (!active) return "/projects";
  const params = new URLSearchParams();
  params.set("project", String(active.projectId));
  if (active.returnFolderId != null) {
    params.set("folder", String(active.returnFolderId));
  }
  return `/projects?${params.toString()}`;
}
