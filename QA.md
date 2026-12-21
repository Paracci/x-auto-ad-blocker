# Validation

## Unreleased development checks

- `npm test` passed 58 tests. Coverage includes video-source matching, MP4 track checks, HLS assembly, media menus, quick-block navigation, Studio media resolution, offline frame timing, and watermark geometry. The FFmpeg/FFprobe HLS integration test is optional when those tools are unavailable.
- `npm run test:syntax` passed JavaScript syntax and manifest resource checks.
- A loopback-only Chromium fixture verified logo placement and resizing, independent page positions, local remember/remove behavior, and matching preview/PNG pixels. A changed page regenerated its own PNG while the other page retained its link.
- A synthetic 1080-pixel-wide Studio composition exported a 4.01-second MP4 with motion, audio, and the watermark verified in decoded output. Processing time was approximately 0.48 seconds on the test machine and varies with hardware and content.
- These checks do not establish live X behavior for every post, browser, or account. Test live X media and the native block confirmation separately when validating a release.

## Historical v1.12.1 validation

## 1.12.1 follow-up

- 17 unit/regression tests pass, including automatic text expansion, React's delayed text commit, replacement cards and bounded hydration retries.
- Live read-only inspection of Avenoxai's `2115794201329770992` confirmed that the embed API returns only the abbreviated text and a `note_tweet` identifier. X's own Show more expands the main body to 764 characters. The export click now performs that expansion before taking its snapshot.
- The DOM regression fixture loads the production content scripts. A single export click produced the complete main-post text with `truncated: false`, clicked the main Show more exactly once, and left the quoted post's separate Show more untouched.
- The production Post Studio browser fixture showed individual PNG links before any download (click counts zero). In a two-page preview, clicking only page 2 produced counts `[0, 1]`; the bulk action then produced `[1, 2]` with the same two links and no extra bottom-of-page PNG links. Changing the page size removed stale links and disabled bulk save until the new preview was ready.

## Initial feature validation

- `node scripts/check-syntax.js`: JavaScript syntax and manifest resource checks pass.
- `node --test test/*.test.js`: 14 tests pass. Coverage includes native clipboard hooks and settings, exact post-link cleanup, binary clipboard preservation, ordered best-bitrate media selection, bounded multi-image/long-post layouts, signature/repository/version/hash rejection, manifest-last install, rollback, bootstrap recovery and development-checkout/identity protection.
- Live X inspection: separate export actions appeared on text-only and media posts. The expanded two-photo viewer displayed exactly one current-photo download button on both slides. Clicking Export opened the extension's Post Studio tab.
- Browser security policy rejected direct inspection of `chrome://` and `chrome-extension://` pages. Post Studio's live extension page was therefore not independently inspected through the browser tool. X's copied clipboard value was not observable in that automation session; native clipboard behavior was verified in the isolated API contract test.
- The loopback-only synthetic browser fixture exercised the same production export/renderer files without X credentials or extension privileges. Four mixed-ratio images fit a 1080 × 1226 PNG, with all image borders visible. A two-post conversation with media rendered as a 1080 × 1146 light-theme PNG. A deliberately long multilingual post split into 12 pages, all at or below the chosen 1080 × 1080 limit. No browser console errors were reported.
- Synthetic animated media exported as a real MP4. `ffprobe` identified H.264 video at 1080 × 848; the corrected 2-second recording contained 60 video frames with a 2.0299-second video duration. Decoded early/later frames showed different background colours and frame counters. The initial sparse-frame recording was replaced by explicit canvas frame requests on a timed draw loop.
- The native host framing smoke test returned `ready`, version `1.12.0`, `development: true`. An actual read-only GitHub check returned published version `1.11.0` with local version `1.12.0` current. The companion was registered for the existing local Chrome extension ID; development installations deliberately reject update writes.
- Live read-only syndication requests for the supplied Mert post and the loaded Kerem GIF reply returned HTTP 200, with two photo items and one animated-GIF item/MP4 variant respectively.
- `node scripts/smoke-release.js` verified the real signed artifact against the pinned public key, installed it into a disposable 1.11.0 fixture, compared all 37 installed files byte-for-byte, and confirmed unrelated settings were preserved. Recording controls also restored their previous disabled states after export.

Synthetic QA outputs are kept under ignored `test-output/`; signed release assets are under ignored `dist/`. Release verification includes a fresh local build and signed-payload installation smoke test against the final source. Publishing the local assets does not require GitHub Actions or a repository signing secret; see `UPDATING.md`. The private signing key and generated native-host registration files are excluded from source control and release assets.
