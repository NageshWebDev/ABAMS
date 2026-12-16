import { create } from "zustand";

import type { EmailTileSplit } from "../types";

type SaveBlockTemplateUiState = {
  open: boolean;
  block: EmailTileSplit | null;
  openSave: (block: EmailTileSplit) => void;
  close: () => void;
};

export const useSaveBlockTemplateUi = create<SaveBlockTemplateUiState>(
  (set) => ({
    open: false,
    block: null,
    openSave: (block) => set({ open: true, block }),
    close: () => set({ open: false, block: null }),
  })
);
