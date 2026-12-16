"use client";

import { useEffect } from "react";

import AssetTypeSelector from "@/features/builder/components/AssetTypeSelector";
import { useBuilderStore } from "@/features/builder/store/builderStore";

/** Create flow — always the format picker. Open existing work via /builder/<id>. */
export default function BuilderCreatePage() {
  const hydrated = useBuilderStore((state) => state.hydrated);
  const resetBuilder = useBuilderStore((state) => state.resetBuilder);

  useEffect(() => {
    if (!hydrated) return;
    resetBuilder();
  }, [hydrated, resetBuilder]);

  if (!hydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-app-bg text-sm text-app-muted-fg">
        Loading builder…
      </div>
    );
  }

  return <AssetTypeSelector />;
}
