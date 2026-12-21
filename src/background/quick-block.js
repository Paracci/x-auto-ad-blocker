/* Coordinate a same-tab profile visit and X's native confirmation. */
(function (root) {
    'use strict';
    const PREFIX = 'quick-block:', TTL = 5 * 60 * 1000;
    function xURL(value) {
        try {
            const url = new URL(value);
            return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.port &&
                ['x.com', 'twitter.com'].includes(url.hostname) ? url : null;
        } catch (_) { return null; }
    }
    function install(chrome, model) {
        chrome.runtime.onMessage.addListener((message, sender, respond) => {
            if (!['QUICK_BLOCK_OPEN', 'QUICK_BLOCK_READY'].includes(message.type)) return false;
            (async () => {
                const tabId = sender.tab?.id, page = xURL(sender.url);
                if (!Number.isInteger(tabId) || !page || (sender.frameId ?? 0) !== 0) throw new Error('Invalid X tab');
                if (message.type === 'QUICK_BLOCK_READY') {
                    const key = PREFIX + tabId, stored = (await chrome.storage.session.get(key))[key];
                    if (!stored) return {};
                    const current = model.profileHandle(page.pathname);
                    if (Date.now() - stored.createdAt >= TTL) { await chrome.storage.session.remove(key); return {}; }
                    if (!current || current.toLowerCase() !== stored.handle.toLowerCase()) return {};
                    await chrome.storage.session.remove(key);
                    const returnUrl = xURL(stored.returnUrl);
                    return { handle: stored.handle, returnUrl: returnUrl?.href || null };
                }
                const account = model.handle(message.handle);
                if (!account) throw new Error('Invalid account');
                await chrome.storage.session.set({ [PREFIX + tabId]: { handle: account, returnUrl: page.href, createdAt: Date.now() } });
                return { ok: true, url: `https://x.com/${account}` };
            })().then(respond).catch(error => respond({ ok: false, error: error.message }));
            return true;
        });
        chrome.tabs.onRemoved.addListener(tabId => { void chrome.storage.session.remove(PREFIX + tabId).catch(() => {}); });
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = { install, xURL, PREFIX, TTL };
    else install(root.chrome, root.XQuickBlock);
})(globalThis);
