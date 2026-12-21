/* Synthetic UI QA only. No X session, extension privileges or external data. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && /^\/qa-artifact\/x_\d+_\d+\.(png|mp4|webm)$/.test(url.pathname) && req.headers.origin === 'http://127.0.0.1:8766') {
        const chunks = []; let size = 0;
        req.on('data', chunk => { size += chunk.length; if (size > 100 * 1024 * 1024) req.destroy(); else chunks.push(chunk); });
        req.on('end', () => { fs.mkdirSync(path.join(root, 'test-output'), { recursive: true }); const file = path.join(root, 'test-output', path.basename(url.pathname)); fs.writeFileSync(file, Buffer.concat(chunks)); res.writeHead(200).end('saved'); }); return;
    }
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    let filename = decodeURIComponent(url.pathname);
    if (filename === '/') filename = '/src/export/export.html';
    const target = path.resolve(root, '.' + filename);
    if (!target.startsWith(root + path.sep) || !/^(?:src|test)[\\/]/.test(path.relative(root, target)) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { res.writeHead(404).end(); return; }
    let bytes = fs.readFileSync(target);
    if (filename === '/src/export/export.html') bytes = Buffer.from(bytes.toString().replace('<script src="../i18n/translations.js">', '<script src="/test/studio-fixture.js"></script><script src="../i18n/translations.js">'));
    if (filename === '/src/export/export.html' && url.searchParams.has('watermark-qa')) {
        bytes = Buffer.from(bytes.toString().replace('<script src="/test/studio-fixture.js">', '<script src="/test/watermark-qa.js"></script><script src="/test/studio-fixture.js">'));
    }
    res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' })[path.extname(target)] || 'application/octet-stream');
    res.end(bytes);
});
server.listen(8766, '127.0.0.1', () => console.log('Synthetic Post Studio QA: http://127.0.0.1:8766/src/export/export.html?id=11111111-1111-1111-1111-111111111111'));
