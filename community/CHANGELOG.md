# community — Changelog

Every change made to this app is recorded here, newest first.
Format: date heading, then one bullet per change with the files touched.

## 2026-12-31

### Comment edit and delete stay with the author

- `components/lookbook/CommentThread.tsx`: Edit and Delete show only on the signed-in person's own comment or reply. Someone else's comment only offers Reply.
- `components/lookbook/CommentsDialog.tsx`, `app/posts/[slug]/page.tsx`: the thread no longer takes the post author, because the post owner cannot delete other people's comments.

## 2026-12-30

### Clean install keeps ESLint on 9

- `package.json`, `package-lock.json`, `pnpm-lock.yaml`: pin `eslint` to `9.39.5`, the same version as the storefront. `eslint-config-next` plugins still declare ESLint 9, so `npm install` was installing ESLint 10 and `npm ls` marked it invalid.
- `components/lookbook/CommentsDialog.tsx`: the comment popup loads from the request, without setting loading state inside the effect.
- `components/shell/CommunityShell.tsx`: the header uses `useSyncExternalStore` to wait for the browser mount, so lint no longer flags `setReady(true)` in an effect.
- `tsconfig.json`: `next dev` set `esModuleInterop` to true, which this Next.js version requires.

### Replay videos, missing stages, and the header stay in step

- `components/lookbook/VideoPlayer.tsx`: a live recording saved as WebM can report an endless duration. The player now finds the real length so the time and seek bar work.
- `app/live/[id]/page.tsx`: a missing stage shows a message and a link back to Stages.
- `app/not-found.tsx`: an unknown address uses the lookbook card and a link back home.
- `components/shell/CommunityShell.tsx`: the notification bell and account button wait until the page has loaded in the browser, so the header matches the first paint.

### Ended lives show on the profile as video posts

- `components/lookbook/PostCard.tsx`, `app/posts/[slug]/page.tsx`: a saved live shows as a video post. For 10 minutes after the stage ends it is marked Live; after that it is a Replay.
- `app/create/page.tsx`, `app/posts/[slug]/edit/page.tsx`, `components/create/AudiencePicker.tsx`: when a post is made or edited, the author picks Everyone can see or Only followers.
- `app/posts/[slug]/page.tsx`: the author can unpublish or publish the post, and can still delete it.
- `lib/types.ts`, `lib/validators/community.ts`: posts carry `audience`, `published`, and `live`.
- `AGENTS.md`: live replays and who can see a post.

### Feed comments open in a popup

- `components/lookbook/PostActions.tsx`, `PostCard.tsx`, `CommentsDialog.tsx`, `CommentThread.tsx`: on the home feed and people pages, the comment icon opens a popup. Readers can see other comments, reply, edit their own, and delete. The single post page keeps comments on the page and uses the same thread.
- `app/posts/[slug]/page.tsx`: comments on the post page can be replied to, edited, and deleted.
- `components/lookbook/LookbookHome.tsx`, `app/people/[slug]/page.tsx`: comment counts on the cards update after the popup.
- `components/ConfirmDialog.tsx`: sits above the comments popup.
- `lib/types.ts`: comments carry `parent_id`, `updated_at`, and `replies`.
- `AGENTS.md`: feed comments.

### TypeScript config drops deprecated esModuleInterop

- `tsconfig.json`: removed `esModuleInterop`. The editor schema marks that option deprecated, and the lookbook type-check passes without it.

### Home feed follows likes and views

- `components/lookbook/LookbookHome.tsx`: waits for login, loads more posts on scroll, and sends a guest `seed` so signed-out visitors see a random order.
- `components/lookbook/PostCard.tsx`, `hooks/usePostView.ts`, `lib/postView.ts`: a signed-in card that stays on screen is recorded as a view, which later ranking uses with likes and comments. The view starts once about a third of the card is visible, so tall masonry cards still count.
- `AGENTS.md`: home feed ranking.

### Home feed no longer has a Following tab

- `components/lookbook/LookbookHome.tsx`: removed the All posts / Following switch. The home page shows every post.

### Live stages directory, studio, and saved replays

- `app/live/page.tsx`: stages page has a hero, live cards, an empty state, and a “Saved as video” row of ended stages.
- `app/live/start/page.tsx`: go-live studio with camera preview, product pins, and an optional playback link.
- `app/live/[id]/page.tsx`: live room header, pinned products, chat, and camera recording. Ending the stage uploads the recording (MP4/WebM, max 40 MB) and saves it as the replay.
- `components/live/LiveStageCard.tsx`, `components/live/HostCamera.tsx`, `lib/liveRecording.ts`: shared stage cards and host camera.
- `components/lookbook/LookbookHome.tsx`: home “On stage now” uses the same stage cards.
- `AGENTS.md`: live pages and recording.

## 2026-12-29

### Video quality choices look different

- `components/lookbook/VideoPlayer.tsx`: Auto, original, and each lower quality draw at their own size, so the picture changes when a different quality is picked. Subtitles, skip, seek, volume, and full screen stay on the player.

### Video skip, subtitles, and quality

- `components/lookbook/VideoPlayer.tsx`: play stays first. A wide screen adds back and forward 10 seconds. The bar checks the video for subtitles and its pixel size, then offers quality choices. Space still pauses or plays.
- `AGENTS.md`: documents the extra player controls.

### Video player controls

- `components/lookbook/VideoPlayer.tsx`: lookbook player with play, pause, seek, time, volume, mute, and full screen.
- `components/lookbook/PostMedia.tsx`, `app/create/page.tsx`, `app/posts/[slug]/edit/page.tsx`: attached and posted videos use that player, so a clip can be watched before and after posting.
- `components/lookbook/PostCard.tsx`: feed videos show a still frame and a play mark.
- `AGENTS.md`: video playback uses `VideoPlayer`.

### Staff accounts stay verified

- `app/account/page.tsx`, `lib/types.ts`, `AGENTS.md`: staff accounts show the verified tick. The page still does not print a staff or admin label. Other accounts stay verified only after a delivered and paid product order.
- `components/ui/author.tsx`: the tick comment matches that verified rule.

### Account page layout

- `app/account/page.tsx`: the profile editor uses a photo header, separate cards for personal details and contact links, taller fields, and a save bar.

### Same lookbook badge for every account

- `app/account/page.tsx`, `app/people/[slug]/page.tsx`, `app/posts/[slug]/page.tsx`, `components/lookbook/PostCard.tsx`, `components/lookbook/LookbookHome.tsx`, `lib/types.ts`: account, posts, and public pages no longer say Staff, Vendor, Store, or Member. Each person is Verified or Not verified.
- `AGENTS.md`: the verified tick comes from a delivered and paid product order.

### Account profile details

- `app/account/page.tsx`: the account page is a profile editor. The photo sits in a header with Add photo or Change photo, and the form has personal details plus WhatsApp and social links.
- `lib/validators/community.ts`, `lib/types.ts`, `lib/profileLinks.ts`: WhatsApp and https social links are checked before save.
- `app/people/[slug]/page.tsx`: the public page shows the WhatsApp number and social links.
- `AGENTS.md`: account saves those contact fields.

### Edit a post you made

- `app/posts/[slug]/edit/page.tsx` (new): the author can change the text, product, photos and video. Saving writes the text with `PATCH`, attaches new files with the media upload, and removes dropped photos or video. Removing an attachment asks first.
- `app/posts/[slug]/page.tsx`: the author sees Edit on their own post.
- `AGENTS.md`: edit uses the post id, and the public link stays the slug.

### Profile crop circle

- `components/upload/ImageCropDialog.tsx`: the crop follows a standard cropper. The photo stays visible outside the circle, dimmed, and the bright circle is the part that is kept. The ring sits clear of the stage edges. Post crops use the same dimmed view outside the crop window. Zoom 1 fits the photo to the crop window, so the picture opens at its normal size.
- `AGENTS.md`: crop keeps the photo visible outside the window.

### Crop photo dialog

- `components/upload/ImageCropDialog.tsx`, `lib/prepareImage.ts`: the crop step is a photo editor. The picture sits on a large dark stage, shapes are chosen from ratio marks, and quality is Sharp, Balanced, or Smaller. Each choice shows the upload size, and the line under Quality says how much smaller or larger that is than the original photo. On a wide screen the controls sit beside the photo. The dialog opens above the page, so the phone menu does not cover Cancel and Use photo.

### Crop, smaller photos, and upload progress

- `components/upload/ImageCropDialog.tsx`, `lib/prepareImage.ts`, `lib/imagePresets.ts`: choosing a photo opens a crop step. Profile photos stay square. Post photos can stay original or crop to 1:1, 4:5, or 16:9. A quality slider shrinks the file before it is sent. The server still resizes.
- `app/account/page.tsx`, `app/create/page.tsx`, `components/upload/UploadProgress.tsx`, `lib/api.ts`: photo uploads show a progress bar.

### Create account on the lookbook

- `app/register/page.tsx`: shoppers can create an account here, with the same Google button and email form as sign-in. New accounts go on to set up their page.
- `app/api/session/register/route.ts`: creates the account with `/api/auth/register` and starts the shared session. Tokens are not returned to the browser.
- `lib/validators/community.ts`: name, email, and password checks, including confirm password on the form.
- `app/login/page.tsx`: “Create an account” opens `/register` instead of the shop. The lookbook wall is shared from `components/auth/LookbookWall.tsx`.
- `lib/authErrors.ts`, `AGENTS.md`: register error copy and the new session route.

### Staff accounts show as verified

- `app/login/page.tsx`: removed the note “Stores and staff use email and password.”
- `app/account/page.tsx`, `app/people/[slug]/page.tsx`, `components/ui/author.tsx`, `lib/types.ts`: super admin, admin, and moderator accounts show the verified tick. Their pages say Verified staff.

### Email or username on the lookbook login

- `app/login/page.tsx`, `lib/validators/community.ts`: the sign-in field accepts an email or a username, plus the password. Google, Facebook, and Apple stay above the form.

### Social sign-in on the lookbook login

- `app/login/page.tsx`: Continue with Google, and with Facebook or Apple when those providers are on. Email and password stay below an Or divider. The old note that sent Google users to the shop is gone.
- `components/auth/SocialAuthButtons.tsx`, `hooks/useSocialLogin.ts`, `hooks/useGoogleIdToken.ts`, `hooks/useFacebookLogin.ts`, `hooks/useAppleLogin.ts`: same provider popups as the storefront. Which buttons show comes from `GET /api/backend/auth/social-providers`.
- `app/api/session/social/route.ts`: exchanges the provider token with `/api/auth/google`, `/facebook`, or `/apple` and starts the shared shopper session. Tokens are not returned to the browser.
- `lib/validators/community.ts`: Zod check for the social session body. Apple names go through the safe-input check.
- `app/api/backend/[...path]/route.ts`: blocks auth routes that return tokens, so a browser call cannot read them.
- `lib/authErrors.ts`, `lib/loadScript.ts`: sign-in error copy and one-time SDK script loading.
- `AGENTS.md`: social login goes through `/api/session/social`, and the lookbook origin must be a Google Authorized JavaScript origin.

### Scroll only the content area

- `components/shell/CommunityShell.tsx`: the header stays put and only the area below it scrolls, so the scrollbar no longer covers or shifts the navbar. New pages start at the top and scroll keys work from the page or header.
- `app/globals.css`: `community-scroller` reserves the scrollbar space on both sides, so content stays aligned with the header.
- `app/create/page.tsx`, `app/posts/[slug]/page.tsx`: smaller sticky offset and comment anchor margin, since the header is outside the scroll area.

## 2026-12-28

### New create page and real-time notifications

- `app/create/page.tsx`: rebuilt as a composer with drag and drop, photo and video previews with remove and Undo, a text counter and a preview using the real feed card. If an upload fails, the post is taken down again and the form keeps its content.
- `components/create/ProductPicker.tsx` (new): search products with picture and price, replacing the plain select.
- `components/providers/NotificationProvider.tsx` (new), `app/layout.tsx`: list, unread count and live connection, with an HTTP check every minute and when the tab is opened again.
- `components/shell/NotificationBell.tsx` (new), `components/shell/CommunityShell.tsx`: bell in the header with the list, and a short message when something arrives.
- `components/lookbook/FollowButton.tsx`, `app/people/[slug]/page.tsx`: `PageBell` next to Following turns one page's notifications on or off.
- `lib/types.ts`, `AGENTS.md`: updated.

### Account page, public pages and follow

- `app/account/page.tsx` (new): edit photo, name, about and city; shows the verified status; sign out moved here from the header. First login opens it.
- `app/people/[slug]/page.tsx` (new): public page with posts, followers, live status and a follow button.
- `components/lookbook/FollowButton.tsx`, `PostCard.tsx` (new): follow button; feed card shared by the home and public pages.
- `components/shell/CommunityShell.tsx`: the header shows the user's picture, linking to the account; the phone menu has Account.
- `components/lookbook/LookbookHome.tsx`: All posts / Following tabs, and a reminder to set up the page.
- `components/ui/author.tsx`, `components/ui/avatar-presets.tsx` (copied from the storefront): built-in avatars and `AuthorLink`; the tick shows for every vendor, and for shoppers with a delivered and paid order. The account page explains how to get it.
- `lib/session.ts`, `app/api/backend/[...path]/route.ts`: a changed name or photo is copied into the shared login, so the shop shows it too. The proxy accepts `PUT`.
- `components/providers/AuthProvider.tsx`, `app/login/page.tsx`, `lib/types.ts`, `lib/imagePresets.ts`, `lib/validators/community.ts`, `app/posts/[slug]/page.tsx`: support for the above.
- `AGENTS.md`: updated.

### New post page, readable links, new like and comment icons

- `app/posts/[slug]/page.tsx` (was `[id]`): new layout with the media on one side and the store, product, actions and comments on the other. Adds like, share and a "Live now" link. Old number links move to the slug address.
- `components/lookbook/PostMedia.tsx` (new): photos and video one at a time with arrows and previews.
- `components/lookbook/PostActions.tsx` (new): `LikeButton` (heart, filled red when liked) and `CommentLink`, used on the home page and the post page.
- `components/lookbook/LookbookHome.tsx`, `app/create/page.tsx`, `lib/types.ts`: use `slug` in links.
- `AGENTS.md`: updated.

### Social-style posts with a verified store badge

- `components/ui/author.tsx` (new): `AuthorAvatar` (store logo, photo or first letter) and `AuthorName` with a green verified tick for official Niyenin stores.
- `components/lookbook/LookbookHome.tsx`, `app/posts/[id]/page.tsx`: posts read like a social feed: logo, name and time on top, then text, picture, and the product with its price linking to the shop. Pictures reserve their space while loading.
- `app/live/page.tsx`, `lib/types.ts`: same badge on stages; `shop` gains `logo` and `verified`.

### One login with the storefront, new login page

- `lib/session.ts` (new), `lib/serverApi.ts`, `app/api/session/{login,logout,me}/route.ts`, `app/api/backend/[...path]/route.ts`: customers use the storefront's Auth.js cookie, so signing in or out on either site applies to both. Vendors and staff cannot sign in on the storefront, so they keep a community-only cookie. Expired access tokens now renew (before, people were dropped after about an hour).
- `components/providers/AuthProvider.tsx`: an open tab rechecks the login when you come back to it.
- `app/login/page.tsx`: own lookbook design in light and dark, show/hide password, authenticator code step, links to the shop for new accounts and Google. `method="post"` keeps the password out of the URL if the form is sent before the page's JavaScript is ready.
- `components/shell/CommunityShell.tsx`: a "Sign out" button next to the name (before, clicking the name signed you out).
- `components/ui/form.tsx`: `FormControl` puts its id on the input, so clicking a label focuses the field. `lib/site.ts` (new): storefront URL.
- `package.json`: `next-auth`, same version as the storefront. `.env.example`: `AUTH_SECRET`, `AUTH_COOKIE_DOMAIN`, `PROXY_IP_SECRET`, `NEXT_PUBLIC_STOREFRONT_URL`.

### Dark mode and the Niyenin icon set

- `public/icons/light/`, `public/icons/dark/` (new): the 25-icon Niyenin library, one SVG per theme. `components/ui/look-icon.tsx` (new): `LookIcon` shows the file for the current theme; `tone="white"` is for green or black buttons.
- `lib/theme.ts`, `components/theme/ThemeToggle.tsx` (new), `app/layout.tsx`: light / dark switch in the header, saved in localStorage and applied before first paint. A first visit follows the storefront's theme cookie when both share a host.
- `app/globals.css`: `dark` variant and the storefront's dark colours. `lib/ui.ts`, `components/ConfirmDialog.tsx`, `components/shell/CommunityShell.tsx`: `bg-white` replaced with `bg-bg-surface`; the header swaps to the light-text logo in dark mode.
- Shell, lookbook, post, studio, stages, start-live, login and live room: Lucide icons replaced with `LookIcon`, plus icons on section titles, pinned products, prices and viewer counts. A liked look now shows a green pill.
- `app/live/[id]/page.tsx`: the live room stays dark in both themes.

### Community favicon

- `app/favicon.ico` (16, 32, 48, 256 px), `app/icon.png` (512 px), `app/apple-icon.png` (180 px, opaque because iOS rounds the corners itself): dark green Niyenin "N" with leaf and people. Next.js adds the `<head>` tags from these file names, so `app/layout.tsx` needs no `icons` metadata.
- `AGENTS.md`: note where the icons live.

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
