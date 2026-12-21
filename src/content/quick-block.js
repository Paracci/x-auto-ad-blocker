/* Add a native-looking block control to X's profile hover cards. */
/* global XQuickBlock, i18n */
(function () {
    'use strict';
    const CARD = '[class*="--avatar-ring"][class*="x-bg-modal"], [data-testid="hoverCard"], [data-slot="xds-hover-card-content"]';
    const BUTTON_CLASS = "group x-button transition-colors h-9 text-body [&_svg:not([class*='size-'])]:size-[18px] border border-solid border-normal text-primary hover:bg-btn-ghost-hover aria-expanded:bg-btn-ghost-hover active:bg-btn-ghost-pressed w-9 min-w-9 px-0 [&_svg]:transition-transform [&_svg]:duration-200 group-hover:[&_svg]:scale-110";
    const BLOCK_PATH = 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20M7.1 18.32A8 8 0 0 0 18.32 7.1zM12 4a8 8 0 0 0-6.32 12.9L16.9 5.68A8 8 0 0 0 12 4';
    const NS = 'http://www.w3.org/2000/svg';
    let enabled = true, scheduled = false, busy = false;

    function cardInfo(card) {
        if (!card.isConnected || card.closest('[data-previous]')) return null;
        const avatar = card.querySelector('a[href^="/"] img[alt^="@"]');
        const link = avatar?.closest('a'), account = XQuickBlock.profileHandle(link?.getAttribute('href'));
        if (!account || XQuickBlock.handle(avatar.alt.slice(1))?.toLowerCase() !== account.toLowerCase()) return null;
        if (document.querySelector(`nav a[href="/${account}"], [data-testid="AppTabBar_Profile_Link"][href="/${account}"]`)) return null;
        const header = link.parentElement?.parentElement;
        const row = [...(header?.children || [])].find(child => child !== link.parentElement && child.querySelector('button[data-slot="xds-button"]'));
        if (!row) return null;
        return { account, row, message: row.querySelector('button[data-slot="xds-button"] svg[data-icon="icon-chat"]')?.closest('button') };
    }

    function makeButton(info, card) {
        const button = document.createElement('button');
        button.type = 'button'; button.setAttribute('data-slot', 'xds-button');
        button.className = info.message?.className || BUTTON_CLASS;
        button.style.borderRadius = '9999px';
        const slot = document.createElement('span'); slot.className = 'x-button-slot'; slot.style.opacity = '1';
        const svg = document.createElementNS(NS, 'svg');
        for (const [key, value] of Object.entries({ fill: 'currentColor', 'data-icon': 'icon-block', viewBox: '0 0 24 24',
            display: 'flex', role: 'img', 'aria-hidden': 'true', width: '1em', height: '1em' })) svg.setAttribute(key, value);
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('fill-rule', 'evenodd'); path.setAttribute('clip-rule', 'evenodd'); path.setAttribute('d', BLOCK_PATH);
        svg.append(path); slot.append(svg); button.append(slot);
        button.setAttribute('data-x-adb-quick-block', '');
        function label() {
            const current = cardInfo(card);
            if (!current) return null;
            setLabel(button, current.account);
            return current;
        }
        label();
        button.addEventListener('click', async event => {
            if (!event.isTrusted || !enabled || busy || button.disabled) return;
            event.preventDefault(); event.stopImmediatePropagation();
            const current = label(); if (!current) return;
            busy = true; button.disabled = true;
            try {
                const opened = await openInPage(current.account);
                if (!opened) {
                    const profileTrigger = findProfileTrigger(current.account);
                    if (profileTrigger && await openNativeMenu(current.account, profileTrigger)) return;
                    const response = await chrome.runtime.sendMessage({ type: 'QUICK_BLOCK_OPEN', handle: current.account });
                    if (!response?.ok || response.url !== `https://x.com/${current.account}`) throw new Error('Unable to open profile');
                    location.assign(response.url);
                }
            } catch (_) { notice(i18n.t('quickBlockFailed')); }
            finally { busy = false; button.disabled = false; }
        });
        return button;
    }

    function setLabel(button, account) {
        const title = i18n.t('quickBlockAccount').replace('{handle}', account);
        if (button.getAttribute('aria-label') !== title) {
            button.setAttribute('aria-label', title); button.title = title;
        }
    }

    function notice(message) {
        const toast = document.createElement('div'); toast.setAttribute('role', 'status'); toast.textContent = message;
        Object.assign(toast.style, { position: 'fixed', bottom: '24px', right: '24px', zIndex: '2147483646',
            padding: '12px 18px', borderRadius: '24px', background: '#536471', color: '#fff', font: '500 14px system-ui' });
        document.body.append(toast); setTimeout(() => toast.remove(), 4500);
    }

    function waitFor(find, timeout = 8000, interval = 100) {
        return new Promise(resolve => {
            const end = Date.now() + timeout;
            function check() {
                const result = find();
                if (result || Date.now() >= end) resolve(result || null);
                else setTimeout(check, interval);
            }
            check();
        });
    }

    function blockItem(account, oldMenus) {
        for (const menu of document.querySelectorAll('[role="menu"]')) {
            if (oldMenus.has(menu) || !menu.getClientRects().length) continue;
            for (const item of menu.querySelectorAll('[role="menuitem"]')) {
                if (item.querySelector('[data-icon="icon-block"]') && XQuickBlock.isBlockAction(item.textContent, account)) return item;
            }
        }
        return null;
    }

    function findProfileHeader(account) {
        if (XQuickBlock.profileHandle(location.pathname)?.toLowerCase() !== account.toLowerCase()) return null;
        const avatar = [...document.querySelectorAll('a[href$="/photo"]')].find(link =>
            link.getAttribute('href')?.toLowerCase() === `/${account.toLowerCase()}/photo`);
        return avatar?.parentElement?.parentElement || null;
    }

    function findProfileTrigger(account) {
        const buttons = findProfileHeader(account)?.querySelectorAll('button[data-slot="xds-menu-trigger"][aria-haspopup="menu"]');
        return buttons?.length === 1 ? buttons[0] : null;
    }

    async function openNativeMenu(account, trigger, attempts = 6) {
        // X can render the button before its click handler is hydrated.
        for (let attempt = 0; attempt < attempts; attempt++) {
            if (!trigger?.isConnected) trigger = findProfileTrigger(account);
            if (!trigger?.isConnected) return false;
            const oldMenus = new Set([...document.querySelectorAll('[role="menu"]')].filter(menu => menu.getClientRects().length));
            trigger.click();
            const menu = await waitFor(() => [...document.querySelectorAll('[role="menu"]')]
                .find(m => !oldMenus.has(m) && m.getClientRects().length), 1300);
            if (menu) {
                const item = await waitFor(() => blockItem(account, oldMenus), 1800);
                if (item) { item.click(); return true; } // Leave X's confirmation to the user.
                if (trigger.isConnected && trigger.getAttribute('aria-expanded') === 'true') trigger.click();
                return false;
            }
            if (trigger.getAttribute('aria-expanded') === 'true') trigger.click();
            await new Promise(resolve => setTimeout(resolve, 250));
        }
        return false;
    }

    function returnToPage(url, account) {
        if (!url || XQuickBlock.profileHandle(location.pathname)?.toLowerCase() !== account.toLowerCase()) return;
        let destination;
        try {
            destination = new URL(url);
            if (!['https:', 'http:'].includes(destination.protocol) || !['x.com', 'twitter.com'].includes(destination.hostname) ||
                destination.username || destination.password || destination.port) return;
        } catch (_) { return; }
        const nav = window.navigation, current = nav?.currentEntry;
        const previous = current && nav.entries().find(entry => entry.index === current.index - 1);
        if (previous?.url === destination.href) history.back();
        else location.assign(destination.href);
    }

    async function watchConfirmation(account, returnUrl) {
        const dialog = await waitFor(() => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [data-testid="confirmationSheetDialog"]')]
            .find(d => d.getClientRects().length && d.textContent.toLowerCase().includes(`@${account.toLowerCase()}`)), 6000);
        if (!dialog) return false;
        let confirmed = false;
        const clicked = event => {
            if (!event.isTrusted) return;
            const button = event.target?.closest?.('button, [role="button"]');
            if (!button || !dialog.contains(button)) return;
            const text = [button.textContent, button.getAttribute('aria-label')].filter(Boolean).map(t => t.trim().toLowerCase());
            confirmed = !text.some(t => /^(?:cancel|iptal|close|kapat|annuler|cancelar|abbrechen|отмена|キャンセル|취소|取消)$/.test(t));
        };
        document.addEventListener('click', clicked, true);
        const closed = await waitFor(() => !dialog.isConnected || !dialog.getClientRects().length, 5 * 60000, 400);
        document.removeEventListener('click', clicked, true);
        if (!closed || !returnUrl) return true;
        if (confirmed) {
            // Wait for X to finish the request before leaving the profile.
            const done = await waitFor(() => [...(findProfileHeader(account)?.querySelectorAll('button') || [])].some(b =>
                [b.textContent, b.getAttribute('aria-label')].some(t =>
                    /^(?:blocked|engellendi|bloqueado|bloqué|geblockt|bloccato|заблокирован|ブロック中|차단됨|已屏蔽)$/i.test((t || '').trim()))), 10000, 250);
            if (!done) return true;
        }
        returnToPage(returnUrl, account);
        return true;
    }

    async function openInPage(account) {
        if (document.body.classList.contains('x-ad-blocking-active')) return false;
        for (const article of document.querySelectorAll('article')) {
            const authorPost = [...article.querySelectorAll('a[href*="/status/"]')].some(link =>
                link.closest('article') === article && !XTweetMedia.isQuotedNode(link, article) &&
                new URL(link.href, location.href).pathname.toLowerCase().startsWith(`/${account.toLowerCase()}/status/`));
            if (!authorPost) continue;
            const more = article.querySelector('button[data-testid="caret"], button[aria-label="Daha fazla"], button[aria-label="More"]');
            if (more && more.closest('article') === article) return openNativeMenu(account, more, 2);
        }
        return false;
    }

    function inject() {
        scheduled = false;
        if (!enabled) { document.querySelectorAll('[data-x-adb-quick-block]').forEach(b => b.parentElement.remove()); return; }
        for (const card of document.querySelectorAll(CARD)) {
            const info = cardInfo(card);
            if (!info) continue;
            const existing = info.row.querySelector('[data-x-adb-quick-block]');
            if (existing) { setLabel(existing, info.account); continue; }
            const wrapper = info.message?.parentElement.cloneNode(false) || document.createElement('div');
            wrapper.removeAttribute('id');
            if (!info.message) wrapper.className = 'flex';
            wrapper.append(makeButton(info, card));
            info.row.insertBefore(wrapper, info.message?.parentElement || info.row.firstElementChild);
        }
    }
    function schedule() { if (!scheduled) { scheduled = true; setTimeout(inject, 60); } }
    chrome.storage.local.get('extensionEnabled', state => { enabled = state.extensionEnabled !== false; schedule(); });
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.extensionEnabled) { enabled = changes.extensionEnabled.newValue !== false; schedule(); }
    });
    new MutationObserver(mutations => {
        if (mutations.some(m => m.type === 'attributes' || [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches(CARD) || n.querySelector(CARD) || n.closest(CARD))))) schedule();
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'alt', 'data-current'] });
    schedule();

    const account = XQuickBlock.profileHandle(location.pathname);
    if (account) void (async () => {
        let request;
        try { request = await chrome.runtime.sendMessage({ type: 'QUICK_BLOCK_READY' }); } catch (_) { return; }
        if (!request?.handle || request.handle.toLowerCase() !== account.toLowerCase() || !enabled) return;
        try {
            const trigger = await waitFor(() => {
                if (XQuickBlock.profileHandle(location.pathname)?.toLowerCase() !== account.toLowerCase()) return null;
                return findProfileTrigger(account);
            }, 12000);
            if (!trigger || !await openNativeMenu(account, trigger) || !await watchConfirmation(account, request.returnUrl)) notice(i18n.t('quickBlockFailed'));
        } catch (_) { notice(i18n.t('quickBlockFailed')); }
    })();
})();
