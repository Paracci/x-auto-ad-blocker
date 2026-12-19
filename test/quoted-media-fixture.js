/* Synthetic UI fixture. Embed access is denied and downloads are simulated. */
'use strict';
window.chrome = {
    storage: { local: {
        get: (keys, callback) => callback({ userLang: 'tr', adBlockEnabled: false }),
        set: (_, callback) => callback?.()
    } },
    runtime: {
        id: 'fixture', onMessage: { addListener: () => {} },
        sendMessage: (message, callback) => {
            if (message.type === 'FETCH_TWEET_DATA') {
                callback?.({ ok: false, error: 'X denied access to the embed data' });
                return Promise.resolve({ ok: false });
            }
            if (message.type === 'DOWNLOAD_PHOTO') {
                document.getElementById('result').textContent = JSON.stringify(message);
                return Promise.resolve({ ok: true });
            }
        }
    }
};
