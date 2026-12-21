'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const media = require('../src/shared/studio-media');
const model = require('../src/shared/post-model'), sources = require('../src/shared/x-video-sources');
const base = 'https://video.twimg.com/amplify_video/123/pu/';

test('serialize matching video sources without blob URLs or other videos', () => {
    const result = media.sanitize({ type: 'video', url: base + 'pl/master.m3u8', urls: [
        base + 'vid/640x360/a.mp4', 'blob:https://x.com/example',
        'https://video.twimg.com/amplify_video/999/vid/a.mp4', base + 'vid/0/0/640x360/init.mp4'
    ], poster: 'https://pbs.twimg.com/amplify_video_thumb/123/a.jpg' });
    assert.deepEqual(result.urls, [base + 'pl/master.m3u8', base + 'vid/640x360/a.mp4']);
    assert.equal(media.sanitize({ type: 'video', url: 'blob:https://x.com/example' }).url, null);
});

test('load a paused blob player muted and restore its state after finding a source', async () => {
    let loaded = false, paused = 0;
    const video = { matches: s => s === 'video', querySelectorAll: () => [], currentSrc: 'blob:https://x.com/a', src: '',
        poster: 'https://pbs.twimg.com/amplify_video_thumb/123/a.jpg', paused: true, muted: false, currentTime: 2,
        play: async () => { loaded = true; }, pause: () => { paused++; } };
    const context = vm.createContext({ XPostModel: model, XStudioMedia: media,
        XVideoSources: { sourcesForVideo: () => loaded ? [base + 'pl/master.m3u8'] : [] },
        document: { addEventListener() {}, removeEventListener() {} },
        MutationObserver: class { observe() {} disconnect() {} }, setTimeout, Date });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/content/studio-media.js'), 'utf8'), context);
    const result = await context.XStudioPlayer.prepare(() => video, 1000);
    assert.equal(result.url, base + 'pl/master.m3u8');
    assert.equal(paused, 1); assert.equal(video.muted, false); assert.equal(video.currentTime, 2);
});

function worker() {
    let listener;
    const calls = [], id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const chrome = { runtime: { id: 'fixture', onMessage: { addListener: fn => { listener = fn; } },
        getURL: p => 'chrome-extension://fixture/' + p, getContexts: async () => [{}],
        sendMessage: async msg => { calls.push(msg); return { ok: true, extension: 'mp4', url: 'blob:chrome-extension://fixture/video' }; } },
        storage: { session: { get: async key => ({ [key]: { sourceTabId: 7, createdAt: Date.now(), posts: [{ id: '123' }] } }) } },
        tabs: { get: async () => ({ url: 'https://x.com/home' }), sendMessage: async (tab, msg) => {
            calls.push({ tab, ...msg }); return { ok: true, media: [{ type: 'video', url: base + 'pl/master.m3u8' }] };
        } } };
    const ctx = vm.createContext({ chrome, URL, AbortSignal, Uint8Array, DataView, TextDecoder, setTimeout, clearTimeout });
    ctx.importScripts = (...files) => files.filter(f => f.startsWith('../shared/')).forEach(f =>
        vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../src/background', f), 'utf8'), ctx));
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/background/background.js'), 'utf8'), ctx);
    return { calls, id, send: (message, url = `chrome-extension://fixture/src/export/export.html?id=${id}`) =>
        new Promise(resolve => listener(message, { id: 'fixture', url }, resolve)) };
}

test('Studio resolves only selected posts through the originating X tab', async () => {
    const w = worker(), message = { type: 'STUDIO_RESOLVE_POST_MEDIA', exportId: w.id, postId: '123' };
    const result = await w.send(message);
    assert.equal(result.ok, true); assert.equal(result.media[0].url, base + 'pl/master.m3u8');
    assert.equal(w.calls[0].tab, 7);
    assert.equal((await w.send({ ...message, postId: '999' })).ok, false);
    assert.equal((await w.send(message, 'https://x.com/home')).ok, false);
});

test('Studio assembles an X playlist through the extension offscreen document', async () => {
    const w = worker();
    const result = await w.send({ type: 'STUDIO_ASSEMBLE_VIDEO', url: base + 'pl/master.m3u8' });
    assert.equal(result.url, 'blob:chrome-extension://fixture/video');
    assert.equal(w.calls[0].studio, true);
    assert.equal((await w.send({ type: 'STUDIO_ASSEMBLE_VIDEO', url: 'https://evil.test/a.m3u8' })).ok, false);
});
