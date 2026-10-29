/* global XPostModel, XPostExpansion, i18n */
(() => {
    'use strict';
    const cache = new Map();
    let enabled = true, downloader = true, cleanLinks = true, timer, route = '';
    const message = data => chrome.runtime.sendMessage(data);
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
        return [...tweet.querySelectorAll(selector)].filter(n => n.closest('article[data-testid="tweet"]') === tweet
            && !n.closest('[data-testid="quoteTweet"]')
            && !n.closest('div[role="link"][tabindex="0"]')?.querySelector('[data-testid="tweetText"]'));
    }
    function textWithEmoji(node) {
        if (!node) return '';
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (node.nodeName === 'IMG') return node.alt || '';
        if (node.nodeName === 'BR') return '\n';
        return [...node.childNodes].map(textWithEmoji).join('');
    }
    function snapshot(tweet) {
        const time = own(tweet, 'time')[0];
        const link = time?.closest('a') || own(tweet, 'a[href*="/status/"]')[0];
        const match = link?.getAttribute('href')?.match(/^\/(\w+)\/status\/(\d+)/);
        if (!match) return null;
        const names = own(tweet, '[data-testid="User-Name"]')[0];
        const author = names?.querySelector('a');
        const media = [], seen = new Set();
        own(tweet, '[data-testid="tweetPhoto"] img').forEach(img => {
            const href = img.closest('a')?.getAttribute('href');
            if (href?.includes('/status/') && !href.includes(`/status/${match[2]}/`)) return;
            const url = XPostModel.mediaURL(img.src, true);
            if (!url || seen.has(url)) return;
            // Video thumbnails are not additional still photos.
            if (img.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"]')) return;
            seen.add(url); media.push({ type: 'image', url, width: img.naturalWidth, height: img.naturalHeight });
        });
        if (!media.length && location.pathname.includes(`/status/${match[2]}/photo/`)) {
            document.querySelectorAll('#layers [data-testid="swipe-to-dismiss"] img').forEach(img => {
                const url = XPostModel.mediaURL(img.src, true);
                if (url && !seen.has(url)) { seen.add(url); media.push({ type: 'image', url, width: img.naturalWidth, height: img.naturalHeight }); }
            });
        }
        const videos = own(tweet, 'video');
        videos.forEach(v => {
            const url = XPostModel.mediaURL(v.currentSrc || v.src);
            media.push({ type: url?.includes('/tweet_video/') || v.loop ? 'gif' : 'video', url, poster: XPostModel.mediaURL(v.poster), width: v.videoWidth, height: v.videoHeight });
        });
        if (!videos.length && own(tweet, '[data-testid="videoPlayer"], [data-testid="videoComponent"]').length) media.push({ type: 'video', url: null });
        const stats = ['reply', 'retweet', 'like', 'bookmark'].map(test => {
            const el = own(tweet, `[data-testid="${test}"], [data-testid="un${test}"]`)[0];
            return el?.textContent.trim() || '0';
        });
        const textNode = own(tweet, '[data-testid="tweetText"]')[0];
        const quote = tweet.querySelector('[data-testid="quoteTweet"], [role="link"][tabindex="0"] [data-testid="tweetText"]');
        return {
            id: match[2], url: `https://x.com/${match[1]}/status/${match[2]}`,
            name: textWithEmoji(author).trim() || match[1], handle: '@' + match[1],
            verified: Boolean(names?.querySelector('[data-testid="icon-verified"]')),
            avatar: XPostModel.mediaURL(tweet.querySelector('[data-testid="Tweet-User-Avatar"] img')?.src),
            date: time?.getAttribute('datetime') || '', dateLabel: time?.textContent || '',
            text: textWithEmoji(textNode).slice(0, 30000), media: media.slice(0, 16), stats,
            truncated: Boolean(own(tweet, '[data-testid="tweet-text-show-more-link"]')[0]),
            quote: quote && quote !== textNode ? textWithEmoji(quote).slice(0, 10000) : ''
        };
    }
    function iconButton(test, label, path) {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute(test, ''); b.title = label; b.setAttribute('aria-label', label);
        b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;background:transparent;color:inherit;border:0;border-radius:999px;min-width:34px;min-height:34px;padding:7px;cursor:pointer;flex-shrink:0';
        b.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
        b.addEventListener('mouseenter', () => { b.style.background = 'rgba(29,155,240,.15)'; });
        b.addEventListener('mouseleave', () => { b.style.background = 'transparent'; });
        return b;
    }
    function scan() {
        timer = null;
        const next = location.pathname.replace(/\/(?:photo|video)\/\d+\/?$/, '');
        if (route !== next) { cache.clear(); route = next; }
        if (!enabled) return;
        for (const tweet of document.querySelectorAll('article[data-testid="tweet"]')) {
            if (tweet.style.display === 'none') continue;
            const post = snapshot(tweet);
            if (!post) continue;
            const previous = cache.get(post.id);
            if (!post.media.length && previous?.media.length) post.media = previous.media;
            cache.set(post.id, post);
            if (cache.size > 100) cache.delete(cache.keys().next().value);
            if (tweet.querySelector('[data-x-export]')) continue;
            const caret = own(tweet, '[data-testid="caret"]')[0];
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
                            target = [...document.querySelectorAll('article[data-testid="tweet"]')].find(t => snapshot(t)?.id === initial.id);
                        }
                        const post = target && snapshot(target);
                        if (!post) return null;
                        const more = own(target, '[data-testid="tweet-text-show-more-link"]')[0];
                        return { post, expand: more ? () => more.click() : null };
                    });
                    if (!current) throw new Error(i18n.t('exportUnavailable'));
                    if (current.truncated) throw new Error(i18n.t('studioTruncated'));
                    // Refresh live cards before opening, retain earlier cards through X virtualisation.
                    document.querySelectorAll('article[data-testid="tweet"]').forEach(t => {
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
        for (const group of document.querySelectorAll('#layers [role="group"]')) {
            if (group.closest('article') || ![...group.querySelectorAll('[data-testid="reply"]')].some(el => el.closest('[role="group"]') === group)) continue;
            // Remove the legacy modal button: it downloaded every photo rather than this slide.
            group.querySelectorAll('[data-x-dl-wrapper]').forEach(el => el.remove());
            if (group.querySelector('[data-x-photo-download]')) continue;
            const b = iconButton('data-x-photo-download', i18n.t('downloadThisPhoto'), 'M11 3h2v10l3-3 1.4 1.4L12 17l-5.4-5.6L8 10l3 3V3zM4 18h2v2h12v-2h2v4H4v-4z');
            b.style.color = 'white';
            b.addEventListener('click', async e => {
                e.preventDefault(); e.stopPropagation(); b.disabled = true; b.dataset.downloadState = 'loading';
                try {
                    const match = location.pathname.match(/\/status\/(\d+)\/photo\/(\d+)/);
                    if (!match) return;
                    let url;
                    // Visible slide is authoritative, including protected posts unavailable to syndication.
                    const imgs = [...document.querySelectorAll('#layers [data-testid="swipe-to-dismiss"] img')];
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
            group.append(b);
        }
    }
    function schedule() { if (!timer) timer = setTimeout(scan, 180); }
    new MutationObserver(mutations => {
        if (mutations.some(m => m.type === 'childList' || m.type === 'characterData' || m.attributeName === 'src')) schedule();
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src'] });
    addEventListener('popstate', schedule);
    void i18n.init().then(scan);
})();
