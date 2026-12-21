'use strict';
const result = document.getElementById('result'), surface = document.getElementById('video-surface');
const menus = XMediaMenus.install({ enabled: () => true, label: () => 'Medyayı indir',
    download: target => { result.textContent = 'Extension downloaded ' + target.id; } });
function openMenu(settings) {
    document.querySelectorAll('[role="menu"]').forEach(el => el.remove());
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu'); menu.dataset.slot = 'xds-menu-content'; menu.dataset.rootownerid = 'fixture';
    if (settings) menu.setAttribute('aria-labelledby', 'settings');
    const wrapper = document.createElement('div'), item = document.createElement('div');
    item.setAttribute('role', 'menuitem'); item.dataset.slot = 'xds-menu-item';
    if (!settings) {
        const icon = document.createElement('span'); icon.className = 'fixture-icon';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.dataset.icon = 'icon-link';
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M4 12h16');
        svg.append(path); icon.append(svg); item.append(icon);
    }
    const text = document.createElement('div'); text.className = 'relative min-w-0 flex-1';
    text.textContent = settings ? 'Videoyu indir' : 'Video adresini kopyala'; item.append(text);
    item.addEventListener('pointerenter', () => item.setAttribute('data-highlighted', ''));
    item.addEventListener('pointerleave', () => item.removeAttribute('data-highlighted'));
    item.onclick = () => { result.textContent = 'Original X action'; };
    wrapper.append(item); menu.append(wrapper); document.body.append(menu);
    menu.addEventListener('keydown', e => { if (e.key === 'Escape') menu.remove(); });
}
surface.addEventListener('contextmenu', event => { event.preventDefault(); openMenu(false); });
document.getElementById('settings').onclick = () => openMenu(true);
