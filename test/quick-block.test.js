'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const model = require('../src/shared/quick-block');
const { install, PREFIX, xURL } = require('../src/background/quick-block');

test('accept only account paths and explicit block actions for the same account', () => {
    assert.equal(model.profileHandle('/Example_1/'), 'Example_1');
    for (const value of ['/home', '/i/web', '/a/status/123', '/a/photo', '/bad-name']) assert.equal(model.profileHandle(value), null);
    assert.equal(model.isBlockAction('@Example_1 adlı kullanıcıyı engelle', 'example_1'), true);
    assert.equal(model.isBlockAction('Block @example_1', 'Example_1'), true);
    for (const text of ['Unblock @example_1', '@example_1 engelini kaldır', 'Block @other', 'Mute @example_1']) {
        assert.equal(model.isBlockAction(text, 'example_1'), false, text);
    }
    assert.equal(xURL('https://x.com/home').hostname, 'x.com');
    assert.equal(xURL('https://x.com.evil.test/home'), null);
});

function background() {
    let listener, removed;
    const data = {};
    const chrome = { runtime: { onMessage: { addListener: fn => { listener = fn; } } },
        storage: { session: {
            get: async key => ({ [key]: data[key] }), set: async values => Object.assign(data, values),
            remove: async key => { delete data[key]; }
        } }, tabs: { onRemoved: { addListener: fn => { removed = fn; } } } };
    install(chrome, model);
    return { data, removed,
        send: (message, sender) => new Promise(resolve => listener(message, sender, resolve)) };
}

test('navigate in the same tab and deliver the native confirmation request once', async () => {
    const bg = background(), source = { tab: { id: 7, windowId: 2 }, frameId: 0, url: 'https://x.com/home' };
    const opened = await bg.send({ type: 'QUICK_BLOCK_OPEN', handle: 'Example' }, source);
    assert.deepEqual(opened, { ok: true, url: 'https://x.com/Example' });
    assert.equal(bg.data[PREFIX + 7].returnUrl, 'https://x.com/home');
    const ready = { tab: { id: 7 }, frameId: 0, url: 'https://x.com/example' };
    assert.deepEqual(await bg.send({ type: 'QUICK_BLOCK_READY' }, ready), { handle: 'Example', returnUrl: 'https://x.com/home' });
    assert.deepEqual(await bg.send({ type: 'QUICK_BLOCK_READY' }, ready), {});
});

test('reject mismatched profiles and untrusted requests', async () => {
    const bg = background();
    assert.equal((await bg.send({ type: 'QUICK_BLOCK_OPEN', handle: '../other' }, { tab: { id: 1 }, url: 'https://x.com/home' })).ok, false);
    assert.equal((await bg.send({ type: 'QUICK_BLOCK_OPEN', handle: 'example' }, { tab: { id: 1 }, url: 'https://evil.test/home' })).ok, false);
    bg.data[PREFIX + 42] = { handle: 'example', returnUrl: 'https://x.com/home', createdAt: Date.now() };
    assert.deepEqual(await bg.send({ type: 'QUICK_BLOCK_READY' }, { tab: { id: 42 }, url: 'https://x.com/other' }), {});
    assert.ok(bg.data[PREFIX + 42]);
});
