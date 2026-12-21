(function () {
    'use strict';
    XVideoSources.observe();

    // X removed data-testid attributes and no longer assigns a role to the
    // primary post article on detail pages. Verify each article by its status link.
    const TWEET_SELECTOR = 'article';
    let mediaMenus;

    function getOwningTweet(element) {
        return element?.closest?.(TWEET_SELECTOR) || null;
    }

    function getOwnedTweetNodes(tweet, selector) {
        return [...tweet.querySelectorAll(selector)].filter(element => getOwningTweet(element) === tweet);
    }

    function isTweetElement(tweet) {
        return getOwnedTweetNodes(tweet, 'a[href*="/status/"]')
            .some(link => !/\/analytics(?:[?#]|$)/.test(link.getAttribute('href') || ''));
    }

    function getTweetElements() {
        return [...document.querySelectorAll(TWEET_SELECTOR)]
            .filter(tweet => isTweetElement(tweet) && !tweet.parentElement?.closest(TWEET_SELECTOR));
    }

    function getTweetStatusAnchor(tweet) {
        const links = getOwnedTweetNodes(tweet, 'a[href*="/status/"]')
            .filter(link => !XTweetMedia.isQuotedNode(link, tweet));
        return links.find(link => /\/status\/\d+(?:[?#]|$)/.test(link.getAttribute('href') || ''))
            || links.find(link => !/\/analytics(?:[?#]|$)/.test(link.getAttribute('href') || ''))
            || null;
    }

    function getTweetTextElement(tweet) {
        return getOwnedTweetNodes(tweet, '[data-testid="tweetText"]')[0]
            || getOwnedTweetNodes(tweet, '[dir="auto"][lang]')
                .find(element => element.textContent.trim())
            || null;
    }

    function getTweetAuthorInfo(tweet) {
        const nameNode = getOwnedTweetNodes(tweet, '[data-testid="User-Name"]')[0];
        if (nameNode) {
            const spans = [...nameNode.querySelectorAll('span')].map(span => span.textContent.trim()).filter(Boolean);
            const handle = spans.find(value => value.startsWith('@')) || '';
            const displayName = spans.find(value => !value.startsWith('@')) || handle || '';
            if (displayName || handle) return { displayName, handle };
        }

        const profileLinks = getOwnedTweetNodes(tweet, 'a[href]')
            .filter(link => /^\/[A-Za-z0-9_]+\/?(?:[?#].*)?$/.test(link.getAttribute('href') || ''));
        const handleLink = profileLinks.find(link => /^@[A-Za-z0-9_]+$/.test(link.textContent.trim()));
        const displayLink = profileLinks.find(link => link.textContent.trim() && link !== handleLink);
        const path = (profileLinks[0]?.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]+)/);
        const handle = handleLink?.textContent.trim() || (path ? '@' + path[1] : '');
        return { displayName: displayLink?.textContent.trim() || handle, handle };
    }

    function getTweetActionBar(tweet) {
        return getOwnedTweetNodes(tweet, '[role="group"]')
            .find(group => group.querySelector('[data-engagement-action="reply"], [data-testid="reply"]'))
            || null;
    }

    function getTweetMoreButton(tweet) {
        return getOwnedTweetNodes(tweet,
            '[data-testid="caret"], button[aria-label="Daha fazla"], button[aria-label="More"]')[0]
            || null;
    }

    function findBlockMenuItem() {
        const menu = document.querySelector('[role="menu"]') || document;
        return menu.querySelector('[data-testid="block"]')
            || [...menu.querySelectorAll('[role="menuitem"], button')].find(item => {
                const label = (item.getAttribute('aria-label') || item.textContent || '').replace(/\s+/g, ' ').trim();
                return /^(?:block|engelle)\b/i.test(label);
            })
            || null;
    }

    function findBlockDialogButton(action) {
        const legacy = document.querySelector(action === 'confirm'
            ? '[data-testid="confirmationSheetConfirm"]'
            : '[data-testid="confirmationSheetCancel"]');
        if (legacy) return legacy;
        const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
        if (!dialog) return null;
        const labels = action === 'confirm' ? /^(?:block|engelle)$/i : /^(?:cancel|iptal)$/i;
        return [...dialog.querySelectorAll('button')].find(button => {
            const label = (button.getAttribute('aria-label') || button.textContent || '').replace(/\s+/g, ' ').trim();
            return labels.test(label);
        }) || null;
    }

    // =========================================================================
    // STYLES
    // =========================================================================

    function updateAdBlockState() {
        const target = document.body || document.documentElement;
        if (target) {
            if (settings.extensionEnabled && (settings.adBlockEnabled || settings.promotedBlockEnabled)) {
                target.classList.add('x-ad-blocking-enabled');
            } else {
                target.classList.remove('x-ad-blocking-enabled');
            }
        }
    }

    function injectStyles() {
        const style = document.createElement('style');
        style.innerHTML = `
            body.x-ad-blocking-active div[data-testid="Dropdown"],
            body.x-ad-blocking-active div[data-testid="confirmationSheetDialog"],
            body.x-ad-blocking-active div[data-testid="mask"],
            body.x-ad-blocking-active div[role="menu"],
            body.x-ad-blocking-active #layers > div > div[style*="position: absolute"] {
                display:none!important;
                pointer-events:none!important;
                transition:none!important;
            }
            .x-ad-blocking-enabled div[data-testid="whoToFollowSspAd"],
            .x-ad-blocking-enabled div[data-testid*="SspAd"],
            .x-ad-blocking-enabled div[id^="div-gpt-ad-"] {
                display:none!important;
                pointer-events:none!important;
                transition:none!important;
            }
[data-x-dl-wrapper]:not([data-x-dl-modern]) [data-testid="download-media"]:hover > div { color:rgb(29,155,240)!important; }
[data-x-dl-wrapper]:not([data-x-dl-modern]) [data-testid="download-media"]:hover .r-1p0dtai { background-color:rgba(29,155,240,0.1)!important; }
[data-x-dl-wrapper]:not([data-x-dl-modern]) [data-testid="download-media"]:hover svg path { fill:rgb(29,155,240)!important; }
[data-x-dl-wrapper]:not([data-x-dl-modern]) [data-testid="download-media"] {
    display:flex;
    position:relative;
    flex:0 0 auto;
    align-items:stretch;
    justify-content:center;
    background:none;
    border:none;
    padding:0;
    cursor:pointer;
}
/* Keep X's hover ripple anchored to the icon, not the optional count spacer. */
[data-x-dl-wrapper]:not([data-x-dl-modern]) [data-testid="download-media"] > div > div:first-child {
    position:relative;
    flex:0 0 auto;
}
[data-testid="download-media"][data-loading="true"] {
    opacity:0.35!important; pointer-events:none!important;
}
[data-testid="download-media"][data-recording="true"] {
    opacity:0.8!important; pointer-events:auto!important;
}
        `;
        (document.head || document.documentElement).appendChild(style);
    }
    injectStyles();

    // =========================================================================
    // SETTINGS STATE  (synced from chrome.storage + popup messages)
    // =========================================================================

    const settings = {
        extensionEnabled: true,
        adBlockEnabled: true,
        promotedBlockEnabled: false,
        blockMode: 'account',
        toastsEnabled: true,
        downloaderEnabled: true,
        mediaOnlyDownloader: true,
        filterRules: [],
    };
    let settingsReadyResolve;
    const settingsReady = new Promise(resolve => { settingsReadyResolve = resolve; });

    // Initialise i18n engine (translations.js is loaded before this file)
    i18n.init();

    // Load persisted settings once on startup. If the extension was reloaded
    // while this page was open, continue with safe defaults instead of leaving
    // the observer waiting forever on an invalidated context.
    if (!isContextValid()) {
        settingsReadyResolve();
    } else {
        safeStorageGet(
            [
                'extensionEnabled', 'adBlockEnabled', 'promotedBlockEnabled', 'blockMode',
                'toastsEnabled', 'downloaderEnabled', 'mediaOnlyDownloader', 'filterRules'
            ],
            (res) => {
                if (!res) {
                    settingsReadyResolve();
                    return;
                }
                if (res.extensionEnabled !== undefined) settings.extensionEnabled = res.extensionEnabled;
                if (res.adBlockEnabled !== undefined) settings.adBlockEnabled = res.adBlockEnabled;
                if (res.promotedBlockEnabled !== undefined) settings.promotedBlockEnabled = res.promotedBlockEnabled;
                if (res.blockMode === 'hide' || res.blockMode === 'account') settings.blockMode = res.blockMode;
                if (res.toastsEnabled !== undefined) settings.toastsEnabled = res.toastsEnabled;
                if (res.downloaderEnabled !== undefined) settings.downloaderEnabled = res.downloaderEnabled;
                if (res.mediaOnlyDownloader !== undefined) settings.mediaOnlyDownloader = res.mediaOnlyDownloader !== false;
                if (Array.isArray(res.filterRules)) settings.filterRules = normalizeFilterRules(res.filterRules);
                updateAdBlockState();
                settingsReadyResolve();
            }
        );
    }

    // Listen for real-time toggle messages from the popup
    try {
        chrome.runtime.onMessage.addListener((message) => {
            if (!isContextValid()) return;
            if (message.type === 'CONTEXT_DOWNLOAD_MEDIA') {
                const target = mediaMenus?.nativeTarget(message.srcUrl);
                if (target && settings.extensionEnabled && settings.downloaderEnabled) {
                    void downloadTweetMedia(target.closest('article'), target, target);
                }
                return;
            }
            switch (message.action) {
                case 'toggle_extension':
                    settings.extensionEnabled = message.enabled;
                    if (!message.enabled) {
                        // Hide all injected download buttons immediately
                        restoreAutoHiddenTweets();
                        refreshDownloadButtonVisibility();
                    } else {
                        // Restore download buttons if downloader is also enabled
                        refreshDownloadButtonVisibility();
                        resetTweetProcessingState();
                        processTweets();
                    }
                    updateAdBlockState();
                    break;

                case 'toggle_ad_block':
                    settings.adBlockEnabled = message.enabled;
                    if (message.enabled) {
                        resetTweetProcessingState('ad');
                        processTweets();
                    } else {
                        restoreAutoHiddenTweets(['ad']);
                    }
                    updateAdBlockState();
                    break;

                case 'toggle_promoted_block':
                    settings.promotedBlockEnabled = message.enabled;
                    if (message.enabled) {
                        resetTweetProcessingState('promoted');
                        processTweets();
                    } else {
                        restoreAutoHiddenTweets(['promoted']);
                    }
                    updateAdBlockState();
                    break;

                case 'set_block_mode':
                    if (message.mode !== 'hide' && message.mode !== 'account') break;
                    settings.blockMode = message.mode;
                    restoreAutoHiddenTweets(['ad', 'promoted']);
                    resetTweetProcessingState('ad');
                    resetTweetProcessingState('promoted');
                    processTweets();
                    break;

                case 'toggle_downloader':
                    settings.downloaderEnabled = message.enabled;
                    refreshDownloadButtonVisibility();
                    if (message.enabled) processTweets();
                    break;

                case 'toggle_media_only':
                    settings.mediaOnlyDownloader = message.enabled !== false;
                    refreshDownloadButtonVisibility();
                    processTweets();
                    break;

                case 'update_filter_rules':
                    settings.filterRules = normalizeFilterRules(message.rules);
                    restoreAutoHiddenTweets(['filter']);
                    resetTweetProcessingState('filter');
                    processTweets();
                    break;
            }
        });
    } catch (_) { /* extension context already gone at inject time */ }

    // =========================================================================
    // HELPERS
    // =========================================================================

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // =========================================================================
    // EXTENSION CONTEXT SAFETY
    // =========================================================================

    /**
     * Returns true only when the extension context is still alive.
     * chrome.runtime.id becomes undefined the moment the extension is
     * reloaded / updated — all chrome.* API calls will throw after that.
     */
    function isContextValid() {
        try {
            return !!(chrome?.runtime?.id && chrome?.storage?.local);
        } catch (_) {
            return false;
        }
    }

    /** Safe wrapper for chrome.storage.local.get — returns safe defaults if context is gone. */
    function safeStorageGet(keys, cb) {
        if (!isContextValid()) {
            if (typeof cb === 'function') cb({});
            return;
        }
        try {
            chrome.storage.local.get(keys, cb);
        } catch (e) {
            if (typeof cb === 'function') cb({});
        }
    }

    /** Safe wrapper for chrome.storage.local.set — silently no-ops if context is gone. */
    function safeStorageSet(obj, cb) {
        if (!isContextValid()) return;
        try { chrome.storage.local.set(obj, cb); } catch (e) { /* context gone */ }
    }

    function releaseBodyScroll() {
        document.body.style.overflow = '';
        document.body.style.overscrollBehaviorY = '';
        document.body.style.paddingRight = '';
        document.body.style.marginRight = '';
    }

    function normalizeFilterRules(rules) {
        const values = Array.isArray(rules) ? rules : String(rules || '').split(/\r?\n/);
        return [...new Set(values
            .map(rule => String(rule || '').replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .map(rule => rule.slice(0, 200)))]
            .slice(0, 100);
    }

    function restoreAutoHiddenTweets(reasons = null) {
        const allowed = reasons ? new Set(reasons) : null;
        document.querySelectorAll('[data-x-hidden-by-extension="true"]').forEach(tweet => {
            const reason = tweet.dataset.xHiddenReason;
            if (allowed && !allowed.has(reason)) return;
            tweet.style.display = '';
            tweet.style.opacity = '';
            tweet.style.pointerEvents = '';
            tweet.style.transition = '';
            delete tweet.dataset.xHiddenByExtension;
            delete tweet.dataset.xHiddenReason;
            delete tweet.dataset.xHiddenCounted;
        });
    }

    function recordHidden(reason) {
        const key = reason === 'filter' ? 'filteredCount' : 'hiddenCount';
        safeStorageGet(key, result => {
            const current = Number.isFinite(result?.[key]) ? result[key] : 0;
            safeStorageSet({ [key]: current + 1 });
        });
    }

    function recordMatch(reason) {
        const key = reason === 'promoted' ? 'promotedMatchCount' : 'adMatchCount';
        safeStorageGet(key, result => {
            const current = Number.isFinite(result?.[key]) ? result[key] : 0;
            safeStorageSet({ [key]: current + 1 });
        });
    }

    function hideTweet(tweetElement, reason) {
        if (!tweetElement) return;
        if (tweetElement.dataset.xHiddenByExtension === 'true'
            && tweetElement.dataset.xHiddenReason === reason) return;

        tweetElement.dataset.xHiddenByExtension = 'true';
        tweetElement.dataset.xHiddenReason = reason;
        tweetElement.style.transition = 'opacity .15s ease-out';
        tweetElement.style.opacity = '0';
        tweetElement.style.pointerEvents = 'none';
        if (!tweetElement.dataset.xHiddenCounted) {
            tweetElement.dataset.xHiddenCounted = 'true';
            recordHidden(reason);
        }
        setTimeout(() => {
            if (tweetElement.dataset.xHiddenByExtension === 'true') {
                tweetElement.style.display = 'none';
                tweetElement.style.opacity = '';
                tweetElement.style.pointerEvents = '';
            }
        }, 160);
    }

    function hasDownloadableMedia(context) {
        if (!context?.querySelector) return false;
        return Boolean(context.querySelector(
            '[data-testid="tweetPhoto"], [data-testid="videoPlayer"], '
            + '[data-testid="videoComponent"], video, [data-testid$=".media"], '
            + 'a[href*="/photo/"], img[src*="pbs.twimg.com/media/"]'
        ));
    }

    function downloadContextFor(wrapper) {
        return wrapper.closest(TWEET_SELECTOR)
            || wrapper.closest('[data-testid="sheetDialog"]')
            || wrapper.closest('[role="dialog"]')
            || wrapper.parentElement;
    }

    function updateDownloadButtonVisibility(wrapper) {
        if (!wrapper) return;
        const context = downloadContextFor(wrapper);
        const visible = settings.extensionEnabled
            && settings.downloaderEnabled
            && (!settings.mediaOnlyDownloader || hasDownloadableMedia(context));
        wrapper.style.display = visible ? '' : 'none';
    }

    function refreshDownloadButtonVisibility() {
        document.querySelectorAll('[data-x-dl-wrapper]').forEach(updateDownloadButtonVisibility);
    }

    // =========================================================================
    // TOAST
    // =========================================================================

    // =========================================================================
    // TOAST  — stacked, non-overlapping
    // Multiple toasts can be visible at once (e.g. a block fires while a
    // download is in progress). Each toast slides in from the bottom-right
    // and dismisses itself after 3.5 s. A shared container keeps them aligned.
    // =========================================================================

    function _getToastContainer() {
        let c = document.getElementById('x-adb-toast-stack');
        if (!c) {
            c = document.createElement('div');
            c.id = 'x-adb-toast-stack';
            Object.assign(c.style, {
                position: 'fixed', bottom: '24px', right: '24px',
                display: 'flex', flexDirection: 'column-reverse', gap: '8px',
                zIndex: '999999', pointerEvents: 'none'
            });
            document.body.appendChild(c);
        }
        return c;
    }

    function showToast(htmlMsg, iconType = 'block', bgColor = '#1da1f2') {
        if (!settings.toastsEnabled) return;

        const icons = {
            block: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
            download: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 16.59l-5.7-5.7 1.41-1.42L11 12.76V3h2v9.76l3.3-3.3 1.41 1.42L12 16.59zM3 21v-3.5h2V19h14v-1.5h2V21H3z"/></svg>`,
            warning: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
        };

        const toast = document.createElement('div');
        toast.innerHTML = `<div style="display:flex;align-items:center;gap:8px;">${icons[iconType] || ''}<span>${htmlMsg}</span></div>`;
        Object.assign(toast.style, {
            backgroundColor: bgColor, color: '#fff',
            padding: '12px 16px', borderRadius: '50px',
            fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
            fontSize: '14px', fontWeight: '500',
            boxShadow: '0 4px 14px rgba(0,0,0,.15)',
            opacity: '0', transform: 'translateY(12px)',
            transition: 'opacity .3s cubic-bezier(.25,.8,.25,1), transform .3s cubic-bezier(.25,.8,.25,1)',
            pointerEvents: 'none'
        });

        _getToastContainer().appendChild(toast);
        requestAnimationFrame(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateY(0)';
        });
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(12px)';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    // =========================================================================
    // TWEET STATUS ID EXTRACTION
    // =========================================================================

    function getTweetStatusId(tweetElement) {
        if (tweetElement) {
            const statusLink = getTweetStatusAnchor(tweetElement);
            const match = statusLink?.getAttribute('href')?.match(/\/status\/(\d+)/);
            if (match) return match[1];
        }
        // Fallback: Check current URL for status ID (e.g. in photo modal)
        const urlMatch = window.location.href.match(/\/status\/(\d+)/);
        return urlMatch ? urlMatch[1] : null;
    }

    // =========================================================================
    // FILE NAMING
    //
    // Double-extension fix:
    //   URL path ends in "HC7GTvMXwAEdBZA.mp4" — strip before appending extension.
    //
    // GIF detection:
    //   X stores GIFs as looping silent MP4s under /tweet_video/.
    //   We save them as .mp4 because strictly forcing a .gif extension causes 
    //   "corrupted file" errors in players that validate H.264/GIF89a headers.
    // =========================================================================

    /**
     * Builds a clean filename from a media URL.
     * Strips any existing extension from the basename, then appends the
     * desired extension - preventing double-extension bugs like "foo.mp4.mp4".
     */
    function buildFilename(url, idx, ext) {
        try {
            const parts = new URL(url).pathname.split('/');
            const base = (parts[parts.length - 1] || `media_${idx}`).split('?')[0];
            // Strip existing extension (e.g. ".mp4", ".jpg") from the base
            const noExt = base.replace(/\.[^.]+$/, '');
            return `${noExt}.${ext}`;
        } catch (_) {
            return `twitter_media_${idx}.${ext}`;
        }
    }

    // Fetch public embed data through the extension service worker.
    function fetchTweetDataViaBackground(statusId, quick = false) {
        return new Promise((resolve, reject) => {
            // Guard: chrome.runtime can become undefined if the extension context
            // is invalidated (e.g. extension reloaded/updated while page was open).
            if (!chrome?.runtime?.sendMessage) {
                reject(new Error('Extension context invalidated — please refresh the page.'));
                return;
            }
            try {
                chrome.runtime.sendMessage(
                    { type: 'FETCH_TWEET_DATA', statusId, quick },
                    (response) => {
                        // Re-check after async callback — context may have gone away
                        if (chrome?.runtime?.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
                        if (!response) { reject(new Error('No response from background')); return; }
                        if (!response.ok) { reject(new Error(response.error || 'Background fetch failed')); return; }
                        resolve(response.data);
                    }
                );
            } catch (err) {
                // Catch synchronous throws (e.g. "Extension context invalidated")
                reject(new Error(`sendMessage failed: ${err.message}`));
            }
        });
    }

    // File downloads
    function saveBlob(blob, filename) {
        const blobUrl = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement('a'), {
            href: blobUrl, download: filename, style: 'display:none'
        });
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
    }

    async function downloadFile(url, filename) {
        try {
            const res = await fetch(url, { mode: 'cors' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            const sizeKB = (blob.size / 1024).toFixed(1);

            if (blob.size < 10_000) {
                throw new Error(`Too small (${sizeKB} KB)`);
            }

            saveBlob(blob, filename);
            return true;
        } catch (err) {
            window.open(url, '_blank');
            return false;
        }
    }

    // =========================================================================
    // DOWNLOAD HANDLER
    // =========================================================================

    const activeRecordings = new WeakMap();

    async function downloadTweetMedia(tweet, button, target = null) {
        if (button.hasAttribute('data-loading')) {
            activeRecordings.get(button)?.abort();
            return;
        }
        button.setAttribute('data-loading', 'true');
        try {
            await downloadTweetMediaContent(tweet, button, target);
        } catch (_) {
            showToast(i18n.t('toastDownloadFailed'), 'warning', '#657786');
        } finally {
            button.removeAttribute('data-loading');
        }
    }

    function targetStatusId(target, tweet) {
        const direct = target.closest('a[href*="/status/"]')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1];
        if (direct) return direct;
        if (tweet && XTweetMedia.isQuotedNode(target, tweet)) {
            const quote = target.closest('[data-testid="quoteTweet"], [role="link"]');
            return quote?.querySelector('a[href*="/status/"]')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1] || null;
        }
        return getTweetStatusId(tweet);
    }

    async function downloadTweetMediaContent(tweet, button, target) {
        const statusId = target ? targetStatusId(target, tweet) : getTweetStatusId(tweet);
        const mediaItems = [];
        let quotedData;
        let hasVideo = false;
        if (target) {
            const item = XTweetMedia.forTarget(target);
            if (item) mediaItems.push(item);
            hasVideo = target.tagName === 'VIDEO';
            if (hasVideo && (!item || item.type === 'recording') && statusId) {
                try {
                    const data = await fetchTweetDataViaBackground(statusId, true);
                    if (!data?.id_str || data.id_str === statusId) {
                        const video = XPostModel.apiMedia(data).find(m => m.type === 'video' || m.type === 'gif');
                        if (video) mediaItems.splice(0, mediaItems.length, video);
                    }
                } catch (_) { /* Use the selected player's visible media. */ }
            }
        } else {
            const primary = XTweetMedia.fromDOM(tweet);
            const quote = primary.items.length ? null : XTweetMedia.fromDOM(tweet, { quoted: true });
            const local = [primary, quote].find(result => result?.items.some(item => ['stream', 'video', 'gif'].includes(item.type)));
            if (local) mediaItems.push(...local.items);

            if (!mediaItems.length && statusId) {
                try {
                    const data = await fetchTweetDataViaBackground(statusId, primary.hasVideo || Boolean(quote?.hasVideo));
                    if (!data?.id_str || data.id_str === statusId) {
                        mediaItems.push(...XPostModel.apiMedia(data));
                        quotedData = data?.quoted_tweet || data?.quoted_status;
                    }
                } catch (_) { /* X may deny embed access; use media visible in the post. */ }
            }

            if (mediaItems.length === 0) {
                const fallback = primary;
                mediaItems.push(...fallback.items);
                hasVideo = fallback.hasVideo;
            }
            if (mediaItems.length === 0) {
                const quoted = quote || XTweetMedia.fromDOM(tweet, { quoted: true });
                const quoteMedia = quoted.items.length || quoted.hasVideo ? XPostModel.apiMedia(quotedData) : [];
                mediaItems.push(...(quoteMedia.length ? quoteMedia : quoted.items));
                hasVideo ||= quoted.hasVideo;
            }
        }

        mediaItems.forEach((item, i) => {
            if (item.type === 'recording' || item.type === 'stream' || item.type === 'video') {
                item.filename = `x_${statusId || '0'}_video_${i + 1}.mp4`;
                return;
            }
            const format = new URL(item.url).searchParams.get('format');
            const ext = item.type === 'gif' ? 'gif' : item.type === 'video' ? 'mp4'
                : /^(?:jpg|jpeg|png|webp|gif)$/i.test(format || '') ? format.toLowerCase() : 'jpg';
            item.filename = item.type === 'image' ? `x_${statusId || '0'}_photo_${i + 1}.${ext}` : buildFilename(item.url, i, ext);
        });

        if (!mediaItems.length) {
            showToast(i18n.t(hasVideo ? 'toastVideoUnavailable' : 'toastNoMedia'), 'warning', '#657786');
        } else {
            let ok = 0, counted = 0, cancelled = false;
            for (const item of mediaItems) {
                await sleep(150);
                if (item.type === 'stream' || item.type === 'video') {
                    try {
                        const response = await chrome.runtime.sendMessage({ type: 'DOWNLOAD_X_VIDEO', url: item.url, urls: item.urls, filename: item.filename });
                        if (response?.ok) { ok++; counted++; continue; }
                    } catch (_) { /* A reloaded extension cannot start a download. */ }
                    if (!item.video) continue;
                }
                if (item.type === 'recording' || item.type === 'stream') {
                    const direct = await XVideoCapture.readBlob(item.video);
                    if (direct) {
                        saveBlob(direct.blob, item.filename.replace(/\.mp4$/, '.' + direct.extension));
                        ok++;
                        continue;
                    }
                    if (!window.confirm(i18n.t('confirmVideoRecording'))) { cancelled = true; break; }
                    showToast(i18n.t('toastRecordingVideo'), 'download', '#1da1f2');
                    const controller = new AbortController();
                    activeRecordings.set(button, controller);
                    button.setAttribute('data-recording', 'true');
                    try {
                        saveBlob(await XVideoCapture.record(item.video, controller.signal), item.filename.replace(/\.mp4$/, '.webm'));
                        ok++;
                    } catch (_) { cancelled = controller.signal.aborted; }
                    finally {
                        activeRecordings.delete(button);
                        button.removeAttribute('data-recording');
                    }
                } else if (item.type === 'image') {
                    try {
                        const response = await chrome.runtime.sendMessage({ type: 'DOWNLOAD_PHOTO', url: item.url, filename: item.filename });
                        if (response?.ok) { ok++; counted++; }
                    } catch (_) { /* The extension may have been reloaded. */ }
                } else if (item.type === 'gif') {
                    showToast(i18n.t('toastConverting'), 'download', '#1da1f2');
                    try {
                        const response = await new Promise((resolve) => {
                            chrome.runtime.sendMessage({
                                type: 'CONVERT_TO_GIF',
                                url: item.url,
                                filename: item.filename
                            }, resolve);
                        });
                        if (response?.ok && response.gifData) {
                            // gifData is a data URL
                            const a = Object.assign(document.createElement('a'), {
                                href: response.gifData, download: item.filename, style: 'display:none'
                            });
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            ok++;
                        } else {
                            throw new Error(response?.error || 'Conversion failed');
                        }
                    } catch (err) {
                        console.error('X Ad Blocker: GIF conversion failed, falling back to MP4:', err);
                        // Fallback to MP4 if conversion fails
                        const mp4Filename = item.filename.replace(/\.gif$/, '.mp4');
                        if (await downloadFile(item.url, mp4Filename)) ok++;
                    }
                } else {
                    if (await downloadFile(item.url, item.filename)) ok++;
                }
                if (cancelled) break;
            }
            if (cancelled && !ok) return;
            const msg = !ok ? i18n.t('toastDownloadFailed') : mediaItems.length === 1
                ? i18n.t('toastMediaDownloaded')
                : `${ok}/${mediaItems.length} ${i18n.t('toastMediaDownloadedMulti')}`;
            showToast(msg, ok ? 'download' : 'warning', ok ? '#1da1f2' : '#657786');
            // Increment persistent counter → updates popup stat in real-time
            if (ok > counted) safeStorageGet('downloadCount', (r) => {
                safeStorageSet({ downloadCount: (r?.downloadCount || 0) + ok - counted });
            });
        }

    }

    // =========================================================================
    // DOWNLOAD BUTTON - mirrors Action_bar.html structure exactly
    // =========================================================================

    function createDownloadButton(svgClass, wrapperClass, hasCountSpacer, iconColor) {
        // svgClass is copied from sibling buttons so we blend in on all page types:
        // Home/Comment: "r-1xvli5t r-1hdv0qi"  (small icons)
        // Post/QuoteReply/Photo view: "r-50lct3 r-1srniue"  (large icons)
        //
        // hasCountSpacer: true when siblings use r-13awgt0 wrapper (post/photo view).
        // In that layout every button has a count-label div (r-xoduu5 r-1udh08x) below
        // the icon that adds vertical spacing. Without it our button sits higher than
        // the rest, breaking alignment. We inject an empty spacer to match exactly.
        const sc = svgClass || 'r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi';
        // Use sibling icon color if provided, fallback to standard Twitter/X gray
        const color = iconColor || 'rgb(113, 118, 123)';
        
        // The spacer div needs real (but invisible) text content so its height
        // matches sibling buttons that show counts like "8", "102" etc.
        // An empty div collapses to 0px and the icon ends up misaligned.
        const countSpacer = hasCountSpacer
            ? `<div class="css-g5y9jx r-xoduu5 r-1udh08x" aria-hidden="true">
                <span style="visibility:hidden;pointer-events:none;" aria-hidden="true">
                    <span class="css-1jxf684 r-1ttztb7 r-qvutc0 r-poiln3 r-n6v787 r-1cwl3u0 r-1k6nrdp r-n7gxbd">
                        <span class="css-1jxf684 r-bcqeeo r-1ttztb7 r-qvutc0 r-poiln3">0</span>
                    </span>
                </span>
               </div>`
            : '';
        const wrapper = document.createElement('div');
        wrapper.className = wrapperClass || 'css-175oi2r r-18u37iz r-1h0z5md r-1wron08';
        wrapper.innerHTML = `
            <button aria-label="${i18n.t('downloaderAriaLabel')}" role="button"
                data-testid="download-media" type="button"
                class="css-g5y9jx r-1777fci r-bt1l66 r-bztko3 r-lrvibr r-1loqt21 r-1ny4l3l">
                <div dir="ltr"
                    class="css-146c3p1 r-bcqeeo r-1ttztb7 r-qvutc0 r-37j5jr r-a023e6 r-rjixqe r-16dba41 r-1awozwy r-6koalj r-1h0z5md r-o7ynqc r-clp7b1 r-3s2u2q"
                    style="color:${color}">
                    <div class="css-g5y9jx r-xoduu5">
                        <div class="css-g5y9jx r-xoduu5 r-1p0dtai r-1d2f490 r-u8s1d r-zchlnj r-ipm5af r-1niwhzg r-sdzlij r-xf4iuw r-o7ynqc r-6416eg r-1ny4l3l"></div>
                        <svg viewBox="0 0 24 24" aria-hidden="true" class="${sc}">
                            <g><path d="M12 16.59l-5.7-5.7 1.41-1.42L11 12.76V3h2v9.76l3.3-3.3 1.41 1.42L12 16.59zM3 21v-3.5h2V19h14v-1.5h2V21H3z"/></g>
                        </svg>
                    </div>
                    ${countSpacer}
                </div>
            </button>
        `;
        return wrapper;
    }

    function createModernDownloadButton(actionBar) {
        const wrapper = document.createElement('span');
        wrapper.className = 'contents';
        wrapper.setAttribute('data-x-dl-wrapper', '');
        wrapper.setAttribute('data-x-dl-modern', '');
        const referenceButton = actionBar.querySelector('[data-engagement-action="share"]')
            || actionBar.querySelector('[data-engagement-action="bookmark"] button, [data-testid="bookmark"]');
        const button = referenceButton ? referenceButton.cloneNode(true) : document.createElement('button');
        ['id', 'data-slot', 'data-base-ui-tooltip-trigger', 'data-engagement-action',
            'aria-haspopup', 'aria-expanded', 'aria-pressed'].forEach(attribute => button.removeAttribute(attribute));
        button.type = 'button';
        button.setAttribute('aria-label', i18n.t('downloaderAriaLabel'));
        button.setAttribute('title', i18n.t('downloaderAriaLabel'));
        button.setAttribute('data-testid', 'download-media');
        if (!referenceButton) button.className = 'group x-engagement-button transition-colors hover:text-brand text-secondary';
        const icon = '<svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">'
            + '<path d="M12 16.59l-5.7-5.7 1.41-1.42L11 12.76V3h2v9.76l3.3-3.3 1.41 1.42L12 16.59zM3 21v-3.5h2V19h14v-1.5h2V21H3z"></path>'
            + '</svg>';
        const pill = button.querySelector('.x-engagement-pill');
        if (pill) pill.innerHTML = icon;
        else button.innerHTML = '<span class="x-engagement-pill h-9 w-9 justify-center px-0 before:bg-brand/10">' + icon + '</span>';
        wrapper.appendChild(button);
        return wrapper;
    }

    function addDownloadButtonToTweet(tweet) {
        // If downloader or extension is disabled, mark as processed but don't inject
        if (!settings.extensionEnabled || !settings.downloaderEnabled) return;
        
        const actionBar = getTweetActionBar(tweet);
        if (!actionBar) return;

        // Prevent double injection if multiple triggers find the same action bar
        const existingButton = actionBar.querySelector('[data-testid="download-media"]');
        if (existingButton) {
            tweet.dataset.downloadButtonAdded = 'true';
            updateDownloadButtonVisibility(existingButton.closest('[data-x-dl-wrapper]'));
            return;
        }

        // The compact mode avoids adding an action to text-only posts. If media
        // is hydrated later, MutationObserver will call this function again.
        if (settings.mediaOnlyDownloader && !hasDownloadableMedia(tweet)) return;

        // Detect SVG class and COLOR from an existing sibling button to match page style.
        // Post page uses larger icons, homeUses smaller. Photo view uses white instead of gray.
        const modernActionBar = Boolean(actionBar.querySelector('[data-engagement-action="reply"]'));
        const sibSvg = actionBar.querySelector('button svg, a svg');
        const sibClass = sibSvg ? sibSvg.getAttribute('class') : null;
        const sibBtnDiv = sibSvg?.closest('div[dir="ltr"]');
        const iconColor = sibBtnDiv ? window.getComputedStyle(sibBtnDiv).color : null;
        
        // Match wrapper class of the bookmark button so spacing is identical
        const bookmarkEl = actionBar.querySelector('[data-engagement-action="bookmark"] button, [data-testid="bookmark"]');
        const bookmarkWrapperClass = bookmarkEl?.parentElement?.className || 'css-175oi2r r-18u37iz r-1h0z5md r-1wron08';
        
        // r-13awgt0 = post/photo view: every sibling button has a count-label spacer div.
        const hasCountSpacer = bookmarkWrapperClass.includes('r-13awgt0');
        
        const wrapper = modernActionBar
            ? createModernDownloadButton(actionBar)
            : createDownloadButton(sibClass, bookmarkWrapperClass, hasCountSpacer, iconColor);
        wrapper.setAttribute('data-x-dl-wrapper', '');
        const btn = wrapper.querySelector('[data-testid="download-media"]');
        
        btn.addEventListener('click', e => {
            e.preventDefault(); e.stopPropagation();
            downloadTweetMedia(tweet, btn);
        });

        // Insert before bookmark or at the end
        const bookmarkWrapper = modernActionBar
            ? bookmarkEl?.closest('[data-engagement-action="bookmark"]')?.parentElement
            : bookmarkEl?.parentElement;
        const shareButton = actionBar.querySelector('[data-engagement-action="share"]');
        const trailingActions = modernActionBar ? shareButton?.parentElement : actionBar;
        if (modernActionBar && trailingActions && bookmarkWrapper?.parentElement === trailingActions) {
            trailingActions.insertBefore(wrapper, bookmarkWrapper);
        } else if (bookmarkWrapper && bookmarkWrapper.parentElement === actionBar) {
            actionBar.insertBefore(wrapper, bookmarkWrapper);
        } else if (modernActionBar && trailingActions && shareButton?.parentElement === trailingActions) {
            trailingActions.insertBefore(wrapper, shareButton);
        } else {
            const shareWrapper = actionBar.querySelector('[style*="inline-grid"]');
            shareWrapper ? actionBar.insertBefore(wrapper, shareWrapper) : actionBar.appendChild(wrapper);
        }
        updateDownloadButtonVisibility(wrapper);
        tweet.dataset.downloadButtonAdded = 'true';
    }

    // =========================================================================
    // AD BLOCKING
    // =========================================================================

    const AD_LABELS = ['Reklam', 'Ad'];
    const PROMOTED_LABELS = ['Promoted', 'Öne çıkarıldı'];
    let isBlocking = false;

    function normalizeLabelText(value) {
        return String(value || '').replace(/\s+/g, ' ').trim();
    }

    function tweetHasLabel(tweetElement, labels) {
        return [...tweetElement.querySelectorAll('span')].some(span => {
            if (!labels.includes(normalizeLabelText(span.textContent))) return false;
            if (getTweetTextElement(tweetElement)?.contains(span)) return false;

            const owningTweet = getOwningTweet(span);
            return owningTweet === tweetElement;
        });
    }

    function resetTweetProcessingState(scope = 'all') {
        for (const tweet of getTweetElements()) {
            if (scope === 'all' || scope === 'ad') delete tweet.dataset.adProcessed;
            if (scope === 'all' || scope === 'promoted') delete tweet.dataset.promotedProcessed;
            if (scope === 'all' || scope === 'filter') delete tweet.dataset.filterProcessed;
        }
    }

    function tweetMatchesFilter(tweetElement) {
        const rules = normalizeFilterRules(settings.filterRules);
        if (!rules.length) return false;

        const tweetText = getTweetTextElement(tweetElement)?.textContent || '';
        const author = getTweetAuthorInfo(tweetElement);
        const authorText = author.displayName + ' ' + author.handle;
        const haystack = `${tweetText} ${authorText}`.replace(/\s+/g, ' ').trim().toLowerCase();
        return rules.some(rule => haystack.includes(rule.toLowerCase()));
    }

    function escapeHtml(value) {
        return String(value || '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[character]));
    }

    function recordBlockedAccount(handle, displayName, reason = 'ad') {
        const key = handle || displayName || '@Sponsored';
        const category = reason === 'promoted' ? 'promoted' : 'ad';
        const categoryHandlesKey = category === 'promoted' ? 'promotedBlockedHandles' : 'adBlockedHandles';
        const categoryCountKey = category === 'promoted' ? 'promotedBlockedCount' : 'adBlockedCount';

        safeStorageGet([
            'blockedCount', 'blockedHandles', 'blockedHistory',
            'adBlockedCount', 'adBlockedHandles',
            'promotedBlockedCount', 'promotedBlockedHandles'
        ], result => {
            const handles = Array.isArray(result?.blockedHandles) ? [...result.blockedHandles] : [];
            const categoryHandles = Array.isArray(result?.[categoryHandlesKey])
                ? [...result[categoryHandlesKey]]
                : [];
            const history = Array.isArray(result?.blockedHistory)
                ? result.blockedHistory.filter(item => item && typeof item === 'object')
                : [];

            const isNewHandle = !handles.includes(key);
            if (isNewHandle) handles.push(key);

            const isNewCategoryHandle = !categoryHandles.includes(key);
            if (isNewCategoryHandle) categoryHandles.push(key);

            const entry = {
                handle: key,
                displayName: displayName || key,
                reason: category,
                timestamp: Date.now()
            };
            const historyIndex = history.findIndex(item =>
                item.handle === key && item.reason === category
            );
            if (historyIndex >= 0) history[historyIndex] = { ...history[historyIndex], ...entry };
            else history.push(entry);

            const currentTotal = Math.max(
                Number.isFinite(result?.blockedCount) ? result.blockedCount : 0,
                handles.length - (isNewHandle ? 1 : 0)
            );
            const currentCategoryCount = Math.max(
                Number.isFinite(result?.[categoryCountKey]) ? result[categoryCountKey] : 0,
                categoryHandles.length - (isNewCategoryHandle ? 1 : 0)
            );

            safeStorageSet({
                blockedHandles: handles,
                blockedCount: currentTotal + (isNewHandle ? 1 : 0),
                blockedHistory: history.slice(-500),
                [categoryHandlesKey]: categoryHandles,
                [categoryCountKey]: currentCategoryCount + (isNewCategoryHandle ? 1 : 0)
            });
        });
    }

    function handleDetectedTweet(tweetElement, reason) {
        recordMatch(reason);
        if (settings.blockMode === 'hide') {
            hideTweet(tweetElement, reason);
        } else {
            blockAdAccount(tweetElement, reason);
        }
    }

    function blockUserInteractions() {
        let s = document.getElementById('x-adb-shield');
        if (!s) {
            s = document.createElement('div');
            s.id = 'x-adb-shield';
            Object.assign(s.style, {
                position: 'fixed', top: '0', left: '0', width: '100vw', height: '100vh',
                zIndex: '2147483647', background: 'transparent', cursor: 'default'
            });
            document.body.appendChild(s);
        }
        s.style.display = 'block';
        document.body.classList.add('x-ad-blocking-active');
    }

    function allowUserInteractions() {
        const s = document.getElementById('x-adb-shield');
        if (s) s.style.display = 'none';
        document.body.classList.remove('x-ad-blocking-active');
    }

    async function blockAdAccount(tweetElement, reason = 'ad') {
        if (isBlocking) return;
        isBlocking = true;
        blockUserInteractions();

        let displayName = '@Sponsored'; // fallback; overwritten by real name below
        let handle = null;
        const author = getTweetAuthorInfo(tweetElement);
        displayName = author.displayName || displayName;
        handle = author.handle || handle;

        tweetElement.style.transition = 'opacity .2s ease-out';
        tweetElement.style.opacity = '0';
        tweetElement.style.pointerEvents = 'none';

        try {
            let moreBtn = null;
            for (let i = 0; i < 10 && !moreBtn; i++) {
                moreBtn = getTweetMoreButton(tweetElement);
                if (!moreBtn) await sleep(200);
            }
            if (moreBtn) {
                moreBtn.click();
                let blockItem = null;
                for (let i = 0; i < 10 && !blockItem; i++) { await sleep(200); blockItem = findBlockMenuItem(); }
                if (blockItem) {
                    blockItem.click();
                    let confirmBtn = null;
                    for (let i = 0; i < 10 && !confirmBtn; i++) { await sleep(200); confirmBtn = findBlockDialogButton('confirm'); }
                    if (confirmBtn) {
                        confirmBtn.click();
                        showToast(`${i18n.t('toastBlocked')} <b>${escapeHtml(displayName)}</b>`, 'block', '#1da1f2');
                        recordBlockedAccount(handle, displayName, reason);
                    } else {
                        const cancel = findBlockDialogButton('cancel');
                        if (cancel) cancel.click();
                    }
                } else { document.body.click(); }
            }
        } catch (err) { console.error('X Ad Blocker: Error:', err); }
        finally {
            allowUserInteractions();
            tweetElement.style.display = 'none';
            releaseBodyScroll();
            await sleep(200);
            isBlocking = false;
            processTweets();
        }
    }

    // =========================================================================
    // MAIN PROCESSOR & INIT
    // =========================================================================

    function processTweets() {
        if (isBlocking) return;
        
        // 1. Process regular tweets in the feed
        for (const tweet of getTweetElements()) {
            addDownloadButtonToTweet(tweet);
            if (!settings.extensionEnabled) {
                tweet.dataset.adProcessed = 'true';
                tweet.dataset.promotedProcessed = 'true';
                tweet.dataset.filterProcessed = 'true';
                continue;
            }

            if (settings.adBlockEnabled && !tweet.dataset.adProcessed) {
                tweet.dataset.adProcessed = 'true';
                if (tweetHasLabel(tweet, AD_LABELS)) {
                    handleDetectedTweet(tweet, 'ad');
                    return;
                }
            } else if (!settings.adBlockEnabled) {
                tweet.dataset.adProcessed = 'true';
            }

            if (settings.promotedBlockEnabled && !tweet.dataset.promotedProcessed) {
                tweet.dataset.promotedProcessed = 'true';
                if (tweetHasLabel(tweet, PROMOTED_LABELS)) {
                    handleDetectedTweet(tweet, 'promoted');
                    return;
                }
            } else if (!settings.promotedBlockEnabled) {
                tweet.dataset.promotedProcessed = 'true';
            }

            if (!tweet.dataset.filterProcessed) {
                tweet.dataset.filterProcessed = 'true';
                if (tweetMatchesFilter(tweet)) {
                    hideTweet(tweet, 'filter');
                    return;
                }
            }
        }

        // The separate viewer toolbar is handled by post-tools.js using semantic
        // action controls and the visible slide, rather than X's generated classes.
    }

    async function init() {
        await settingsReady;
        let _debounce = null;
        const observer = new MutationObserver(muts => {
            // Auto-disconnect if the extension context was invalidated
            // (e.g. extension reloaded/updated while page was open)
            if (!isContextValid()) { observer.disconnect(); return; }
            if (!muts.some(m => m.addedNodes.length || m.type === 'characterData')) return;

            for (const mutation of muts) {
                const nodes = [mutation.target, ...mutation.addedNodes];
                for (const node of nodes) {
                    const element = node.nodeType === Node.ELEMENT_NODE
                        ? node
                        : node.parentElement;
                    const tweet = getOwningTweet(element);
                    if (!tweet) continue;
                    delete tweet.dataset.adProcessed;
                    delete tweet.dataset.promotedProcessed;
                    delete tweet.dataset.filterProcessed;
                }
            }

            if (_debounce) clearTimeout(_debounce);
            _debounce = setTimeout(processTweets, 120);
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        processTweets();
    }

    function waitForFirstTweet(cb) {
        if (getTweetElements().length) { cb(); return; }
        const o = new MutationObserver(() => {
            if (getTweetElements().length) { o.disconnect(); cb(); }
        });
        o.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => { o.disconnect(); cb(); }, 3000);
    }

    mediaMenus = XMediaMenus.install({
        enabled: () => settings.extensionEnabled && settings.downloaderEnabled,
        label: () => i18n.t('downloaderAriaLabel'),
        download: target => { void downloadTweetMedia(target.closest('article'), target, target); }
    });
    waitForFirstTweet(init);

})();
