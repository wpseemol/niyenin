/** Theme preference. Same key as the storefront, saved per site in localStorage. */

export type Theme = "light" | "dark";

const THEME_KEY = "niyenin-theme";
const THEME_EVENT = "niyenin-theme-change";

/**
 * Blocking inline script for `<head>`: sets `.dark` before first paint so a reload never flashes white.
 * With no saved choice here, it falls back to the storefront's theme cookie when both share a host.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)};var t=null;try{t=localStorage.getItem(k)}catch(e){}if(t!=="dark"&&t!=="light"){var m=document.cookie.match(new RegExp("(?:^|; )"+k+"=([^;]*)"));t=m?m[1]:"light"}var d=document.documentElement;d.classList.toggle("dark",t==="dark");d.style.colorScheme=t==="dark"?"dark":"light"}catch(e){}})();`;

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* Storage can be blocked; the theme still applies to this page. */
  }
  applyTheme(theme);
}

export function getTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function subscribeTheme(onChange: () => void) {
  // Keeps other open tabs in step.
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) applyTheme(event.newValue === "dark" ? "dark" : "light");
  };
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
