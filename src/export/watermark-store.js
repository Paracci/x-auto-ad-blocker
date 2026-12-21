/* Optional, device-local storage for the user's logo. No network access. */
var XWatermarkStore = (() => {
    'use strict';
    let database;
    function open() {
        if (!database) database = new Promise((resolve, reject) => {
            const request = indexedDB.open('paracci-post-studio', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('settings');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
            request.onblocked = () => reject(new Error('Logo storage is unavailable'));
        }).catch(error => { database = null; throw error; });
        return database;
    }
    async function transact(mode, operation) {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('settings', mode);
            const request = operation(tx.objectStore('settings'));
            tx.oncomplete = () => resolve(request.result);
            tx.onerror = tx.onabort = () => reject(tx.error || request.error || new Error('Logo storage failed'));
        });
    }
    return {
        read: () => transact('readonly', store => store.get('watermark')),
        write: value => transact('readwrite', store => value ? store.put(value, 'watermark') : store.delete('watermark'))
    };
})();
