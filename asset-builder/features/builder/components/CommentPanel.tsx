"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Eye,
  Heart,
  MessageCircle,
  MoreHorizontal,
  RefreshCw,
  Send,
  ThumbsUp,
  X,
  type LucideIcon,
} from "lucide-react";

import { readSession } from "@/features/auth/session";

import { useCommentPins } from "../comments/CommentPinsProvider";

const REACTIONS: { emoji: string; label: string; Icon: LucideIcon }[] = [
  { emoji: "👍", label: "Agree", Icon: ThumbsUp },
  { emoji: "👀", label: "Seen", Icon: Eye },
  { emoji: "✅", label: "Done", Icon: Check },
  { emoji: "❤️", label: "Like", Icon: Heart },
];

const AVATAR_TONES = [
  "bg-app-accent text-app-accent-fg",
  "bg-red-800 text-white",
  "bg-red-700 text-white",
  "bg-rose-800 text-white",
  "bg-red-900 text-white",
  "bg-rose-700 text-white",
  "bg-red-600 text-white",
  "bg-rose-900 text-white",
];

const ICON_BTN =
  "flex h-9 w-9 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 disabled:opacity-40";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function avatarTone(authorId: number): string {
  return AVATAR_TONES[Math.abs(authorId) % AVATAR_TONES.length];
}

function fullWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function relativeWhen(value: string): string {
  const date = new Date(value);
  const time = date.getTime();
  if (Number.isNaN(time)) return "";
  const seconds = Math.round((Date.now() - time) / 1000);
  if (seconds < 45) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function CommentPanel() {
  const {
    pins,
    draft,
    selectedPinId,
    ready,
    busy,
    refreshing,
    error,
    closePanel,
    reload,
    submit,
    setResolved,
    editComment,
    removeComment,
    toggleReaction,
  } = useCommentPins();
  const selected = pins.find((pin) => pin.id === selectedPinId) ?? null;
  const open = Boolean(draft) || selectedPinId != null;
  const pinNumber = selected
    ? pins.findIndex((pin) => pin.id === selected.id) + 1
    : null;
  const me = readSession()?.user.id ?? null;
  const [composer, setComposer] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setComposer("");
    setMenuId(null);
    setEditingId(null);
    setConfirmDeleteId(null);
    if (!open) return;
    const frame = window.requestAnimationFrame(() => fieldRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, selectedPinId, draft]);

  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 76), 160)}px`;
  }, [composer, open]);

  if (!open) return null;

  const messages = selected?.comments ?? [];
  const resolved = Boolean(selected?.resolved);
  const canPost = ready && !busy && composer.trim().length > 0;

  const post = () => {
    void submit(composer).then((ok) => {
      if (ok) setComposer("");
    });
  };

  const startReply = (name: string) => {
    const mention = `@${name.trim().split(/\s+/)[0] ?? name} `;
    setComposer((current) =>
      current.startsWith(mention) ? current : `${mention}${current}`
    );
    setMenuId(null);
    fieldRef.current?.focus();
  };

  return (
    <aside
      className="pointer-events-auto absolute bottom-16 right-3 z-[100] flex max-h-[min(32rem,calc(100%-5.5rem))] w-[min(340px,calc(100%-1.5rem))] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-xl"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (editingId != null || menuId != null || confirmDeleteId != null) {
          event.preventDefault();
          event.stopPropagation();
          setEditingId(null);
          setMenuId(null);
          setConfirmDeleteId(null);
        }
      }}
    >
      <div className="flex shrink-0 items-start gap-2 border-b border-zinc-200 px-3 py-2.5">
        <MessageCircle size={16} className="mt-0.5 shrink-0 text-zinc-700" />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-950">
            {pinNumber != null ? "Comment thread" : "New comment"}
          </h2>
          {pinNumber != null ? (
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-zinc-700">
              <span>Pin {pinNumber}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
                  resolved
                    ? "bg-app-accent-soft text-app-accent-soft-fg"
                    : "bg-zinc-100 text-zinc-800"
                }`}
              >
                {resolved ? "Resolved" : "Open"}
              </span>
            </p>
          ) : (
            <p className="mt-0.5 text-[12px] text-zinc-700">
              This note is not saved yet.
            </p>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center">
          {selected ? (
            <button
              type="button"
              title={resolved ? "Reopen this thread" : "Resolve this thread"}
              aria-label={resolved ? "Reopen thread" : "Resolve thread"}
              disabled={busy}
              onClick={() => void setResolved(selected.id, !resolved)}
              className="mr-1 inline-flex h-9 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-zinc-800 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 disabled:opacity-40"
            >
              <Check size={14} />
              {resolved ? "Reopen" : "Resolve"}
            </button>
          ) : null}
          <button
            type="button"
            title="Reload latest comments"
            aria-label="Reload latest comments"
            disabled={!ready || refreshing}
            onClick={() => void reload()}
            className={ICON_BTN}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            title="Close"
            aria-label="Close comments"
            onClick={closePanel}
            className={ICON_BTN}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!ready ? (
          <p className="px-4 py-4 text-[13px] leading-relaxed text-zinc-700">
            Save this asset into a project before commenting.
          </p>
        ) : messages.length === 0 ? (
          <div className="px-4 py-4">
            <p className="text-[13px] font-medium text-zinc-950">
              Start this thread
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-700">
              Leave a note on this spot so others know what to look at.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200">
            {messages.map((comment) => {
              const mine = me != null && comment.author_id === me;
              const editing = editingId === comment.id;
              const reactions = comment.reactions ?? [];
              return (
                <li key={comment.id} className="group px-3 py-3">
                  <article className="flex gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${avatarTone(comment.author_id)}`}
                    >
                      {initials(comment.author_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-zinc-950">
                            {comment.author_name}
                          </span>
                          <time
                            className="text-[12px] text-zinc-600"
                            dateTime={comment.created_at}
                            title={fullWhen(comment.created_at)}
                          >
                            {relativeWhen(comment.created_at)}
                            {comment.updated_at ? " · edited" : ""}
                          </time>
                        </div>
                        <div className="ml-auto flex shrink-0 items-center">
                          <button
                            type="button"
                            className="rounded-md px-1.5 py-1 text-[12px] font-medium text-zinc-700 opacity-0 hover:bg-zinc-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 group-hover:opacity-100"
                            onClick={() => startReply(comment.author_name)}
                          >
                            Reply
                          </button>
                          {mine ? (
                            <div className="relative">
                              <button
                                type="button"
                                aria-label={`Actions for comment by ${comment.author_name}`}
                                aria-expanded={menuId === comment.id}
                                title="Comment actions"
                                onClick={() =>
                                  setMenuId((current) =>
                                    current === comment.id ? null : comment.id
                                  )
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 opacity-0 hover:bg-zinc-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 group-hover:opacity-100"
                              >
                                <MoreHorizontal size={16} />
                              </button>
                              {menuId === comment.id ? (
                                <div className="absolute right-0 z-10 mt-1 w-36 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg">
                                  {confirmDeleteId === comment.id ? (
                                    <div className="px-2 py-1.5">
                                      <p className="text-[12px] text-zinc-800">
                                        Delete this comment?
                                      </p>
                                      <div className="mt-1.5 flex gap-1">
                                        <button
                                          type="button"
                                          className="rounded-md bg-zinc-900 px-2 py-1 text-[12px] font-medium text-white"
                                          onClick={() => {
                                            void removeComment(selected!.id, comment.id);
                                            setMenuId(null);
                                            setConfirmDeleteId(null);
                                          }}
                                        >
                                          Delete
                                        </button>
                                        <button
                                          type="button"
                                          className="rounded-md px-2 py-1 text-[12px] text-zinc-700 hover:bg-zinc-100"
                                          onClick={() => setConfirmDeleteId(null)}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className="block w-full px-3 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100"
                                        onClick={() => {
                                          setEditingId(comment.id);
                                          setEditDraft(comment.body);
                                          setMenuId(null);
                                        }}
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        className="block w-full px-3 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100"
                                        onClick={() => setConfirmDeleteId(comment.id)}
                                      >
                                        Delete
                                      </button>
                                    </>
                                  )}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      {editing ? (
                        <form
                          className="mt-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            if (!selected) return;
                            void editComment(selected.id, comment.id, editDraft).then(
                              (ok) => {
                                if (ok) setEditingId(null);
                              }
                            );
                          }}
                        >
                          <textarea
                            value={editDraft}
                            onChange={(event) => setEditDraft(event.target.value)}
                            rows={2}
                            className="w-full resize-none rounded-lg border border-zinc-300 bg-white px-3 py-2 text-[13px] text-zinc-950 outline-none focus-visible:border-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900/15"
                          />
                          <div className="mt-1.5 flex gap-1.5">
                            <button
                              type="submit"
                              disabled={busy || editDraft.trim().length === 0}
                              className="rounded-md bg-zinc-900 px-2.5 py-1 text-[12px] font-medium text-white disabled:bg-zinc-200 disabled:text-zinc-500"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="rounded-md px-2.5 py-1 text-[12px] text-zinc-700 hover:bg-zinc-100"
                              onClick={() => setEditingId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-snug text-zinc-800">
                          {comment.body}
                        </p>
                      )}
                      <div
                        className={`mt-2 flex flex-wrap items-center gap-1 ${
                          reactions.some((item) => item.count > 0)
                            ? ""
                            : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                        }`}
                      >
                        {REACTIONS.map(({ emoji, label, Icon }) => {
                          const reaction = reactions.find((item) => item.emoji === emoji);
                          const active = Boolean(reaction?.reacted);
                          const count = reaction?.count ?? 0;
                          return (
                            <button
                              key={emoji}
                              type="button"
                              aria-pressed={active}
                              aria-label={
                                count > 0 ? `${label}, ${count}` : `React with ${label}`
                              }
                              title={label}
                              disabled={!selected || busy}
                              onClick={() => {
                                if (!selected) return;
                                void toggleReaction(selected.id, comment.id, emoji);
                              }}
                              className={`inline-flex h-7 items-center gap-1 rounded-md border px-1.5 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-accent/40 ${
                                active
                                  ? "border-app-accent/40 bg-app-accent-soft text-app-accent"
                                  : "border-transparent text-app-muted-fg hover:bg-app-hover hover:text-app-fg"
                              }`}
                            >
                              <Icon size={14} aria-hidden="true" />
                              {count > 0 ? <span>{count}</span> : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error ? (
        <p className="shrink-0 px-4 py-1 text-[12px] text-app-danger" role="alert">
          {error}
        </p>
      ) : null}

      <form
        className="shrink-0 border-t border-app-border bg-app-surface p-3 shadow-[0_-8px_16px_var(--app-shadow)]"
        onSubmit={(event) => {
          event.preventDefault();
          post();
        }}
      >
        <label className="sr-only" htmlFor="comment-composer">
          Add a comment
        </label>
        <div className="relative">
          <textarea
            id="comment-composer"
            ref={fieldRef}
            value={composer}
            disabled={!ready || busy}
            onChange={(event) => setComposer(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                post();
              }
            }}
            rows={2}
            placeholder={ready ? "Add a comment" : "Comments need a saved asset"}
            className="w-full resize-none rounded-lg border border-app-border-strong bg-app-surface px-3 pb-10 pt-2 text-[13px] text-app-fg outline-none placeholder:text-app-subtle focus-visible:border-app-fg focus-visible:ring-2 focus-visible:ring-app-fg/15 disabled:opacity-60"
          />
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-app-muted-fg">Ctrl + Enter to send</span>
            <button
              type="submit"
              disabled={!canPost}
              aria-label={busy ? "Sending comment" : "Send comment"}
              title="Send comment"
              className={`pointer-events-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-app-surface ${
                canPost
                  ? "bg-app-accent text-app-accent-fg hover:bg-app-accent-hover"
                  : "bg-app-muted text-app-accent"
              }`}
            >
              <Send size={14} />
            </button>
          </div>
        </div>
      </form>
    </aside>
  );
}
