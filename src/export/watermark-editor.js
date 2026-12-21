/* Local logo picker and direct manipulation for the preview. */
var XWatermarkEditor = (() => {
    'use strict';
    function create({ t, onChange, onBusy, isRunning, isReady }) {
        const $ = id => document.getElementById(id), wm = XWatermark;
        let image = null, blob = null, pngPromise = null, name = '', size = 20, opacity = 80;
        let common = wm.preset(8), positions = [], all = true, selected = 0, stages = [];
        let remember = false, stored = false, loading = false, loadId = 0, queue = Promise.resolve();
        const message = key => { $('wm-message').textContent = key ? t(key) : ''; };
        const getPosition = index => all ? common : positions[index] || common;
        function forPage(index) { return image ? { image, size, opacity, position: getPosition(index) } : null; }
        function setPosition(index, point) {
            if (all) common = wm.position(point);
            else positions[index] = wm.position(point);
        }
        function rect(index) {
            const canvas = stages[index]?.querySelector('canvas');
            return canvas && image ? wm.geometry(canvas.width, canvas.height, image.width, image.height, size, getPosition(index)) : null;
        }
        function sync() {
            $('wm-controls').hidden = !image;
            $('wm-filename').textContent = name;
            $('wm-size').value = size; $('wm-size-value').value = `${size}%`;
            $('wm-opacity').value = opacity; $('wm-opacity-value').value = `${opacity}%`;
            $('wm-all').checked = all; $('wm-remember').checked = remember;
            $('wm-page-label').hidden = all || !stages.length;
            const select = $('wm-page');
            if (select.options.length !== stages.length) {
                select.replaceChildren(...stages.map((_, i) => {
                    const option = document.createElement('option'); option.value = i; option.textContent = `${t('wmPageNumber')} ${i + 1}`; return option;
                }));
            }
            selected = Math.min(selected, Math.max(0, stages.length - 1)); select.value = String(selected);
            for (const [i, stage] of stages.entries()) {
                const box = stage.querySelector('.wm-selection'), r = rect(i), canvas = stage.querySelector('canvas');
                box.hidden = !r;
                box.classList.toggle('wm-selected', !all && i === selected);
                if (r) {
                    box.style.left = `${100 * r.x / canvas.width}%`; box.style.top = `${100 * r.y / canvas.height}%`;
                    box.style.width = `${100 * r.width / canvas.width}%`; box.style.height = `${100 * r.height / canvas.height}%`;
                }
                const disabled = isRunning() || !isReady();
                box.setAttribute('aria-disabled', String(disabled)); box.tabIndex = disabled ? -1 : 0;
            }
            for (const button of $('wm-presets').querySelectorAll('[data-position]')) {
                const p = wm.preset(Number(button.dataset.position)), current = getPosition(selected);
                button.setAttribute('aria-pressed', String(Math.abs(p.x - current.x) < 0.0001 && Math.abs(p.y - current.y) < 0.0001));
            }
        }
        function changed(index = null) { sync(); onChange(index); }
        function persist() {
            if (!remember && !stored) return;
            const value = remember && blob ? { blob, size, opacity, position: getPosition(selected) } : null;
            stored = Boolean(value);
            queue = queue.catch(() => {}).then(() => XWatermarkStore.write(value)).catch(() => { message('wmStorageError'); });
        }
        function pngBlob(bitmap) {
            const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
            canvas.getContext('2d').drawImage(bitmap, 0, 0);
            return new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Logo encoding failed')), 'image/png'));
        }
        // Store a decoded PNG without the original file's metadata.
        function save() {
            if (remember && image && !pngPromise) pngPromise = pngBlob(image);
            if (remember && image) {
                const pending = pngPromise, settings = { size, opacity, position: { ...getPosition(selected) } };
                stored = true;
                queue = queue.catch(() => {}).then(async () => XWatermarkStore.write({ ...settings, blob: await pending }))
                    .catch(() => { message('wmStorageError'); });
            } else persist();
        }
        async function decode(file, validate) {
            if (!file || (validate && (file.size > 8 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)))) throw new Error('Invalid logo');
            const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
            const png = [137,80,78,71,13,10,26,10].every((v, i) => header[i] === v);
            const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
            const webp = String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
            if (!png && !jpeg && !webp) throw new Error('Invalid logo');
            let bitmap = await createImageBitmap(file);
            if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 24000000) { bitmap.close(); throw new Error('Invalid logo'); }
            const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
            if (scale < 1) {
                try { return await createImageBitmap(bitmap, { resizeWidth: Math.max(1, Math.round(bitmap.width * scale)), resizeHeight: Math.max(1, Math.round(bitmap.height * scale)), resizeQuality: 'high' }); }
                finally { bitmap.close(); }
            }
            return bitmap;
        }
        async function load(file) {
            if (!file || isRunning()) return;
            const id = ++loadId; loading = true; onBusy(true); message('');
            try {
                const bitmap = await decode(file, true);
                if (id !== loadId || isRunning()) { bitmap.close(); return; }
                image?.close(); image = bitmap; blob = file; pngPromise = null; name = file.name || t('wmTitle');
                changed(); if (remember) save();
            } catch (_) { if (id === loadId) message('wmInvalid'); }
            finally { if (id === loadId) { loading = false; onBusy(false); $('wm-file').value = ''; } }
        }
        function attach(stage, index) {
            stages[index] = stage;
            const box = document.createElement('div'), handle = document.createElement('span');
            box.className = 'wm-selection'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('wmMove'));
            handle.className = 'wm-resize'; box.append(handle); stage.append(box);
            let drag = null;
            function point(event) {
                const b = stage.getBoundingClientRect(), canvas = stage.querySelector('canvas');
                return { x: (event.clientX - b.left) / b.width * canvas.width, y: (event.clientY - b.top) / b.height * canvas.height };
            }
            box.addEventListener('pointerdown', event => {
                if (isRunning() || !isReady() || !image || event.button !== 0) return;
                event.preventDefault(); selected = index; sync(); box.focus();
                const r = rect(index), p = point(event);
                const canvas = stage.querySelector('canvas'), bounds = stage.getBoundingClientRect();
                const cornerX = Math.min(20, bounds.width * r.width / canvas.width / 3);
                const cornerY = Math.min(20, bounds.height * r.height / canvas.height / 3);
                const atCorner = (r.x + r.width - p.x) * bounds.width / canvas.width <= cornerX &&
                    (r.y + r.height - p.y) * bounds.height / canvas.height <= cornerY;
                drag = { id: event.pointerId, r, p, resize: event.target === handle || atCorner };
                box.setPointerCapture(event.pointerId);
            });
            box.addEventListener('pointermove', event => {
                if (!drag || drag.id !== event.pointerId || isRunning() || !isReady()) return;
                const p = point(event), canvas = stage.querySelector('canvas'), dx = p.x - drag.p.x, dy = p.y - drag.p.y;
                if (drag.resize) {
                    const ratio = image.width / image.height, delta = (dx + dy / ratio) / (1 + 1 / (ratio * ratio));
                    size = Math.round(wm.size((drag.r.width + delta) * 100 / canvas.width));
                    const next = wm.geometry(canvas.width, canvas.height, image.width, image.height, size, { x: 0, y: 0 });
                    setPosition(index, wm.positionAt(canvas.width, canvas.height, next, drag.r.x, drag.r.y));
                } else setPosition(index, wm.positionAt(canvas.width, canvas.height, drag.r, drag.r.x + dx, drag.r.y + dy));
                changed(drag.resize || all ? null : index);
            });
            function finish(event) { if (drag?.id === event.pointerId) { drag = null; save(); } }
            box.addEventListener('pointerup', finish); box.addEventListener('pointercancel', finish); box.addEventListener('lostpointercapture', finish);
            box.addEventListener('keydown', event => {
                const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
                if (!steps[event.key] || isRunning() || !isReady() || !image) return;
                event.preventDefault(); selected = index;
                const canvas = stage.querySelector('canvas'), r = rect(index), [dx, dy] = steps[event.key], step = event.shiftKey ? 10 : 1;
                setPosition(index, wm.positionAt(canvas.width, canvas.height, r, r.x + dx * step, r.y + dy * step)); changed(all ? null : index); save();
            });
            sync();
        }
        $('wm-file').addEventListener('change', event => { void load(event.target.files[0]); });
        const drop = $('wm-drop');
        for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, event => { event.preventDefault(); if (!isRunning()) drop.classList.add('drag-over'); });
        for (const type of ['dragleave', 'drop']) drop.addEventListener(type, event => { event.preventDefault(); drop.classList.remove('drag-over'); });
        drop.addEventListener('drop', event => { void load(event.dataTransfer.files[0]); });
        $('wm-remove').onclick = () => {
            if (isRunning()) return;
            ++loadId; if (loading) { loading = false; onBusy(false); }
            image?.close(); image = null; blob = pngPromise = null; name = ''; remember = false;
            if (stored) { persist(); } message(''); changed();
        };
        $('wm-size').oninput = event => { size = wm.size(Number(event.target.value)); changed(); };
        $('wm-opacity').oninput = event => { opacity = wm.opacity(Number(event.target.value)); changed(); };
        $('wm-size').onchange = $('wm-opacity').onchange = save;
        $('wm-all').onchange = event => {
            const current = getPosition(selected); all = event.target.checked;
            common = { ...current }; positions = all ? [] : stages.map(() => ({ ...current })); changed(); save();
        };
        $('wm-page').onchange = event => { selected = Number(event.target.value); sync(); };
        $('wm-presets').addEventListener('click', event => {
            const button = event.target.closest('[data-position]'); if (!button) return;
            setPosition(selected, wm.preset(Number(button.dataset.position))); changed(all ? null : selected); save();
        });
        $('wm-remember').onchange = event => { remember = event.target.checked; save(); sync(); };
        // Slider labels are associated with their controls even when translated.
        $('wm-size').setAttribute('aria-label', t('wmSize')); $('wm-opacity').setAttribute('aria-label', t('wmOpacity'));
        async function restore() {
            const id = loadId;
            try {
                const saved = await XWatermarkStore.read();
                if (!saved?.blob || id !== loadId) return;
                const bitmap = await decode(saved.blob, false);
                if (id !== loadId) { bitmap.close(); return; }
                image = bitmap; blob = saved.blob; pngPromise = Promise.resolve(saved.blob); name = t('wmTitle');
                size = Math.round(wm.size(saved.size)); opacity = Math.round(wm.opacity(saved.opacity));
                common = wm.position(saved.position); remember = stored = true; sync();
            } catch (_) { /* Storage is optional. */ }
        }
        sync();
        return { forPage, attach, refresh: sync, restore, busy: () => loading,
            clearPages: () => { common = { ...getPosition(selected) }; stages = []; selected = 0; positions = []; sync(); },
            dispose: () => { ++loadId; image?.close(); image = null; } };
    }
    return { create };
})();
