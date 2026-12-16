"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import AppDialog from "@/features/builder/components/AppDialog";
import { useAuth } from "@/features/auth/AuthProvider";
import SaveBlockTemplateDialog from "@/features/builder/components/SaveBlockTemplateDialog";
import { seedLenovoBannerAsset } from "@/features/builder/seeds/lenovoBanner";
import { seedLenovoEmailAsset } from "@/features/builder/seeds/lenovoEmail";
import { useSavedDocumentsStore } from "@/features/builder/store/savedDocumentsStore";
import Sidebar from "./Sidebar";
import { notifyBuilderChromeResized } from "@/features/builder/utils/builderChrome";

/** Collapse far-left app nav at laptop and below when editing /builder/<id>. */
const BUILDER_NAV_COLLAPSE_MQ = "(max-width: 1439px)";

export default function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, ready } = useAuth();
  const isLogin = pathname === "/login";
  const isHome = pathname === "/";
  const isFeatures = pathname === "/features";
  const isBuilderCreate = pathname === "/builder";
  const isBuilderEditor = pathname.startsWith("/builder/");
  const isBuilder = isBuilderCreate || isBuilderEditor;
  const isProjects = pathname === "/projects" || pathname.startsWith("/projects/");
  const isImmersive = isBuilder || isProjects || isHome || isFeatures;
  const [navCollapsed, setNavCollapsed] = useState(true);
  const userOverrodeRef = useRef(false);

  useEffect(() => {
    if (!ready) return;
    if (!session && !isLogin) router.replace("/login");
    if (session && isLogin) router.replace("/");
  }, [ready, session, isLogin, router]);

  useEffect(() => {
    const seed = () => {
      window.setTimeout(() => {
        seedLenovoBannerAsset();
        seedLenovoEmailAsset();
      }, 0);
    };
    const unsub = useSavedDocumentsStore.persist.onFinishHydration(seed);
    if (useSavedDocumentsStore.persist.hasHydrated()) {
      seed();
    }
    return unsub;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Outside the builder editor: keep the app nav collapsed by default.
    if (!isBuilderEditor) {
      userOverrodeRef.current = false;
      setNavCollapsed(true);
      return;
    }

    const mq = window.matchMedia(BUILDER_NAV_COLLAPSE_MQ);

    const syncFromViewport = () => {
      if (userOverrodeRef.current) return;
      setNavCollapsed(mq.matches);
      requestAnimationFrame(() => notifyBuilderChromeResized());
    };

    // Fresh editor entry: respect breakpoint (reset override).
    userOverrodeRef.current = false;
    syncFromViewport();

    const onChange = () => {
      userOverrodeRef.current = false;
      syncFromViewport();
    };

    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [isBuilderEditor]);

  const handleToggleNav = () => {
    userOverrodeRef.current = true;
    setNavCollapsed((v) => !v);
  };

  const gate = !ready || (!session && !isLogin);

  if (isLogin) {
    return (
      <>
        {children}
        {gate ? <div className="home-page home-stage fixed inset-0 z-[80]" /> : null}
        <AppDialog />
        <SaveBlockTemplateDialog />
      </>
    );
  }

  return (
    <>
    {gate ? <div className="home-page home-stage fixed inset-0 z-[80]" /> : null}
    <div
      className="min-h-screen bg-app-bg"
    >
      <Sidebar
        collapsed={navCollapsed}
        onToggle={handleToggleNav}
        onWidthTransitionEnd={notifyBuilderChromeResized}
      />

      <main
        className={`flex min-h-screen min-w-0 flex-col transition-[margin] duration-200 ease-out ${
          isImmersive
            ? `${navCollapsed ? "ml-14" : "ml-60"} ${
                isHome ? "overflow-y-auto" : "h-screen overflow-hidden"
              }`
            : navCollapsed
              ? "ml-14"
              : "ml-60"
        }`}
      >
        <div
          className={
            isImmersive
              ? isHome
                ? "min-h-0 min-w-0 flex-1"
                : "min-h-0 min-w-0 flex-1 overflow-hidden"
              : "p-8"
          }
        >
          {children}
        </div>
      </main>

      <AppDialog />
      <SaveBlockTemplateDialog />
    </div>
    </>
  );
}
