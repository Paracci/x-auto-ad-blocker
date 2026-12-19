/* Resolve media already exposed in a post's DOM when embed data is unavailable. */
(function (root, factory) {
    const api = factory(typeof module !== 'undefined' && module.exports ? require('./post-model') : root.XPostModel);
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XTweetMedia = api;
})(globalThis, function (model) {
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

    function fromDOM(tweet, { quoted = false } = {}) {
        const items = [], seen = new Set();
        let hasVideo = false;
        for (const node of tweet.querySelectorAll('img, video')) {
            if (isQuotedNode(node, tweet) !== quoted) continue;
            if (!quoted && node.closest('article') !== tweet) continue;
            let url, type;
            if (node.tagName === 'VIDEO') {
                hasVideo = true;
                const sources = [...node.querySelectorAll('source[src]')].map(source => source.src);
                url = [node.currentSrc, node.src, ...sources].map(directVideoURL).find(Boolean);
                type = url && new URL(url).pathname.startsWith('/tweet_video/') ? 'gif' : 'video';
                if (!url && [node.currentSrc, node.src].some(src => src?.startsWith('blob:')) && typeof node.captureStream === 'function') {
                    items.push({ type: 'recording', video: node });
                    continue;
                }
            } else {
                if (node.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"]')) continue;
                url = [node.currentSrc, node.src].map(value => model.mediaURL(value, true)).find(value => {
                    if (!value) return false;
                    const parsed = new URL(value);
                    return parsed.hostname === 'pbs.twimg.com' && parsed.pathname.startsWith('/media/');
                });
                type = 'image';
            }
            if (url && !seen.has(url)) {
                seen.add(url);
                items.push({ type, url });
            }
        }
        return { items, hasVideo };
    }

    return { directVideoURL, isQuotedNode, fromDOM };
});
