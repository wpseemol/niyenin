"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetchCsrf } from "@/lib/api";
import { loginSchema, type LoginValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { LookIcon } from "@/components/ui/look-icon";
import { btnPrimary, card, inputClass } from "@/lib/ui";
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
  const { refresh } = useAuth();
  const [needTotp, setNeedTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", totp_code: "" },
  });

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
      if (!res.ok) {
        setError(data.message ?? "Could not sign in");
        return;
      }
      await refresh();
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    }
  }

  return (
    <div className="mx-auto max-w-md pb-20">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Members and makers</p>
      <h1 className="mt-2 flex items-center gap-3 text-3xl font-semibold">
        <LookIcon name="security" className="size-8" />
        Sign in to the lookbook
      </h1>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        Use the same Niyenin account as the shop or your store. Customers and vendors both belong here.
      </p>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className={`${card} mt-8 space-y-4 p-6`}>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <input {...field} type="email" className={inputClass} />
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
                <FormControl>
                  <input {...field} type="password" className={inputClass} />
                </FormControl>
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
                    <input {...field} inputMode="numeric" className={inputClass} />
                  </FormControl>
                  <FormDescription>This account has an authenticator turned on.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          {error && <p className="text-sm text-error">{error}</p>}
          <button type="submit" className={`${btnPrimary} w-full py-3`}>
            Enter lookbook
          </button>
        </form>
      </Form>
    </div>
  );
}
