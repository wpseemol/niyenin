# community — Changelog

Every change made to this app is recorded here, newest first.
Format: date heading, then one bullet per change with the files touched.

## 2026-12-28

### Page width matches the storefront

- `app/globals.css`: add the same `container` utility as the storefront (steps by breakpoint, max 96 rem), including its `--container-padding` / `--container-center` variables.
- `components/shell/CommunityShell.tsx`: header, mobile search and page body use `container` instead of the fixed `max-w-360` (1440px), so both sites line up. Mobile search also gets the header's `sm:px-6` padding.
- `app/live/[id]/page.tsx`: the live room uses `container` instead of `max-w-375` (1500px).
- `AGENTS.md`: document the page width rule.

## 2026-12-26

### Storefront brand styling

- `components/shell/CommunityShell.tsx`: keep search available on small screens, stop the mobile nav from covering the last cards, and let the header Go live button stay hidden below `sm` (the shared button class was overriding `hidden`).
- Community now uses the Niyenin storefront look: Geist Sans, brand green `#00B207`, white surfaces, `#E6E6E6` borders, and the same green / black buttons.
- `app/globals.css`, `app/layout.tsx`, `lib/ui.ts`, shell, lookbook, login, studio, live, post, and confirm dialog updated. Logos copied to `public/logo/`; the header uses `niyenin-white.png`, the dark wordmark for light backgrounds.

### Tailwind v4 canonical classes

- `components/lookbook/LookbookHome.tsx`, `components/shell/CommunityShell.tsx`, `components/ConfirmDialog.tsx`: replace arbitrary classes that Tailwind IntelliSense flags with the v4 names (`rounded-[32px]` → `rounded-4xl`, `rounded-[24px]` → `rounded-3xl`, `max-w-[1440px]` → `max-w-360`, `min-w-[220px]` → `min-w-55`, `min-w-[240px]` → `min-w-60`, `max-h-[420px]` → `max-h-105`, `z-[90]` → `z-90`).

### Lookbook home: lint errors on feed load and login redirect

- `components/lookbook/LookbookHome.tsx`: stop calling `setLoading(true)` inside the effect; remount the feed when the search query changes so loading starts true without a cascading render. Unsigned likes now go to `/login` with `router.push` instead of assigning `window.location.href`.

### Post page: load without setState in the effect body

- `app/posts/[id]/page.tsx`: fetch the look in the effect, then `setPost` / `setComments` / `setError` only in the promise callbacks so React does not cascade renders.

### README: Next.js upgrade command

- Root `README.md` and `community/README.md`: document `pnpm next upgrade --revision latest` for the lookbook app.

### Lookbook UI, posts, and live stages

- Replaced the create-next-app starter with the Niyenin Lookbook: masonry wall, studio composer, post notes, and live stages.
- `app/api/backend` and `app/api/session/*`: BFF proxy so app keys stay server-side; login cookies are httpOnly.
- Talks to `backend-api` `/api/v1/community/*`. Dev server is port 3001.
- `app/layout.tsx`: wrap the shell in `Suspense` so `usePathname()` does not block Cache Components prerender.

### Included in root `pnpm dev`

- Root `package.json`: `pnpm dev` starts community on port 3001 together with frontend, dashboard, and backend-api.
