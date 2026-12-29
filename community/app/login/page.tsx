"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetchCsrf } from "@/lib/api";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { loginSchema, type LoginValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { LookbookWall } from "@/components/auth/LookbookWall";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { useSocialLogin } from "@/hooks/useSocialLogin";
import { LookIcon } from "@/components/ui/look-icon";
import { btnPrimary, inputClass } from "@/lib/ui";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, refresh } = useAuth();
  const [needTotp, setNeedTotp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "", totp_code: "" },
  });
  const busy = form.formState.isSubmitting;
  const finishSocial = useCallback(async () => {
    await refresh();
  }, [refresh]);
  const social = useSocialLogin(finishSocial);
  const locked = busy || social.loadingProvider !== null;

  // Covers this form, and someone who signs in on the shop and comes back to this tab.
  useEffect(() => {
    // The first time, people set up their page.
    if (!loading && user) router.replace(user.is_new ? "/account" : "/");
  }, [loading, user, router]);

  async function onSubmit(values: LoginValues) {
    setError(null);
    try {
      const csrfToken = await fetchCsrf();
      const res = await fetch("/api/session/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ ...values, csrfToken }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
      if (data.code === "TWO_FACTOR_REQUIRED") {
        setNeedTotp(true);
        setError(data.message ?? "Enter your authenticator code");
        return;
      }
      if (data.code?.startsWith("CAPTCHA_")) {
        setError("An extra security check is on. Sign in on the Niyenin shop, then come back here.");
        return;
      }
      if (!res.ok) {
        setError(data.message ?? "Could not sign in");
        return;
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    }
  }

  return (
    <div className="grid overflow-hidden rounded-2xl border border-border-default bg-bg-surface lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <LookbookWall />

      <section className="order-1 flex flex-col justify-center p-6 sm:p-8 lg:order-2 lg:p-10">
        <h1 className="flex items-center gap-3 text-3xl font-semibold">
          <LookIcon name="security" className="size-8" />
          Sign in
        </h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          Use your Niyenin account. Shoppers are signed in on the shop at the same time.
        </p>

        {social.hasAny ? (
          <div className="mt-6">
            <SocialAuthButtons
              enabled={social.enabled}
              onSelect={(provider) => {
                setError(null);
                social.start(provider);
              }}
              loadingProvider={social.loadingProvider}
              disabled={locked}
            />
            <div className="my-5 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-border-default" />
              <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">Or</span>
              <span className="h-px flex-1 bg-border-default" />
            </div>
          </div>
        ) : null}

        <Form {...form}>
          <form
            method="post"
            onSubmit={form.handleSubmit(onSubmit, () => setError(null))}
            className={cn("space-y-4", social.hasAny ? "" : "mt-6")}
            noValidate
          >
            <FormField
              control={form.control}
              name="identifier"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email or username</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      className={cn(inputClass, "py-2.5")}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <input
                        {...field}
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        className={cn(inputClass, "py-2.5 pr-16")}
                      />
                    </FormControl>
                    <button
                      type="button"
                      onClick={() => setShowPassword((shown) => !shown)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-text-secondary hover:text-brand-primary"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            {needTotp && (
              <FormField
                control={form.control}
                name="totp_code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Authenticator code</FormLabel>
                    <FormControl>
                      <input
                        {...field}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        className={cn(inputClass, "py-2.5")}
                      />
                    </FormControl>
                    <FormDescription>This account has an authenticator turned on.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {(error || social.error) && (
              <p role="alert" className="rounded border border-error/20 bg-error/5 px-3 py-2 text-sm text-error">
                {error ?? social.error}
              </p>
            )}
            <button type="submit" disabled={locked} className={`${btnPrimary} w-full py-3`}>
              {busy ? "Signing in…" : "Enter the lookbook"}
            </button>
          </form>
        </Form>

        <div className="mt-6 space-y-2 border-t border-border-default pt-5 text-sm text-text-secondary">
          <p>
            New here?{" "}
            <Link href="/register" className="font-semibold text-brand-primary hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
