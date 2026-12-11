# v1.12.2 — X Layout Compatibility

## Fixes

- Detect main posts and replies across X's current article layouts, including articles without `data-testid` or an ARIA role.
- Restore the downloader and Post Studio actions on primary posts and detail pages.
- Match the downloader's size, spacing, and hover effect to X's native Share and Bookmark controls.
- Support the dialog-based photo viewer and add an active-slide download control beside Share.
- Read photo media from the current viewer so Post Studio can include it in the post snapshot.

## Upgrade

Download **x-auto-ad-blocker-v1.12.2.zip**, extract it into a permanent folder, and load that folder through Chrome's **Load unpacked** action. For an existing unpacked installation, keep the same folder, reload the extension, and refresh X tabs. Existing extension settings remain in browser storage.

## Privacy

Release assets contain the extension's runtime files and public documentation only. They do not contain browser settings, browsing history, credentials, personal files, test output, or the private signing key.

## Assets

- `x-auto-ad-blocker-v1.12.2.zip` — first-install and manual-upgrade package.
- `paracci-update.json` — signed automatic-update payload.
- `SHA256SUMS.txt` — SHA-256 checksums for the ZIP and update payload.
