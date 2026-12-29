"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const GIS_SRC = "https://accounts.google.com/gsi/client";

type GoogleTokenClient = {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: {
              access_token?: string;
              error?: string;
              error_description?: string;
            }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

function loadGisScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.google?.accounts?.oauth2) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
  if (existing) {
    return new Promise((resolve, reject) => {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Failed to load Google Sign-In")));
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google Sign-In"));
    document.head.appendChild(script);
  });
}

/** Google Identity Services popup. Returns an access token for the session route. */
export function useGoogleIdToken(
  onCredential: (payload: { accessToken: string }) => void,
  clientIdOverride?: string | null,
) {
  const clientId = (clientIdOverride ?? "").trim();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const callbackRef = useRef(onCredential);
  const tokenClientRef = useRef<GoogleTokenClient | null>(null);

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    void loadGisScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.oauth2) return;
        tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: "openid email profile",
          callback: (response) => {
            if (response.error) {
              if (response.error === "access_denied") {
                setError(null);
                return;
              }
              setError(response.error_description || "Google Sign-In failed. Try again.");
              return;
            }
            if (!response.access_token) {
              setError("Google did not return an access token");
              return;
            }
            setError(null);
            callbackRef.current({ accessToken: response.access_token });
          },
        });
        setReady(true);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Google Sign-In unavailable");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const promptGoogleSignIn = useCallback(() => {
    if (!clientId) {
      setError("Google Sign-In is not configured");
      return;
    }
    if (!ready || !tokenClientRef.current) {
      setError("Google Sign-In is still loading. Try again in a moment.");
      return;
    }
    setError(null);
    try {
      tokenClientRef.current.requestAccessToken({ prompt: "select_account" });
    } catch {
      setError("Google Sign-In could not open. Allow popups and try again.");
    }
  }, [clientId, ready]);

  return {
    error,
    clearError: () => setError(null),
    promptGoogleSignIn,
  };
}
