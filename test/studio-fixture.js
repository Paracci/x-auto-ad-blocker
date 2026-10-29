/* Explicitly synthetic content and media. Loaded only by studio-server.js. */
'use strict';
const originalFetch = window.fetch.bind(window);
const fixtureMedia = new Map();
const fixtureReady = (async () => {
    for (const [id, width, height, color] of [['avatar', 96, 96, '#1d9bf0'], ['one', 1600, 900, '#285e78'], ['two', 900, 1600, '#614b87'], ['three', 1200, 1200, '#34765c'], ['four', 1600, 700, '#92563d']]) {
        const c = document.createElement('canvas'); c.width = width; c.height = height; const ctx = c.getContext('2d'); ctx.fillStyle = color; ctx.fillRect(0, 0, width, height); ctx.font = 'bold 60px Arial'; ctx.fillStyle = '#fff'; ctx.fillText(id.toUpperCase(), 30, 90);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.strokeRect(12, 12, width - 24, height - 24);
        fixtureMedia.set(`https://pbs.twimg.com/media/${id}?format=png&name=orig`, await new Promise(resolve => c.toBlob(resolve)));
    }
    const c = document.createElement('canvas'); c.width = 640; c.height = 360;
    const ctx = c.getContext('2d'), stream = c.captureStream(15), chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const finished = new Promise(resolve => { recorder.ondataavailable = e => chunks.push(e.data); recorder.onstop = resolve; }); recorder.start();
    for (let frame = 0; frame < 18; frame++) {
        ctx.fillStyle = frame % 2 ? '#1d9bf0' : '#ed8b35'; ctx.fillRect(0, 0, 640, 360); ctx.fillStyle = '#fff'; ctx.font = 'bold 52px Arial'; ctx.fillText(`MOTION ${frame}`, 32, 180); await new Promise(r => setTimeout(r, 70));
    }
    recorder.stop(); await finished; stream.getTracks().forEach(t => t.stop());
    fixtureMedia.set('https://video.twimg.com/fixture.mp4', new Blob(chunks, { type: 'video/webm' }));
})();
window.fetch = async (url, options) => { await fixtureReady; return fixtureMedia.has(String(url)) ? new Response(fixtureMedia.get(String(url))) : originalFetch(url, options); };
const photo = id => ({ type: 'image', url: `https://pbs.twimg.com/media/${id}?format=png&name=orig` });
const fixturePosts = [
    { id: '1001', name: 'Test Kullanıcısı', handle: '@test', verified: true, text: 'Sentetik çoklu görsel testi 🚀\nDört farklı oran; hiçbir kenar kırpılmamalı.', media: ['one', 'two', 'three', 'four'].map(photo) },
    { id: '1002', name: 'Konuşmacı A', handle: '@alice', verified: true, text: 'Bu bir konuşma görünümü testi. Türkçe karakterler: ı İ ş Ş ğ Ğ ü Ü ö Ö ç Ç.', media: [] },
    { id: '1003', name: 'Konuşmacı B', handle: '@bob', text: 'Yanıtlardaki fotoğraflar da kartın içinde, oranları korunarak yer alır.', media: [photo('one')] },
    { id: '1004', name: 'Hareketli medya', handle: '@motion', text: 'GIF / video hareketi testi. Sayaç ve arka plan renkleri değişmeli.', media: [{ type: 'gif', url: 'https://video.twimg.com/fixture.mp4' }] },
    { id: '1005', name: 'Uzun içerik', handle: '@long', text: ('Uzun bir konuşma satırı, okunabilir boyutta yeni sayfalara bölünür. 中文 日本語 👩‍💻\n').repeat(100), media: [photo('two')] }
].map(p => ({ ...p, avatar: `https://pbs.twimg.com/media/avatar?format=png&name=orig`, date: '2026-10-29T09:00:00Z', dateLabel: '29 Eki', url: `https://x.com/${p.handle.slice(1)}/status/${p.id}`, stats: ['2', '3', '13', '1'] }));
window.chrome = {
    i18n: { getUILanguage: () => 'tr' },
    storage: { local: { get: (key, cb) => cb?.({ userLang: 'tr' }) }, session: { get: async key => { await fixtureReady; return { [key]: { posts: fixturePosts, anchor: '1001', createdAt: Date.now() } }; } } },
    runtime: { sendMessage: async () => ({ ok: false }) }
};
// The browser connector cannot retrieve blob downloads. Archive synthetic QA
// outputs to this loopback-only server, without exposing any extension/session data.
document.addEventListener('click', e => {
    const link = e.target.closest('#files a, [data-page-png]');
    if (!link?.download) return;
    e.preventDefault(); link.dataset.fixtureClicks = String(Number(link.dataset.fixtureClicks || 0) + 1);
    void originalFetch(link.href).then(r => r.blob()).then(blob => originalFetch('/qa-artifact/' + link.download, { method: 'POST', body: blob })).then(r => { link.dataset.archived = r.ok ? 'yes' : 'error'; });
}, true);
