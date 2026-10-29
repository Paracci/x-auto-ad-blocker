/* Wait for X's own Show more flow to finish before taking an export snapshot. */
(function (root) {
    'use strict';
    async function expand(read, { now = Date.now, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), timeout = 7000 } = {}) {
        const initial = read();
        if (!initial?.post?.truncated) return initial?.post || null;
        const id = initial.post.id, deadline = now() + timeout;
        let attempts = 0, nextClick = 0, latest = initial;
        while (now() < deadline) {
            const current = read();
            if (current?.post?.id === id) {
                latest = current;
                // React can remove Show more before it replaces the abbreviated text.
                if (!current.post.truncated && current.post.text.length > initial.post.text.length) return current.post;
                if (current.expand && attempts < 2 && now() >= nextClick) {
                    current.expand(); attempts++; nextClick = now() + 1200;
                }
            }
            await wait(100);
        }
        // Do not export an incomplete post if hydration/expansion failed.
        return { ...latest.post, truncated: true };
    }
    const api = { expand };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XPostExpansion = api;
})(globalThis);
