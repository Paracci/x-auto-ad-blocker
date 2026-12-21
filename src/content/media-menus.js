/* Connect X's media menus and Chrome's context menu to the downloader. */
(function (root) {
    'use strict';
    const DOWNLOAD_LABELS = [
        'download video', 'download', 'videoyu indir', 'video herunterladen', 'telecharger la video',
        'descargar video', 'baixar video', 'scarica video', 'skachat video', 'скачать видео',
        '動画をダウンロード', '동영상 다운로드', '下载视频', '下載影片'
    ];
    const normalize = text => String(text || '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').trim().replace(/\s+/g, ' ').toLowerCase();
    const isDownloadLabel = text => DOWNLOAD_LABELS.some(label => normalize(label) === normalize(text));
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const DOWNLOAD_PATH = 'M12 16.59l-5.7-5.7 1.41-1.42L11 12.76V3h2v9.76l3.3-3.29 1.41 1.42L12 16.59zM3 21v-3.5h2V19h14v-1.5h2V21H3z';

    function makeMenuItem(sample, label) {
        // X's menu rows include an icon wrapper and a separate text div.
        const item = sample.cloneNode(false);
        for (const attr of [...item.attributes]) {
            if (!['class', 'role', 'data-slot'].includes(attr.name)) item.removeAttribute(attr.name);
        }
        item.tabIndex = -1;
        item.dataset.xAdbMenuDownload = '';
        const nativeSvg = sample.querySelector('svg');
        const icon = nativeSvg?.parentElement?.cloneNode(false) || document.createElement('span');
        if (!nativeSvg) icon.className = 'relative shrink-0 [&_svg]:size-[18px]';
        const svg = nativeSvg?.cloneNode(false) || document.createElementNS(SVG_NS, 'svg');
        for (const [name, value] of Object.entries({ xmlns: SVG_NS, fill: 'currentColor', 'data-icon': 'icon-download',
            viewBox: '0 0 24 24', display: 'flex', role: 'img', 'aria-hidden': 'true', width: '1em', height: '1em' })) svg.setAttribute(name, value);
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', DOWNLOAD_PATH); svg.appendChild(path); icon.appendChild(svg); item.appendChild(icon);
        const nativeText = sample.lastElementChild;
        const text = nativeText && !nativeText.querySelector('svg') ? nativeText.cloneNode(false) : document.createElement('div');
        text.className = 'relative min-w-0 flex-1'; text.textContent = label; item.appendChild(text);
        function highlight(modality) {
            item.setAttribute('data-highlighted', '');
            item.setAttribute('data-input-modality', modality);
            item.tabIndex = 0;
        }
        function clearHighlight() {
            item.removeAttribute('data-highlighted'); item.removeAttribute('data-input-modality'); item.tabIndex = -1;
        }
        item.addEventListener('pointerenter', () => { highlight('pointer'); item.focus({ preventScroll: true }); });
        item.addEventListener('pointermove', () => highlight('pointer'));
        item.addEventListener('pointerleave', clearHighlight);
        item.addEventListener('focus', () => { if (!item.hasAttribute('data-highlighted')) highlight('keyboard'); });
        item.addEventListener('blur', clearHighlight);
        return item;
    }

    function playerVideo(element) {
        if (!element?.closest) return null;
        if (element.matches('video')) return element;
        const trigger = element.closest('[data-slot="xds-context-menu-trigger"]');
        if (trigger) {
            const videos = trigger.parentElement?.querySelectorAll('video');
            if (videos?.length === 1) return videos[0];
        }
        return null;
    }

    function mediaTarget(element) {
        const el = element?.nodeType === 1 ? element : element?.parentElement;
        if (!el?.closest || !el.closest('article, [role="dialog"], #layers')) return null;
        const video = playerVideo(el) || el.closest('video');
        if (video) return video;
        const image = el.closest('img') || el.closest('a[href*="/photo/"], [data-testid="tweetPhoto"]')?.querySelector('img');
        if (!image) return null;
        try {
            const url = new URL(image.currentSrc || image.src);
            return url.protocol === 'https:' && url.hostname === 'pbs.twimg.com' && url.pathname.startsWith('/media/') ? image : null;
        } catch (_) { return null; }
    }

    function settingsVideo(item) {
        const menu = item?.closest?.('[role="menu"][data-slot="xds-menu-content"]');
        const trigger = menu && document.getElementById(menu.getAttribute('aria-labelledby') || '');
        if (!trigger?.matches('[data-slot="xds-menu-trigger"]') || !trigger.querySelector('[data-icon="icon-settings"]')) return null;
        return playerVideo(trigger);
    }

    function install({ enabled, download, label }) {
        let lastTarget = null, pending = null;
        const menuSelector = '[role="menu"][data-slot="xds-menu-content"]';
        function context(event) {
            if (!event.isTrusted) return;
            lastTarget = mediaTarget(event.target);
            pending = lastTarget && enabled() ? { target: lastTarget, time: Date.now(), existing: new Set(document.querySelectorAll(menuSelector)) } : null;
        }
        function closeMenu(menu) {
            menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        }
        function addContextItem() {
            if (!pending || !enabled() || !pending.target.isConnected || Date.now() - pending.time > 2500) return;
            for (const menu of document.querySelectorAll(menuSelector)) {
                if (pending.existing.has(menu) || menu.hasAttribute('aria-labelledby') || !menu.hasAttribute('data-rootownerid') ||
                    !menu.querySelector('[data-icon="icon-link"]') || !menu.querySelector('[role="menuitem"]')) continue;
                const sample = menu.querySelector('[role="menuitem"][data-slot="xds-menu-item"]');
                if (!sample || menu.querySelector('[data-x-adb-menu-download]')) continue;
                const target = pending.target;
                const item = makeMenuItem(sample, label());
                const run = event => {
                    if (!event.isTrusted) return;
                    event.preventDefault(); event.stopImmediatePropagation();
                    closeMenu(menu); download(target);
                };
                item.addEventListener('click', run);
                item.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') run(event); });
                const wrapper = sample.parentElement.cloneNode(false);
                wrapper.removeAttribute('id'); wrapper.appendChild(item);
                sample.parentElement.insertAdjacentElement('afterend', wrapper);
                // X registers its own rows for arrow navigation. Include this row as well.
                menu.addEventListener('keydown', event => {
                    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
                    const rows = [...menu.querySelectorAll('[role="menuitem"]')].filter(row => row.getAttribute('aria-disabled') !== 'true');
                    const current = rows.indexOf(event.target?.closest?.('[role="menuitem"]'));
                    if (current < 0) return;
                    const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 :
                        (current + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
                    if (rows[current] !== item && rows[next] !== item) return;
                    event.preventDefault(); event.stopImmediatePropagation();
                    rows[next].focus({ preventScroll: true });
                }, true);
                pending = null;
                break;
            }
        }
        document.addEventListener('contextmenu', context, true);
        function intercept(event) {
            if (!event.isTrusted || !enabled()) return;
            const item = event.target?.closest?.('[role="menuitem"][data-slot="xds-menu-item"]');
            if (!item || !isDownloadLabel(item.textContent)) return;
            const video = settingsVideo(item);
            if (!video || !video.closest('article')) return;
            if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
            event.preventDefault(); event.stopImmediatePropagation();
            const menu = item.closest(menuSelector);
            if (menu) closeMenu(menu);
            download(video);
        }
        document.addEventListener('click', intercept, true);
        document.addEventListener('keydown', intercept, true);
        new MutationObserver(addContextItem).observe(document.documentElement, { childList: true, subtree: true });
        return {
            nativeTarget(srcUrl) {
                if (!enabled() || !lastTarget?.isConnected) return null;
                if (lastTarget.tagName === 'IMG' && srcUrl && ![lastTarget.src, lastTarget.currentSrc].includes(srcUrl)) return null;
                return lastTarget;
            }
        };
    }
    const api = { install, mediaTarget, playerVideo, isDownloadLabel };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XMediaMenus = api;
})(globalThis);
