'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { inspect, probe } = require('../src/shared/mp4-tracks');
const { box, init, media } = require('./mp4-fixture');

test('inspect actual track handlers and reject initialization-only files', async () => {
    assert.deepEqual(inspect(init('soun')).map(t => t.type), ['soun']);
    assert.deepEqual(inspect(init('vide', 'soun')).map(t => t.type), ['vide', 'soun']);
    assert.equal(await probe('unused', async () => new Response(init('vide', 'soun'))), null);
    assert.deepEqual((await probe('unused', async () => new Response(media('vide', 'soun')))).map(t => t.type), ['vide', 'soun']);
});

test('inspect a moov box at the end of a range-fetched MP4', async () => {
    const head = Buffer.concat([box('ftyp', Buffer.from('isom')), box('mdat', Buffer.alloc(3 * 1024 * 1024))]);
    const tail = Buffer.concat([Buffer.alloc(80, 7), media('vide', 'soun')]);
    const calls = [];
    const tracks = await probe('unused', async (_, options) => {
        calls.push(options.headers.Range);
        return new Response(calls.length === 1 ? head.subarray(0, 2 * 1024 * 1024) : tail, { status: 206 });
    });
    assert.deepEqual(tracks.map(t => t.type), ['vide', 'soun']);
    assert.equal(calls.length, 2);
});
