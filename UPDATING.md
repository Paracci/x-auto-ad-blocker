# GitHub updates

The extension checks `Paracci/x-auto-ad-blocker`'s latest stable GitHub release daily. A newer release must contain `paracci-update.json`. The badge and Settings page show the update; **Install update** explicitly starts installation. The browser is never given remote JavaScript to execute.

## One-time Windows setup

1. Extract the release ZIP to a permanent folder, then load that folder as an unpacked extension.
2. Install Node.js 22+ from its official distribution if needed.
3. Run `native-host/install_host.bat` from that same folder. Enter the ID from the extension's Settings → GitHub updates. For Edge/Brave, run `install.ps1 -ExtensionId <id> -Browser Edge` (or Brave).
4. Check for updates from Settings. Close Post Studio tabs before applying one.

The native manifest is registered under the current Windows user's `NativeMessagingHosts` registry key and allows only the supplied extension ID. Settings and history remain in browser storage. Uninstall the companion by removing `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.paracci.x_updater` (use the corresponding browser vendor path for Edge/Brave).

Updates retain the unpacked folder and extension identity. Git checkouts deliberately reject installation so development files cannot be overwritten. Use Git for this source checkout, or install the release ZIP separately for managed updates. If moving an existing unpacked installation to another folder changes its ID, export settings first and import them in the new installation.

## Publishing

The pinned public key is `native-host/update-public-key.pub` in PEM-encoded SPKI format. The `.pub` extension avoids Chrome's key-file warning. Keep the private Ed25519 key outside the repository and never distribute it.

For local builds, set `PARACCI_UPDATE_SIGNING_KEY` to that private PEM path, then run `npm run build:release`. The build validates syntax, tests, signatures, hashes and manifest resources. `dist/` contains the first-install ZIP, `paracci-update.json` and `SHA256SUMS.txt`. Packages use exact working-tree bytes; build from the reviewed release commit in a clean checkout for publication.

### Publish locally without GitHub Actions

After reviewing and committing the source, build the release and run `node scripts/smoke-release.js`. Push the source and matching annotated version tag, then publish the local assets using an authenticated GitHub CLI:

```powershell
gh release create vX.Y.Z dist/x-auto-ad-blocker-vX.Y.Z.zip dist/paracci-update.json dist/SHA256SUMS.txt --repo Paracci/x-auto-ad-blocker --verify-tag --latest --title "vX.Y.Z" --notes-file RELEASE_NOTES.md
```

Replace `X.Y.Z` with the version in `manifest.json` and `package.json`. Upload the versioned ZIP, the exact signed JSON, and the matching checksum file. This path does not require Actions minutes or a GitHub signing secret.

Before a future release, update the versioned release notes and version fields together. Rebuild the bundled Studio encoder with `npm ci` and `npm run build:studio-codecs` when its entry point or pinned dependencies change. The runtime bundle and third-party notices are included under `src/`; `node_modules/` is not part of the release.

### Optional GitHub Actions publishing

The signing workflow is manual (`workflow_dispatch`), so pushing a tag does not require an Actions run. When Actions is available, configure the repository secret `PARACCI_X_UPDATE_SIGNING_KEY` with the contents of the existing private PEM, then run the workflow on the matching `vX.Y.Z` tag. The workflow refuses a tag/version mismatch or an incorrect signing key before publishing. Do not run it for a release already published locally.

The updater, public key and recovery bootstrap are immutable trust roots excluded from automatic packages. Changing these requires a manual companion installation. Download redirects are restricted to HTTPS GitHub release hosts. Every file is checked against the signed hash inventory; paths outside runtime files are rejected. The manifest is written last. A recovery journal restores previous file bytes if installation fails or the process stops partway through.

## Post Studio limits

Conversation selection includes posts loaded on X in the current view; it does not claim to crawl an entire thread or infer reply relationships. Select/reorder the desired conversation explicitly. When exporting a collapsed post from X, the extension automatically opens its Show more control and waits for the complete text. If X cannot expand it, open/expand the post manually and retry. Protected posts use the visible DOM snapshot; unavailable motion media causes an actionable error rather than a silently incomplete export.

Each preview page has its own PNG download control as soon as the preview is prepared. Save all PNG pages triggers those existing files without creating additional file links. Updating a selection or appearance removes the previous page download controls until the preview is rebuilt.

Post Studio accepts a local PNG, JPEG or WebP logo up to 8 MB and 24 megapixels. Drag or resize it on a preview, use the position presets and opacity controls, and choose shared or per-page placement. The logo is drawn into both PNG and video output. Optional device-local storage keeps a metadata-free copy and the last selected placement.

Each PNG is at most 1080 × 1080/1350/1920 depending on the chosen limit, with a compact height for short posts. Images are contained, never stretched or cropped. Video export targets 30 fps for 1–140 seconds per page. Supported browsers encode frames and audio offline, allowing export to finish faster than playback. Speed depends on the device and composition. Shorter media loops; multiple audio tracks are mixed at reduced gain. PNG exports are labelled as still frames. GIF motion is preserved in the video output. MP4 is preferred when supported, otherwise WebM is used. If offline encoding is unavailable, the user can confirm a real-time recording fallback. Keep the tab visible during that fallback; hidden-tab recordings are cancelled. A missing avatar uses an initial; media loading failures stop export until the user retries or explicitly excludes media.
