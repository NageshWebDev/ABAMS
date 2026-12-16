"use client";

import { useEffect, useRef } from "react";

import { useBuilderStore } from "../store/builderStore";

/**
 * Comment tool and the hand tool take turns.
 * Turning one on turns the other off, including the H key.
 */
export function useCommentHandExclusive(
  handToolActive: boolean,
  setHandTool: (active: boolean) => void
) {
  const commentToolActive = useBuilderStore((state) => state.commentToolActive);
  const setCommentToolActive = useBuilderStore(
    (state) => state.setCommentToolActive
  );
  const prevHand = useRef(handToolActive);
  const prevTool = useRef(commentToolActive);

  useEffect(() => {
    if (handToolActive && !prevHand.current) {
      setCommentToolActive(false);
    }
    prevHand.current = handToolActive;
  }, [handToolActive, setCommentToolActive]);

  useEffect(() => {
    if (commentToolActive && !prevTool.current) {
      setHandTool(false);
    }
    prevTool.current = commentToolActive;
  }, [commentToolActive, setHandTool]);
}
