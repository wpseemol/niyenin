"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetchCsrf } from "@/lib/api";
import { messageForAuthCode } from "@/lib/authErrors";
import { STOREFRONT_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { registerFormSchema, type RegisterFormValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { LookbookWall } from "@/components/auth/LookbookWall";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { useSocialLogin } from "@/hooks/useSocialLogin";
import { LookIcon } from "@/components/ui/look-icon";
import { btnPrimary, inputClass } from "@/lib/ui";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading, refresh } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { first_name: "", last_name: "", email: "", password: "", confirmPassword: "" },
  });
  const busy = form.formState.isSubmitting;
  const finishSocial = useCallback(async () => {
    await refresh();
  }, [refresh]);
  const social = useSocialLogin(finishSocial);
  const locked = busy || social.loadingProvider !== null;

  useEffect(() => {
    if (!loading && user) router.replace(user.is_new ? "/account" : "/");
  }, [loading, user, router]);

  async function onSubmit(values: RegisterFormValues) {
    setError(null);
    if (!agreed) {
      setError("Please agree to the terms");
      return;
    }
    try {
      const csrfToken = await fetchCsrf();
      const res = await fetch("/api/session/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({
          first_name: values.first_name,
          last_name: values.last_name,
          email: values.email,
          password: values.password,
          csrfToken,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
      if (data.code?.startsWith("CAPTCHA_")) {
        setError("An extra security check is on. Create the account on the Niyenin shop, then come back here.");
        return;
      }
      if (!res.ok) {
        setError(messageForAuthCode(data.code, data.message ?? "Could not create the account"));
        return;
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account");
    }
  }

  return (
    <div className="grid overflow-hidden rounded-2xl border border-border-default bg-bg-surface lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <LookbookWall />

      <section className="order-1 flex flex-col justify-center p-6 sm:p-8 lg:order-2 lg:p-10">
        <h1 className="flex items-center gap-3 text-3xl font-semibold">
          <LookIcon name="security" className="size-8" />
          Create account
        </h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          One Niyenin account for the lookbook and the shop.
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
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="first_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>First name</FormLabel>
                    <FormControl>
                      <input {...field} autoComplete="given-name" className={cn(inputClass, "py-2.5")} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="last_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Last name</FormLabel>
                    <FormControl>
                      <input {...field} autoComplete="family-name" className={cn(inputClass, "py-2.5")} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <input {...field} type="email" autoComplete="email" className={cn(inputClass, "py-2.5")} />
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
                        autoComplete="new-password"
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
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm password</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className={cn(inputClass, "py-2.5")}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-6 text-text-secondary">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                className="mt-1 size-4 shrink-0 accent-brand-primary"
              />
              <span>
                I agree to the{" "}
                <a href={`${STOREFRONT_URL}/terms`} className="font-semibold text-brand-primary hover:underline">
                  Terms &amp; Conditions
                </a>{" "}
                and{" "}
                <a href={`${STOREFRONT_URL}/privacy-policy`} className="font-semibold text-brand-primary hover:underline">
                  Privacy Policy
                </a>
              </span>
            </label>
            {(error || social.error) && (
              <p role="alert" className="rounded border border-error/20 bg-error/5 px-3 py-2 text-sm text-error">
                {error ?? social.error}
              </p>
            )}
            <button type="submit" disabled={locked} className={`${btnPrimary} w-full py-3`}>
              {busy ? "Creating account…" : "Create account"}
            </button>
          </form>
        </Form>

        <div className="mt-6 border-t border-border-default pt-5 text-sm text-text-secondary">
          <p>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-brand-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
