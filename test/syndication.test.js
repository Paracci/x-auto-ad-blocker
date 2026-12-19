'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const { syndicationURL } = require('../src/shared/syndication');

test('embed URL uses the widget token for each status ID', () => {
    const url = new URL(syndicationURL('1110439106041929729'));
    assert.equal(url.origin + url.pathname, 'https://cdn.syndication.twimg.com/tweet-result');
    assert.equal(url.searchParams.get('id'), '1110439106041929729');
    assert.equal(url.searchParams.get('token'), '2owjpclbr6f');
    assert.equal(new URL(syndicationURL('1234567890123456789')).searchParams.get('token'), '2zqic77uqyk');
    for (const id of ['', '1&token=x', '../123', 123, null, '9'.repeat(31)]) assert.equal(syndicationURL(id), null);
});

function worker(status, data) {
    let listener;
    const requests = [];
    const context = vm.createContext({ URL, AbortSignal, chrome: { runtime: { id: 'test', onMessage: { addListener: fn => { listener = fn; } } } },
        fetch: async (url, options) => { requests.push({ url, options }); return { status, ok: status === 200, json: async () => data }; }
    });
    context.importScripts = (...files) => files.filter(f => f.startsWith('../shared/')).forEach(file => {
        const target = path.resolve(__dirname, '../src/background', file);
        vm.runInContext(fs.readFileSync(target, 'utf8'), context, { filename: target });
    });
    vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../src/background/background.js'), 'utf8'), context);
    return { requests, request: id => new Promise(resolve => listener({ type: 'FETCH_TWEET_DATA', statusId: id }, { id: 'test' }, resolve)) };
}

test('worker returns embed data and omits credentials', async () => {
    const instance = worker(200, { id_str: '123', mediaDetails: [] });
    const response = await instance.request('123');
    assert.equal(response.ok, true);
    assert.equal(response.data.id_str, '123');
    assert.equal(instance.requests.length, 1);
    assert.equal(instance.requests[0].options.credentials, 'omit');
    assert.equal(instance.requests[0].url, syndicationURL('123'));
});

test('worker reports denial without retrying and rejects invalid IDs before fetching', async () => {
    const instance = worker(403);
    assert.equal((await instance.request('bad')).ok, false);
    assert.equal(instance.requests.length, 0);
    const response = await instance.request('123');
    assert.equal(response.ok, false);
    assert.match(response.error, /denied access/);
    assert.equal(instance.requests.length, 1);
});
