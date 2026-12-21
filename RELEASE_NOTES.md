# v1.13.0 — Post Studio Watermarks and Media Controls

## Post Studio

- Add local PNG, JPEG, and WebP logos with drag positioning, corner resizing, opacity, placement presets, and optional per-page placement.
- Include logos in PNG and video exports. Optionally remember a metadata-free logo and its settings on the device.
- Encode video frames and audio offline when supported, with an explicit real-time recording fallback.
- Resolve selected X video sources for Studio without requiring the user to finish playback.

## X media and profiles

- Add download actions to supported Chrome and X media menus, including the video settings menu.
- Match video sources to the selected player and verify video tracks. Assemble supported finite, unencrypted HLS streams locally.
- Add a profile-card quick block control that opens X's native confirmation and supports a same-tab profile visit when needed.

## Upgrade

Use **Check for updates** in Settings and install the signed update with the Windows companion, or download and extract `x-auto-ad-blocker-v1.13.0.zip` for a manual installation. Reload the extension and refresh X after a manual upgrade. Chrome may request approval for the new context-menu permission.

## Privacy and assets

Logo files and optional saved settings stay on the device. The release includes `x-auto-ad-blocker-v1.13.0.zip`, `paracci-update.json`, and `SHA256SUMS.txt`. No private signing key or browser data is included.

## v1.12.3 — Quoted Media Downloads

## Fixes

- Download media from a quoted post when the main post has no media.
- Calculate the X embed token per status and use visible media when embed access is denied.
- Download photos through Chrome's download API and avoid counting them twice.
- Record playable blob-backed videos as WebM when a direct link is unavailable. Click download again to cancel.
- Rename the updater's unchanged public key to `.pub` to avoid Chrome's key-file warning.

## Upgrade

Download **x-auto-ad-blocker-v1.12.3.zip**, extract it into a permanent folder, and load it using Chrome's **Load unpacked** action. A fresh folder may change the extension ID. Export settings first and register the native companion for the new ID if needed.

Automatic updates retain the existing updater and its public key. To remove an old `.pem` warning, use the clean manual installation above. The public key itself is unchanged.

## Privacy

The release excludes browser settings, browsing history, credentials, test output, and the private signing key.

## Assets

- `x-auto-ad-blocker-v1.12.3.zip` — first-install and manual-upgrade package.
- `paracci-update.json` — signed automatic-update payload.
- `SHA256SUMS.txt` — SHA-256 checksums for the ZIP and update payload.
