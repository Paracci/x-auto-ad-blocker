/* Account identifiers and X's native block action. */
(function (root) {
    'use strict';
    const reserved = new Set(['home', 'explore', 'search', 'settings', 'notifications', 'messages', 'compose', 'intent', 'login', 'signup', 'i']);
    function handle(value) {
        return typeof value === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(value) && !reserved.has(value.toLowerCase()) ? value : null;
    }
    function profileHandle(path) {
        const match = typeof path === 'string' && path.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
        return match ? handle(match[1]) : null;
    }
    function isBlockAction(text, account) {
        if (!handle(account) || typeof text !== 'string') return false;
        const label = text.toLowerCase(), mention = label.match(/@([a-z0-9_]+)/)?.[1];
        if (mention !== account.toLowerCase()) return false;
        if (/unblock|engeli(?:ni)?\s+kald[ıi]r|kald[ıi]r|desbloq|entblock|débloqu|разблок|解除|해제|取消|desbloqu|sblocca/.test(label)) return false;
        return /\bblock\b|engelle|blockieren|bloquer|bloquear|blocca|заблокировать|ブロック|차단|屏蔽|封鎖/.test(label);
    }
    const api = { handle, profileHandle, isBlockAction };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XQuickBlock = api;
})(globalThis);
