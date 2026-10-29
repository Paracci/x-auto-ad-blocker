/* GitHub metadata checks work without a companion; installation needs the signed native host. */
'use strict';
(() => {
    const HOST = 'com.paracci.x_updater', ALARM = 'paracci-x-update', API = 'https://api.github.com/repos/Paracci/x-auto-ad-blocker/releases/latest';
    let operation;
    const compare = (a, b) => {
        const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).split('.').map(Number);
        if (!/^v?\d+\.\d+\.\d+(?:\.\d+)?$/.test(a)) throw new Error('Invalid release version');
        for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return Math.sign((x[i] || 0) - (y[i] || 0));
        return 0;
    };
    async function save(state) {
        const result = { ...state, checkedAt: Date.now() }; await chrome.storage.local.set({ appUpdate: result });
        await chrome.action.setBadgeText({ text: result.status === 'available' ? 'NEW' : '' });
        return result;
    }
    async function native(action, version) {
        return chrome.runtime.sendNativeMessage(HOST, { action, version, requestId: crypto.randomUUID() });
    }
    async function check() {
        const currentVersion = chrome.runtime.getManifest().version;
        const response = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000), credentials: 'omit' });
        if (response.status === 404) return save({ status: 'unavailable', currentVersion, message: 'No stable GitHub release is published yet.' });
        if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
        const release = await response.json();
        if (release.draft || release.prerelease) throw new Error('Only stable releases are supported.');
        const latest = String(release.tag_name || '').replace(/^v/, '');
        if (compare(latest, currentVersion) <= 0) return save({ status: 'current', version: latest, currentVersion });
        const asset = release.assets?.find(a => a.name === 'paracci-update.json');
        const expected = `https://github.com/Paracci/x-auto-ad-blocker/releases/download/v${latest}/paracci-update.json`;
        if (!asset || asset.browser_download_url !== expected) return save({ status: 'unavailable', version: latest, currentVersion, message: 'This release has no signed update package.' });
        let companion = false;
        try { companion = (await native('ping')).status === 'ready'; } catch (_) {}
        return save({ status: 'available', version: latest, currentVersion, companion, notes: String(release.body || '').slice(0, 4000) });
    }
    async function run(action, version) {
        if (operation) return { status: 'error', message: 'An update operation is already running.' };
        operation = (async () => {
            try {
                if (action === 'check') return await check();
                if (action === 'ping') return await native('ping');
                const state = (await chrome.storage.local.get('appUpdate')).appUpdate;
                if (!state || state.status !== 'available' || state.version !== version) throw new Error('Check for updates again before installing.');
                // Avoid reloading while a user is exporting a conversation or media.
                const tabs = await chrome.tabs.query({});
                if (tabs.some(t => t.url?.startsWith(chrome.runtime.getURL('src/export/')))) throw new Error('Close Post Studio tabs before installing an update.');
                const result = await native('install_app_update', version);
                if (result.status !== 'installed') throw new Error(result.message || 'Update installation failed.');
                await save(result); setTimeout(() => chrome.runtime.reload(), 1200); return result;
            } catch (error) { return save({ status: 'error', message: error.message }); }
        })();
        try { return await operation; } finally { operation = null; }
    }
    chrome.runtime.onMessage.addListener((message, sender, respond) => {
        if (message.type !== 'APP_UPDATE' || sender.id !== chrome.runtime.id || sender.tab || !sender.url?.startsWith(chrome.runtime.getURL('src/popup/'))) return false;
        if (!['check', 'install', 'ping'].includes(message.action)) return false;
        void run(message.action, message.version).then(respond); return true;
    });
    const schedule = () => chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: 1440 });
    chrome.runtime.onInstalled.addListener(schedule);
    chrome.runtime.onStartup.addListener(async () => { await schedule(); const r = await chrome.storage.local.get('appUpdate'); if (Date.now() - (r.appUpdate?.checkedAt || 0) >= 86400000) void run('check'); });
    chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) void run('check'); });
})();
