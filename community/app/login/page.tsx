"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetchCsrf } from "@/lib/api";
import { STOREFRONT_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { loginSchema, type LoginValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { useSocialLogin } from "@/hooks/useSocialLogin";
import { LookIcon, type LookIconName } from "@/components/ui/look-icon";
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

/** The lookbook wall, as an introduction: what you can do once you are in. */
const WALL: { icon: LookIconName; title: string; text: string; tile: string; white?: boolean }[] = [
  {
    icon: "fashion",
    title: "Post a look",
    text: "A note, a photo set, or a short film.",
    tile: "bg-brand-tint pt-6 pb-10",
  },
  {
    icon: "pinned-product",
    title: "Pin a product",
    text: "Show people where it came from.",
    tile: "border border-border-default bg-bg-surface",
  },
  {
    icon: "go-live",
    title: "Open a stage",
    text: "Go live and talk with the room.",
    tile: "bg-[#002603] text-white",
    white: true,
  },
  {
    icon: "makers",
    title: "Meet the makers",
    text: "Shoppers and stores share one wall.",
    tile: "bg-brand-primary pt-6 pb-10 text-white",
    white: true,
  },
];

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
      <section className="order-2 border-t border-border-default bg-bg-subtle p-6 sm:p-8 lg:order-1 lg:border-r lg:border-t-0 lg:p-10">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Niyenin Lookbook</p>
        <h2 className="mt-2 max-w-sm text-2xl font-semibold leading-tight sm:text-3xl">Your spot on the wall is waiting.</h2>
        <div className="mt-6 columns-1 gap-4 sm:columns-2">
          {WALL.map((item) => (
            <div key={item.title} className={cn("mb-4 break-inside-avoid rounded-xl p-5", item.tile)}>
              <LookIcon name={item.icon} tone={item.white ? "white" : "theme"} className="size-7" />
              <p className="mt-4 text-lg font-semibold leading-tight">{item.title}</p>
              <p className={cn("mt-1 text-sm leading-6", item.white ? "text-white/85" : "text-text-secondary")}>{item.text}</p>
            </div>
          ))}
        </div>
      </section>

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
            <a href={`${STOREFRONT_URL}/register`} className="font-semibold text-brand-primary hover:underline">
              Create an account on the shop
            </a>
          </p>
          <p>Stores and staff use email and password.</p>
        </div>
      </section>
    </div>
  );
}
