/* MAIN world: X's native Share > Copy link calls the page Clipboard API. */
(() => {
    'use strict';
    if (window.__paracciCleanLinks) return;
    window.__paracciCleanLinks = true;
    let enabled = false;
    document.addEventListener('paracci:clean-links', e => { enabled = e.detail === 'enabled'; });
    const clean = text => XPostModel.cleanText(text);
    const clipboard = navigator.clipboard;
    if (clipboard) {
        const writeText = clipboard.writeText.bind(clipboard);
        clipboard.writeText = text => writeText(enabled ? clean(text) : text);
        if (clipboard.write && typeof ClipboardItem !== 'undefined') {
            const write = clipboard.write.bind(clipboard);
            clipboard.write = items => {
                if (!enabled) return write(items);
                return write(Array.from(items, item => new ClipboardItem(Object.fromEntries(item.types.map(type => [type,
                    item.getType(type).then(async blob => ['text/plain', 'text/html'].includes(type) ? new Blob([clean(await blob.text())], { type }) : blob)
                ])))));
            };
        }
    }
    document.addEventListener('copy', e => {
        if (!enabled || !e.clipboardData || e.target?.closest?.('input, textarea, [contenteditable="true"]')) return;
        const selection = window.getSelection();
        const original = selection?.toString();
        if (!original || clean(original) === original) return;
        e.clipboardData.setData('text/plain', clean(original));
        if (selection.rangeCount) {
            const div = document.createElement('div'); div.append(selection.getRangeAt(0).cloneContents());
            e.clipboardData.setData('text/html', clean(div.innerHTML));
        }
        e.preventDefault();
    });
})();
