/* global chrome, i18n */
document.addEventListener('DOMContentLoaded', async () => {
    await i18n.init();
    const check = document.getElementById('update-check'), install = document.getElementById('update-install'), status = document.getElementById('update-status');
    let version;
    function render(state) {
        if (!state) return;
        version = state.version;
        install.hidden = state.status !== 'available';
        install.disabled = !state.companion;
        const messages = { current: i18n.t('updatesCurrent'), available: `${i18n.t('updatesAvailable')} ${state.version}${!state.companion ? ' · ' + i18n.t('updatesCompanion') : ''}`, installed: i18n.t('updatesInstalled') };
        status.textContent = messages[state.status] || `${i18n.t('updatesError')} ${state.message || ''}`;
    }
    const saved = await chrome.storage.local.get(['appUpdate', 'cleanLinksEnabled']); render(saved.appUpdate);
    document.getElementById('toggle-clean-links').checked = saved.cleanLinksEnabled !== false;
    document.getElementById('toggle-clean-links').onchange = e => chrome.storage.local.set({ cleanLinksEnabled: e.target.checked });
    document.getElementById('update-extension-id').textContent = chrome.runtime.id;
    document.getElementById('update-setup').onclick = () => { document.getElementById('update-setup-info').hidden = !document.getElementById('update-setup-info').hidden; };
    async function run(action) {
        check.disabled = true; install.disabled = true; status.textContent = i18n.t(action === 'check' ? 'updatesBusy' : 'updatesInstalling');
        try { render(await chrome.runtime.sendMessage({ type: 'APP_UPDATE', action, version })); }
        catch (error) { status.textContent = error.message; }
        finally { check.disabled = false; }
    }
    check.onclick = () => run('check'); install.onclick = () => run('install');
});
