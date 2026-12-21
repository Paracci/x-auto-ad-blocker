'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const model = require('../src/shared/quick-block');

test('retry an unhydrated X menu, leave confirmation to the user, then return in the same tab', async () => {
    let clicks = 0, blocks = 0, returned = 0, menuOpen = false, dialogOpen = false, clock = 0, notices = 0;
    const trigger = { isConnected: true, getAttribute: () => 'false', click() { if (++clicks === 3) menuOpen = true; } };
    const item = { textContent: 'Block @example', querySelector: () => ({}), click() { blocks++; menuOpen = false; dialogOpen = true; } };
    const menu = { getClientRects: () => [{}], querySelectorAll: () => [item] };
    const dialog = { isConnected: true, textContent: 'Block @example?', getClientRects: () => [{}], contains: () => true };
    const avatar = { getAttribute: () => '/example/photo', parentElement: { parentElement: { querySelectorAll: () => [trigger] } } };
    const document = {
        documentElement: {}, body: { append() { notices++; } },
        querySelectorAll(selector) {
            if (selector === 'a[href$="/photo"]') return [avatar];
            if (selector === '[role="menu"]') return menuOpen ? [menu] : [];
            if (selector.includes('[role="dialog"]')) return dialogOpen ? [dialog] : [];
            return [];
        },
        addEventListener(type, fn) {
            if (type === 'click') setTimeout(() => {
                fn({ isTrusted: true, target: { closest: () => ({ textContent: 'Cancel', getAttribute: () => null }) } });
                dialog.isConnected = false; dialogOpen = false;
            }, 0);
        }, removeEventListener() {}, createElement: () => ({ style: {}, setAttribute() {}, remove() {} })
    };
    class FastDate extends Date { static now() { return clock += 500; } }
    const location = { pathname: '/example', href: 'https://x.com/example', assign: () => { throw Error('Unexpected navigation'); } };
    const context = vm.createContext({ XQuickBlock: model, document, location, URL, Date: FastDate,
        window: { navigation: { currentEntry: { index: 1 }, entries: () => [{ index: 0, url: 'https://x.com/home' }] } },
        history: { back: () => { returned++; } }, i18n: { t: () => 'failed' },
        chrome: { storage: { local: { get: (_, cb) => cb({}) }, onChanged: { addListener() {} } },
            runtime: { sendMessage: async () => ({ handle: 'example', returnUrl: 'https://x.com/home' }) } },
        MutationObserver: class { observe() {} }, setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 2))
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/content/quick-block.js'), 'utf8'), context);
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(clicks, 3); assert.equal(blocks, 1); assert.equal(returned, 1); assert.equal(notices, 0);
});
