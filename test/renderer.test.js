'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const model = require('../src/shared/post-model');
const measure = { measureText: text => ({ width: [...text].length * 20 }) };
const context = vm.createContext({ XPostModel: model, Intl, document: { createElement: () => ({ getContext: () => measure }) } });
vm.runInContext(fs.readFileSync('src/export/renderer.js', 'utf8'), context);
const renderer = context.XPostRenderer;
const options = { maxHeight: 1350, media: true, stats: true, source: true };
test('pagination bounds very long posts, with no lost lines/media or clipped fragments', () => {
    const post = { id: '1', text: ('Long post 👩‍💻 ıİşŞğĞ üöç 中文 日本語\n').repeat(200), media: Array.from({ length: 4 }, () => ({ type: 'image', width: 100, height: 10000 })) };
    const pages = renderer.layout([post], new Map(), options);
    assert.ok(pages.length > 5); let lines = 0, media = 0;
    for (const page of pages) {
        assert.ok(page.height <= options.maxHeight);
        for (const fragment of page.fragments) { assert.ok(fragment.y + fragment.height <= page.height - 32); for (const unit of fragment.units) { if (unit.type === 'line') lines++; else media += unit.cells.length; } }
    }
    assert.equal(lines, renderer.lines(measure, post.text).length); assert.equal(media, 4);
});
test('conversation order and all mixed media survive square/tall page layouts', () => {
    const posts = Array.from({ length: 12 }, (_, i) => ({ id: String(i), text: 'Conversation reply ' + i, media: i % 3 ? [] : [{ type: 'video', width: 1920, height: 1080 }] }));
    for (const maxHeight of [1080, 1350, 1920]) {
        const pages = renderer.layout(posts, new Map(), { ...options, maxHeight });
        assert.deepEqual(Array.from(pages.flatMap(p => p.fragments.map(f => f.post.id))), posts.map(p => p.id));
        pages.forEach(p => assert.ok(p.height <= maxHeight));
    }
});
