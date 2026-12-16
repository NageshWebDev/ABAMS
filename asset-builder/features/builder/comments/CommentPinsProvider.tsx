"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";

import {
  createCommentPin,
  deleteCommentMessage,
  editCommentMessage,
  fetchCommentPins,
  replyToCommentPin,
  setCommentPinResolved,
  toggleCommentReaction,
  type CommentMessage,
  type CommentPin,
} from "@/features/projects/api";

import { useBuilderStore } from "../store/builderStore";

export type DraftCommentPin = {
  pageKey: string;
  x: number;
  y: number;
};

type CommentPinsValue = {
  pins: CommentPin[];
  draft: DraftCommentPin | null;
  selectedPinId: number | null;
  ready: boolean;
  busy: boolean;
  refreshing: boolean;
  error: string | null;
  placeDraft: (draft: DraftCommentPin) => void;
  selectPin: (pinId: number) => void;
  closePanel: () => void;
  reload: () => Promise<void>;
  submit: (body: string) => Promise<boolean>;
  setResolved: (pinId: number, resolved: boolean) => Promise<void>;
  editComment: (pinId: number, commentId: number, body: string) => Promise<boolean>;
  removeComment: (pinId: number, commentId: number) => Promise<void>;
  toggleReaction: (pinId: number, commentId: number, emoji: string) => Promise<void>;
};

const CommentPinsContext = createContext<CommentPinsValue | null>(null);

export function useCommentPins(): CommentPinsValue {
  const value = useContext(CommentPinsContext);
  if (!value) {
    throw new Error("useCommentPins must be used inside CommentPinsProvider");
  }
  return value;
}

export function useCommentPinsOptional(): CommentPinsValue | null {
  return useContext(CommentPinsContext);
}

function byCreated(a: CommentPin, b: CommentPin): number {
  const at = new Date(a.created_at).getTime();
  const bt = new Date(b.created_at).getTime();
  if (at !== bt) return at - bt;
  return a.id - b.id;
}

export function CommentPinsProvider({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const packageIdRaw = searchParams.get("packageId");
  const packageId = packageIdRaw ? Number(packageIdRaw) : NaN;
  const ready = Number.isFinite(packageId);
  const commentMode = useBuilderStore((state) => state.commentMode);

  const [pins, setPins] = useState<CommentPin[]>([]);
  const [draft, setDraft] = useState<DraftCommentPin | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadId = useRef(0);
  const inflight = useRef(false);

  const load = useCallback(
    async (manual: boolean) => {
      if (!ready) {
        setPins([]);
        return;
      }
      if (inflight.current && !manual) return;
      inflight.current = true;
      const id = ++loadId.current;
      if (manual) setRefreshing(true);
      try {
        const next = await fetchCommentPins(packageId);
        if (id !== loadId.current) return;
        setPins([...next].sort(byCreated));
        setError(null);
      } catch (err) {
        if (id !== loadId.current) return;
        if (manual) {
          setError(err instanceof Error ? err.message : "Could not load comments");
        }
      } finally {
        inflight.current = false;
        if (manual && id === loadId.current) setRefreshing(false);
      }
    },
    [packageId, ready]
  );

  useEffect(() => {
    if (!commentMode) {
      setDraft(null);
      setSelectedPinId(null);
      return;
    }
    void load(false);
  }, [commentMode, load]);

  const placeDraft = useCallback((next: DraftCommentPin) => {
    setDraft(next);
    setSelectedPinId(null);
    setError(null);
  }, []);

  const selectPin = useCallback((pinId: number) => {
    setDraft(null);
    setSelectedPinId(pinId);
    setError(null);
  }, []);

  const closePanel = useCallback(() => {
    setDraft(null);
    setSelectedPinId(null);
    setError(null);
  }, []);

  const reload = useCallback(async () => {
    await load(true);
  }, [load]);

  const submit = useCallback(
    async (body: string) => {
      const text = body.trim();
      if (!text || busy) return false;
      if (!ready) {
        setError("Save this asset into a project before commenting.");
        return false;
      }
      setBusy(true);
      setError(null);
      try {
        if (draft) {
          const pin = await createCommentPin(packageId, {
            x: draft.x,
            y: draft.y,
            page_key: draft.pageKey,
            body: text,
          });
          loadId.current += 1;
          setPins((current) => [...current, pin].sort(byCreated));
          setDraft(null);
          setSelectedPinId(pin.id);
          return true;
        }
        if (selectedPinId == null) return false;
        const message = await replyToCommentPin(packageId, selectedPinId, text);
        setPins((current) =>
          current.map((pin) =>
            pin.id === selectedPinId
              ? { ...pin, comments: [...pin.comments, message] }
              : pin
          )
        );
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not post comment");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, draft, packageId, ready, selectedPinId]
  );

  const replaceMessage = useCallback((pinId: number, message: CommentMessage) => {
    setPins((current) =>
      current.map((pin) =>
        pin.id === pinId
          ? {
              ...pin,
              comments: pin.comments.map((comment) =>
                comment.id === message.id ? message : comment
              ),
            }
          : pin
      )
    );
  }, []);

  const setResolved = useCallback(
    async (pinId: number, resolved: boolean) => {
      if (!ready || busy) return;
      setBusy(true);
      setError(null);
      try {
        const pin = await setCommentPinResolved(packageId, pinId, resolved);
        setPins((current) =>
          current.map((item) => (item.id === pin.id ? pin : item))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update the pin");
      } finally {
        setBusy(false);
      }
    },
    [busy, packageId, ready]
  );

  const editComment = useCallback(
    async (pinId: number, commentId: number, body: string) => {
      const text = body.trim();
      if (!ready || busy || !text) return false;
      setBusy(true);
      setError(null);
      try {
        const message = await editCommentMessage(packageId, pinId, commentId, text);
        replaceMessage(pinId, message);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not edit comment");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, packageId, ready, replaceMessage]
  );

  const removeComment = useCallback(
    async (pinId: number, commentId: number) => {
      if (!ready || busy) return;
      setBusy(true);
      setError(null);
      try {
        const result = await deleteCommentMessage(packageId, pinId, commentId);
        if (result.pin_removed) {
          setPins((current) => current.filter((pin) => pin.id !== pinId));
          setSelectedPinId((current) => (current === pinId ? null : current));
          setDraft(null);
          return;
        }
        setPins((current) =>
          current.map((pin) =>
            pin.id === pinId
              ? {
                  ...pin,
                  comments: pin.comments.filter((comment) => comment.id !== commentId),
                }
              : pin
          )
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete comment");
      } finally {
        setBusy(false);
      }
    },
    [busy, packageId, ready]
  );

  const toggleReaction = useCallback(
    async (pinId: number, commentId: number, emoji: string) => {
      if (!ready || busy) return;
      setError(null);
      try {
        const message = await toggleCommentReaction(
          packageId,
          pinId,
          commentId,
          emoji
        );
        replaceMessage(pinId, message);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update reaction");
      }
    },
    [busy, packageId, ready, replaceMessage]
  );

  useEffect(() => {
    if (!commentMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!draft && selectedPinId == null) return;
      event.preventDefault();
      setDraft(null);
      setSelectedPinId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commentMode, draft, selectedPinId]);

  const value = useMemo<CommentPinsValue>(
    () => ({
      pins,
      draft,
      selectedPinId,
      ready,
      busy,
      refreshing,
      error,
      placeDraft,
      selectPin,
      closePanel,
      reload,
      submit,
      setResolved,
      editComment,
      removeComment,
      toggleReaction,
    }),
    [
      pins,
      draft,
      selectedPinId,
      ready,
      busy,
      refreshing,
      error,
      placeDraft,
      selectPin,
      closePanel,
      reload,
      submit,
      setResolved,
      editComment,
      removeComment,
      toggleReaction,
    ]
  );

  return (
    <CommentPinsContext.Provider value={value}>
      {children}
    </CommentPinsContext.Provider>
  );
}
