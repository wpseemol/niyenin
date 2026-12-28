"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import type { Session } from "next-auth";
import { logoutSession } from "@/lib/logoutSession";
import { useAppDispatch } from "@/store/hooks";

function customerId(session: Session | null | undefined) {
  return session?.backendUser && !session.error ? session.backendUser.id : null;
}

/**
 * The community site shares this login cookie. When the shopper comes back to this tab, check
 * whether they signed in or out over there and catch up. Nothing changes if the user is the same,
 * so this does not bring back the focus polling that AuthSessionProvider turns off.
 */
export default function SharedLoginSync() {
  const { data, status, update } = useSession();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const lastCheck = useRef(0);
  const currentId = customerId(data);

  useEffect(() => {
    if (status === "loading") return;

    async function check() {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck.current < 2000) return;
      lastCheck.current = Date.now();

      let next: Session | null;
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        // A failed check is not a sign-out.
        if (!res.ok) return;
        next = (await res.json()) as Session | null;
      } catch {
        return;
      }

      const nextId = customerId(next);
      if (nextId === currentId) return;
      if (nextId) await update();
      else await logoutSession(dispatch);
      // Lets the proxy move the shopper off /login, or off /account after a sign-out.
      router.refresh();
    }

    const onReturn = () => void check();
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [currentId, dispatch, router, status, update]);

  return null;
}
