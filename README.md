# X (Twitter) Auto Ad Blocker

A Chrome extension that detects sponsored posts on X (formerly Twitter), optionally hides or permanently blocks their accounts, downloads original media, and turns posts or conversations into shareable images and videos.

**Current release: v1.13.0** · [Download the latest release](https://github.com/Paracci/x-auto-ad-blocker/releases/latest) · [Update and publishing guide](UPDATING.md)

### 🌐 [Live Demo & Showcase](https://paracci.github.io/x-auto-ad-blocker/)
Explore the interactive landing page to see the premium UI and features in action: **[paracci.github.io/x-auto-ad-blocker](https://paracci.github.io/x-auto-ad-blocker/)**

Unlike traditional ad blockers that rely on network filters, this extension can either hide a matching post locally or **mimic real user interaction by blocking the advertiser's account entirely** in the background. Account blocking affects your X account across platforms; local hiding does not change your X account.

> Part of the **Paracci Browser Tools** collection — privacy-first, zero telemetry, built for power users.

⚠️ **Important Note:** Account mode permanently adds the advertiser to your X (Twitter) Blocked Accounts list. Use **Hide post only** when you want a reversible, local action. The Blocked page links back to each account so you can manually choose **Unblock** on X.

---

## ✨ Features

### New in v1.13.0 — Post Studio and media controls

- **Post Studio watermarks:** import a local PNG, JPEG, or WebP logo, drag and resize it in the preview, adjust opacity, and use shared or per-page placement. PNG and video exports include the logo.
- **Faster video export:** Post Studio encodes frames and optional audio offline when supported. Real-time recording remains an opt-in fallback.
- **Media controls:** Chrome's image/video context menu and X's media menus can use the extension's downloader. Video sources are matched to the selected player and checked for a video track.
- **Quick block:** profile hover cards include a block control that opens X's confirmation. When necessary, the extension visits the profile in the same tab and returns after the confirmation flow.

### Quick block on profile cards

Hover over an X account to see the block button beside the message and follow controls. It opens X's own block confirmation. If the account has no visible post menu, the extension visits its profile in the same tab and can return after the confirmation flow. Manual blocks remain in X's block list.

### New in v1.12.3 — Quoted media downloads
- Download visible quoted-post media when the main post has none.
- Derive X embed tokens per status and fall back to visible media when embed access is denied.
- Keep the updater's public key in a Chrome-compatible `.pub` file.

### New in v1.12.2 — X layout compatibility
- **Restored post controls:** Main posts, detail pages, and replies are found by their status links even when X omits `data-testid` and an ARIA role.
- **Native-matching download button:** The downloader reuses X's Share/Bookmark styling and hover effect across the current post layouts.
- **Current-photo download:** The expanded photo viewer's dialog layout is supported, and the download control saves the active slide beside Share.
- **Post Studio on main posts:** The export action now appears on primary posts as well as replies.

### Features introduced in v1.12.1 — Post Studio, clean links and signed updates
- **Current-photo download:** the expanded photo viewer includes a separate download control for the active slide, saved at original resolution.
- **Clean copied links:** X's native Copy link and copied text remove the query/hash from X/Twitter status URLs. Search links and unrelated URLs are preserved. Can be disabled in Settings.
- **Post Studio:** use the export icon beside a post's More menu, including text-only posts. Select/reorder loaded posts for a conversation, choose a theme, preview and save bounded PNG pages. Multi-photo layouts preserve every image without cropping. Videos/GIFs can remain animated inside MP4/WebM post compositions, with optional audio.
- **Individual PNG controls:** every preview page has its own save button before any download starts. **Save all PNG pages** downloads the prepared files without creating duplicate controls.
- **Automatic text expansion:** exporting a collapsed X post opens **Show more** and waits for the complete text. A quoted post's expansion controls are kept separate from the main post.
- **Signed GitHub updates:** daily release checks and an optional Windows native companion for verified installation and crash recovery. See [UPDATING.md](UPDATING.md) for setup, release publishing and explicit export limits.

### 🚫 Ad Blocking
- **Real-Time Detection:** Uses a debounced `MutationObserver` to scan for new tweets as you scroll. Detects regular ad labels and their supported localized forms, plus promoted-post labels when optional promoted-post blocking is enabled. Mutations are batched into 120ms windows to keep CPU usage minimal on X's heavily dynamic DOM.
- **Optional Promoted-Post Blocking:** The Settings page includes an opt-in toggle for promoted posts. When enabled, the post's account is permanently blocked through X's native Block → Confirm flow; the setting is off by default.
- **Safe Action Mode:** Choose between **Hide post only** (local and reversible) and **Block account on X** (permanent on your X account). Account mode is the backward-compatible default.
- **Personal Filters:** Add one word, phrase, hashtag, or `@handle` per line. Matching posts are hidden locally and never trigger an account block.
- **Smart Startup:** Waits for the first tweet to appear in the DOM before initialising — no hardcoded delays, no race conditions on slow connections.
- **Smart Retries & Hydration Handling:** Waits intelligently for X's React hydration cycles instead of failing when a dropdown menu or confirmation modal is slow to appear.
- **Invisible Blocking Engine:** Injects a custom CSS stylesheet that visually hides the "More Options" dropdown and the "Are you sure?" confirmation modal **only during the active blocking process**, so your normal tweet interactions are never interrupted.
- **Interaction Shield:** Creates a temporary, invisible full-screen overlay (`z-index: 2147483647`) during blocking to prevent stray clicks from accidentally dismissing background menus.
- **Flawless Scrolling:** Properly restores `document.body.style.overflow`, ensuring no double-scrollbars or screen freezing.
- **Re-enable Rescan:** When the ad blocker is toggled back on, tweets that arrived while it was paused are immediately rescanned — nothing slips through.

### 📥 Media Downloader
- **Download Button:** A native-looking download button is injected into tweet action bars, perfectly matching X's icon size, spacing, and hover ripple effect across all page types (Home, Post, Comment, Quote-Reply).
- **Media-Only Display:** By default the button appears only when a post contains downloadable media; an opt-out setting restores the button on text-only posts.
- **Video Downloads:** Downloads available MP4 files or assembles finite, unencrypted X HLS playlists without waiting for playback. Real-time WebM recording is an optional fallback.
- **GIF Downloads:** Converts X's looping MP4 GIF media to an actual GIF using the offscreen encoder, with a correctly named MP4 fallback if conversion fails.
- **Image Downloads:** Downloads full-resolution images (`?name=orig`) from tweets, including multi-photo posts.
- **Clean Filenames:** Strips any pre-existing extension from the URL basename before appending the target extension, preventing double-extension bugs like `video.mp4.mp4`.

### 🌍 Multi-Language Support
- **11 Languages:** the original popup and ad-blocking interface supports English, Turkish, German, French, Spanish, Portuguese, Italian, Russian, Japanese, Korean, and Chinese. The new Post Studio/update strings include English and Turkish; the other languages currently use English fallback for those additions.
- **Automatic Detection:** On first run the extension reads the browser's UI language (`chrome.i18n.getUILanguage()`) and selects the closest supported language automatically.
- **Manual Override:** A language selector in the **Settings** page lets you switch languages instantly. The choice persists across sessions via `chrome.storage.local`. Setting it back to *Auto (Browser)* re-enables automatic detection.
- **Zero Flash:** `i18n.init()` is awaited before any DOM text is rendered, so the popup never shows English text before switching — the correct language appears on the very first paint.
- **Consistent Architecture:** The same shared `translations.js` engine is used by the popup and the content script, keeping all shared string keys in one place and ensuring content-script toasts match the popup language.

### 🎛️ Control Popup
- **Master Toggle:** Enable or disable the entire extension instantly from the popup. All features — ad blocking and the download button — respond in real-time without requiring a page refresh.
- **Granular Settings:** Independently toggle regular ad blocking, promoted-post blocking, the media downloader, media-only display, clean copied links, and toast notifications. Check and install signed GitHub updates from Settings.
- **Live Statistics:** The Home page separates total blocked accounts, regular-ad matches, promoted-post matches, locally filtered posts, locally hidden posts, and downloaded media. Values update in real-time via `chrome.storage.onChanged`.
- **Blocked Advertisers Tab:** Browse the full list of blocked advertiser handles with the detection category. Each entry includes a **View on X** button for manual review or unblocking. A direct link to [X → Settings → Blocked accounts](https://x.com/settings/blocked/all) is also provided.
- **Backup & Restore:** Export settings, filters, counters, and blocked history to a local JSON file and import them later without any server.
- **Reset Stats:** Clear all counters and blocked-account history from the Settings page while keeping settings and filters — protected by a custom in-extension confirmation modal.
- **X-Themed UI:** A clean, dark popup styled to match X's native design language — pure black background, X's exact blue accent (`#1d9bf0`), pill buttons, and animated status indicators.

### 🎨 UI & Notifications
- **Adaptive Action Bar Integration:** The download button reuses X's native Share/Bookmark button styling and hover effect, recognizes current semantic actions, and retains support for older test-ID layouts.
- **Stacked Toast Notifications:** Multiple toasts can appear simultaneously without overwriting each other — each slides in from the bottom-right and dismisses itself after 3.5 seconds. Can be disabled from the popup.

---

## 🛠️ How It Works

### Ad Blocking
1. The script waits for an `<article>` with a status link. It supports X's legacy `data-testid` markers and current articles with or without an ARIA role, then starts a debounced `MutationObserver` on `document.body`.
2. It scans exact `<span>` labels outside of tweet text. Regular ad labels are controlled by the ad-block switch; promoted-post labels are controlled by the optional promoted-post switch. Supported localized labels follow the same settings.
3. It applies any personal filter rules to the post text and author handle. Filter matches are hidden locally and never block an account.
4. For ad/promoted matches, **Hide post only** removes the post locally, while **Block account on X** opens the post's More menu through its test ID or accessible label, then follows X's Block → Confirm flow.
5. It hides the processed tweet, records the advertiser's `@handle` and detection category in `chrome.storage.local`, and resets.

### Deduplication
The blocked counter reflects **unique advertisers**, not total block events. Each advertiser's `@handle` is stored in a persistent `blockedHandles` array, while `blockedHistory` records whether the match was a regular ad or promoted post. If the same advertiser appears again, the block action still fires (so the ad is removed) but the counter does not increment again. The Blocked page opens the profile and the X block-list page so a user can manually choose **Unblock**.

### Media Downloader
Use **Download media** from Chrome's image or video context menu or X's media context menu. X's video **Settings → Download video** action also uses the extension's downloader when the menu can be identified.
1. By default, the extension injects the button only after a tweet's media DOM has appeared. The Settings page can opt back into showing it on text-only posts.
2. On button click, the extension extracts the tweet's **Status ID** from the timestamp anchor link.
3. When needed, the **background service worker** requests X's public embed endpoint with a token derived from the Status ID, following the embed widget's token calculation.
4. The extension also checks media exposed in the post and, when the main post has no media, its quoted post. It matches video resources to the selected player and checks MP4 video tracks before saving.
5. Finite, unencrypted X playlists can be downloaded and assembled locally without playback. Separate audio and video tracks are combined when supported. If no downloadable source is available, the extension can offer real-time WebM recording with confirmation. Click the download control again to cancel recording.
6. Photo downloads use Chrome's downloads API. Successful downloads update the local counter. Browser restrictions and unavailable X media can still prevent a download.

### Post Studio

1. Select the separate export icon beside a post's **More** menu.
2. Keep the current post selected, or choose and reorder other posts loaded in that X view. Load additional replies on X and reopen Post Studio to include them; the tool does not crawl every reply automatically.
3. Choose dark, light, or dim styling, a page-size limit, and whether to include media, engagement counts, and the source link.
4. Update the preview. Each page has an individual PNG save control; **Save all PNG pages** downloads the complete set.
5. For moving GIF/video content, choose **Save video** and set the duration and audio option.
6. Optionally choose or drop a PNG, JPEG or WebP logo (up to 8 MB and 24 megapixels). Drag it on the preview, resize it from its corner, or use the position, width and opacity controls. Placement can be shared across pages or adjusted per page. The logo appears in PNG and video exports. **Remember logo on this device** stores a metadata-free copy locally when enabled.

PNG pages are at most 1080 pixels wide and the selected 1080/1350/1920-pixel height limit; shorter posts use a compact height. Images keep their aspect ratios without stretching or cropping. Long posts and conversations split into readable pages.

Video export targets 30 fps for **1–140 seconds per page**. When supported, frames and audio are encoded offline, so export can finish faster than playback. Speed depends on the device and composition. Shorter clips loop. MP4 is preferred when supported; otherwise WebM is used. If offline encoding is unavailable, you can confirm a real-time recording fallback and keep the tab visible. PNG output contains a still frame. GIF motion is preserved through video output rather than an animated GIF container. Unavailable media stops export until you retry or explicitly exclude media.

The bundled encoder is documented in [third-party notices](src/lib/THIRD_PARTY_NOTICES.txt). To rebuild it, run `npm ci` and `npm run build:studio-codecs`.

### Clean copied links and signed updates

Recognized X/Twitter status links lose query parameters and fragments in X's native **Copy link** action and copied text. Photo/video paths, unrelated URLs, and binary clipboard contents are preserved. Disable this under Settings if you need the original links.

The extension checks stable GitHub releases daily. Installation starts when you choose **Install update**, using the optional Windows native companion. The companion verifies a pinned Ed25519 signature, per-file SHA-256 hashes, version, extension identity, and allowed runtime paths. It installs the manifest last and keeps a recovery journal. The updater, public key, and recovery bootstrap are excluded from automatic packages and require manual installation when their trust root changes.

### Multi-Language System
- `translations.js` loads before the isolated content tools and popup scripts. The separate main-world clipboard hook loads at `document_start`; the remaining content tools load after the document is ready.
- Language resolution order: `chrome.storage.local → userLang` (manual override) → `chrome.i18n.getUILanguage()` (browser locale) → `'en'` (fallback).
- `i18n.applyToDOM()` walks the DOM and replaces the `textContent` of every element carrying a `data-i18n="key"` attribute — no template engine required.
- Chrome's native `_locales/` system (`__MSG_extensionName__` in `manifest.json`) localises the extension's name and description in `chrome://extensions/` independently of the UI engine.

### Popup ↔ Content Script Communication
- The popup saves settings to `chrome.storage.local` and broadcasts messages via `chrome.tabs.sendMessage` to all open X tabs. The live messages include `set_block_mode`, `toggle_media_only`, and `update_filter_rules` alongside the existing toggle actions.
- The content script applies block mode and filters immediately. Turning off a local hide rule restores posts hidden by that rule; permanent X account blocks are never silently reversed.
- `blockedHandles`, `blockedHistory`, category counters, `filterRules`, and `downloadCount` are persisted in `chrome.storage.local` and reflected live in the popup via `chrome.storage.onChanged`.
- Backup and restore are local JSON operations; no settings or history are sent to a server.

---

## 📁 Files

| File | Description |
|------|-------------|
| `manifest.json` | Manifest V3 configuration. Uses storage/tab access for X integration, offscreen GIF processing, photo downloads, daily alarms, and optional native messaging. Host permissions cover X/Twitter, their embed/media hosts, and the GitHub API. |
| `_locales/en/messages.json` | Chrome-native English locale — extension name & description shown in `chrome://extensions/`. |
| `_locales/tr/messages.json` | Turkish locale. |
| `_locales/de/messages.json` | German locale. |
| `_locales/fr/messages.json` | French locale. |
| `_locales/es/messages.json` | Spanish locale. |
| `_locales/pt/messages.json` | Portuguese locale. |
| `_locales/it/messages.json` | Italian locale. |
| `_locales/ru/messages.json` | Russian locale. |
| `_locales/ja/messages.json` | Japanese locale. |
| `_locales/ko/messages.json` | Korean locale. |
| `_locales/zh_CN/messages.json` | Simplified Chinese locale. |
| `src/i18n/translations.js` | Shared i18n engine. Contains the UI strings for 11 languages, the `i18n.init()` / `i18n.t()` / `i18n.applyToDOM()` / `i18n.setLang()` API, and language resolution logic. Loaded before every other script. |
| `src/content/content.js` | Main content script. Handles DOM observation, settings state, ad blocking, download button injection, popup message listening, and stacked toast notifications. All user-facing strings use `i18n.t()`. |
| `src/content/post-tools.js`, `src/content/post-expansion.js` | Post snapshots, automatic text expansion, separate export controls, and current-photo downloads. |
| `src/content/clean-links.js` | Native clipboard integration for clean X/Twitter status links. |
| `src/export/` | Post Studio selection, rendering, individual/bulk PNG files, and animated export. |
| `src/shared/post-model.js` | Shared URL, media, and bounded layout contracts. |
| `src/background/updates.js`, `src/popup/updates.js` | Daily release checks and update controls. |
| `native-host/` | Optional Windows updater, installer, pinned public key, and recovery bootstrap. |
| `scripts/`, `test/` | Release packaging, regression tests, and local browser fixtures. |
| `src/background/background.js` | Service worker. Proxies Syndication API requests from the content script to bypass CORS restrictions. Validates status IDs and surfaces specific HTTP error messages. |
| `src/popup/popup.html` | Popup markup. Four-page layout: Home (status + category stats), Settings (toggles, action mode, filters, backup tools, language selector + reset), Blocked (advertiser history), About. All static text carries `data-i18n` attributes. |
| `src/popup/popup.css` | Popup styles. X-native dark theme using DM Sans, pure black background, X's blue accent, modal animations, and i18n-aware layout rules. |
| `src/popup/popup.js` | Popup logic. Reads/writes `chrome.storage.local`, validates JSON backups, initialises i18n, broadcasts messages to content scripts, animates category counters, renders categorized blocked history, manages filters/language, and manages the custom reset modal. |

---

## 📥 Installation

Since this extension automates clicks on your behalf, it is not listed on the Chrome Web Store. Install it locally in Developer Mode:

1. Open [Releases](https://github.com/Paracci/x-auto-ad-blocker/releases/latest) and download the versioned `x-auto-ad-blocker-vX.Y.Z.zip` asset.
2. Extract it into a permanent folder.
3. Open Chrome and go to `chrome://extensions/`.
4. Toggle **Developer mode** on (top-right corner).
5. Click **Load unpacked** (top-left).
6. Select the folder you extracted.
7. Visit `x.com` and refresh the page.

For development, clone the repository and load its root folder. Git checkouts support update checks but deliberately reject automatic installation into source files.

### Optional signed updates on Windows

Install Node.js 22+ from [nodejs.org](https://nodejs.org/) if needed. Run `native-host/install_host.bat` from the installed release folder and enter the extension ID displayed under **Settings → GitHub updates → Companion setup**. Then use **Check for updates** and **Install update** when a signed newer release is available. Close Post Studio tabs before installation.

To upgrade manually, keep the same unpacked installation folder, replace its runtime files from the new release, reload the extension, refresh X, and reopen Post Studio from a post. Before moving to another folder, export your settings: changing the unpacked folder can change the extension ID, so import the backup in the new installation. See [UPDATING.md](UPDATING.md) for Edge/Brave setup and recovery details.

### Development and release checks

The tests use Node.js 22+ built-in modules. The optional HLS integration test also uses FFmpeg and FFprobe when available. Install the pinned development dependencies to rebuild the bundled Studio encoder:

```powershell
npm run test:syntax
npm test
node scripts/validate-landing.mjs
npm ci
npm run build:studio-codecs
```

To build on Windows, set `PARACCI_UPDATE_SIGNING_KEY` to the existing private Ed25519 PEM outside the repository, then run `npm run build:release` and `node scripts/smoke-release.js`. The build creates a versioned installation ZIP, `paracci-update.json`, and `SHA256SUMS.txt` under ignored `dist/`. Local publishing does not require GitHub Actions. See [UPDATING.md](UPDATING.md) for the procedure and [QA.md](QA.md) for validation evidence and its limits.

---

## 🔒 Privacy

- No telemetry or analytics are collected. Settings and post compositions stay on your device.
- Media requests use X's embed/media hosts when you download or export. Public GitHub release metadata is checked daily; signed release assets are fetched by the optional companion when installing an update. Post content and browsing history are never sent to GitHub.
- Counters, settings, filters, language preference, and blocked advertiser history are stored locally via `chrome.storage.local`. An opted-in Studio logo and its settings are stored separately in local IndexedDB.
- All processing happens entirely on your device.

---

## 📜 License

This project is licensed under the MIT License — see the `LICENSE` file for details.

---

## 🤝 Contact & Credit

Crafted with ❤️ by **Paracci**.

Part of the **Paracci Browser Tools** collection — also check out [YouTube Shorts Blocker](https://github.com/paracci/youtube-shorts-blocker).
