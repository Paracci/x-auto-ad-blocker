'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const { media } = require('./mp4-fixture');

function worker() {
    let listener;
    const downloads = [], messages = [];
    const chrome = {
        runtime: { id: 'test', onMessage: { addListener: fn => { listener = fn; } },
            getURL: p => 'chrome-extension://test/' + p, getContexts: async () => [],
            sendMessage: async msg => {
                messages.push(msg);
                return msg.type === 'ASSEMBLE_X_HLS' ? { ok: true, url: 'blob:chrome-extension://test/abc', extension: 'mp4' } : { ok: true };
            } },
        offscreen: { createDocument: async () => {} },
        downloads: { download: async options => { downloads.push(options); return 1; },
            onChanged: { addListener: () => {}, removeListener: () => {} }, search: async () => [{ state: 'complete' }] },
        storage: { local: { get: async () => ({}), set: async () => {} } }
    };
    const context = vm.createContext({ chrome, URL, Uint8Array, DataView, TextDecoder, AbortSignal, setTimeout, clearTimeout,
        fetch: async url => new Response(media(url.includes('audio') ? 'soun' : 'vide', ...(url.includes('audio') ? [] : ['soun']))) });
    context.importScripts = (...files) => files.filter(f => f.startsWith('../shared/')).forEach(f => {
        const file = path.resolve(__dirname, '../src/background', f);
        vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/background/background.js'), 'utf8'), context);
    return { downloads, messages, request: (url, urls) => new Promise(resolve => listener({ type: 'DOWNLOAD_X_VIDEO', url, urls, filename: 'x_123_video_1.mp4' }, { id: 'test' }, resolve)) };
}

test('direct video starts a browser download without playback', async () => {
    const w = worker(), url = 'https://video.twimg.com/ext_tw_video/456/pu/vid/640x360/a.mp4';
    assert.equal((await w.request(url)).ok, true);
    assert.equal(w.downloads[0].url, url);
    assert.equal(w.messages.length, 0);
});

test('skip audio-only MP4 and download the matching video source', async () => {
    const w = worker(), base = 'https://video.twimg.com/ext_tw_video/456/pu/vid/';
    assert.equal((await w.request(base + 'audio.mp4', [base + 'video.mp4'])).ok, true);
    assert.equal(w.downloads[0].url, base + 'video.mp4');
});

test('never save an audio-only MP4 as video', async () => {
    const w = worker();
    assert.equal((await w.request('https://video.twimg.com/ext_tw_video/456/pu/vid/audio.mp4')).ok, false);
    assert.equal(w.downloads.length, 0);
});

test('HLS is assembled, downloaded and revoked; unrelated URLs are rejected', async () => {
    const w = worker();
    assert.equal((await w.request('https://evil.test/video.mp4')).ok, false);
    assert.equal(w.downloads.length, 0);
    assert.equal((await w.request('https://video.twimg.com/ext_tw_video/456/pu/pl/master.m3u8')).ok, true);
    assert.equal(w.downloads[0].url, 'blob:chrome-extension://test/abc');
    assert.deepEqual(w.messages.map(m => m.type), ['ASSEMBLE_X_HLS', 'REVOKE_X_HLS']);
});
