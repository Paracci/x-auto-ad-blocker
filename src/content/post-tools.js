/* global XPostModel, XPostExpansion, i18n */
(() => {
    'use strict';
    const cache = new Map();
    let enabled = true, downloader = true, cleanLinks = true, timer, route = '';
    const message = data => chrome.runtime.sendMessage(data);
    const TWEET_SELECTOR = 'article';

    function owningTweet(element) { return element?.closest?.(TWEET_SELECTOR) || null; }
    function cards() {
        return [...document.querySelectorAll(TWEET_SELECTOR)].filter(tweet =>
            !tweet.parentElement?.closest(TWEET_SELECTOR)
            && [...tweet.querySelectorAll('a[href*="/status/"]')].some(link =>
                owningTweet(link) === tweet && !/\/analytics(?:[?#]|$)/.test(link.getAttribute('href') || ''))
        );
    }
    function sync() {
        document.dispatchEvent(new CustomEvent('paracci:clean-links', { detail: enabled && cleanLinks ? 'enabled' : 'disabled' }));
        document.querySelectorAll('[data-x-export]').forEach(b => { b.hidden = !enabled; b.style.display = enabled ? 'inline-flex' : 'none'; });
        document.querySelectorAll('[data-x-photo-download]').forEach(b => { b.hidden = !enabled || !downloader; b.style.display = enabled && downloader ? 'inline-flex' : 'none'; });
        schedule();
    }
    chrome.storage.local.get(['extensionEnabled', 'downloaderEnabled', 'cleanLinksEnabled'], r => {
        enabled = r.extensionEnabled !== false; downloader = r.downloaderEnabled !== false; cleanLinks = r.cleanLinksEnabled !== false; sync();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes.extensionEnabled) enabled = changes.extensionEnabled.newValue !== false;
        if (changes.downloaderEnabled) downloader = changes.downloaderEnabled.newValue !== false;
        if (changes.cleanLinksEnabled) cleanLinks = changes.cleanLinksEnabled.newValue !== false;
        sync();
    });
    function own(tweet, selector) {
        return [...tweet.querySelectorAll(selector)].filter(n => owningTweet(n) === tweet
            && !n.closest('[data-testid="quoteTweet"]')
            && !n.closest('div[role="link"][tabindex="0"]')?.querySelector('[data-testid="tweetText"], [dir="auto"][lang]'));
    }
    function statusLink(tweet) {
        const links = own(tweet, 'a[href*="/status/"]');
        return links.find(link => /^\/[^/]+\/status\/\d+\/?(?:[?#].*)?$/.test(link.getAttribute('href') || ''))
            || links.find(link => !/\/analytics(?:[?#]|$)/.test(link.getAttribute('href') || ''))
            || null;
    }
    function authorInfo(tweet) {
        const names = own(tweet, '[data-testid="User-Name"]')[0];
        if (names) {
            const values = [...names.querySelectorAll('span')].map(span => span.textContent.trim()).filter(Boolean);
            const handle = values.find(value => value.startsWith('@')) || '';
            const name = values.find(value => !value.startsWith('@')) || handle;
            if (name || handle) return { name, handle };
        }
        const links = own(tweet, 'a[href]').filter(link => /^\/[A-Za-z0-9_]+\/?(?:[?#].*)?$/.test(link.getAttribute('href') || ''));
        const handleLink = links.find(link => /^@[A-Za-z0-9_]+$/.test(link.textContent.trim()));
        const nameLink = links.find(link => link.textContent.trim() && link !== handleLink);
        const username = (links[0]?.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]+)/)?.[1] || '';
        return { name: nameLink?.textContent.trim() || (username ? '@' + username : ''), handle: handleLink?.textContent.trim() || (username ? '@' + username : '') };
    }
    function showMoreButton(tweet) {
        return own(tweet, '[data-testid="tweet-text-show-more-link"], button').find(button => {
            const label = (button.getAttribute('aria-label') || button.textContent || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
            return label === 'show more' || label === 'daha fazla göster';
        }) || null;
    }
    function textWithEmoji(node) {
        if (!node) return '';
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (node.nodeName === 'IMG') return node.alt || '';
        if (node.nodeName === 'BR') return '\n';
        return [...node.childNodes].map(textWithEmoji).join('');
    }
    function videoPlayers(tweet) {
        const players = [];
        for (const node of own(tweet, 'video, [data-slot="xds-context-menu-trigger"], [data-testid="videoPlayer"], [data-testid="videoComponent"]')) {
            if (node.getAttribute('data-slot') === 'xds-context-menu-trigger' && !node.parentElement?.querySelector('video') &&
                ![...node.querySelectorAll('button[aria-label]')].some(XStudioPlayer.isPlayButton)) continue;
            const player = node.tagName === 'VIDEO' || node.getAttribute('data-slot') === 'xds-context-menu-trigger' ? node.parentElement : node;
            if (!player || players.some(p => p === player || p.contains(player) || player.contains(p))) continue;
            players.push(player);
        }
        return players;
    }
    function snapshot(tweet) {
        const time = own(tweet, 'time')[0];
        const link = time?.closest('a[href*="/status/"]') || statusLink(tweet);
        const match = link?.getAttribute('href')?.match(/^\/(\w+)\/status\/(\d+)/);
        if (!match) return null;
        const author = authorInfo(tweet);
        const media = [], seen = new Set();
        own(tweet, '[data-testid="tweetPhoto"] img, a[href*="/photo/"] img, img[src*="pbs.twimg.com/media/"]').forEach(img => {
            const href = img.closest('a')?.getAttribute('href');
            if (href?.includes('/status/') && !href.includes(`/status/${match[2]}/`)) return;
            const url = XPostModel.mediaURL(img.src, true);
            if (!url || seen.has(url)) return;
            // Video thumbnails are not additional still photos.
            if (img.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"], video')) return;
            seen.add(url); media.push({ type: 'image', url, width: img.naturalWidth, height: img.naturalHeight });
        });
        if (!media.length && location.pathname.includes(`/status/${match[2]}/photo/`)) {
            const viewer = document.querySelector('#layers') || document.querySelector('[role="dialog"]');
            viewer?.querySelectorAll('[data-testid="swipe-to-dismiss"] img, img[src*="pbs.twimg.com/media/"]').forEach(img => {
                const url = XPostModel.mediaURL(img.src, true);
                if (url && !seen.has(url)) { seen.add(url); media.push({ type: 'image', url, width: img.naturalWidth, height: img.naturalHeight }); }
            });
        }
        videoPlayers(tweet).forEach(player => media.push(XStudioPlayer.describePlayer(player)));
        const stats = ['reply', 'retweet', 'like', 'bookmark'].map(test => {
            const el = own(tweet, `[data-engagement-action="${test}"] button, [data-testid="${test}"], [data-testid="un${test}"]`)[0];
            return el?.textContent.trim() || '0';
        });
        const textNode = own(tweet, '[data-testid="tweetText"]')[0] || own(tweet, '[dir="auto"][lang]')[0];
        const quoteContainer = tweet.querySelector('[data-testid="quoteTweet"], [role="link"][tabindex="0"]');
        const quote = quoteContainer?.querySelector('[data-testid="tweetText"], [dir="auto"][lang]');
        const more = showMoreButton(tweet);
        const avatar = own(tweet, '[data-testid="Tweet-User-Avatar"] img, img[src*="/profile_images/"]')[0];
        return {
            id: match[2], url: `https://x.com/${match[1]}/status/${match[2]}`,
            name: author.name || match[1], handle: author.handle || '@' + match[1],
            verified: Boolean(own(tweet, '[data-testid="icon-verified"], [aria-label*="Onaylanmış hesap"], [aria-label*="Verified account"]')[0]),
            avatar: XPostModel.mediaURL(avatar?.src),
            date: time?.getAttribute('datetime') || '', dateLabel: time?.textContent || link?.textContent || '',
            text: textWithEmoji(textNode).slice(0, 30000), media: media.slice(0, 16), stats,
            truncated: Boolean(more),
            quote: quote && quote !== textNode ? textWithEmoji(quote).slice(0, 10000) : ''
        };
    }

    async function resolvePostMedia(id) {
        const matches = tweet => {
            const link = own(tweet, 'time')[0]?.closest('a[href*="/status/"]') || statusLink(tweet);
            return link?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1] === id;
        };
        const find = () => cards().find(matches);
        let tweet = find();
        if (!tweet) return [];
        const count = videoPlayers(tweet).length;
        const resolved = [];
        for (let i = 0; i < count; i++) {
            resolved.push(await XStudioPlayer.prepare(() => {
                if (!tweet?.isConnected || !matches(tweet)) tweet = find();
                if (!tweet) return null;
                return videoPlayers(tweet)[i];
            }));
        }
        const live = find() || tweet;
        if (!live?.isConnected) return [];
        const post = snapshot(live);
        if (!post) return [];
        let index = 0;
        return post.media.map(m => m.type === 'image' ? m : resolved[index++]?.url ? resolved[index - 1] : m);
    }

    chrome.runtime.onMessage.addListener((request, sender, respond) => {
        if (sender.id !== chrome.runtime.id || request.type !== 'RESOLVE_STUDIO_POST_MEDIA' || !/^\d{1,30}$/.test(request.postId)) return false;
        resolvePostMedia(request.postId).then(media => respond({ ok: true, media })).catch(() => respond({ ok: false }));
        return true;
    });
    function iconButton(test, label, path, referenceButton = null) {
        const b = referenceButton ? referenceButton.cloneNode(true) : document.createElement('button');
        ['id', 'data-slot', 'data-base-ui-tooltip-trigger', 'data-engagement-action',
            'aria-haspopup', 'aria-expanded', 'aria-pressed'].forEach(attribute => b.removeAttribute(attribute));
        b.type = 'button'; b.setAttribute(test, ''); b.title = label; b.setAttribute('aria-label', label);
        const icon = referenceButton
            ? `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`
            : `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
        const pill = b.querySelector('.x-engagement-pill');
        if (pill) pill.innerHTML = icon;
        else {
            if (!referenceButton) b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;background:transparent;color:inherit;border:0;border-radius:999px;min-width:34px;min-height:34px;padding:7px;cursor:pointer;flex-shrink:0';
            b.innerHTML = referenceButton ? '<span class="x-engagement-pill h-9 w-9 justify-center px-0 before:bg-brand/10">' + icon + '</span>' : icon;
        }
        if (!referenceButton) {
            b.addEventListener('mouseenter', () => { b.style.background = 'rgba(29,155,240,.15)'; });
            b.addEventListener('mouseleave', () => { b.style.background = 'transparent'; });
        }
        return b;
    }
    function scan() {
        timer = null;
        const next = location.pathname.replace(/\/(?:photo|video)\/\d+\/?$/, '');
        if (route !== next) { cache.clear(); route = next; }
        if (!enabled) return;
        for (const tweet of cards()) {
            if (tweet.style.display === 'none') continue;
            const post = snapshot(tweet);
            if (!post) continue;
            const previous = cache.get(post.id);
            if (!post.media.length && previous?.media.length) post.media = previous.media;
            cache.set(post.id, post);
            if (cache.size > 100) cache.delete(cache.keys().next().value);
            if (tweet.querySelector('[data-x-export]')) continue;
            const caret = own(tweet, '[data-testid="caret"], button[aria-label="Daha fazla"], button[aria-label="More"]')[0];
            if (!caret) continue;
            const b = iconButton('data-x-export', i18n.t('exportPost'), 'M5 3h9l5 5v4h-2V9h-5V5H5v14h5v2H3V3h2zm9 2v2h2l-2-2zm3 8 5 5-5 5v-3h-5v-4h5v-3z');
            b.addEventListener('click', async e => {
                e.preventDefault(); e.stopPropagation(); b.disabled = true;
                try {
                    const initial = snapshot(tweet);
                    if (!initial) throw new Error(i18n.t('exportUnavailable'));
                    if (initial.truncated) b.title = i18n.t('studioExpanding');
                    const current = await XPostExpansion.expand(() => {
                        let target = tweet;
                        if (!target.isConnected || snapshot(target)?.id !== initial.id) {
                            target = cards().find(t => snapshot(t)?.id === initial.id);
                        }
                        const post = target && snapshot(target);
                        if (!post) return null;
                        const more = showMoreButton(target);
                        return { post, expand: more ? () => more.click() : null };
                    });
                    if (!current) throw new Error(i18n.t('exportUnavailable'));
                    if (current.truncated) throw new Error(i18n.t('studioTruncated'));
                    if (current.media.some(m => m.type !== 'image' && !m.url)) {
                        const media = await resolvePostMedia(current.id);
                        if (media.length) current.media = media;
                    }
                    // Refresh live cards before opening, retain earlier cards through X virtualisation.
                    cards().forEach(t => {
                        const p = snapshot(t);
                        if (p && t.style.display !== 'none') {
                            if (!p.media.length && cache.get(p.id)?.media.length) p.media = cache.get(p.id).media;
                            cache.set(p.id, p);
                        }
                    });
                    cache.set(current.id, current);
                    const posts = [...cache.values()];
                    const result = await message({ type: 'OPEN_POST_EXPORT', anchor: current.id, posts });
                    if (!result?.ok) throw new Error(result?.error || i18n.t('exportUnavailable'));
                } catch (error) { alert(error.message); }
                finally { b.disabled = false; b.title = i18n.t('exportPost'); }
            });
            caret.parentElement.insertBefore(b, caret);
        }
        addPhotoButtons();
    }
    function addPhotoButtons() {
        if (!downloader || !/\/status\/\d+\/photo\/\d+/.test(location.pathname)) return;
        const dialogs = [...document.querySelectorAll('[role="dialog"]')];
        const viewer = dialogs.find(dialog =>
            dialog.querySelector('img[src*="pbs.twimg.com/media/"]')
            && dialog.querySelector('[role="group"] [data-engagement-action="reply"], [role="group"] [data-testid="reply"]')
        ) || document.querySelector('#layers');
        if (!viewer) return;
        for (const group of viewer.querySelectorAll('[role="group"]')) {
            if (group.closest(TWEET_SELECTOR) || !group.querySelector('[data-engagement-action="reply"], [data-testid="reply"]')) continue;
            // Remove the legacy modal button: it downloaded every photo rather than this slide.
            group.querySelectorAll('[data-x-dl-wrapper]:not([data-x-dl-modern])').forEach(el => el.remove());
            if (group.querySelector('[data-x-photo-download]')) continue;
            const shareButton = group.querySelector('[data-engagement-action="share"]');
            const b = iconButton('data-x-photo-download', i18n.t('downloadThisPhoto'), 'M11 3h2v10l3-3 1.4 1.4L12 17l-5.4-5.6L8 10l3 3V3zM4 18h2v2h12v-2h2v4H4v-4z', shareButton);
            b.addEventListener('click', async e => {
                e.preventDefault(); e.stopPropagation(); b.disabled = true; b.dataset.downloadState = 'loading';
                try {
                    const match = location.pathname.match(/\/status\/(\d+)\/photo\/(\d+)/);
                    if (!match) return;
                    let url;
                    // Visible slide is authoritative, including protected posts unavailable to syndication.
                    const imgs = [...viewer.querySelectorAll('[data-testid="swipe-to-dismiss"] img, img[src*="pbs.twimg.com/media/"]')];
                    const visible = imgs.map(img => ({ img, r: img.getBoundingClientRect() })).filter(({ r }) => r.width > 0 && r.right > 0 && r.left < innerWidth).sort((a, b) => Math.abs(a.r.left) - Math.abs(b.r.left))[0]?.img;
                    const selected = imgs[Number(match[2]) - 1] || visible;
                    url = XPostModel.mediaURL(selected?.src, true);
                    if (!url) {
                        const response = await message({ type: 'FETCH_TWEET_DATA', statusId: match[1] });
                        url = XPostModel.apiMedia(response?.data)[Number(match[2]) - 1]?.url;
                    }
                    if (!url) throw new Error(i18n.t('exportMediaError'));
                    const ext = new URL(url).searchParams.get('format') || 'jpg';
                    const response = await message({ type: 'DOWNLOAD_PHOTO', url, filename: `x_${match[1]}_photo_${match[2]}.${ext}` });
                    if (!response?.ok) throw new Error(response?.error || i18n.t('exportMediaError'));
                    b.dataset.downloadState = 'complete'; b.title = i18n.t('toastMediaDownloaded');
                } catch (error) { b.dataset.downloadState = 'error'; alert(error.message); }
                finally { b.disabled = false; }
            });
            if (shareButton?.parentElement) shareButton.parentElement.insertBefore(b, shareButton);
            else group.append(b);
        }
    }
    function schedule() { if (!timer) timer = setTimeout(scan, 180); }
    new MutationObserver(mutations => {
        if (mutations.some(m => m.type === 'childList' || m.type === 'characterData' || m.attributeName === 'src')) schedule();
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src'] });
    addEventListener('popstate', schedule);
    void i18n.init().then(scan);
})();
