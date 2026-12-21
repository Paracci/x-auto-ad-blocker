/* Serializable media references for Post Studio. */
(function (root) {
    'use strict';
    const common = typeof module !== 'undefined' && module.exports;
    const model = common ? require('./post-model') : root.XPostModel;
    const sources = common ? require('./x-video-sources') : root.XVideoSources;

    function videoURL(value) {
        const safe = model.mediaURL(value);
        if (!safe) return null;
        const url = new URL(safe);
        if (url.hostname !== 'video.twimg.com' || !/\.(?:mp4|m3u8)$/i.test(url.pathname)) return null;
        const key = sources.mediaKey(safe);
        return key ? sources.videoURL(safe, key) : /\.mp4$/i.test(url.pathname) ? safe : null;
    }
    function candidates(media) {
        const first = videoURL(media?.url) || (Array.isArray(media?.urls) ? media.urls.map(videoURL).find(Boolean) : null);
        if (!first) return [];
        const key = sources.mediaKey(first);
        return [...new Set([first, ...(Array.isArray(media.urls) ? media.urls.slice(0, 8) : [])]
            .map(videoURL).filter(url => url && (key ? sources.mediaKey(url) === key : url === first)))];
    }
    function sanitize(media) {
        if (!media || !['image', 'video', 'gif'].includes(media.type)) return null;
        const urls = media.type === 'image' ? [] : candidates(media);
        const url = media.type === 'image' ? model.mediaURL(media.url, true) : urls[0] || null;
        const poster = model.mediaURL(media.poster);
        return { type: media.type, url, ...(urls.length ? { urls } : {}), poster, width: Number(media.width) || 0, height: Number(media.height) || 0 };
    }
    const api = { videoURL, candidates, sanitize };
    if (common) module.exports = api;
    else root.XStudioMedia = api;
})(globalThis);
