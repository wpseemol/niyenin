import Link from "next/link";
import { AvatarPresetSvg, isAvatarPresetId } from "@/components/ui/avatar-presets";
import type { CommunityAuthor } from "@/lib/types";
import { cn, displayName } from "@/lib/utils";

/** Store logo, profile photo, chosen built-in avatar, or the first letter of the name. Decorative: the name is always next to it. */
export function AuthorAvatar({ author, className }: { author: CommunityAuthor; className?: string }) {
  const src = author.shop?.logo ?? author.avatar?.path;
  const shape = cn("size-10 shrink-0 rounded-full border border-border-default", className);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn(shape, "bg-white object-cover")} />;
  }
  if (!author.shop && author.avatar_preset && isAvatarPresetId(author.avatar_preset)) {
    return (
      <span aria-hidden className={cn(shape, "block overflow-hidden")}>
        <AvatarPresetSvg id={author.avatar_preset} className="size-full" />
      </span>
    );
  }
  return (
    <span aria-hidden className={cn(shape, "grid place-items-center bg-brand-tint text-sm font-semibold text-text-primary")}>
      {displayName(author).charAt(0).toUpperCase()}
    </span>
  );
}

/** Name with the verified tick. Vendors have it, and shoppers who bought something. */
export function AuthorName({ author, className }: { author: CommunityAuthor; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 max-w-full items-center gap-1", className)}>
      <span className="truncate">{displayName(author)}</span>
      {author.verified && (
        <svg viewBox="0 0 24 24" role="img" aria-label="Verified" className="size-4 shrink-0">
          <title>Verified</title>
          <path
            className="fill-brand-primary"
            d="M12 1.5l2.6 2 3.2-.3 1.2 3 2.9 1.5-.6 3.2 1.5 2.9-2.2 2.4-.1 3.3-3.2.7-1.9 2.7-3.4-1.1-3.4 1.1-1.9-2.7-3.2-.7-.1-3.3-2.2-2.4 1.5-2.9-.6-3.2L5 6.2l1.2-3 3.2.3z"
          />
          <path d="M7.8 12.2l2.8 2.8 5.6-5.8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

/** Picture, name and one small line under it. Opens the author's page. */
export function AuthorLink({ author, note }: { author: CommunityAuthor; note: React.ReactNode }) {
  return (
    <Link href={`/people/${author.page}`} className="group flex min-w-0 flex-1 items-center gap-3">
      <AuthorAvatar author={author} />
      <span className="min-w-0">
        <AuthorName author={author} className="text-sm font-semibold group-hover:text-brand-primary" />
        <span className="block text-xs text-text-secondary">{note}</span>
      </span>
    </Link>
  );
}
