/* eslint-disable @next/next/no-img-element -- small static SVGs, nothing for next/image to optimise */
import { cn } from "@/lib/utils";

/** File names in `public/icons/light` and `public/icons/dark`. */
export type LookIconName =
  | "bookmark"
  | "calendar"
  | "comment"
  | "fashion"
  | "gift"
  | "go-live"
  | "home"
  | "like"
  | "link"
  | "location"
  | "lookbook"
  | "make"
  | "makers"
  | "notification"
  | "pinned-product"
  | "popular"
  | "search"
  | "security"
  | "settings"
  | "share"
  | "stages"
  | "tag"
  | "trending"
  | "trophy"
  | "video";

type LookIconProps = {
  name: LookIconName;
  className?: string;
  /** `white` is for green or black buttons, where the green accent would disappear. */
  tone?: "theme" | "white";
};

/** Decorative icon that follows the theme. Give icon-only controls their own `aria-label`. */
export function LookIcon({ name, className, tone = "theme" }: LookIconProps) {
  const base = cn("size-5 shrink-0", className);
  if (tone === "white") {
    return <img src={`/icons/dark/${name}.svg`} alt="" className={cn(base, "brightness-0 invert")} />;
  }
  // Lazy loading lets the browser skip the copy that is hidden in the current theme.
  return (
    <>
      <img src={`/icons/light/${name}.svg`} alt="" loading="lazy" className={cn(base, "dark:hidden")} />
      <img src={`/icons/dark/${name}.svg`} alt="" loading="lazy" className={cn(base, "hidden dark:block")} />
    </>
  );
}
