import { create } from "zustand";

export type DialogTone = "default" | "danger";

export type LeaveChoice = "save" | "discard" | "cancel";

export type DialogState = {
  open: boolean;
  title: string;
  message: string;
  tone: DialogTone;
  confirmLabel: string;
  cancelLabel: string | null;
  /** When set, shows a third action (e.g. Leave without saving). */
  discardLabel: string | null;
  mode: "alert" | "confirm" | "leave";
  resolveAlert: (() => void) | null;
  resolveConfirm: ((confirmed: boolean) => void) | null;
  resolveLeave: ((choice: LeaveChoice) => void) | null;
};

type DialogStore = DialogState & {
  alert: (message: string, title?: string) => Promise<void>;
  confirm: (
    message: string,
    options?: {
      title?: string;
      confirmLabel?: string;
      cancelLabel?: string;
      tone?: DialogTone;
    }
  ) => Promise<boolean>;
  /** Three-way: save / discard / cancel (for unsaved navigation). */
  confirmLeave: (
    message: string,
    options?: {
      title?: string;
      saveLabel?: string;
      discardLabel?: string;
      cancelLabel?: string;
    }
  ) => Promise<LeaveChoice>;
  close: (confirmed: boolean) => void;
  closeLeave: (choice: LeaveChoice) => void;
};

const initial: DialogState = {
  open: false,
  title: "",
  message: "",
  tone: "default",
  confirmLabel: "OK",
  cancelLabel: null,
  discardLabel: null,
  mode: "alert",
  resolveAlert: null,
  resolveConfirm: null,
  resolveLeave: null,
};

export const useUiDialogStore = create<DialogStore>((set, get) => ({
  ...initial,

  alert: (message, title = "Notice") =>
    new Promise((resolve) => {
      set({
        open: true,
        title,
        message,
        tone: "default",
        confirmLabel: "OK",
        cancelLabel: null,
        discardLabel: null,
        mode: "alert",
        resolveAlert: () => resolve(),
        resolveConfirm: null,
        resolveLeave: null,
      });
    }),

  confirm: (message, options) =>
    new Promise((resolve) => {
      set({
        open: true,
        title: options?.title ?? "Confirm",
        message,
        tone: options?.tone ?? "default",
        confirmLabel: options?.confirmLabel ?? "Confirm",
        cancelLabel: options?.cancelLabel ?? "Cancel",
        discardLabel: null,
        mode: "confirm",
        resolveAlert: null,
        resolveConfirm: resolve,
        resolveLeave: null,
      });
    }),

  confirmLeave: (message, options) =>
    new Promise((resolve) => {
      set({
        open: true,
        title: options?.title ?? "Unsaved changes",
        message,
        tone: "danger",
        confirmLabel: options?.saveLabel ?? "Save and leave",
        cancelLabel: options?.cancelLabel ?? "Stay",
        discardLabel: options?.discardLabel ?? "Leave without saving",
        mode: "leave",
        resolveAlert: null,
        resolveConfirm: null,
        resolveLeave: resolve,
      });
    }),

  close: (confirmed) => {
    const { mode, resolveAlert, resolveConfirm, resolveLeave } = get();
    set({ ...initial });
    if (mode === "alert") {
      resolveAlert?.();
      return;
    }
    if (mode === "leave") {
      resolveLeave?.(confirmed ? "save" : "cancel");
      return;
    }
    resolveConfirm?.(confirmed);
  },

  closeLeave: (choice) => {
    const { resolveLeave } = get();
    set({ ...initial });
    resolveLeave?.(choice);
  },
}));

/** Imperative helpers usable outside React components. */
export function appAlert(message: string, title?: string) {
  return useUiDialogStore.getState().alert(message, title);
}

export function appConfirm(
  message: string,
  options?: {
    title?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: DialogTone;
  }
) {
  return useUiDialogStore.getState().confirm(message, options);
}

export function appConfirmLeave(
  message: string,
  options?: {
    title?: string;
    saveLabel?: string;
    discardLabel?: string;
    cancelLabel?: string;
  }
) {
  return useUiDialogStore.getState().confirmLeave(message, options);
}
