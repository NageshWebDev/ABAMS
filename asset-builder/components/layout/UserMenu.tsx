"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme/ThemeProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { confirmLeaveBuilder } from "@/features/builder/utils/confirmLeaveBuilder";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const first = parts[0][0] ?? "";
  const last = parts[parts.length - 1][0] ?? "";
  return `${first}${last}`.toUpperCase();
}

export default function UserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<{ left: number; bottom: number } | null>(
    null
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const name = session?.user.name || session?.user.email || session?.user.username || "Account";
  const handle = session?.user.email || session?.user.username || "";
  const showHandle = handle.length > 0 && handle.toLowerCase() !== name.toLowerCase();
  const isBuilderEditor = pathname.startsWith("/builder/");
  const isDark = theme === "dark";

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (collapsed) setOpen(false);
  }, [collapsed]);

  useEffect(() => {
    if (!open) return;

    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 224;
      const gap = 10;
      let left = rect.right + gap;
      if (left + width > window.innerWidth - 8) {
        left = Math.max(8, rect.left - gap - width);
      }
      setMenuBox({
        left,
        bottom: Math.max(8, window.innerHeight - rect.bottom),
      });
    };

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, collapsed]);

  const signOut = async () => {
    setOpen(false);
    if (isBuilderEditor) {
      const ok = await confirmLeaveBuilder({ resetOnLeave: true });
      if (!ok) return;
    }
    logout();
    router.replace("/login");
  };

  return (
    <div ref={rootRef} className={collapsed ? "relative w-9" : "relative w-full"}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        title={name}
        onClick={() => setOpen((value) => !value)}
        className={
          collapsed
            ? "flex h-9 w-9 items-center justify-center rounded-full transition hover:brightness-110"
            : "flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-[var(--sidebar-hover)]"
        }
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--sidebar-active)] text-[11px] font-semibold tracking-wide text-[var(--sidebar-active-fg)]">
          {initials(name)}
        </span>
        {!collapsed ? (
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-[var(--sidebar-fg)]">
              {name}
            </span>
            {showHandle ? (
              <span className="block truncate text-[11px] text-[var(--sidebar-muted)]">
                {handle}
              </span>
            ) : null}
          </span>
        ) : null}
      </button>

      {open && menuBox
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{ left: menuBox.left, bottom: menuBox.bottom }}
              className="fixed z-[350] w-56 overflow-hidden rounded-xl border border-app-border bg-app-surface py-1 text-app-fg shadow-[0_16px_40px_var(--app-shadow)]"
            >
              <div className="border-b border-app-border px-3 py-2.5">
                <p className="truncate text-sm font-medium">{name}</p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggleTheme();
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm text-app-fg-secondary hover:bg-app-hover hover:text-app-fg"
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
                Change theme
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void signOut();
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm text-app-fg-secondary hover:bg-app-hover hover:text-app-fg"
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
