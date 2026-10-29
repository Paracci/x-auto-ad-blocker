# v1.12.1 — Post Studio, Clean Links & Signed Updates

## Post and conversation exports

- Open **Post Studio** from a separate export icon beside each post's More menu, including text-only posts.
- Select and reorder loaded posts into a conversation. Choose dark, light, or dim themes, optional engagement counts/source links, and bounded page sizes.
- Preserve image aspect ratios in ordered multi-photo grids. Split long content into readable PNG pages.
- Save moving GIF/video compositions as MP4 when supported, otherwise WebM, with optional audio and a selected duration of 1–140 seconds per page.
- Prepare individual PNG save controls with the preview. **Save all PNG pages** reuses those files without adding duplicate controls.
- Automatically expand collapsed X posts and wait for their full text before taking an export snapshot. Keep quoted-post expansion controls separate from the main post.

## Media and link improvements

- Download the active slide from the expanded photo viewer at original resolution.
- Remove query parameters and fragments from copied X/Twitter status links while preserving photo/video paths, unrelated URLs, and binary clipboard data.

## Signed GitHub updates

- Check stable GitHub releases daily and display available updates in Settings.
- Use the optional Windows companion to verify Ed25519 signatures and per-file SHA-256 hashes, install the manifest last, and recover interrupted installations.
- Keep the existing unpacked folder and extension identity during updates. Git development checkouts support checks but reject automatic installation into source files.

## Installation and upgrade

Download **x-auto-ad-blocker-v1.12.1.zip**, extract it into a permanent folder, and load that folder through Chrome's **Load unpacked** action. For an existing installation, keep the same folder, reload the extension, refresh X tabs, and reopen Post Studio from a post. Export your settings first if you plan to move the installation.

For signed updates, install Node.js 22+, run `native-host/install_host.bat` once, and enter the extension ID shown under **Settings → GitHub updates → Companion setup**. The signed JSON asset is for the updater; load the extracted ZIP folder in Chrome.

Conversation export includes posts loaded in the current X view. PNG output is a still image; GIF motion is preserved through video output. Keep Post Studio visible while recording.

## Validation and assets

JavaScript/manifest checks, **17 unit and regression tests**, landing validation, and a real signed-package installation smoke test passed locally. Browser fixtures verified PNG download behavior, automatic text expansion, bounded layouts, and animated MP4 output. See [QA.md](https://github.com/Paracci/x-auto-ad-blocker/blob/v1.12.1/QA.md) for evidence and live-browser inspection limits.

- `x-auto-ad-blocker-v1.12.1.zip` — first-install and manual-upgrade package.
- `paracci-update.json` — signed automatic-update payload.
- `SHA256SUMS.txt` — SHA-256 checksums for both assets.

The release was built and published locally; GitHub Actions is not required to install or check for updates.
