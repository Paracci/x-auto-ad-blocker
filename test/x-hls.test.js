'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { parsePlaylist, assemble } = require('../src/offscreen/x-hls');
const base = 'https://video.twimg.com/ext_tw_video/123/pu/';
const playlist = '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\na.ts\n#EXTINF:1,\nb.ts\n#EXT-X-ENDLIST';
function tsVideo(marker = 0) {
    const data = new Uint8Array(376).fill(255);
    data.set([0x47, 0x40, 0, 0x10, 0, 0, 0xb0, 13, 0, 1, 0xc1, 0, 0, 0, 1, 0xe1, 0], 0);
    data.set([0x47, 0x41, 0, 0x10, 0, 2, 0xb0, 18, 0, 1, 0xc1, 0, 0, 0xe1, 1, 0xf0, 0, 0x1b, 0xe1, 1, 0xf0, 0], 188);
    data[187] = marker;
    return data;
}

test('parse only finite unencrypted playlists', () => {
    assert.equal(parsePlaylist(playlist).segments.length, 2);
    for (const text of [playlist.replace('#EXT-X-ENDLIST', ''), playlist.replace('#EXTINF:2,', '#EXT-X-KEY:METHOD=AES-128,URI="key"\n#EXTINF:2,'),
        playlist.replace('#EXTINF:2,', '#EXT-X-BYTERANGE:100@0\n#EXTINF:2,')]) assert.throws(() => parsePlaylist(text));
});

test('download segments in order without playback and reject unrelated resources', async () => {
    const calls = [];
    const fetcher = async url => {
        calls.push(url);
        const data = url.endsWith('.m3u8') ? playlist : tsVideo(url.endsWith('a.ts') ? 1 : 2);
        return new Response(data);
    };
    const result = await assemble(base + 'index.m3u8', fetcher);
    assert.equal(result.extension, 'ts');
    assert.equal(result.data.length, 752);
    assert.equal(result.data[187], 1);
    assert.equal(result.data[376 + 187], 2);
    assert.equal(calls.length, 3);
    await assert.rejects(assemble(base + 'index.m3u8', async () => new Response(playlist.replace('a.ts', 'https://evil.test/a.ts'))), /Unexpected/);
});

test('master playlist selects the highest bandwidth rendition', async () => {
    const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=10\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=100\nhigh.m3u8';
    const calls = [];
    const result = await assemble(base + 'master.m3u8', async url => {
        calls.push(url);
        return new Response(url.endsWith('master.m3u8') ? master : url.endsWith('.m3u8') ? playlist : tsVideo());
    });
    assert.equal(result.extension, 'ts');
    assert.ok(calls.includes(base + 'high.m3u8'));
    assert.ok(!calls.includes(base + 'low.m3u8'));
});

test('ignore a higher-bandwidth audio-only rendition', async () => {
    const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=900,CODECS="mp4a.40.2"\naudio.m3u8\n' +
        '#EXT-X-STREAM-INF:BANDWIDTH=100,CODECS="mp4a.40.2, avc1.64001f"\nvideo.m3u8';
    const calls = [];
    await assemble(base + 'master.m3u8', async url => {
        calls.push(url);
        return new Response(url.endsWith('master.m3u8') ? master : url.endsWith('.m3u8') ? playlist : tsVideo());
    });
    assert.ok(calls.includes(base + 'video.m3u8'));
    assert.ok(!calls.includes(base + 'audio.m3u8'));
});
