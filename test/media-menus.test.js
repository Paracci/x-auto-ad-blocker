'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { isDownloadLabel, playerVideo } = require('../src/content/media-menus');
const { install, MENU_ID } = require('../src/background/media-context');

test('recognize localized X video download labels only', () => {
    for (const label of ['Videoyu indir', 'Download video', 'Télécharger la vidéo', 'Descargar vídeo']) assert.equal(isDownloadLabel(label), true);
    for (const label of ['Video adresini kopyala', 'Kalite', 'Download settings']) assert.equal(isDownloadLabel(label), false);
});

test('resolve the video adjacent to the X player overlay', () => {
    const video = { tagName: 'VIDEO' };
    const trigger = { parentElement: { querySelectorAll: () => [video] } };
    assert.equal(playerVideo({ matches: () => false, closest: () => trigger }), video);
    trigger.parentElement.querySelectorAll = () => [video, {}];
    assert.equal(playerVideo({ matches: () => false, closest: () => trigger }), null);
});

test('native menu routes clicks to the originating tab and frame', async () => {
    let installed, clicked, changed, created, sent;
    const chrome = { runtime: { onInstalled: { addListener: fn => { installed = fn; } }, lastError: undefined },
        i18n: { getMessage: () => 'Medyayı indir' },
        storage: { local: { get: (_, cb) => cb({}) }, onChanged: { addListener: fn => { changed = fn; } } },
        contextMenus: { remove: (_, cb) => cb(), create: (options, cb) => { created = options; cb(); },
            update: () => {}, onClicked: { addListener: fn => { clicked = fn; } } },
        tabs: { sendMessage: async (...args) => { sent = args; } } };
    install(chrome); installed();
    assert.equal(created.id, MENU_ID); assert.deepEqual(created.contexts, ['image', 'video']);
    clicked({ menuItemId: MENU_ID, srcUrl: 'https://pbs.twimg.com/media/a.jpg', frameId: 2 }, { id: 7 });
    assert.equal(sent[0], 7); assert.equal(sent[1].type, 'CONTEXT_DOWNLOAD_MEDIA'); assert.equal(sent[2].frameId, 2);
    assert.equal(typeof changed, 'function');
});
