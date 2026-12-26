# community — Changelog

Every change made to this app is recorded here, newest first.
Format: date heading, then one bullet per change with the files touched.

## 2026-12-26

### Lookbook UI, posts, and live stages

- Replaced the create-next-app starter with the Niyenin Lookbook: masonry wall, studio composer, post notes, and live stages.
- `app/api/backend` and `app/api/session/*`: BFF proxy so app keys stay server-side; login cookies are httpOnly.
- Talks to `backend-api` `/api/v1/community/*`. Dev server is port 3001.
- `app/layout.tsx`: wrap the shell in `Suspense` so `usePathname()` does not block Cache Components prerender.
