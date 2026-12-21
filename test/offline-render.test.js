'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { frameTimes, pageVideos } = require('../src/export/offline-render');

test('sample timestamps advance without wall-clock delays and loop at clip boundaries', () => {
    assert.deepEqual(frameTimes(2, 1, 0, 45, 4), [2, 2.25, 2.5, 2.75]);
    assert.deepEqual(frameTimes(2, 1, 4, 9, 4), [2, 2.25, 2.5, 2.75]);
    assert.deepEqual(frameTimes(2, 1, 8, 9, 4), [2]);
    assert.throws(() => frameTimes(0, 0, 0, 30), /Invalid video duration/);
});

test('only decode videos actually visible on the current page', () => {
    const visible = {}, hidden = {};
    const page = { fragments: [
        { media: [{ video: visible }, { video: hidden }], units: [{ type: 'media', cells: [{ index: 0 }] }] },
        { media: [{ video: hidden }], units: [{ type: 'line' }] },
        { media: [{ video: visible }], units: [{ type: 'media', cells: [{ index: 0 }] }] }
    ] };
    assert.deepEqual(pageVideos(page), [visible]);
});
