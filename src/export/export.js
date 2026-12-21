/* global XPostModel, XPostRenderer, i18n */
'use strict';
(async () => {
    await i18n.init(); i18n.applyToDOM(); document.documentElement.lang = i18n.getLang();
    const $ = id => document.getElementById(id);
    const t = key => i18n.t(key);
    const assets = new Map(), objectURLs = new Set(), videoBlobs = new WeakMap();
    let posts = [], anchor, exportID, studioID, pages = [], pngLinks = [], options, running = false, abort = false, ready = false, audioContext;
    let watermark, hasMotion = false, pngVersion = 0, pngTimer, redrawFrame, dirtyAll = false;
    const dirtyPages = new Set();
    function status(text, error = false) { $('status').textContent = text; $('status').className = error ? 'error' : ''; }
    function settings() { return { theme: $('theme').value, maxHeight: Number($('page-size').value), media: $('media').checked, stats: $('stats').checked, source: $('source').checked, lang: i18n.getLang() }; }
    function selected() { return posts.filter(p => document.querySelector(`input[data-post-id="${p.id}"]`)?.checked); }
    function updateButtons() {
        const unavailable = !ready || running || Boolean(watermark?.busy());
        $('save-png').disabled = unavailable || pngLinks.filter(Boolean).length !== pages.length;
        $('save-video').disabled = unavailable || !hasMotion;
    }
    function clearPngLinks(index = null) {
        function remove(a) { if (a) { URL.revokeObjectURL(a.href); objectURLs.delete(a.href); a.remove(); } }
        if (index === null) { pngLinks.forEach(remove); pngLinks = []; }
        else { remove(pngLinks[index]); delete pngLinks[index]; }
    }
    function invalidate() {
        ready = false; ++pngVersion; clearTimeout(pngTimer); cancelAnimationFrame(redrawFrame); redrawFrame = null;
        dirtyAll = false; dirtyPages.clear();
        clearPngLinks(); updateButtons(); watermark?.refresh();
        status(t('studioRefresh'));
    }
    const pageOptions = index => ({ ...options, watermark: watermark?.forPage(index) });
    async function addPngLinks(version) {
        const blobs = [];
        for (const [i, page] of pages.entries()) {
            if (pngLinks[i]) continue;
            const blob = await new Promise(resolve => page.canvas.toBlob(resolve, 'image/png'));
            if (version !== pngVersion) return;
            if (!blob) throw new Error(t('exportMediaError'));
            blobs.push([i, blob]);
        }
        if (version !== pngVersion) return;
        for (const [i, blob] of blobs) {
            const link = downloadLink(blob, `x_${exportID}_${i + 1}.png`, `${t('studioPNGPage')} ${i + 1}`);
            link.dataset.pagePng = ''; link.className = 'page-download'; link.title = link.download;
            pages[i].caption.append(link); pngLinks[i] = link;
        }
        updateButtons();
    }
    function watermarkChanged(index = null) {
        if (!ready || running) return;
        ++pngVersion;
        if (index === null) { dirtyAll = true; dirtyPages.clear(); } else if (!dirtyAll) dirtyPages.add(index);
        clearTimeout(pngTimer); clearPngLinks(index); updateButtons();
        if (redrawFrame) return;
        redrawFrame = requestAnimationFrame(() => {
            redrawFrame = null;
            if (!ready) return;
            for (const [i, page] of pages.entries()) {
                if (dirtyAll || dirtyPages.has(i)) XPostRenderer.render(page.canvas, page, assets, pageOptions(i));
            }
            dirtyAll = false; dirtyPages.clear();
            const current = pngVersion;
            pngTimer = setTimeout(() => { void addPngLinks(current).catch(error => { if (current === pngVersion) status(error.message, true); }); }, 200);
        });
    }
    function choices() {
        const selectedIDs = new Set(selected().map(p => p.id));
        $('posts').replaceChildren();
        for (const [index, post] of posts.entries()) {
            const row = document.createElement('div'); row.className = 'post-choice';
            const label = document.createElement('label');
            const check = document.createElement('input'); check.type = 'checkbox'; check.dataset.postId = post.id; check.checked = selectedIDs.size ? selectedIDs.has(post.id) : post.id === anchor;
            check.addEventListener('change', invalidate);
            const text = document.createElement('span'); const name = document.createElement('strong'); name.textContent = `${post.name} ${post.handle}`;
            const excerpt = document.createElement('span'); excerpt.className = 'excerpt'; excerpt.textContent = post.text.slice(0, 160) || (post.media.length ? t('studioMediaPost') : '…');
            text.append(name, excerpt); label.append(check, text); row.append(label);
            const order = document.createElement('div'); order.className = 'order';
            for (const [delta, symbol, key] of [[-1, '↑', 'studioUp'], [1, '↓', 'studioDown']]) {
                const button = document.createElement('button'); button.textContent = symbol; button.setAttribute('aria-label', t(key)); button.disabled = index + delta < 0 || index + delta >= posts.length;
                button.onclick = () => { [posts[index], posts[index + delta]] = [posts[index + delta], posts[index]]; choices(); invalidate(); }; order.append(button);
            }
            row.append(order); $('posts').append(row);
        }
    }
    function cleanup() {
        for (const asset of assets.values()) {
            if (asset?.video) { asset.video.pause(); asset.video.removeAttribute('src'); asset.video.load(); }
            asset?.image?.close?.();
        }
        assets.clear();
        for (const url of objectURLs) URL.revokeObjectURL(url);
        objectURLs.clear();
        $('files').replaceChildren();
    }
    const ownBlob = url => typeof url === 'string' && url.startsWith(`blob:chrome-extension://${chrome.runtime.id}/`);
    async function fetchBlob(url, max = 160 * 1024 * 1024, temporary = false) {
        if (!XPostModel.mediaURL(url) && !(temporary && ownBlob(url))) throw new Error(t('exportMediaError'));
        const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(90000) });
        if (!response.ok || !response.body) throw new Error(t('exportMediaError'));
        if (Number(response.headers.get('content-length')) > max) throw new Error(t('studioMediaLarge'));
        const reader = response.body.getReader(), chunks = []; let size = 0;
        try {
            for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > max) throw new Error(t('studioMediaLarge')); chunks.push(value); }
        } finally { await reader.cancel(); }
        return new Blob(chunks, { type: response.headers.get('content-type') || 'application/octet-stream' });
    }
    async function image(url) {
        let blob;
        try { blob = await fetchBlob(url, 40 * 1024 * 1024); }
        catch (error) {
            const fallback = new URL(url);
            if (fallback.hostname !== 'pbs.twimg.com' || !fallback.pathname.startsWith('/media/')) throw error;
            fallback.searchParams.set('name', 'large');
            blob = await fetchBlob(fallback.href, 40 * 1024 * 1024);
        }
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
        if (scale === 1) return bitmap;
        try { return await createImageBitmap(bitmap, { resizeWidth: Math.round(bitmap.width * scale), resizeHeight: Math.round(bitmap.height * scale), resizeQuality: 'high' }); }
        finally { bitmap.close(); }
    }
    async function videoFromBlob(blob) {
        const objectURL = URL.createObjectURL(blob); objectURLs.add(objectURL);
        const v = document.createElement('video'); v.preload = 'auto'; v.muted = true; v.loop = true; v.playsInline = true;
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(t('exportMediaError'))), 30000);
            v.onloadeddata = () => { clearTimeout(timer); resolve(); };
            v.onerror = () => { clearTimeout(timer); reject(new Error(t('exportMediaError'))); };
            v.src = objectURL;
        });
        if (!Number.isFinite(v.duration) || !v.videoWidth) throw new Error(t('exportMediaError'));
        videoBlobs.set(v, blob);
        return v;
    }
    async function video(media) {
        for (const url of XStudioMedia.candidates(media)) {
            let temporary;
            try {
                if (new URL(url).pathname.toLowerCase().endsWith('.m3u8')) {
                    const result = await chrome.runtime.sendMessage({ type: 'STUDIO_ASSEMBLE_VIDEO', url });
                    if (!result?.ok || !ownBlob(result.url)) continue;
                    temporary = result.url;
                }
                return await videoFromBlob(await fetchBlob(temporary || url, 160 * 1024 * 1024, Boolean(temporary)));
            } catch (_) { /* Try the next source for this video. */ }
            finally {
                if (temporary) await chrome.runtime.sendMessage({ type: 'REVOKE_X_HLS', url: temporary }).catch(() => {});
            }
        }
        throw new Error(t('exportMediaError'));
    }
    async function resolveMedia(post) {
        try {
            const result = await chrome.runtime.sendMessage({ type: 'STUDIO_RESOLVE_POST_MEDIA', exportId: studioID, postId: post.id });
            if (!result?.ok || !Array.isArray(result.media) || !result.media.length) return false;
            post.media = result.media.map(XStudioMedia.sanitize).filter(Boolean);
            return post.media.length > 0;
        } catch (_) { return false; }
    }
    async function enrich(post) {
        try {
            const response = await chrome.runtime.sendMessage({ type: 'FETCH_TWEET_DATA', statusId: post.id, quick: true });
            if (!response?.ok || !response.data) return;
            const data = response.data;
            // Never merge an embed response for a different post.
            if (String(data.id_str || (typeof data.id === 'string' ? data.id : post.id)) !== post.id) return;
            const media = XPostModel.apiMedia(data);
            if (media.length) post.media = media;
            if (post.truncated && typeof data.text === 'string' && data.text.length > post.text.length) {
                const div = document.createElement('textarea'); div.innerHTML = data.text; post.text = div.value; post.truncated = false;
            }
        } catch (_) { /* Protected posts retain their visible DOM snapshot. */ }
    }
    async function preview() {
        if (running || watermark?.busy()) return;
        invalidate(); const chosen = selected();
        if (!chosen.length) { status(t('studioEmpty'), true); return; }
        running = true; $('preview').disabled = true; $('warnings').textContent = ''; watermark.clearPages(); $('pages').replaceChildren(); cleanup();
        const controls = [...document.querySelectorAll('aside input,aside select,aside button')].filter(e => e !== $('preview')).map(e => [e, e.disabled]);
        controls.forEach(([e]) => { e.disabled = true; });
        options = settings();
        exportID = chosen[0].id;
        try {
            for (const [index, post] of chosen.entries()) {
                status(`${t('studioLoading')} ${index + 1}/${chosen.length}`);
                await enrich(post);
                if (post.truncated) throw new Error(t('studioTruncated'));
                if (post.avatar) { try { assets.set(`${post.id}:avatar`, await image(post.avatar)); } catch (_) {} }
                if (!options.media) continue;
                let resolved = false;
                if (post.media.some(m => m.type !== 'image' && !XStudioMedia.candidates(m).length)) resolved = await resolveMedia(post);
                for (let i = 0; i < post.media.length; i++) {
                    const media = post.media[i];
                    if (!media.url) throw new Error(`${post.handle}: ${t('exportMediaError')}`);
                    if (media.type === 'image') {
                        const bitmap = await image(media.url); assets.set(`${post.id}:${i}`, { image: bitmap, width: bitmap.width, height: bitmap.height });
                    } else {
                        let v;
                        try { v = await video(media); }
                        catch (error) {
                            if (resolved || !await resolveMedia(post) || !post.media[i]) throw new Error(`${post.handle}: ${t('exportMediaError')}`);
                            resolved = true; v = await video(post.media[i]);
                        }
                        assets.set(`${post.id}:${i}`, { video: v, width: v.videoWidth, height: v.videoHeight });
                    }
                }
            }
            pages = XPostRenderer.layout(chosen, assets, options);
            for (const [i, page] of pages.entries()) {
                const figure = document.createElement('figure'), canvas = document.createElement('canvas'), caption = document.createElement('figcaption');
                const stage = document.createElement('div'); stage.className = 'page-stage'; stage.append(canvas);
                page.canvas = canvas; page.caption = caption; XPostRenderer.render(canvas, page, assets, pageOptions(i));
                caption.textContent = `${i + 1}/${pages.length} · 1080 × ${page.height}`; figure.append(stage, caption); $('pages').append(figure);
                watermark.attach(stage, i);
            }
            await addPngLinks(pngVersion);
            const videos = [...assets.values()].filter(a => a?.video).map(a => a.video);
            hasMotion = Boolean(videos.length);
            $('motion').hidden = !videos.length;
            if (videos.length) $('duration').value = String(Math.min(140, Math.ceil(Math.max(...videos.map(v => v.duration)))));
            $('dimensions').textContent = `${pages.length} ${t('studioPages')} · 1080 px`;
            if (videos.length) $('warnings').textContent = t('studioStillWarning') + (videos.some(v => v.duration > 140) ? ' ' + t('studioClipWarning') : '');
            ready = true; status(t('studioReady'));
        } catch (error) { invalidate(); status(error.message, true); }
        finally { running = false; $('preview').disabled = false; controls.forEach(([e, disabled]) => { e.disabled = disabled; }); watermark.refresh(); updateButtons(); }
    }
    function downloadLink(blob, filename, label = filename) {
        const url = URL.createObjectURL(blob); objectURLs.add(url);
        const a = document.createElement('a'); a.href = url; a.download = filename; a.textContent = label; return a;
    }
    function download(blob, filename) {
        const a = downloadLink(blob, filename); $('files').append(a); a.click();
    }
    $('save-png').onclick = async () => {
        if (!ready || running) return;
        pngLinks.forEach(a => a.click());
        status(t('studioSaved'));
    };
    async function recordPage(page, duration, signal, index) {
        const videos = XOfflineExport.pageVideos(page);
        const renderOptions = pageOptions(index);
        const canvas = document.createElement('canvas'); XPostRenderer.render(canvas, page, assets, renderOptions, true);
        const stream = canvas.captureStream(0); const videoTrack = stream.getVideoTracks()[0];
        let recorder, audioDestination, frame;
        const nodes = [];
        try {
            if ($('audio').checked && videos.length) {
                audioContext ||= new AudioContext(); await audioContext.resume();
                audioDestination = audioContext.createMediaStreamDestination();
                for (const v of videos) {
                    const asset = [...assets.values()].find(a => a?.video === v);
                    asset.audioSource ||= audioContext.createMediaElementSource(v);
                    const gain = audioContext.createGain(); gain.gain.value = 1 / Math.max(1, videos.length);
                    asset.audioSource.connect(gain); gain.connect(audioDestination); nodes.push({ source: asset.audioSource, gain }); v.muted = false;
                }
                stream.addTrack(audioDestination.stream.getAudioTracks()[0]);
            }
            const type = ['video/mp4;codecs=avc1.42001E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
            if (!type) throw new Error(t('studioRecorderError'));
            for (const v of videos) { v.currentTime = 0; await v.play(); }
            const chunks = [];
            recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6000000 });
            const completed = new Promise((resolve, reject) => {
                recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
                recorder.onerror = () => reject(new Error(t('studioRecorderError')));
                recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
            });
            recorder.start(1000);
            const start = performance.now();
            await new Promise((resolve, reject) => {
                function draw() {
                    if (signal()) { reject(new Error(t('studioCancelled'))); return; }
                    if (document.hidden) { reject(new Error(t('studioKeepVisible'))); return; }
                    XPostRenderer.render(canvas, page, assets, renderOptions, true);
                    const seconds = (performance.now() - start) / 1000;
                    status(`${t('studioRecording')} ${Math.min(duration, Math.floor(seconds))}/${duration}s`);
                    if (seconds >= duration) { resolve(); return; }
                    videoTrack.requestFrame();
                    frame = setTimeout(draw, 1000 / 30);
                }
                draw();
            });
            recorder.stop(); const blob = await completed;
            return { blob, extension: blob.type.startsWith('video/mp4') ? 'mp4' : 'webm' };
        } finally {
            clearTimeout(frame);
            if (recorder && recorder.state !== 'inactive') recorder.stop();
            videos.forEach(v => { v.pause(); v.muted = true; });
            nodes.forEach(({ source, gain }) => { source.disconnect(gain); gain.disconnect(); });
            stream.getTracks().forEach(track => track.stop());
        }
    }
    $('save-video').onclick = async () => {
        if (!ready || running || watermark.busy()) return;
        const duration = Number($('duration').value);
        if (!Number.isFinite(duration) || duration < 1 || duration > 140) { status(t('studioBadDuration'), true); return; }
        running = true; abort = false;
        let realtimeApproved = false;
        const controls = [...document.querySelectorAll('aside input,aside select,aside button,#save-png,#save-video')].map(e => [e, e.disabled]);
        controls.forEach(([e]) => { e.disabled = true; }); $('cancel').hidden = false;
        try {
            for (const [i, page] of pages.entries()) {
                let result;
                if (!realtimeApproved) {
                    try {
                        result = await XOfflineExport.render({ page, assets, options: { ...pageOptions(i), audio: $('audio').checked },
                            blobs: videoBlobs, duration, cancelled: () => abort,
                            progress: (frame, total) => status(`${t('studioEncoding')} ${frame}/${total}`) });
                    } catch (error) {
                        if (abort) throw new Error(t('studioCancelled'));
                        if (!window.confirm(t('studioOfflineFallback'))) throw new Error(t('studioCancelled'));
                        realtimeApproved = true;
                    }
                }
                if (!result) result = await recordPage(page, duration, () => abort, i);
                if (abort) throw new Error(t('studioCancelled'));
                download(result.blob, `x_${exportID}_${i + 1}.${result.extension}`);
            }
            status(t('studioSaved'));
        } catch (error) { status(error.message, true); }
        finally {
            running = false; $('cancel').hidden = true;
            controls.forEach(([e, disabled]) => { e.disabled = disabled; });
            watermark.refresh(); updateButtons();
        }
    };
    $('cancel').onclick = () => { abort = true; };
    $('preview').onclick = preview;
    for (const id of ['theme', 'page-size', 'media', 'stats', 'source']) $(id).onchange = invalidate;
    $('single').onclick = () => { document.querySelectorAll('[data-post-id]').forEach(c => { c.checked = c.dataset.postId === anchor; }); invalidate(); };
    $('all').onclick = () => { document.querySelectorAll('[data-post-id]').forEach(c => { c.checked = true; }); invalidate(); };
    addEventListener('pagehide', () => { abort = true; ++pngVersion; clearTimeout(pngTimer); cancelAnimationFrame(redrawFrame); watermark.dispose(); cleanup(); void audioContext?.close(); });
    watermark = XWatermarkEditor.create({ t, onChange: watermarkChanged, onBusy: busy => {
        $('preview').disabled = busy || running; updateButtons();
    }, isRunning: () => running, isReady: () => ready });
    try {
        await watermark.restore();
        const id = new URLSearchParams(location.search).get('id'); studioID = id;
        if (!/^[a-f0-9-]{36}$/.test(id || '')) throw new Error(t('exportUnavailable'));
        const key = 'post-export:' + id, saved = (await chrome.storage.session.get(key))[key];
        if (!saved || Date.now() - saved.createdAt > 24 * 3600000) throw new Error(t('exportUnavailable'));
        posts = saved.posts; anchor = saved.anchor; choices(); await preview();
    } catch (error) { status(error.message, true); }
})();
