'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { directVideoURL, fromDOM } = require('../src/shared/tweet-media');

test('only direct X MP4 links are downloadable', () => {
    assert.equal(directVideoURL('https://video.twimg.com/a.mp4?tag=1'), 'https://video.twimg.com/a.mp4?tag=1');
    for (const url of ['blob:https://x.com/123', 'https://video.twimg.com/a.m3u8', 'https://video.twimg.com.evil.test/a.mp4', 'https://pbs.twimg.com/media/a.mp4']) {
        assert.equal(directVideoURL(url), null);
    }
});

test('DOM fallback selects owned media, source elements and playable blobs', () => {
    const tweet = { querySelectorAll: () => nodes };
    const quote = { parentElement: tweet, matches: selector => selector.includes('quoteTweet') };
    const node = (tagName, props = {}) => ({ tagName, parentElement: props.quote ? quote : tweet,
        matches: () => false, closest(selector) {
        if (selector === 'article') return this.foreign ? {} : tweet;
        if (selector.includes('videoPlayer')) return this.poster ? {} : null;
        return null;
    }, querySelectorAll: () => (props.sources || []).map(src => ({ src })), ...props });
    const nodes = [
        node('IMG', { src: 'https://pbs.twimg.com/media/a.jpg' }),
        node('IMG', { src: 'https://pbs.twimg.com/media/a.jpg' }),
        node('IMG', { src: 'https://pbs.twimg.com/media/quote.jpg', quote: true }),
        node('IMG', { src: 'https://pbs.twimg.com/media/poster.jpg', poster: true }),
        node('VIDEO', { currentSrc: 'blob:https://x.com/1', sources: ['https://video.twimg.com/b.mp4'] }),
        node('VIDEO', { currentSrc: 'blob:https://x.com/2', captureStream() {} }),
        node('VIDEO', { src: 'https://video.twimg.com/other.mp4', foreign: true })
    ];
    const result = fromDOM(tweet);
    assert.equal(result.hasVideo, true);
    assert.deepEqual(result.items.map(item => item.type), ['image', 'video', 'recording']);
    assert.equal(result.items[0].url, 'https://pbs.twimg.com/media/a.jpg?format=jpg&name=orig');
    assert.equal(result.items[1].url, 'https://video.twimg.com/b.mp4');
    assert.deepEqual(fromDOM(tweet, { quoted: true }).items, [{
        type: 'image', url: 'https://pbs.twimg.com/media/quote.jpg?format=jpg&name=orig'
    }]);
});

test('recognizes a quoted card through nested photo links and keeps ordinary links separate', () => {
    const { isQuotedNode } = require('../src/shared/tweet-media');
    const tweet = {};
    const card = { parentElement: tweet, matches: selector => selector.includes('[role="link"]'), querySelector: () => ({}) };
    const photoLink = { parentElement: card, matches: () => false };
    const image = { parentElement: photoLink, matches: () => false };
    assert.equal(isQuotedNode(image, tweet), true);
    const ordinaryLink = { parentElement: tweet, matches: selector => selector.includes('[role="link"]'), querySelector: () => null };
    assert.equal(isQuotedNode(ordinaryLink, tweet), false);
});
