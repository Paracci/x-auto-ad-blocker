/* global XPostModel */
'use strict';
var XPostRenderer = (() => {
    const WIDTH = 1080, PAD = 32, X = 132, BODY = 916, LINE = 42;
    const palettes = { dark: { bg: '#000000', text: '#e7e9ea', sub: '#71767b', border: '#2f3336', media: '#10171d' }, light: { bg: '#ffffff', text: '#0f1419', sub: '#536471', border: '#cfd9de', media: '#eff3f4' }, dim: { bg: '#15202b', text: '#f7f9f9', sub: '#8b98a5', border: '#38444d', media: '#1e2c3a' } };
    function font(ctx, size = 30, weight = '') { ctx.font = `${weight} ${size}px Arial, "Segoe UI Emoji", sans-serif`.trim(); }
    function lines(ctx, text, width = BODY) {
        const result = [];
        const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
        for (const paragraph of String(text || '').split('\n')) {
            let line = '';
            for (const { segment } of segmenter.segment(paragraph)) {
                if (line && ctx.measureText(line + segment).width > width) { result.push(line); line = ''; }
                line += segment;
            }
            result.push(line);
        }
        return result;
    }
    function fit(ctx, text, width) {
        const chars = [...String(text || '')];
        while (chars.length && ctx.measureText(chars.join('')).width > width) { chars.pop(); }
        return chars.join('') + (chars.length < [...String(text || '')].length ? '…' : '');
    }
    function layout(posts, assets, options) {
        const measure = document.createElement('canvas').getContext('2d'); font(measure);
        const limit = options.maxHeight - PAD * 2;
        const pages = []; let page = { height: PAD, fragments: [] };
        function append(fragment) {
            if (page.fragments.length && page.height + fragment.height > options.maxHeight - PAD) { pages.push(page); page = { height: PAD, fragments: [] }; }
            fragment.y = page.height; page.fragments.push(fragment); page.height += fragment.height;
        }
        posts.forEach(post => {
            const text = lines(measure, post.text);
            if (!post.text) text.length = 0;
            if (post.quote) { text.push(''); text.push(...lines(measure, '↳ ' + post.quote)); }
            const media = options.media ? post.media.map((m, i) => ({ ...m, ...assets.get(`${post.id}:${i}`) })) : [];
            const grid = XPostModel.mediaGrid(media, BODY);
            // Each unit is a line or a complete media row; page breaks never cut a photo.
            const units = text.map(text => ({ type: 'line', text, height: LINE }));
            const rows = new Map();
            grid.cells.forEach(cell => { if (!rows.has(cell.y)) rows.set(cell.y, []); rows.get(cell.y).push(cell); });
            for (const cells of rows.values()) units.push({ type: 'media', cells, height: cells[0].height + 12 });
            const footer = (options.stats ? 56 : 0) + (options.source ? 36 : 0) + 28;
            const fullHeight = 94 + units.reduce((s, u) => s + u.height, 0) + footer;
            if (fullHeight <= limit) { append({ post, media, units, height: Math.max(150, fullHeight), continued: false, last: true }); return; }
            let chunk = [], height = 94, continued = false;
            for (const unit of units) {
                if (height + unit.height + footer > limit && chunk.length) {
                    append({ post, media, units: chunk, height: height + 28, continued, last: false });
                    continued = true; chunk = []; height = 94;
                }
                chunk.push(unit); height += unit.height;
            }
            append({ post, media, units: chunk, height: height + footer, continued, last: true });
        });
        if (page.fragments.length) pages.push(page);
        pages.forEach(p => { p.height = Math.max(220, Math.min(options.maxHeight, Math.ceil((p.height + PAD) / 2) * 2)); });
        return pages;
    }
    function contain(ctx, source, x, y, w, h) {
        const sw = source.videoWidth || source.naturalWidth || source.width, sh = source.videoHeight || source.naturalHeight || source.height;
        if (!sw || !sh) return;
        const scale = Math.min(w / sw, h / sh); const dw = sw * scale, dh = sh * scale;
        ctx.drawImage(source, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    }
    const paths = [
        'M3 10c0-4 3-7 7-7h4c4 0 7 3 7 7s-3 7-7 7l-5 4v-4c-4 0-6-3-6-7z',
        'M4 7h14l-4-4M20 17H6l4 4M20 17V8M4 7v9',
        'M12 21 3 12C-3 4 7 0 12 6c5-6 15-2 9 6l-9 9z',
        'M5 3h14v19l-7-5-7 5V3z'
    ];
    function render(canvas, page, assets, options, moving = false, frames = null) {
        if (canvas.width !== WIDTH) canvas.width = WIDTH;
        if (canvas.height !== page.height) canvas.height = page.height;
        const ctx = canvas.getContext('2d'), p = palettes[options.theme] || palettes.dark;
        ctx.fillStyle = p.bg; ctx.fillRect(0, 0, WIDTH, page.height); ctx.textBaseline = 'top';
        for (let index = 0; index < page.fragments.length; index++) {
            const f = page.fragments[index], post = f.post, y = f.y;
            if (index) { ctx.strokeStyle = p.border; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PAD, y - 1); ctx.lineTo(WIDTH - PAD, y - 1); ctx.stroke(); }
            if (page.fragments.length > 1) { ctx.fillStyle = p.border; ctx.fillRect(66, y + 74, 3, Math.max(0, f.height - 86)); }
            ctx.save(); ctx.beginPath(); ctx.arc(68, y + 36, 36, 0, Math.PI * 2); ctx.clip();
            const avatar = assets.get(`${post.id}:avatar`);
            ctx.fillStyle = p.media; ctx.fillRect(32, y, 72, 72);
            if (avatar) contain(ctx, avatar, 32, y, 72, 72);
            else { font(ctx, 30, 'bold'); ctx.fillStyle = p.text; ctx.fillText(post.name.slice(0, 1), 56, y + 19); }
            ctx.restore();
            font(ctx, 30, 'bold'); ctx.fillStyle = p.text;
            const name = fit(ctx, post.name, BODY - 80); ctx.fillText(name, X, y + 2);
            if (post.verified) { const bx = X + ctx.measureText(name).width + 22; ctx.fillStyle = '#1d9bf0'; ctx.beginPath(); ctx.arc(bx, y + 19, 13, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx - 6, y + 18); ctx.lineTo(bx - 1, y + 23); ctx.lineTo(bx + 7, y + 14); ctx.stroke(); }
            font(ctx, 24); ctx.fillStyle = p.sub;
            let date = post.dateLabel;
            if (post.date) { try { date = new Date(post.date).toLocaleString(options.lang || 'en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (_) {} }
            ctx.fillText(fit(ctx, `${post.handle} · ${date}${f.continued ? ' · ↳' : ''}`, BODY), X, y + 45);
            let cy = y + 94;
            for (const unit of f.units) {
                if (unit.type === 'line') { font(ctx); ctx.fillStyle = p.text; ctx.direction = /^[\s]*[\u0590-\u08ff]/.test(unit.text) ? 'rtl' : 'ltr'; ctx.textAlign = ctx.direction === 'rtl' ? 'right' : 'left'; ctx.fillText(unit.text, ctx.direction === 'rtl' ? X + BODY : X, cy); ctx.textAlign = 'left'; ctx.direction = 'ltr'; }
                else for (const cell of unit.cells) {
                    const media = f.media[cell.index], source = moving && media.video
                        ? frames?.has(media.video) ? frames.get(media.video) : media.video : media.image || media.video;
                    ctx.save(); ctx.beginPath(); ctx.roundRect(X + cell.x, cy, cell.width, cell.height, 18); ctx.clip(); ctx.fillStyle = p.media; ctx.fillRect(X + cell.x, cy, cell.width, cell.height);
                    if (source) contain(ctx, source, X + cell.x, cy, cell.width, cell.height);
                    ctx.restore();
                    if (!moving && media.type !== 'image') { ctx.fillStyle = '#000b'; ctx.fillRect(X + cell.x + 12, cy + 12, 96, 34); font(ctx, 20, 'bold'); ctx.fillStyle = '#fff'; ctx.fillText(media.type === 'gif' ? 'GIF' : 'VIDEO', X + cell.x + 22, cy + 19); }
                }
                cy += unit.height;
            }
            if (f.last && options.stats) {
                cy += 12;
                (post.stats || ['0', '0', '0', '0']).forEach((count, i) => {
                    ctx.save(); ctx.translate(X + i * 222, cy); ctx.strokeStyle = p.sub; ctx.lineWidth = 1.7; ctx.stroke(new Path2D(paths[i])); ctx.restore();
                    font(ctx, 24); ctx.fillStyle = p.sub; ctx.fillText(fit(ctx, count, 160), X + i * 222 + 34, cy);
                }); cy += 44;
            }
            if (f.last && options.source) { font(ctx, 19); ctx.fillStyle = p.sub; ctx.fillText(post.url.replace('https://', ''), X, cy + 8); }
        }
        const mark = options.watermark;
        if (mark?.image) {
            const rect = XWatermark.geometry(canvas.width, canvas.height, mark.image.width, mark.image.height, mark.size, mark.position);
            if (rect) {
                ctx.save(); ctx.globalAlpha = XWatermark.opacity(mark.opacity) / 100;
                ctx.drawImage(mark.image, rect.x, rect.y, rect.width, rect.height); ctx.restore();
            }
        }
    }
    return { layout, render, lines, WIDTH };
})();
