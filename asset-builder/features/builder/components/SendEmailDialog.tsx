"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Send } from "lucide-react";

import { useBuilderStore } from "../store/builderStore";
import { getEmailExportHtml } from "../utils/exportDocument";
import { sendAssetEmail } from "../utils/sendEmail";

export default function SendEmailDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const document = useBuilderStore((state) => state.document);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState(document.name || "Email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [testMode, setTestMode] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setTo("");
    setSubject(document.name || "Email");
    setError(null);
    setSent(false);
    setTestMode(false);
    setBusy(false);
  }, [open, document.name]);

  if (!open || !mounted) return null;

  const submit = async () => {
    const recipient = to.trim();
    if (!recipient) {
      setError("Enter the recipient email.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const doc = useBuilderStore.getState().document;
      const result = await sendAssetEmail({
        to: recipient,
        subject: subject.trim() || doc.name || "Email",
        html: await getEmailExportHtml(doc),
      });
      setTestMode(result.test);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close send dialog"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <form
        className="relative w-full max-w-[420px] rounded-2xl border border-app-border bg-app-surface p-5 shadow-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h2 className="text-[15px] font-semibold text-app-fg">Send email</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-app-muted-fg">
          Sends the table email to an address outside the app.
        </p>
        {sent ? (
          <p className="mt-4 text-[13px] leading-relaxed text-app-fg">
            {testMode
              ? `Saved a test copy for ${to.trim()}. It was not delivered to a real inbox. The API log prints where the file was written.`
              : `Sent to ${to.trim()}.`}
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-[12px] font-medium text-app-muted-fg">
              To
              <input
                type="email"
                required
                autoFocus
                value={to}
                onChange={(event) => setTo(event.target.value)}
                placeholder="name@company.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-app-border bg-app-surface px-3 text-[14px] text-app-fg outline-none focus-visible:border-app-accent"
              />
            </label>
            <label className="block text-[12px] font-medium text-app-muted-fg">
              Subject
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-app-border bg-app-surface px-3 text-[14px] text-app-fg outline-none focus-visible:border-app-accent"
              />
            </label>
          </div>
        )}
        {error ? (
          <p className="mt-3 text-[12px] text-app-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg px-3 text-[13px] text-app-fg hover:bg-app-hover"
          >
            {sent ? "Close" : "Cancel"}
          </button>
          {sent ? null : (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-app-accent px-3 text-[13px] font-medium text-app-accent-fg hover:bg-app-accent-hover disabled:opacity-50"
            >
              <Send size={14} />
              {busy ? "Sending…" : "Send"}
            </button>
          )}
        </div>
      </form>
    </div>,
    window.document.body
  );
}
