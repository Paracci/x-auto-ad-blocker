/* Synthetic, localhost-only QA controls. Never loaded by the extension. */
'use strict';
addEventListener('DOMContentLoaded', () => {
    const panel = document.getElementById('watermark-panel'), status = document.createElement('p');
    const load = document.createElement('button'), verify = document.createElement('button');
    load.type = verify.type = 'button'; load.textContent = 'QA: load test logo'; verify.textContent = 'QA: verify center PNG';
    panel.append(load, verify, status);
    load.onclick = async () => {
        const canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 100;
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, 200, 100);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const transfer = new DataTransfer(); transfer.items.add(new File([blob], 'test-logo.png', { type: 'image/png' }));
        const input = document.getElementById('wm-file'); input.files = transfer.files; input.dispatchEvent(new Event('change'));
    };
    verify.onclick = async () => {
        try {
            const canvas = document.querySelector('.page-stage canvas'), link = document.querySelector('[data-page-png]');
            if (!canvas || !link) throw new Error('Preview or PNG is not ready');
            const bitmap = await createImageBitmap(await (await fetch(link.href)).blob());
            const copy = document.createElement('canvas'); copy.width = bitmap.width; copy.height = bitmap.height;
            const ctx = copy.getContext('2d'); ctx.drawImage(bitmap, 0, 0); bitmap.close();
            const x = Math.floor(copy.width / 2), y = Math.floor(copy.height / 2);
            const a = canvas.getContext('2d').getImageData(x, y, 1, 1).data, b = ctx.getImageData(x, y, 1, 1).data;
            const pass = a[0] > 200 && a[2] > 200 && a[1] < 50 && a.every((v, i) => v === b[i]);
            status.textContent = pass ? 'PASS: centered logo matches preview and PNG' : `FAIL: center pixels ${[...a]} / ${[...b]}`;
        } catch (error) { status.textContent = 'FAIL: ' + error.message; }
    };
});
