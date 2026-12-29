"use client";

import { useCallback, useEffect, useState } from "react";
import { messageForAuthCode } from "@/lib/authErrors";
import { useAppleLogin, type AppleCredential } from "@/hooks/useAppleLogin";
import { useFacebookLogin } from "@/hooks/useFacebookLogin";
import { useGoogleIdToken } from "@/hooks/useGoogleIdToken";

export type SocialProvider = "google" | "facebook" | "apple";

type PublicProviders = Record<SocialProvider, { enabled: boolean; client_id: string | null }>;

const LABEL: Record<SocialProvider, string> = {
  google: "Google",
  facebook: "Facebook",
  apple: "Apple",
};

let providersCache: Promise<PublicProviders | null> | null = null;

function fetchProviders(): Promise<PublicProviders | null> {
  providersCache ??= fetch("/api/backend/auth/social-providers", {
    headers: { Accept: "application/json" },
    credentials: "include",
  })
    .then(async (res) => (res.ok ? ((await res.json()) as { providers: PublicProviders }).providers : null))
    .catch(() => {
      providersCache = null;
      return null;
    });
  return providersCache;
}

/** Same shopper providers as the storefront. Tokens stay on the session route. */
export function useSocialLogin(onSignedIn: () => Promise<void>) {
  const [providers, setProviders] = useState<PublicProviders | null>(null);
  const [loadingProvider, setLoadingProvider] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchProviders().then((next) => {
      if (!cancelled) setProviders(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const complete = useCallback(
    async (provider: SocialProvider, credentials: Record<string, string | undefined>) => {
      setError(null);
      setLoadingProvider(provider);
      const fallback = `${LABEL[provider]} sign-in failed`;
      try {
        const res = await fetch("/api/session/social", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider, ...credentials }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
        if (!res.ok) {
          setError(messageForAuthCode(data.code, data.message ?? fallback));
          return;
        }
        await onSignedIn();
      } catch {
        setError(fallback);
      } finally {
        setLoadingProvider(null);
      }
    },
    [onSignedIn],
  );

  const onGoogle = useCallback((payload: { accessToken: string }) => {
    void complete("google", payload);
  }, [complete]);
  const onFacebook = useCallback((payload: { accessToken: string }) => {
    void complete("facebook", payload);
  }, [complete]);
  const onApple = useCallback((payload: AppleCredential) => {
    void complete("apple", payload);
  }, [complete]);

  const enabledId = (provider: SocialProvider) =>
    providers?.[provider].enabled ? providers[provider].client_id : null;

  const google = useGoogleIdToken(onGoogle, providers ? enabledId("google") : null);
  const facebook = useFacebookLogin(enabledId("facebook"), onFacebook);
  const apple = useAppleLogin(enabledId("apple"), onApple);

  const start = useCallback(
    (provider: SocialProvider) => {
      setError(null);
      google.clearError();
      facebook.clearError();
      apple.clearError();
      if (provider === "google") google.promptGoogleSignIn();
      else if (provider === "facebook") facebook.start();
      else void apple.start();
    },
    [google, facebook, apple],
  );

  const enabled: Record<SocialProvider, boolean> = {
    google: Boolean(providers?.google.enabled && providers.google.client_id),
    facebook: Boolean(providers?.facebook.enabled && providers.facebook.client_id),
    apple: Boolean(providers?.apple.enabled && providers.apple.client_id),
  };

  return {
    enabled,
    hasAny: enabled.google || enabled.facebook || enabled.apple,
    loadingProvider,
    error: error ?? google.error ?? facebook.error ?? apple.error,
    start,
  };
}
