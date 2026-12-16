export type AuthUser = {
  id: number;
  name: string;
  username: string | null;
  email?: string | null;
  role?: "ADMIN" | "USER" | string;
};

export type AuthSession = {
  token: string;
  user: AuthUser;
};

const STORAGE_KEY = "ab-session";

export function readSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSession(session: AuthSession): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}
