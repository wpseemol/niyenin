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
import { PROFILE_LINK_FIELDS } from "@/lib/profileLinks";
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

function profileValues(user: SessionUser): ProfileValues {
  return {
    first_name: user.first_name,
    last_name: user.last_name,
    bio: user.bio ?? "",
    city: user.city ?? "",
    whatsapp: user.whatsapp ?? "",
    facebook: user.facebook ?? "",
    instagram: user.instagram ?? "",
    youtube: user.youtube ?? "",
    tiktok: user.tiktok ?? "",
    x: user.x ?? "",
    website: user.website ?? "",
  };
}

function roleLabel(user: SessionUser) {
  if (user.author.shop) return "Store";
  if (user.role === "vendor") return "Vendor";
  if (user.role === "super_admin" || user.role === "admin" || user.role === "moderator") return "Staff";
  return "Member";
}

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

  if (!user) {
    return <p className="text-sm text-text-secondary">{leaving ? "Signing out…" : "Opening your account…"}</p>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-20 lg:pb-0">
      <header className="border-b border-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-text-secondary">Account</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          {user.is_new ? "Set up your page" : "Your profile"}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-text-secondary">
          {user.is_new
            ? "Add your photo, a short introduction, and the links people can use to reach you."
            : "Photo, contact details, and links on this page show on your public lookbook profile."}
        </p>
      </header>

      <Profile key={user.id} user={user} />

      <section className={`${card} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Verified badge</h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-text-secondary">
              {user.author.shop || user.role === "vendor" ? (
                "Every Niyenin vendor is verified. The green tick shows next to your name."
              ) : user.role === "super_admin" || user.role === "admin" || user.role === "moderator" ? (
                "Staff accounts are already verified. The green tick shows next to your name."
              ) : user.author.verified ? (
                "You bought from the Niyenin shop, so you are verified. The green tick shows next to your name."
              ) : (
                <>
                  The green tick appears after a paid order from the shop is delivered.{" "}
                  <a href={`${STOREFRONT_URL}/shop`} className="font-semibold text-brand-primary hover:underline">
                    Go to the shop
                  </a>
                </>
              )}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              user.author.verified ? "bg-brand-tint text-brand-hover" : "bg-bg-subtle text-text-secondary"
            }`}
          >
            {user.author.verified ? "Verified" : "Not verified yet"}
          </span>
        </div>
      </section>

      <section className={`${card} flex flex-wrap items-center gap-4 p-5 sm:p-6`}>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-base font-semibold">Sign out</h2>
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
  const hasPhoto = Boolean(user.author.avatar?.path);
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: profileValues(user),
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
      const saved = await api<{ user: SessionUser }>("v1/community/me/profile", {
        method: "PATCH",
        body: JSON.stringify(values),
      });
      await refresh();
      form.reset(profileValues(saved.user));
      setResult({ ok: true, text: "Profile saved." });
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Could not save" });
    }
  }

  return (
    <section className={`${card} overflow-hidden`}>
      <div className="border-b border-border-default bg-bg-subtle px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            <AuthorAvatar author={user.author} className="size-24 text-3xl" />
            {!shop && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                aria-label={hasPhoto ? "Change profile photo" : "Add profile photo"}
                className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border border-border-default bg-bg-surface text-text-primary shadow-sm hover:border-brand-primary hover:text-brand-primary"
              >
                <Camera aria-hidden className="size-4" />
              </button>
            )}
          </div>
          <div className="min-w-0 flex-1 basis-52">
            <p className="flex text-xl font-semibold tracking-tight">
              <AuthorName author={user.author} />
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              {roleLabel(user)}
              {user.username ? ` · @${user.username}` : ""}
            </p>
            {shop && (
              <p className="mt-2 text-sm leading-6 text-text-secondary">
                People see your store name and logo. Change them in the store dashboard.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {!shop && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className={`${btnOutline} cursor-pointer`}
              >
                <Camera aria-hidden className="size-4" />
                {uploading ? "Uploading…" : hasPhoto ? "Change photo" : "Add photo"}
              </button>
            )}
            {!user.is_new && (
              <Link href={`/people/${user.author.page}`} className={btnOutline}>
                View page
              </Link>
            )}
          </div>
        </div>
        {!shop && (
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
        )}
        {!shop && <p className="mt-3 text-xs leading-5 text-text-secondary">{AVATAR_PRESET.hint}</p>}
        {uploading && (
          <div className="mt-4">
            <UploadProgress value={progress} label="Uploading photo" />
          </div>
        )}
        {photoError && (
          <p role="alert" className="mt-3 text-sm text-error">
            {photoError}
          </p>
        )}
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
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 px-5 py-6 sm:px-6" noValidate>
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Personal details</h2>
              <p className="mt-1 text-sm text-text-secondary">Your name, a short introduction, and your city.</p>
            </div>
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
                    <textarea {...field} rows={4} className={inputClass} />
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
          </div>

          <div className="space-y-4 border-t border-border-default pt-6">
            <div>
              <h2 className="text-base font-semibold">Contact and links</h2>
              <p className="mt-1 text-sm text-text-secondary">
                WhatsApp and social links appear on your public page. Leave a field empty to hide it.
              </p>
            </div>
            <FormField
              control={form.control}
              name="whatsapp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>WhatsApp number</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="01712345678"
                      className={inputClass}
                    />
                  </FormControl>
                  <FormDescription>Bangladesh mobile, or a number that starts with + and the country code.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {PROFILE_LINK_FIELDS.map((item) => (
                <FormField
                  key={item.key}
                  control={form.control}
                  name={item.key}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{item.label}</FormLabel>
                      <FormControl>
                        <input
                          {...field}
                          type="url"
                          inputMode="url"
                          autoComplete="url"
                          placeholder={item.placeholder}
                          className={inputClass}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border-default pt-5">
            <button disabled={saving} className={btnPrimary}>
              {saving ? "Saving…" : "Save profile"}
            </button>
            {result && (
              <p
                role={result.ok ? "status" : "alert"}
                className={result.ok ? "text-sm text-text-secondary" : "text-sm text-error"}
              >
                {result.text}
              </p>
            )}
          </div>
        </form>
      </Form>
    </section>
  );
}
