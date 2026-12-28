"use client";

import { useSyncExternalStore } from "react";
import { getTheme, setTheme, subscribeTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true">
      <circle cx="12" cy="12" r="5" fill="currentColor" />
      <path
        d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true">
      <path fill="currentColor" d="M21 14.08A8.1 8.1 0 0 1 9.92 3 8.4 8.4 0 1 0 21 14.08z" />
    </svg>
  );
}

/** Day / night switch. The look comes from `dark:` classes, so it is right before hydration too. */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, getTheme, () => "light");
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className={cn(
        "relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center justify-between rounded-full border border-brand-primary/25 bg-brand-tint px-2 text-brand-primary transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface",
        "dark:bg-brand-hover dark:text-white/70",
        className,
      )}
    >
      <SunIcon />
      <MoonIcon />
      <span className="absolute left-1 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-white text-brand-primary shadow-sm transition-transform dark:translate-x-5.5">
        <span className="dark:hidden">
          <SunIcon />
        </span>
        <span className="hidden dark:block">
          <MoonIcon />
        </span>
      </span>
    </button>
  );
}
