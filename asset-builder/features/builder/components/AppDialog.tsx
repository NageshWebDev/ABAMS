"use client";

import { useEffect } from "react";
import { AlertTriangle, Info } from "lucide-react";

import { useUiDialogStore } from "../store/uiDialogStore";

export default function AppDialog() {
  const open = useUiDialogStore((s) => s.open);
  const title = useUiDialogStore((s) => s.title);
  const message = useUiDialogStore((s) => s.message);
  const tone = useUiDialogStore((s) => s.tone);
  const confirmLabel = useUiDialogStore((s) => s.confirmLabel);
  const cancelLabel = useUiDialogStore((s) => s.cancelLabel);
  const discardLabel = useUiDialogStore((s) => s.discardLabel);
  const mode = useUiDialogStore((s) => s.mode);
  const close = useUiDialogStore((s) => s.close);
  const closeLeave = useUiDialogStore((s) => s.closeLeave);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (mode === "leave") closeLeave("cancel");
        else close(false);
      }
      if (event.key === "Enter" && !cancelLabel && mode === "alert") {
        event.preventDefault();
        close(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, cancelLabel, close, closeLeave, mode]);

  if (!open) return null;

  const isDanger = tone === "danger";
  const lines = message.split("\n");

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ zIndex: 10000 }}
    >
      <button
        type="button"
        aria-label="Dismiss dialog"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={() => {
          if (mode === "leave") closeLeave("cancel");
          else close(false);
        }}
      />

      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-dialog-title"
        aria-describedby="app-dialog-message"
        className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border border-app-border bg-app-surface shadow-2xl shadow-[var(--app-shadow)]"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="flex gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isDanger
                  ? "bg-app-danger-soft text-app-danger"
                  : "bg-app-muted text-app-muted-fg"
              }`}
            >
              {isDanger ? <AlertTriangle size={18} /> : <Info size={18} />}
            </div>
            <div className="min-w-0 pt-0.5">
              <h2
                id="app-dialog-title"
                className="text-[15px] font-semibold tracking-tight text-app-fg"
              >
                {title}
              </h2>
              <div
                id="app-dialog-message"
                className="mt-1.5 space-y-1 text-[13px] leading-relaxed text-app-muted-fg"
              >
                {lines.map((line, index) =>
                  line.trim() === "" ? (
                    <div key={`sp-${index}`} className="h-1" />
                  ) : (
                    <p key={`${index}-${line.slice(0, 24)}`}>{line}</p>
                  )
                )}
              </div>
            </div>
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center gap-2 border-t border-app-border-subtle bg-app-hover/80 px-5 py-3 ${
            discardLabel ? "justify-between" : "justify-end"
          }`}
        >
          {discardLabel ? (
            <button
              type="button"
              onClick={() => closeLeave("discard")}
              className="h-9 rounded-lg border border-app-danger-border px-3 text-[13px] font-medium text-app-danger transition hover:bg-app-danger-soft"
            >
              {discardLabel}
            </button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {cancelLabel ? (
              <button
                type="button"
                onClick={() => {
                  if (mode === "leave") closeLeave("cancel");
                  else close(false);
                }}
                className="h-9 rounded-lg px-3.5 text-[13px] font-medium text-app-muted-fg transition hover:bg-app-muted hover:text-app-fg"
              >
                {cancelLabel}
              </button>
            ) : null}
            <button
              type="button"
              autoFocus
              onClick={() => {
                if (mode === "leave") closeLeave("save");
                else close(true);
              }}
              className={`h-9 rounded-lg px-3.5 text-[13px] font-medium shadow-sm transition ${
                isDanger && mode !== "leave"
                  ? "bg-app-danger text-app-danger-fg hover:bg-app-danger-hover"
                  : "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
