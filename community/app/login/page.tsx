"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetchCsrf } from "@/lib/api";
import { loginSchema, type LoginValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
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
      <p className="text-[11px] uppercase tracking-[0.22em] text-ink/40">Members and makers</p>
      <h1 className="mt-2 font-serif text-4xl">Sign in to the lookbook</h1>
      <p className="mt-2 text-sm leading-6 text-ink/60">
        Use the same Niyenin account as the shop or your store. Customers and vendors both belong here.
      </p>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-4 rounded-[28px] bg-white p-6 ring-1 ring-ink/5">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <input {...field} type="email" className="w-full rounded-2xl border border-ink/10 px-3 py-2 outline-none" />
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
                  <input {...field} type="password" className="w-full rounded-2xl border border-ink/10 px-3 py-2 outline-none" />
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
                    <input {...field} inputMode="numeric" className="w-full rounded-2xl border border-ink/10 px-3 py-2 outline-none" />
                  </FormControl>
                  <FormDescription>This account has an authenticator turned on.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          {error && <p className="text-sm text-live">{error}</p>}
          <button type="submit" className="w-full rounded-full bg-ink py-3 text-sm font-medium text-paper">
            Enter lookbook
          </button>
        </form>
      </Form>
    </div>
  );
}
