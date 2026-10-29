// background.js — Service Worker
// Content scripts can't fetch cross-origin URLs even with host_permissions
// due to CORS. Background service workers are exempt from CORS restrictions.
importScripts('../shared/post-model.js', 'updates.js');

// The token value X's embed widget uses. If X starts validating tokens more
// strictly this will be the first thing to change — update it here.
const SYNDICATION_TOKEN = 'x';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return false;
    if (message.type === 'OPEN_POST_EXPORT') {
        (async () => {
            const posts = sanitizePosts(message.posts);
            if (!posts.some(p => p.id === message.anchor)) throw new Error('Post unavailable. Refresh X and try again.');
            const id = crypto.randomUUID();
            // Session storage is extension-only and survives service-worker suspension.
            const stored = await chrome.storage.session.get(null);
            const stale = Object.keys(stored).filter(k => k.startsWith('post-export:') && Date.now() - stored[k].createdAt > 24 * 3600000);
            if (stale.length) await chrome.storage.session.remove(stale);
            await chrome.storage.session.set({ ['post-export:' + id]: { posts, anchor: message.anchor, createdAt: Date.now() } });
            await chrome.tabs.create({ url: chrome.runtime.getURL('src/export/export.html?id=' + id) });
            return { ok: true };
        })().then(sendResponse).catch(err => sendResponse({ ok: false, error: err.message }));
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
        const { statusId } = message;

        if (!statusId || !/^\d+$/.test(statusId)) {
            sendResponse({ ok: false, error: 'Invalid status ID' });
            return false;
        }

        const url = `https://cdn.syndication.twimg.com/tweet-result?id=${statusId}&lang=en&token=${SYNDICATION_TOKEN}`;

        fetch(url, {
            signal: AbortSignal.timeout(20000),
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; TwitterEmbedWidget/1.0)'
            }
        })
            .then(res => {
                if (res.status === 404) throw new Error('Tweet not found (deleted or private)');
                if (res.status === 429) throw new Error('Rate limited by X — please wait a moment');
                if (res.status === 403) throw new Error('Access denied — the syndication token may have changed');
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
        media: Array.isArray(p.media) ? p.media.slice(0, 16).filter(m => m && ['image', 'video', 'gif'].includes(m.type)).map(m => ({ type: m.type, url: XPostModel.mediaURL(m.url, m.type === 'image'), poster: XPostModel.mediaURL(m.poster), width: Number(m.width) || 0, height: Number(m.height) || 0 })) : []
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

async function setupOffscreenDocument(path) {
    // Check if offscreen document already exists
    const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [chrome.runtime.getURL(path)]
    });

    if (existingContexts.length > 0) return;

    // create offscreen document
    await chrome.offscreen.createDocument({
        url: path,
        reasons: ['BLOBS'],
        justification: 'Transcoding MP4 transition videos into GIF format for user downloads.'
    });
}
