// background.js — Service Worker
// Content scripts can't fetch cross-origin URLs even with host_permissions
// due to CORS. Background service workers are exempt from CORS restrictions.
importScripts('../shared/post-model.js', '../shared/syndication.js', '../shared/x-video-sources.js', '../shared/studio-media.js', '../shared/mp4-tracks.js', '../shared/quick-block.js', 'updates.js', 'media-context.js', 'quick-block.js');

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return false;
    if (message.type === 'DOWNLOAD_X_VIDEO') {
        (async () => {
            const key = XVideoSources.mediaKey(message.url);
            if (!key || typeof message.filename !== 'string' || !/^x_\d{1,30}_video_\d+\.mp4$/.test(message.filename)) throw new Error('Invalid video');
            const candidates = [...new Set([message.url, ...(Array.isArray(message.urls) ? message.urls.slice(0, 8) : [])]
                .map(value => XVideoSources.videoURL(value, key)).filter(Boolean))];
            let downloadURL, filename = message.filename, assembled, fallbackVideo;
            try {
                for (const candidate of candidates) {
                    if (new URL(candidate).pathname.toLowerCase().endsWith('.m3u8')) {
                        try {
                            await setupOffscreenDocument('src/offscreen/offscreen.html');
                            const response = await chrome.runtime.sendMessage({ type: 'ASSEMBLE_X_HLS', url: candidate });
                            if (!response?.ok || !response.url?.startsWith(`blob:chrome-extension://${chrome.runtime.id}/`) || !['mp4', 'ts'].includes(response.extension)) continue;
                            assembled = response.url;
                            downloadURL = assembled;
                            filename = filename.replace(/\.mp4$/, '.' + response.extension);
                            break;
                        } catch (_) { continue; }
                    }
                    const tracks = await XMP4Tracks.probe(candidate);
                    const video = tracks?.find(track => track.type === 'vide');
                    if (!video || video.codec === 'encv') continue;
                    if (video.codec && !['avc1', 'avc3'].includes(video.codec)) { fallbackVideo ||= candidate; continue; }
                    downloadURL = candidate; break;
                }
                downloadURL ||= fallbackVideo;
                if (!downloadURL) throw new Error('No video track found in the available sources');
                const id = await chrome.downloads.download({ url: downloadURL, filename, conflictAction: 'uniquify' });
                await waitForDownload(id);
                const state = await chrome.storage.local.get('downloadCount');
                await chrome.storage.local.set({ downloadCount: (Number(state.downloadCount) || 0) + 1 });
                return { ok: true };
            } finally {
                if (assembled) await chrome.runtime.sendMessage({ type: 'REVOKE_X_HLS', url: assembled }).catch(() => {});
            }
        })().then(sendResponse).catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }
    if (message.type === 'OPEN_POST_EXPORT') {
        (async () => {
            const posts = sanitizePosts(message.posts);
            if (!posts.some(p => p.id === message.anchor)) throw new Error('Post unavailable. Refresh X and try again.');
            const id = crypto.randomUUID();
            // Session storage is extension-only and survives service-worker suspension.
            const stored = await chrome.storage.session.get(null);
            const stale = Object.keys(stored).filter(k => k.startsWith('post-export:') && Date.now() - stored[k].createdAt > 24 * 3600000);
            if (stale.length) await chrome.storage.session.remove(stale);
            await chrome.storage.session.set({ ['post-export:' + id]: { posts, anchor: message.anchor, sourceTabId: sender.tab?.id, createdAt: Date.now() } });
            await chrome.tabs.create({ url: chrome.runtime.getURL('src/export/export.html?id=' + id) });
            return { ok: true };
        })().then(sendResponse).catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }
    if (message.type === 'STUDIO_RESOLVE_POST_MEDIA' || message.type === 'STUDIO_ASSEMBLE_VIDEO') {
        (async () => {
            const page = new URL(sender.url || 'about:blank');
            if (page.protocol !== 'chrome-extension:' || page.hostname !== chrome.runtime.id || page.port || page.username || page.password ||
                page.pathname !== '/src/export/export.html') {
                throw new Error('Invalid Studio page');
            }
            if (message.type === 'STUDIO_RESOLVE_POST_MEDIA') {
                if (!/^[a-f0-9-]{36}$/.test(message.exportId || '') || page.searchParams.get('id') !== message.exportId ||
                    !/^\d{1,30}$/.test(message.postId || '')) throw new Error('Invalid post');
                const key = 'post-export:' + message.exportId, saved = (await chrome.storage.session.get(key))[key];
                if (!saved || Date.now() - saved.createdAt > 24 * 3600000 || !Number.isInteger(saved.sourceTabId) ||
                    !saved.posts.some(p => p.id === message.postId)) return { ok: false };
                const tab = await chrome.tabs.get(saved.sourceTabId);
                const source = new URL(tab.url || 'about:blank');
                if (!['x.com', 'twitter.com'].includes(source.hostname) || !['https:', 'http:'].includes(source.protocol)) return { ok: false };
                const result = await chrome.tabs.sendMessage(saved.sourceTabId, { type: 'RESOLVE_STUDIO_POST_MEDIA', postId: message.postId }, { frameId: 0 });
                return { ok: result?.ok === true, media: Array.isArray(result?.media) ? result.media.slice(0, 16).map(XStudioMedia.sanitize).filter(Boolean) : [] };
            }
            const url = XStudioMedia.videoURL(message.url);
            if (!url || !new URL(url).pathname.toLowerCase().endsWith('.m3u8')) throw new Error('Invalid playlist');
            await setupOffscreenDocument('src/offscreen/offscreen.html');
            const result = await chrome.runtime.sendMessage({ type: 'ASSEMBLE_X_HLS', url, studio: true });
            if (!result?.ok || result.extension !== 'mp4' || !result.url?.startsWith(`blob:chrome-extension://${chrome.runtime.id}/`)) {
                if (result?.url?.startsWith(`blob:chrome-extension://${chrome.runtime.id}/`)) {
                    await chrome.runtime.sendMessage({ type: 'REVOKE_X_HLS', url: result.url }).catch(() => {});
                }
                throw new Error('Video assembly failed');
            }
            return { ok: true, url: result.url };
        })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
        return true;
    }
    if (message.type === 'DOWNLOAD_PHOTO') {
        const url = XPostModel.mediaURL(message.url, true);
        if (!url || new URL(url).hostname !== 'pbs.twimg.com' || !new URL(url).pathname.startsWith('/media/')) { sendResponse({ ok: false, error: 'Invalid photo URL' }); return false; }
        const filename = typeof message.filename === 'string' && /^x_\d+_photo_\d+\.(jpg|jpeg|png|webp)$/.test(message.filename) ? message.filename : 'x_photo.jpg';
        chrome.downloads.download({ url, filename, conflictAction: 'uniquify' })
            .then(waitForDownload)
            .then(async () => {
                const state = await chrome.storage.local.get('downloadCount');
                await chrome.storage.local.set({ downloadCount: (Number(state.downloadCount) || 0) + 1 });
                sendResponse({ ok: true });
            }).catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }
    if (message.type === 'FETCH_TWEET_DATA') {
        const url = XSyndication.syndicationURL(message.statusId);
        if (!url) {
            sendResponse({ ok: false, error: 'Invalid status ID' });
            return false;
        }

        fetch(url, {
            signal: AbortSignal.timeout(message.quick ? 5000 : 20000),
            credentials: 'omit',
            headers: { Accept: 'application/json' }
        })
            .then(res => {
                if (res.status === 404) throw new Error('Post unavailable for embedding');
                if (res.status === 429) throw new Error('Rate limited by X — please wait a moment');
                if (res.status === 403) throw new Error('X denied access to the embed data');
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json();
            })
            .then(data => sendResponse({ ok: true, data }))
            .catch(err => sendResponse({ ok: false, error: err.message }));

        return true; // keep message channel open for async sendResponse
    }

    if (message.type === 'CONVERT_TO_GIF') {
        handleGifConversion(message.url, message.filename, sendResponse);
        return true;
    }
});

function waitForDownload(id) {
    return new Promise((resolve, reject) => {
        let timer;
        function finish(error) { clearTimeout(timer); chrome.downloads.onChanged.removeListener(changed); error ? reject(error) : resolve(); }
        function changed(delta) {
            if (delta.id !== id) return;
            if (delta.state?.current === 'complete') finish();
            else if (delta.state?.current === 'interrupted') finish(new Error(delta.error?.current || 'Download interrupted'));
        }
        chrome.downloads.onChanged.addListener(changed);
        timer = setTimeout(() => finish(new Error('Download is taking longer than expected. Check your browser downloads.')), 90000);
        chrome.downloads.search({ id }).then(items => {
            if (items[0]?.state === 'complete') finish();
            else if (items[0]?.state === 'interrupted') finish(new Error(items[0].error || 'Download interrupted'));
        }).catch(finish);
    });
}

function sanitizePosts(input) {
    if (!Array.isArray(input) || input.length > 100) throw new Error('Invalid post selection');
    const seen = new Set();
    const str = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
    return input.filter(p => p && /^\d{1,30}$/.test(p.id) && !seen.has(p.id) && seen.add(p.id)).map(p => ({
        id: p.id, url: `https://x.com/${str(p.handle, 30).replace(/[^\w]/g, '')}/status/${p.id}`,
        name: str(p.name, 200), handle: str(p.handle, 40), verified: p.verified === true,
        avatar: XPostModel.mediaURL(p.avatar), text: str(p.text, 30000), quote: str(p.quote, 10000),
        date: str(p.date, 60), dateLabel: str(p.dateLabel, 80), truncated: p.truncated === true,
        stats: Array.isArray(p.stats) ? p.stats.slice(0, 4).map(s => str(s, 30)) : ['0', '0', '0', '0'],
        media: Array.isArray(p.media) ? p.media.slice(0, 16).map(XStudioMedia.sanitize).filter(Boolean) : []
    }));
}

async function handleGifConversion(url, filename, sendResponse) {
    try {
        await setupOffscreenDocument('src/offscreen/offscreen.html');
        const response = await chrome.runtime.sendMessage({
            type: 'CONVERT_MP4_TO_GIF',
            url,
            filename
        });
        sendResponse(response);
    } catch (err) {
        sendResponse({ ok: false, error: err.message });
    }
}

let offscreenCreation;
async function setupOffscreenDocument(path) {
    if (offscreenCreation) return offscreenCreation;
    offscreenCreation = (async () => {
        const existingContexts = await chrome.runtime.getContexts({
            contextTypes: ['OFFSCREEN_DOCUMENT'],
            documentUrls: [chrome.runtime.getURL(path)]
        });
        if (existingContexts.length > 0) return;
        await chrome.offscreen.createDocument({
            url: path,
            reasons: ['BLOBS'],
            justification: 'Assemble video downloads and convert animated media to GIF.'
        });
    })();
    try { await offscreenCreation; } finally { offscreenCreation = null; }
}
