import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ExportFormat =
  | "png"
  | "jpg"
  | "pdf"
  | "html"
  | "eml"
  | "json"
  | "for-ai";

export interface ExportRecord {
  id: string;
  documentId: string;
  documentName: string;
  format: ExportFormat;
  filename: string;
  region: string;
  language: string;
  createdAt: string;
}

interface ExportHistoryState {
  records: ExportRecord[];
  addRecord: (record: Omit<ExportRecord, "id" | "createdAt">) => void;
  clearHistory: () => void;
}

export const useExportHistoryStore = create<ExportHistoryState>()(
  persist(
    (set) => ({
      records: [],

      addRecord: (record) =>
        set((state) => ({
          records: [
            {
              ...record,
              id: `export-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              createdAt: new Date().toISOString(),
            },
            ...state.records,
          ].slice(0, 50),
        })),

      clearHistory: () => set({ records: [] }),
    }),
    { name: "asset-builder-export-history" }
  )
);
