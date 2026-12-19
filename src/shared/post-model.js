/* Shared, dependency-free post/media contracts. Also used by the release tests. */
(function (root) {
    'use strict';
    const STATUS = /^\/(?:[A-Za-z0-9_]+|i\/web)\/status\/(\d+)(?:\/(?:photo|video)\/\d+)?\/?$/;
    function cleanURL(value) {
        try {
            const url = new URL(value);
            if (!['https:', 'http:'].includes(url.protocol) || !['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(url.hostname) || !STATUS.test(url.pathname)) return value;
            url.search = ''; url.hash = '';
            return url.href;
        } catch (_) { return value; }
    }
    function cleanText(value) {
        return String(value).replace(/https?:\/\/(?:www\.)?(?:x|twitter)\.com\/[^\s<>"']+/gi, match => {
            const parts = match.match(/^(.*?)([).,;!\]}]*)$/);
            return cleanURL(parts[1]) + parts[2];
        });
    }
    function mediaURL(value, original = false) {
        try {
            const u = new URL(value);
            if (u.protocol !== 'https:' || u.port || u.username || u.password || !['pbs.twimg.com', 'video.twimg.com'].includes(u.hostname)) return null;
            if (original && u.hostname === 'pbs.twimg.com' && u.pathname.startsWith('/media/')) {
                if (!u.searchParams.has('format')) {
                    const ext = u.pathname.split('.').pop();
                    u.searchParams.set('format', ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg');
                }
                u.searchParams.set('name', 'orig');
            }
            return u.href;
        } catch (_) { return null; }
    }
    function apiMedia(data) {
        if (!data || typeof data !== 'object') return [];
        const details = Array.isArray(data.mediaDetails) && data.mediaDetails.length ? data.mediaDetails : [
            ...(Array.isArray(data.photos) ? data.photos : []).filter(Boolean).map(p => ({ ...p, type: 'photo', media_url_https: p.url })),
            ...(data.video ? [{ type: data.video.isGif ? 'animated_gif' : 'video', video_info: { variants: data.video.variants }, media_url_https: data.video.poster }] : [])
        ];
        return details.filter(Boolean).map(m => {
            if (m.type === 'photo') {
                const url = mediaURL(m.media_url_https || m.media_url || m.url, true);
                return url && { type: 'image', url, width: m.original_info?.width || m.width, height: m.original_info?.height || m.height };
            }
            const variants = (Array.isArray(m.video_info?.variants) ? m.video_info.variants : []).filter(v => {
                if (!v || (v.content_type || v.type) !== 'video/mp4') return false;
                const url = mediaURL(v.url || v.src);
                return url && new URL(url).hostname === 'video.twimg.com';
            });
            variants.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
            const url = variants[0] && mediaURL(variants[0].url || variants[0].src);
            return url && { type: m.type === 'animated_gif' || url.includes('/tweet_video/') ? 'gif' : 'video', url, poster: mediaURL(m.media_url_https || m.media_url), width: m.original_info?.width, height: m.original_info?.height };
        }).filter(Boolean);
    }
    // Contain every original in an ordered grid. No crop, distortion, or giant portrait.
    function mediaGrid(items, width) {
        if (!items.length) return { height: 0, cells: [] };
        const gap = 8, columns = items.length === 1 ? 1 : 2;
        const cellWidth = (width - (columns - 1) * gap) / columns;
        const cells = [];
        let y = 0;
        for (let start = 0; start < items.length; start += columns) {
            const row = items.slice(start, start + columns);
            const maxHeight = items.length > 2 ? 420 : 560;
            const heights = row.map(m => Math.max(130, Math.min(maxHeight, cellWidth * ((m.height || 9) / (m.width || 16)))));
            const h = Math.max(...heights);
            row.forEach((m, col) => cells.push({ index: start + col, x: col * (cellWidth + gap), y, width: cellWidth, height: h }));
            y += h + gap;
        }
        return { height: y - gap, cells };
    }
    const api = { cleanURL, cleanText, mediaURL, apiMedia, mediaGrid };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XPostModel = api;
})(globalThis);
