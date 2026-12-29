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
import { btnOutline, btnPrimary, inputClass } from "@/lib/ui";
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";

const panel = "rounded-2xl border border-border-default bg-bg-surface";
const fieldClass = `${inputClass} h-11 rounded-lg bg-bg-subtle px-3.5`;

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
        return (
            <p className="text-sm text-text-secondary">
                {leaving ? "Signing out…" : "Opening your account…"}
            </p>
        );
    }

    return (
        <div className="mx-auto max-w-4xl space-y-5 pb-20 lg:pb-0">
            <header>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-primary">
                    Account
                </p>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                    {user.is_new ? "Set up your page" : "Your profile"}
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-text-secondary">
                    {user.is_new
                        ? "Add your photo, a short introduction, and the links people can use to reach you."
                        : "Photo, contact details, and links on this page show on your public lookbook profile."}
                </p>
            </header>

            <Profile key={user.id} user={user} />

            <div className="grid gap-4 sm:grid-cols-2">
                <section className={`${panel} p-5`}>
                    <div className="flex items-start justify-between gap-3">
                        <h2 className="text-sm font-semibold">
                            Verified badge
                        </h2>
                        <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                user.author.verified
                                    ? "bg-brand-tint text-brand-hover"
                                    : "bg-bg-subtle text-text-secondary"
                            }`}
                        >
                            {user.author.verified ? "Verified" : "Not verified"}
                        </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-text-secondary">
                        {user.author.verified ? (
                            user.role === "super_admin" ||
                            user.role === "admin" ||
                            user.role === "moderator" ? (
                                "Your account is verified. The green tick shows next to your name."
                            ) : (
                                "You bought a product from the shop, so the green tick shows next to your name."
                            )
                        ) : (
                            <>
                                Buy a product to get verified. The tick appears
                                after that paid order is delivered.{" "}
                                <a
                                    href={`${STOREFRONT_URL}/shop`}
                                    className="font-semibold text-brand-primary hover:underline"
                                >
                                    Go to the shop
                                </a>
                            </>
                        )}
                    </p>
                </section>

                <section
                    className={`${panel} flex flex-col justify-between gap-4 p-5`}
                >
                    <div>
                        <h2 className="text-sm font-semibold">Sign out</h2>
                        <p className="mt-2 wrap-break-word text-sm leading-6 text-text-secondary">
                            Signed in as {user.email}.
                            {user.role === "customer" &&
                                " This also signs you out of the shop."}
                        </p>
                        {error && (
                            <p role="alert" className="mt-2 text-sm text-error">
                                {error}
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        disabled={leaving}
                        onClick={() => void onSignOut()}
                        className={`${btnOutline} self-start rounded-lg`}
                    >
                        <LogOut aria-hidden className="size-4" />
                        {leaving ? "Signing out…" : "Sign out"}
                    </button>
                </section>
            </div>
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
    const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
        null,
    );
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
            setPhotoError(
                err instanceof Error
                    ? err.message
                    : "Could not upload the photo",
            );
        } finally {
            setUploading(false);
        }
    }

    async function onSubmit(values: ProfileValues) {
        setResult(null);
        try {
            const saved = await api<{ user: SessionUser }>(
                "v1/community/me/profile",
                {
                    method: "PATCH",
                    body: JSON.stringify(values),
                },
            );
            await refresh();
            form.reset(profileValues(saved.user));
            setResult({ ok: true, text: "Profile saved." });
        } catch (err) {
            setResult({
                ok: false,
                text: err instanceof Error ? err.message : "Could not save",
            });
        }
    }

    return (
        <div className="space-y-4">
            <section className={`${panel} overflow-hidden`}>
                <div className="bg-brand-tint/70 px-5 py-6 sm:px-7">
                    <div className="flex flex-wrap items-center gap-5">
                        <div className="relative">
                            <AuthorAvatar
                                author={user.author}
                                className="size-24 border-2 border-bg-surface text-3xl shadow-sm"
                            />
                            {!shop && (
                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={() => fileRef.current?.click()}
                                    aria-label={
                                        hasPhoto
                                            ? "Change profile photo"
                                            : "Add profile photo"
                                    }
                                    className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border border-border-default bg-bg-surface text-text-primary shadow-sm hover:border-brand-primary hover:text-brand-primary"
                                >
                                    <Camera aria-hidden className="size-4" />
                                </button>
                            )}
                        </div>
                        <div className="min-w-0 flex-1 basis-52">
                            <p className="flex text-2xl font-semibold tracking-tight">
                                <AuthorName author={user.author} />
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span
                                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                        user.author.verified
                                            ? "bg-bg-surface text-brand-hover"
                                            : "bg-bg-surface text-text-secondary"
                                    }`}
                                >
                                    {user.author.verified
                                        ? "Verified"
                                        : "Not verified"}
                                </span>
                                {user.username && (
                                    <span className="text-sm text-text-secondary">
                                        @{user.username}
                                    </span>
                                )}
                            </div>
                            {shop && (
                                <p className="mt-2 text-sm leading-6 text-text-secondary">
                                    People see your store name and logo. Change
                                    them in the store dashboard.
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {!shop && (
                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={() => fileRef.current?.click()}
                                    className={`${btnPrimary} cursor-pointer rounded-lg`}
                                >
                                    <Camera aria-hidden className="size-4" />
                                    {uploading
                                        ? "Uploading…"
                                        : hasPhoto
                                          ? "Change photo"
                                          : "Add photo"}
                                </button>
                            )}
                            {!user.is_new && (
                                <Link
                                    href={`/people/${user.author.page}`}
                                    className={`${btnOutline} rounded-lg`}
                                >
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
                    {!shop && (
                        <p className="mt-4 text-xs leading-5 text-text-secondary">
                            {AVATAR_PRESET.hint}
                        </p>
                    )}
                    {uploading && (
                        <div className="mt-4">
                            <UploadProgress
                                value={progress}
                                label="Uploading photo"
                            />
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
            </section>

            <Form {...form}>
                <form
                    onSubmit={form.handleSubmit(onSubmit)}
                    className="space-y-4"
                    noValidate
                >
                    <section className={`${panel} p-5 sm:p-7`}>
                        <div className="mb-5">
                            <h2 className="text-lg font-semibold tracking-tight">
                                Personal details
                            </h2>
                            <p className="mt-1 text-sm text-text-secondary">
                                Your name, a short introduction, and your city.
                            </p>
                        </div>
                        <div className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    control={form.control}
                                    name="first_name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>First name</FormLabel>
                                            <FormControl>
                                                <input
                                                    {...field}
                                                    autoComplete="given-name"
                                                    className={fieldClass}
                                                />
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
                                                <input
                                                    {...field}
                                                    autoComplete="family-name"
                                                    className={fieldClass}
                                                />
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
                                            <textarea
                                                {...field}
                                                rows={4}
                                                className={`${fieldClass} h-auto py-3`}
                                            />
                                        </FormControl>
                                        <FormDescription>
                                            A few words about you or what you
                                            sell. Up to 300 characters.
                                        </FormDescription>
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
                                            <input
                                                {...field}
                                                autoComplete="address-level2"
                                                className={fieldClass}
                                            />
                                        </FormControl>
                                        <FormDescription>
                                            Shown on your page. Leave it empty
                                            to hide it.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                    </section>

                    <section className={`${panel} p-5 sm:p-7`}>
                        <div className="mb-5">
                            <h2 className="text-lg font-semibold tracking-tight">
                                Contact and links
                            </h2>
                            <p className="mt-1 text-sm text-text-secondary">
                                WhatsApp and social links appear on your public
                                page. Leave a field empty to hide it.
                            </p>
                        </div>
                        <div className="space-y-4">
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
                                                className={fieldClass}
                                            />
                                        </FormControl>
                                        <FormDescription>
                                            Bangladesh mobile, or a number that
                                            starts with + and the country code.
                                        </FormDescription>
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
                                                <FormLabel>
                                                    {item.label}
                                                </FormLabel>
                                                <FormControl>
                                                    <input
                                                        {...field}
                                                        type="url"
                                                        inputMode="url"
                                                        autoComplete="url"
                                                        placeholder={
                                                            item.placeholder
                                                        }
                                                        className={fieldClass}
                                                    />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                ))}
                            </div>
                        </div>
                    </section>

                    <div
                        className={`${panel} flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7`}
                    >
                        <p className="text-sm text-text-secondary">
                            Changes show on your public page after you save.
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                            {result && (
                                <p
                                    role={result.ok ? "status" : "alert"}
                                    className={
                                        result.ok
                                            ? "text-sm text-text-secondary"
                                            : "text-sm text-error"
                                    }
                                >
                                    {result.text}
                                </p>
                            )}
                            <button
                                disabled={saving}
                                className={`${btnPrimary} rounded-lg px-5`}
                            >
                                {saving ? "Saving…" : "Save profile"}
                            </button>
                        </div>
                    </div>
                </form>
            </Form>
        </div>
    );
}
