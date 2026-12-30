<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# community — agent guide

Next.js 16 lookbook for Niyenin. Not a clone of a regular social feed: masonry looks, studio composer, live stages.

Visual system matches the storefront: Geist Sans, brand green `#00B207`, white cards, `#E6E6E6` borders, green primary buttons and black pill actions. Shared classes live in `lib/ui.ts`.

- **Port:** 3001 (`next dev --port 3001`)
- **API:** `backend-api` `/api/v1/community/*` via the BFF `/api/backend/*`
- **Change log:** [`CHANGELOG.md`](./CHANGELOG.md)

## Conventions

- **ESLint:** keep `eslint` at `9.39.5`, matching `frontend` and `eslint-config-next`. ESLint 10 makes `npm ls` report invalid peers.
- Browser calls go through `/api/backend/...`. Server routes add `API_PUBLIC_KEY` / `API_SECRET_KEY`.
- Show people with `AuthorAvatar` / `AuthorName` (`components/ui/author.tsx`), so the store logo and verified tick stay the same everywhere. Lookbook pages do not label staff, admin, or vendor. Staff accounts are verified. Everyone else gets the tick after a delivered and paid product order.
- **Login (`lib/session.ts`):** customers share the storefront's Auth.js cookie, so its name, salt and payload must match `frontend/src/auth.ts` and `frontend/src/lib/sessionToken.ts`, and `AUTH_SECRET` must be the same on both. Vendors and staff use community-only cookies (`nyn_community_local_access` / `nyn_community_local_refresh`). All are httpOnly. Sign in and out through `/api/session/*`; call the API as the user with `fetchAsUser` and run its `saveCookies` on the response. Shopper Google, Facebook, and Apple buttons follow Dashboard → Settings → Social login, the same providers as the storefront. The browser gets the provider token, then `POST /api/session/social` exchanges it and stores the session. Do not proxy `/api/auth/google`, `/facebook`, `/apple`, `/login`, `/register`, or `/refresh` through `/api/backend`. Google checks the lookbook origin, so that address must be an Authorized JavaScript origin. Password sign-in accepts the account email or username. `/register` creates a shopper account through `POST /api/session/register`, which calls `/api/auth/register` and stores the session. The login and create-account pages keep their own design, separate from the storefront's.
- **Home feed:** guests see a random post order (`seed` in session storage). Signed-in visitors get posts ranked from follows, likes, comments, and views. A card that stays on screen calls `POST /posts/:id/view`. Search stays a text match.
- **Posts:** link to `/posts/<slug>`, but call the API's write routes with `post.id`. The author edits at `/posts/<slug>/edit`: `PATCH /posts/:id` saves the text and product, `POST /posts/:id/media` attaches new files, and `DELETE /posts/:id/media/:mediaId` removes one. Use `LikeButton` / `CommentButton` from `components/lookbook/PostActions.tsx` for likes and comments. On the home feed and people pages, the comment icon opens a popup (`CommentsDialog` + `CommentThread`) so the reader can write and reply without leaving the list. The author of a comment or reply can edit or delete it. Other people's comments only offer Reply. The single post page keeps comments on the page.
- **People:** `/account` edits the signed-in user, including photo, WhatsApp, and social links. `/people/<author.page>` is the public page and shows those links. Show people with `AuthorLink`, `AuthorAvatar`, `AuthorName`. `components/ui/avatar-presets.tsx` is a copy of `frontend/src/lib/avatarPresets.tsx`; keep them the same.
- **Notifications:** read them with `useNotifications()` (`components/providers/NotificationProvider.tsx`). The browser connects straight to the API at `NEXT_PUBLIC_API_URL`, so this site's address must be in the API's `CORS_ORIGINS`; without it they still arrive, within a minute.
- Create / login / comment / live forms use shadcn-style `Form` + react-hook-form + Zod (`lib/validators/community.ts`) and safe-input checks.
- **Live stages:** `/live` lists open stages and ended replays. `/live/start` previews the host camera. The host room records that camera; ending the stage uploads `video` to `POST /lives/:id/recording` (MP4/WebM, max 40 MB) and then ends the live. The saved file becomes `playback_url` and also a video post on the host page and the home feed. For 10 minutes after the stage ends that post is marked Live; after that it is a Replay. The author can unpublish or delete it.
- **Who can see a post:** create and edit offer Everyone or Only followers. Unpublished posts stay on the author's own page.
- Image uploads: JPEG/PNG/WebP/GIF, max 2 MB, min 200×200. The picker opens `ImageCropDialog`: post photos can be cropped, profile photos stay 1:1, and Sharp / Balanced / Smaller re-encodes the file before upload. Each quality shows the upload size. The crop window stays clear of the stage edges, and the photo outside the window stays visible but dimmed. `uploadApi` shows a progress bar. UI copy says the server always resizes. Video: MP4/WebM, max 20 MB. Create, edit, and the post page play it with `VideoPlayer` (`components/lookbook/VideoPlayer.tsx`): play first, then seek, time, subtitles, Auto and lower quality choices that change the picture, volume, and full screen. On a wide screen the bar also has back and forward 10 seconds. Space pauses or plays. Feed cards show a still frame and a play mark; open the post to use the controls.
- Deletes and ending a live need the confirm dialog.
- **Icons:** use `LookIcon` (`components/ui/look-icon.tsx`), not Lucide. Files live in `public/icons/light` and `public/icons/dark`; a new icon needs both files and its name in `LookIconName`. Use `tone="white"` on green or black backgrounds.
- **Dark mode:** `.dark` on `<html>`, set by `lib/theme.ts` and `ThemeToggle`. Use the tokens (`bg-bg-surface`, `text-text-primary`, …), never `bg-white`. The dark colours in `app/globals.css` mirror the storefront. The live room is always dark.
- **Favicon:** `app/favicon.ico`, `app/icon.png` and `app/apple-icon.png` use the Next.js file convention. Replace all three together; do not add `icons` to the metadata.
- **Scrolling:** only `.community-scroller` in `CommunityShell` scrolls, below the header. Use `scrollIntoView` rather than `window.scrollTo`, and measure sticky offsets from the top of that area.
- **Page width:** the header, page body and live room sit in `container mx-auto px-4 sm:px-6` (max 96 rem), the same as the storefront. The `container` utility in `app/globals.css` mirrors `frontend/src/app/globals.css`; change both together.
