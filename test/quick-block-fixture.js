'use strict';
window.i18n = { t: key => ({ quickBlockAccount: '@{handle} hesabını engelle', quickBlockFailed: 'Açılamadı' })[key] || key };
window.XTweetMedia = { isQuotedNode: () => false };
window.chrome = { storage: { local: { get: (_, cb) => cb({}) }, onChanged: { addListener: () => {} } },
    runtime: { sendMessage: async message => {
        if (message.type === 'QUICK_BLOCK_OPEN') document.getElementById('result').textContent = 'Fallback ' + message.handle;
        return { ok: true };
    } } };
document.getElementById('more').onclick = () => {
    const menu = document.createElement('div'); menu.setAttribute('role', 'menu');
    const item = document.createElement('div'); item.setAttribute('role', 'menuitem');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.dataset.icon = 'icon-block';
    item.append(svg, '@exampleuser adlı kullanıcıyı engelle');
    item.onclick = () => {
        menu.remove(); const dialog = document.createElement('div'); dialog.setAttribute('role', 'dialog');
        dialog.textContent = 'X engelleme onayı'; document.body.append(dialog);
        document.getElementById('result').textContent = 'X confirmation opened';
    };
    menu.append(item); document.body.append(menu);
};
