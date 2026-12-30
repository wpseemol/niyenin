"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { recordPostView } from "@/lib/postView";

/** Count a feed card after it stays on screen for a moment. */
export function usePostView(postId: string) {
  const { user } = useAuth();
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!user || !node) return;
    let timer = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          timer = window.setTimeout(() => recordPostView(postId), 900);
        } else {
          window.clearTimeout(timer);
        }
      },
      { threshold: 0.55 },
    );
    observer.observe(node);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [postId, user]);

  return ref;
}
