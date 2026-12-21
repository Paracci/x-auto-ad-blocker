'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { mediaKey, videoURL, selectSource, sourceForVideo } = require('../src/shared/x-video-sources');

test('match only the selected X video and prefer a complete MP4', () => {
    const key = mediaKey('https://pbs.twimg.com/ext_tw_video_thumb/123/pu/img/a.jpg', true);
    assert.equal(key, 'ext_tw_video/123');
    const entries = [
        'https://video.twimg.com/ext_tw_video/999/pu/vid/1280x720/a.mp4',
        'https://video.twimg.com/ext_tw_video/123/pu/pl/master.m3u8',
        'https://video.twimg.com/ext_tw_video/123/pu/vid/640x360/a.mp4',
        'https://video.twimg.com/ext_tw_video/123/pu/vid/1280x720/b.mp4',
        'https://video.twimg.com.evil.test/ext_tw_video/123/pu/vid/a.mp4'
    ].map(name => ({ name }));
    assert.equal(selectSource(key, entries), entries[3].name);
    assert.equal(selectSource(key, entries.slice(0, 2)), entries[1].name);
    assert.equal(selectSource(null, entries), null);
    assert.equal(videoURL('https://video.twimg.com/ext_tw_video/999/a.mp4', key), null);
    assert.equal(videoURL('https://video.twimg.com/ext_tw_video/123/pu/vid/avc1/0/0/480x270/init.mp4', key), null);
    assert.equal(mediaKey('https://user@video.twimg.com/ext_tw_video/123/a.mp4'), null);
});

test('use a poster from the player only when it identifies a single video', () => {
    const entries = [{ name: 'https://video.twimg.com/amplify_video/42/vid/640x360/a.mp4' }];
    const img = { src: 'https://pbs.twimg.com/amplify_video_thumb/42/img/a.jpg' };
    const player = { querySelectorAll: selector => selector === 'video' ? [{}] : selector === 'img' ? [img] : [] };
    assert.equal(sourceForVideo({ parentElement: player }, entries), entries[0].name);
    player.querySelectorAll = selector => selector === 'video' ? [{}, {}] : [img];
    assert.equal(sourceForVideo({ parentElement: player }, entries), null);
});
