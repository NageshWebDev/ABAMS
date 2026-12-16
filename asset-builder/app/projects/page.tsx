"use client";

import { Suspense } from "react";

import ProjectsExplorer from "@/features/projects/ProjectsExplorer";

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center text-sm text-zinc-500">
          Loading projects…
        </div>
      }
    >
      <ProjectsExplorer />
    </Suspense>
  );
}
