"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, LogOut } from "lucide-react";
import { api, uploadApi } from "@/lib/api";
import { AVATAR_PRESET, checkCommunityImage } from "@/lib/imagePresets";
import { ImageCropDialog } from "@/components/upload/ImageCropDialog";
import { UploadProgress } from "@/components/upload/UploadProgress";
import type { SessionUser } from "@/lib/types";
import { profileSchema, type ProfileValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { STOREFRONT_URL } from "@/lib/site";
import { btnOutline, btnPrimary, card, inputClass } from "@/lib/ui";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

export default function AccountPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user && !leaving) router.replace("/login");
  }, [loading, user, leaving, router]);

  async function onSignOut() {
    setLeaving(true);
    setError(null);
    if (await logout()) router.replace("/");
    else {
      setLeaving(false);
      setError("Could not sign out. Try again.");
    }
  }

  if (!user) return <p className="text-sm text-text-secondary">{leaving ? "Signing out…" : "Opening your account…"}</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-20 lg:pb-0">
      <div>
        <h1 className="text-3xl font-semibold">{user.is_new ? "Welcome. Set up your page" : "Your account"}</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {user.is_new
            ? "Check your details, then save. After that people can open your page and follow you."
            : "This is what people see on your page and next to your posts."}
        </p>
      </div>

      <Profile key={user.id} user={user} />

      <section className={`${card} p-5 sm:p-6`}>
        <h2 className="font-semibold">Verified badge</h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          {user.author.shop || user.role === "vendor" ? (
            "Every Niyenin vendor is verified. The green tick shows next to your name everywhere in the lookbook."
          ) : user.role === "super_admin" || user.role === "admin" || user.role === "moderator" ? (
            "Staff accounts are already verified. The green tick shows next to your name everywhere in the lookbook."
          ) : user.author.verified ? (
            "You bought from the Niyenin shop, so you are verified. The green tick shows next to your name everywhere in the lookbook."
          ) : (
            <>
              Buy something from the shop with this account. When your order is delivered and paid, you get the green tick
              automatically.{" "}
              <a href={`${STOREFRONT_URL}/shop`} className="font-semibold text-brand-primary hover:underline">
                Go to the shop
              </a>
            </>
          )}
        </p>
      </section>

      <section className={`${card} flex flex-wrap items-center gap-4 p-5 sm:p-6`}>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-semibold">Sign out</h2>
          <p className="mt-1 break-words text-sm text-text-secondary">
            Signed in as {user.email}.{user.role === "customer" && " This also signs you out of the shop."}
          </p>
          {error && (
            <p role="alert" className="mt-1 text-sm text-error">
              {error}
            </p>
          )}
        </div>
        <button type="button" disabled={leaving} onClick={() => void onSignOut()} className={btnOutline}>
          <LogOut aria-hidden className="size-4" />
          {leaving ? "Signing out…" : "Sign out"}
        </button>
      </section>
    </div>
  );
}

function Profile({ user }: { user: SessionUser }) {
  const { refresh } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const shop = user.author.shop;
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: user.first_name,
      last_name: user.last_name,
      bio: user.bio ?? "",
      city: user.city ?? "",
    },
  });
  const saving = form.formState.isSubmitting;

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    const problem = await checkCommunityImage(file, AVATAR_PRESET.maxBytes);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setCropFile(file);
  }

  async function uploadPhoto(file: File) {
    setCropFile(null);
    setUploading(true);
    setProgress(0);
    setPhotoError(null);
    try {
      const body = new FormData();
      body.append("avatar", file);
      await uploadApi("v1/community/me/avatar", body, setProgress);
      await refresh();
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Could not upload the photo");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(values: ProfileValues) {
    setResult(null);
    try {
      await api("v1/community/me/profile", { method: "PATCH", body: JSON.stringify(values) });
      await refresh();
      form.reset(values);
      setResult({ ok: true, text: "Saved." });
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Could not save" });
    }
  }

  return (
    <section className={`${card} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center gap-4 border-b border-border-default pb-5">
        <AuthorAvatar author={user.author} className="size-20 text-3xl" />
        <div className="min-w-0 flex-1 basis-56">
          <p className="flex text-lg font-semibold">
            <AuthorName author={user.author} />
          </p>
          {shop ? (
            <p className="mt-0.5 text-sm text-text-secondary">
              People see your store name and logo. Change them in the store dashboard.
            </p>
          ) : (
            <>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className={`${btnOutline} mt-2 cursor-pointer`}
              >
                <Camera aria-hidden className="size-4" />
                {uploading ? "Uploading…" : "Change photo"}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={AVATAR_PRESET.accept}
                aria-label="Profile photo"
                className="hidden"
                onChange={(event) => {
                  void onPhoto(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <p className="mt-2 text-xs text-text-secondary">{AVATAR_PRESET.hint}</p>
              {uploading && <UploadProgress value={progress} label="Uploading photo" />}
              {cropFile && (
                <ImageCropDialog
                  file={cropFile}
                  title="Crop profile photo"
                  square
                  maxEdge={AVATAR_PRESET.maxEdge}
                  maxBytes={AVATAR_PRESET.maxBytes}
                  minEdge={200}
                  onCancel={() => setCropFile(null)}
                  onConfirm={(file) => void uploadPhoto(file)}
                />
              )}
            </>
          )}
          {photoError && (
            <p role="alert" className="mt-1 text-sm text-error">
              {photoError}
            </p>
          )}
        </div>
        {!user.is_new && (
          <Link href={`/people/${user.author.page}`} className={btnOutline}>
            View my page
          </Link>
        )}
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="first_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>First name</FormLabel>
                  <FormControl>
                    <input {...field} autoComplete="given-name" className={inputClass} />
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
                    <input {...field} autoComplete="family-name" className={inputClass} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="bio"
            render={({ field }) => (
              <FormItem>
                <FormLabel>About</FormLabel>
                <FormControl>
                  <textarea {...field} rows={3} className={inputClass} />
                </FormControl>
                <FormDescription>A few words about you or what you sell. Up to 300 characters.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem>
                <FormLabel>City</FormLabel>
                <FormControl>
                  <input {...field} autoComplete="address-level2" className={inputClass} />
                </FormControl>
                <FormDescription>Shown on your page. Leave it empty to hide it.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={saving} className={btnPrimary}>
              {saving ? "Saving…" : "Save"}
            </button>
            {result && (
              <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm text-text-secondary" : "text-sm text-error"}>
                {result.text}
              </p>
            )}
          </div>
        </form>
      </Form>
    </section>
  );
}
