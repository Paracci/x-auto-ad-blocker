'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { expand } = require('../src/content/post-expansion');
test('full posts are exported as-is without clicking any expansion control', async () => {
    const post = { id: '1', text: 'Complete post', truncated: false };
    const result = await expand(() => ({ post, expand: () => { throw new Error('Unexpected click'); } }));
    assert.equal(result, post);
});
test('wait for the full text after React removes Show more, including replaced cards', async () => {
    let time = 0, clicked = 0;
    const short = { id: '2115794201329770992', text: 'Short preview', truncated: true };
    const full = { ...short, text: 'Short preview and the complete long post content.', truncated: false };
    const result = await expand(() => {
        if (time >= 300) return { post: full };
        if (time >= 200) return null; // X replaces the card during hydration.
        if (time >= 100) return { post: { ...short, truncated: false } }; // Text has not been committed yet.
        return { post: short, expand: () => { clicked++; } };
    }, { now: () => time, wait: async ms => { time += ms; } });
    assert.equal(result.text, full.text); assert.equal(result.truncated, false); assert.equal(clicked, 1); assert.ok(time >= 300);
});
test('retry a not-yet-hydrated button, but never export the shortened text as complete', async () => {
    let time = 0, clicked = 0;
    const result = await expand(() => ({ post: { id: '1', text: 'Still abbreviated', truncated: true }, expand: () => { clicked++; } }), { now: () => time, wait: async ms => { time += ms; }, timeout: 3000 });
    assert.equal(clicked, 2); assert.equal(result.truncated, true);
});
