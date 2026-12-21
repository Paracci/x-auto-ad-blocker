/* Synthetic UI fixture. The video never plays and the CDN request is simulated. */
'use strict';
const resourceEntries = performance.getEntriesByType.bind(performance);
performance.getEntriesByType = type => type === 'resource' ? [
    { name: 'https://video.twimg.com/ext_tw_video/999/pu/pl/other.m3u8' },
    { name: 'https://video.twimg.com/ext_tw_video/456/pu/vid/0/0/640x360/init.mp4' },
    { name: 'https://video.twimg.com/ext_tw_video/456/pu/pl/master.m3u8' }
] : resourceEntries(type);
window.chrome = {
    storage: { local: { get: (_, cb) => cb({ userLang: 'tr', adBlockEnabled: false }), set: (_, cb) => cb?.() } },
    runtime: { id: 'fixture', onMessage: { addListener: () => {} }, sendMessage: (message, cb) => {
        if (message.type === 'FETCH_TWEET_DATA') { cb?.({ ok: false }); return Promise.resolve({ ok: false }); }
        if (message.type === 'DOWNLOAD_X_VIDEO') {
            document.getElementById('result').textContent = JSON.stringify({ ...message, paused: document.querySelector('video').paused });
            return Promise.resolve({ ok: true });
        }
    } }
};
