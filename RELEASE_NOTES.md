# v1.12.3 — Quoted Media Downloads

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
