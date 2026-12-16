"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { BookOpen, Home, PanelLeft, PanelLeftClose, FolderTree } from "lucide-react";

import { confirmLeaveBuilder } from "@/features/builder/utils/confirmLeaveBuilder";
import UserMenu from "./UserMenu";

const navigation = [
  { name: "Home", href: "/", icon: Home },
  { name: "Projects", href: "/projects", icon: FolderTree },
  { name: "Features", href: "/features", icon: BookOpen },
];

export default function Sidebar({
  collapsed,
  onToggle,
  onWidthTransitionEnd,
}: {
  collapsed: boolean;
  onToggle: () => void;
  onWidthTransitionEnd?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isBuilderEditor = pathname.startsWith("/builder/");

  const handleNav = async (
    event: MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (href === pathname) {
      event.preventDefault();
      return;
    }

    if (isBuilderEditor) {
      event.preventDefault();
      const ok = await confirmLeaveBuilder({
        resetOnLeave: true,
      });
      if (!ok) return;
      router.push(href);
    }
  };

  return (
    <aside
      className={`fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-fg)] transition-[width] duration-200 ease-out ${
        collapsed ? "w-14" : "w-60"
      }`}
      onTransitionEnd={(event) => {
        if (event.propertyName !== "width") return;
        if (event.target !== event.currentTarget) return;
        onWidthTransitionEnd?.();
      }}
    >
      <div
        className={`flex h-14 shrink-0 items-center border-b border-[var(--sidebar-border)] ${
          collapsed ? "justify-center px-0" : "gap-1 px-3"
        }`}
      >
        {!collapsed && (
          <div className="min-w-0 flex-1 px-1">
            <div className="truncate text-sm font-semibold tracking-tight">
              Asset Builder
            </div>
            <div className="truncate text-[11px] text-[var(--sidebar-muted)]">
              Create · Localize · Export
            </div>
          </div>
        )}
        <button
          type="button"
          title={collapsed ? "Open sidebar" : "Close sidebar"}
          aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
          onClick={onToggle}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-fg)]"
        >
          {collapsed ? <PanelLeft size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <nav
        className={`flex flex-1 flex-col gap-0.5 overflow-y-auto py-2 ${
          collapsed ? "items-center px-0" : "px-2"
        }`}
      >
        {navigation.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.name : undefined}
              aria-label={item.name}
              onClick={(event) => {
                void handleNav(event, item.href);
              }}
              className={`flex h-10 items-center rounded-lg transition ${
                collapsed
                  ? `w-10 justify-center ${
                      active
                        ? "bg-[var(--sidebar-active)] text-[var(--sidebar-active-fg)]"
                        : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-fg)]"
                    }`
                  : `w-full gap-3 px-3 text-sm font-medium ${
                      active
                        ? "bg-[var(--sidebar-active)] text-[var(--sidebar-active-fg)]"
                        : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-fg)]"
                    }`
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                <Icon size={17} />
              </span>
              {!collapsed && <span className="truncate">{item.name}</span>}
            </Link>
          );
        })}
      </nav>

      <div
        className={`shrink-0 border-t border-[var(--sidebar-border)] ${
          collapsed ? "flex flex-col items-center gap-0.5 py-3" : "space-y-0.5 p-2"
        }`}
      >
        <UserMenu collapsed={collapsed} />
      </div>
    </aside>
  );
}
