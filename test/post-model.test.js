'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { cleanURL, cleanText, mediaURL, apiMedia, mediaGrid } = require('../src/shared/post-model');
test('clean only exact X/Twitter post URLs, preserve surrounding punctuation and other URLs', () => {
    assert.equal(cleanURL('https://x.com/M0ATH/status/2115746284686786727?a=m5qiiSXaEMvZfI5p0Mo&s=20'), 'https://x.com/M0ATH/status/2115746284686786727');
    assert.equal(cleanText('(https://x.com/a/status/123?s=20), https://twitter.com/i/web/status/456?x=1.'), '(https://x.com/a/status/123), https://twitter.com/i/web/status/456.');
    assert.equal(cleanURL('https://x.com/a/status/123/photo/2?s=20'), 'https://x.com/a/status/123/photo/2');
    for (const url of ['https://x.com/search?q=test', 'https://x.com/a/status/123/analytics?x=1', 'https://x.com.evil.com/a/status/123?s=20', 'https://example.com/?q=x', 'javascript:alert(1)']) assert.equal(cleanURL(url), url);
});
test('media allowlist and original photo format', () => {
    assert.equal(mediaURL('https://pbs.twimg.com/media/abc.png', true), 'https://pbs.twimg.com/media/abc.png?format=png&name=orig');
    for (const url of ['http://pbs.twimg.com/media/a', 'https://pbs.twimg.com.evil.test/x', 'https://user@pbs.twimg.com/a', 'https://pbs.twimg.com:444/a', 'file:///x', 'blob:https://x.com/a']) assert.equal(mediaURL(url), null);
});
test('all media retain order and best bitrate, GIF remains animated', () => {
    const data = { mediaDetails: [{ type: 'photo', media_url_https: 'https://pbs.twimg.com/media/a.jpg' }, { type: 'video', video_info: { variants: [{ content_type: 'video/mp4', bitrate: 10, url: 'https://video.twimg.com/low.mp4' }, { content_type: 'video/mp4', bitrate: 100, url: 'https://video.twimg.com/high.mp4' }, { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/a.m3u8' }] } }, { type: 'animated_gif', video_info: { variants: [{ content_type: 'video/mp4', url: 'https://video.twimg.com/tweet_video/a.mp4' }] } }] };
    const media = apiMedia(data); assert.deepEqual(media.map(m => m.type), ['image', 'video', 'gif']); assert.equal(media[1].url, 'https://video.twimg.com/high.mp4');
});
test('bounded ordered grids for portrait, landscape and mixed media', () => {
    for (const count of [1, 2, 3, 4, 16]) {
        const items = Array.from({ length: count }, (_, i) => ({ width: i % 2 ? 10000 : 100, height: i % 2 ? 100 : 10000 }));
        const grid = mediaGrid(items, 916); assert.equal(grid.cells.length, count);
        grid.cells.forEach((cell, i) => { assert.equal(cell.index, i); assert.ok(cell.height <= 560); assert.ok(cell.x + cell.width <= 916); });
        assert.ok(grid.height <= Math.ceil(count / 2) * 568 || count === 1);
    }
});
