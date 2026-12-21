/* Chrome's native image/video context menu. X's own menus are handled in the page. */
(function (root) {
    'use strict';
    const MENU_ID = 'x-adb-download-media';
    function install(chrome) {
        const enabled = state => state.extensionEnabled !== false && state.downloaderEnabled !== false;
        function updateVisibility() {
            chrome.storage.local.get(['extensionEnabled', 'downloaderEnabled'], state => {
                chrome.contextMenus.update(MENU_ID, { visible: enabled(state) }, () => { void chrome.runtime.lastError; });
            });
        }
        chrome.runtime.onInstalled.addListener(() => {
            chrome.contextMenus.remove(MENU_ID, () => {
                void chrome.runtime.lastError;
                chrome.storage.local.get(['extensionEnabled', 'downloaderEnabled'], state => {
                    chrome.contextMenus.create({
                        id: MENU_ID, title: chrome.i18n.getMessage('contextDownloadMedia') || 'Download media', contexts: ['image', 'video'],
                        documentUrlPatterns: ['*://x.com/*', '*://twitter.com/*'],
                        targetUrlPatterns: ['https://pbs.twimg.com/media/*', 'https://video.twimg.com/*'],
                        visible: enabled(state)
                    }, () => { void chrome.runtime.lastError; });
                });
            });
        });
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && (changes.extensionEnabled || changes.downloaderEnabled)) updateVisibility();
        });
        chrome.contextMenus.onClicked.addListener((info, tab) => {
            if (info.menuItemId !== MENU_ID || !Number.isInteger(tab?.id)) return;
            chrome.tabs.sendMessage(tab.id, { type: 'CONTEXT_DOWNLOAD_MEDIA', srcUrl: info.srcUrl }, { frameId: info.frameId ?? 0 }).catch(() => {});
        });
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = { install, MENU_ID };
    else install(root.chrome);
})(globalThis);
