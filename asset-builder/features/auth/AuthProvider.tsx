"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { API_BASE_URL } from "@/features/projects/constants";

import {
  clearSession,
  readSession,
  writeSession,
  type AuthSession,
  type AuthUser,
} from "./session";

type AuthContextValue = {
  session: AuthSession | null;
  ready: boolean;
  signup: (input: {
    email: string;
    password: string;
    name: string;
  }) => Promise<void>;
  login: (input: { email: string; password: string }) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function authRequest(
  path: string,
  body: Record<string, string>
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(async (err: unknown) => {
    if (!(err instanceof TypeError)) throw err;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { detail?: string };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<AuthSession>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSession(readSession());
    setReady(true);
  }, []);

  const adopt = useCallback((next: AuthSession) => {
    writeSession(next);
    setSession(next);
  }, []);

  const signup = useCallback(
    async (input: { email: string; password: string; name: string }) => {
      adopt(await authRequest("/api/auth/signup", input));
    },
    [adopt]
  );

  const login = useCallback(
    async (input: { email: string; password: string }) => {
      adopt(
        await authRequest("/api/auth/login", {
          email: input.email,
          password: input.password,
        })
      );
    },
    [adopt]
  );

  const logout = useCallback(() => {
    clearSession();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({ session, ready, signup, login, logout }),
    [session, ready, signup, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export type { AuthUser };
