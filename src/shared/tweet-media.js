/* Resolve media already exposed in a post's DOM when embed data is unavailable. */
(function (root, factory) {
    const common = typeof module !== 'undefined' && module.exports;
    const api = factory(common ? require('./post-model') : root.XPostModel, common ? require('./x-video-sources') : root.XVideoSources);
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XTweetMedia = api;
})(globalThis, function (model, sources) {
    'use strict';

    function directVideoURL(value) {
        const safe = model.mediaURL(value);
        if (!safe) return null;
        const url = new URL(safe);
        return url.hostname === 'video.twimg.com' && /\.mp4$/i.test(url.pathname) ? safe : null;
    }

    function isQuotedNode(node, tweet) {
        for (let parent = node; parent && parent !== tweet; parent = parent.parentElement) {
            if (parent.matches('article, [data-testid="quoteTweet"]')) return true;
            if (parent.matches('[role="link"], a[href*="/status/"]') &&
                parent.querySelector('[data-testid="tweetText"], [dir="auto"][lang], [data-testid="User-Name"], img[src*="/profile_images/"]')) return true;
        }
        return false;
    }

    function forTarget(node) {
        if (node?.tagName === 'VIDEO') {
            const children = [...node.querySelectorAll('source[src]')].map(source => source.src);
            const direct = [node.currentSrc, node.src, ...children].map(directVideoURL).find(Boolean);
            const urls = sources.sourcesForVideo(node);
            const url = direct || urls[0];
            if (url) {
                const path = new URL(url).pathname;
                const gif = path.startsWith('/tweet_video/') && /\.mp4$/i.test(path);
                return { type: gif ? 'gif' : direct ? 'video' : 'stream', url, urls: [url, ...urls], video: node };
            }
            if ([node.currentSrc, node.src].some(src => src?.startsWith('blob:')) && typeof node.captureStream === 'function') {
                return { type: 'recording', video: node };
            }
            return null;
        }
        if (node?.tagName !== 'IMG' || node.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"]')) return null;
        const url = [node.currentSrc, node.src].map(value => model.mediaURL(value, true)).find(value => {
            if (!value) return false;
            const parsed = new URL(value);
            return parsed.hostname === 'pbs.twimg.com' && parsed.pathname.startsWith('/media/');
        });
        return url ? { type: 'image', url } : null;
    }

    function fromDOM(tweet, { quoted = false } = {}) {
        const items = [], seen = new Set();
        let hasVideo = false;
        for (const node of tweet.querySelectorAll('img, video')) {
            if (isQuotedNode(node, tweet) !== quoted) continue;
            if (!quoted && node.closest('article') !== tweet) continue;
            if (node.tagName === 'VIDEO') hasVideo = true;
            const item = forTarget(node);
            if (item && (!item.url || !seen.has(item.url))) {
                if (item.url) seen.add(item.url);
                items.push(item);
            }
        }
        return { items, hasVideo };
    }

    return { directVideoURL, isQuotedNode, forTarget, fromDOM };
});
