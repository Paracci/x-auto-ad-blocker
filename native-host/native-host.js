'use strict';
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { createUpdater } = require('./app-updater');
const HOSTS = new Set(['api.github.com', 'github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
function request(url, headers = {}, redirects = 0, limit = 16 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const target = new URL(url);
        if (target.protocol !== 'https:' || target.port || target.username || target.password || !HOSTS.has(target.hostname) || redirects > 5) { reject(new Error('Untrusted update URL.')); return; }
        const req = https.get(target, { headers: { 'User-Agent': 'Paracci-X-Updater', ...headers }, timeout: 30000 }, response => {
            if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
                response.resume();
                if (!response.headers.location) { reject(new Error('Invalid update redirect.')); return; }
                request(new URL(response.headers.location, target).href, headers, redirects + 1, limit).then(resolve, reject); return;
            }
            if (response.statusCode !== 200) { response.resume(); reject(new Error('GitHub HTTP ' + response.statusCode)); return; }
            let size = 0; const chunks = [];
            response.on('data', chunk => { size += chunk.length; if (size > limit) response.destroy(new Error('Update response is too large.')); else chunks.push(chunk); });
            response.on('error', reject); response.on('end', () => resolve(Buffer.concat(chunks)));
        });
        req.on('timeout', () => req.destroy(new Error('GitHub request timed out.'))); req.on('error', reject);
    });
}
function main() {
    const root = path.resolve(__dirname, '..');
    const updater = createUpdater({ root, request });
    let buffer = Buffer.alloc(0), chain = Promise.resolve();
    function send(data) {
        const bytes = Buffer.from(JSON.stringify(data)); const head = Buffer.alloc(4); head.writeUInt32LE(bytes.length); process.stdout.write(Buffer.concat([head, bytes]));
    }
    async function handle(message) {
        try {
            let result;
            if (message.action === 'check_app_update') result = await updater.check();
            else if (message.action === 'install_app_update') {
                // Native connections are one request per process, so always re-fetch and
                // verify rather than trusting a previous browser-side check.
                const checked = await updater.check();
                if (checked.status !== 'available' || checked.version !== message.version) throw new Error('Check for updates again before installing.');
                result = updater.apply(message.version);
            } else if (message.action === 'ping') result = { status: 'ready', version: JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'))).version, development: fs.existsSync(path.join(root, '.git')) };
            else throw new Error('Unknown update action.');
            send({ ...result, requestId: message.requestId });
        } catch (error) { send({ status: 'error', message: error.message, requestId: message.requestId }); }
    }
    process.stdin.on('data', chunk => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 4) {
            const length = buffer.readUInt32LE(0);
            if (length > 65536) { process.stderr.write('Invalid native message size.\n'); process.exit(1); }
            if (buffer.length < length + 4) break;
            const bytes = buffer.subarray(4, length + 4); buffer = buffer.subarray(length + 4);
            try { const message = JSON.parse(bytes); chain = chain.then(() => handle(message)); }
            catch (_) { send({ status: 'error', message: 'Invalid native message.' }); }
        }
    });
}
module.exports = { main, request };
if (require.main === module) { require('./app-updater').recover(path.resolve(__dirname, '..')); main(); }
