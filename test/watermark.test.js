'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const wm = require('../src/shared/watermark');

test('presets keep a margin and preserve image aspect ratio', () => {
    assert.deepEqual(wm.preset(8), { x: 0.96, y: 0.96 });
    assert.deepEqual(wm.preset(4), { x: 0.5, y: 0.5 });
    assert.throws(() => wm.preset(9), RangeError);
    const rect = wm.geometry(1080, 1350, 400, 200, 20, wm.preset(4));
    assert.deepEqual(rect, { x: 432, y: 621, width: 216, height: 108 });
});

test('drag positions clamp to page boundaries and round-trip after resizing', () => {
    const rect = wm.geometry(1080, 1080, 100, 200, 30, { x: 0.25, y: 0.75 });
    assert.deepEqual(wm.positionAt(1080, 1080, rect, rect.x, rect.y), { x: 0.25, y: 0.75 });
    assert.deepEqual(wm.positionAt(1080, 1080, rect, -100, 9999), { x: 0, y: 1 });
    const tall = wm.geometry(1080, 1080, 10, 1000, 90, { x: 1, y: 1 });
    assert.equal(tall.height, 1080); assert.ok(tall.width < 1080);
    assert.equal(wm.geometry(1080, 1080, 0, 10, 20, wm.preset(0)), null);
});

test('invalid size and opacity values cannot draw outside the page', () => {
    assert.equal(wm.size(200), 90); assert.equal(wm.size(-1), 5);
    assert.equal(wm.opacity(120), 100); assert.equal(wm.opacity(-2), 0);
    assert.deepEqual(wm.position({ x: -3, y: 7 }), { x: 0, y: 1 });
});
