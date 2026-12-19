'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const model = require('../src/shared/post-model');
test('native clipboard hooks respect settings and preserve non-post and binary content', async () => {
    const listeners = new Map(); let text, items;
    class ClipboardItem {
        constructor(values) { this.values = values; this.types = Object.keys(values); }
        async getType(type) { return this.values[type]; }
    }
    const clipboard = { writeText: async value => { text = value; }, write: async value => { items = value; } };
    const ctx = vm.createContext({ XPostModel: model, window: {}, navigator: { clipboard }, document: { addEventListener: (name, cb) => listeners.set(name, cb) }, ClipboardItem, Blob });
    vm.runInContext(fs.readFileSync('src/content/clean-links.js', 'utf8'), ctx);
    const input = 'https://x.com/exampleuser/status/1234567890123456789?a=abc&s=20';
    await clipboard.writeText(input); assert.equal(text, input);
    listeners.get('paracci:clean-links')({ detail: 'enabled' }); await clipboard.writeText(input); assert.equal(text, 'https://x.com/exampleuser/status/1234567890123456789');
    const png = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await clipboard.write([new ClipboardItem({ 'text/html': new Blob([`<a href="${input}">post</a>`], { type: 'text/html' }), 'image/png': png })]);
    assert.equal(await (await items[0].getType('text/html')).text(), '<a href="https://x.com/exampleuser/status/1234567890123456789">post</a>');
    assert.equal(await items[0].getType('image/png'), png);
    await clipboard.writeText('https://x.com/search?q=hello'); assert.equal(text, 'https://x.com/search?q=hello');
    listeners.get('paracci:clean-links')({ detail: 'disabled' }); await clipboard.writeText(input); assert.equal(text, input);
});
