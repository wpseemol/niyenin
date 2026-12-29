import { LookIcon, type LookIconName } from "@/components/ui/look-icon";
import { cn } from "@/lib/utils";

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

/** The lookbook wall, as an introduction on the sign-in and create-account pages. */
export function LookbookWall() {
  return (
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
  );
}
