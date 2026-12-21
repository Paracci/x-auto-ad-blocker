/* Match a visible X video to its own already-loaded CDN resource. */
(function (root) {
    'use strict';
    const remembered = new Map();
    let observer;

    function mediaKey(value, thumbnail = false) {
        try {
            const url = new URL(value);
            if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
            if (url.hostname !== (thumbnail ? 'pbs.twimg.com' : 'video.twimg.com')) return null;
            const match = url.pathname.match(/^\/(ext_tw_video|amplify_video|tweet_video)(_thumb)?\/([A-Za-z0-9_-]+)(?:[/.]|$)/);
            if (!match || Boolean(match[2]) !== thumbnail) return null;
            return `${match[1]}/${match[3]}`;
        } catch (_) { return null; }
    }

    function videoURL(value, key) {
        try {
            const url = new URL(value);
            if (!key || mediaKey(url.href) !== key || !/\.(?:mp4|m3u8)$/i.test(url.pathname)) return null;
            // X's fMP4 initialization files also end in .mp4 and contain no playable video.
            if (/\/\d+\/\d+\//.test(url.pathname) || /\/(?:audio|audio_only|aud|au|aac|mp4a(?:\.[^/]*)?)\//i.test(url.pathname)) return null;
            return url.href;
        } catch (_) { return null; }
    }

    function selectSources(key, entries) {
        if (!key) return [];
        const candidates = entries.map((entry, index) => ({ url: videoURL(entry.name, key), index })).filter(item => item.url);
        const score = value => {
            const path = new URL(value).pathname;
            const size = path.match(/\/(\d{2,5})x(\d{2,5})\//);
            const pixels = size ? Number(size[1]) * Number(size[2]) : 0;
            // Prefer a complete MP4, then the master playlist, then a rendition.
            return (/\.mp4$/i.test(path) ? 1e12 : 0) + (!size ? 1e10 : pixels);
        };
        return [...new Set(candidates.sort((a, b) => score(b.url) - score(a.url) || b.index - a.index).map(item => item.url))];
    }

    function selectSource(key, entries) { return selectSources(key, entries)[0] || null; }

    function observe() {
        if (observer || typeof PerformanceObserver === 'undefined') return;
        try {
            observer = new PerformanceObserver(list => {
                for (const entry of list.getEntries()) {
                    const key = mediaKey(entry.name), url = videoURL(entry.name, key);
                    if (!url) continue;
                    if (!remembered.has(key)) remembered.set(key, new Set());
                    const urls = remembered.get(key);
                    urls.add(url);
                    if (urls.size > 24) urls.delete(urls.values().next().value);
                    if (remembered.size > 128) remembered.delete(remembered.keys().next().value);
                }
            });
            observer.observe({ type: 'resource', buffered: true });
        } catch (_) { observer = null; }
    }

    function sourcesForVideo(video, entries) {
        let key = mediaKey(video.poster, true);
        for (let player = video.parentElement, depth = 0; !key && player && depth < 5 && player.tagName !== 'ARTICLE'; player = player.parentElement, depth++) {
            if (player.querySelectorAll('video').length !== 1) break;
            const keys = [...player.querySelectorAll('img')].map(img => mediaKey(img.currentSrc || img.src, true)).filter(Boolean);
            for (const node of player.querySelectorAll('[style*="pbs.twimg.com"]')) {
                const url = node.getAttribute('style')?.match(/url\(["']?(https:\/\/[^"')]+)["']?\)/)?.[1];
                const candidate = mediaKey(url, true);
                if (candidate) keys.push(candidate);
            }
            if (new Set(keys).size === 1) key = keys[0];
            else if (keys.length) break;
        }
        if (!key) return [];
        const resources = entries || [...(remembered.get(key) || [])].map(name => ({ name }))
            .concat(performance.getEntriesByType('resource'));
        return selectSources(key, resources).slice(0, 8);
    }

    function sourceForVideo(video, entries) { return sourcesForVideo(video, entries)[0] || null; }

    const api = { mediaKey, videoURL, selectSource, selectSources, sourceForVideo, sourcesForVideo, observe };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XVideoSources = api;
})(globalThis);
