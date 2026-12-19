'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { verify, install, recover, allowed, compare, createUpdater, ASSET } = require('../native-host/app-updater');
const pair = crypto.generateKeyPairSync('ed25519');
function fixture(overrides = {}) {
    const manifest = { manifest_version: 3, version: '1.13.0', background: { service_worker: 'src/background/background.js' }, content_scripts: [{ js: ['src/content/content.js'] }] };
    const files = Object.entries({ 'manifest.json': JSON.stringify(manifest), 'src/background/background.js': 'background', 'src/content/content.js': 'content', 'native-host/native-host.js': 'host' }).map(([name, text]) => { const bytes = Buffer.from(text); return { path: name, content: bytes.toString('base64'), sha256: crypto.createHash('sha256').update(bytes).digest('hex') }; });
    return { protocol: 1, repository: 'Paracci/x-auto-ad-blocker', version: '1.13.0', files, ...overrides };
}
function sign(data, key = pair.privateKey) { const bytes = Buffer.from(JSON.stringify(data)); return Buffer.from(JSON.stringify({ payload: bytes.toString('base64'), signature: crypto.sign(null, bytes, key).toString('base64') })); }
function root(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paracci-x-update-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })); fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ manifest_version: 3, version: '1.12.0' })); return dir; }
test('valid signed package, version comparison and immutable trust roots', () => {
    assert.equal(verify(sign(fixture()), pair.publicKey, '1.12.0').version, '1.13.0');
    assert.equal(compare('1.12.10', '1.12.9'), 1);
    for (const name of ['../manifest.json', 'src/../x.js', 'C:/x', 'native-host/app-updater.js', 'native-host/update-public-key.pem', 'native-host/update-public-key.pub', 'native-host/update-bootstrap.js', '.git/config']) assert.equal(allowed(name), false, name);
});
test('reject tampering, foreign signer/repository, downgrade, bad hashes and incomplete package', () => {
    const other = crypto.generateKeyPairSync('ed25519');
    assert.throws(() => verify(sign(fixture(), other.privateKey), pair.publicKey, '1.12.0'), /signature/);
    assert.throws(() => verify(sign(fixture({ repository: 'Other/repo' })), pair.publicKey, '1.12.0'), /Unsupported/);
    assert.throws(() => verify(sign(fixture()), pair.publicKey, '1.13.0'), /Older/);
    const bad = fixture(); bad.files[1].content = Buffer.from('tampered').toString('base64'); assert.throws(() => verify(sign(bad), pair.publicKey, '1.12.0'), /checksum/);
    const missing = fixture(); missing.files.splice(1, 1); assert.throws(() => verify(sign(missing), pair.publicKey, '1.12.0'), /missing/);
    const duplicate = fixture(); duplicate.files.push({ ...duplicate.files[0], path: 'MANIFEST.json' }); assert.throws(() => verify(sign(duplicate), pair.publicKey, '1.12.0'), /Invalid update file/);
});
test('successful manifest-last installation preserves unrelated files', t => {
    const dir = root(t); fs.writeFileSync(path.join(dir, 'user-data.txt'), 'keep'); const order = [];
    install(dir, fixture(), { afterWrite: name => order.push(name) }); assert.equal(order.at(-1), 'manifest.json'); assert.equal(fs.readFileSync(path.join(dir, 'user-data.txt'), 'utf8'), 'keep');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'))).version, '1.13.0');
});
test('failed install restores old manifest and removes new files', t => {
    const dir = root(t); assert.throws(() => install(dir, fixture(), { afterWrite: () => { throw new Error('disk failure'); } }), /disk failure/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'))).version, '1.12.0'); assert.equal(fs.existsSync(path.join(dir, 'src/background/background.js')), false);
});
test('bootstrap recovers interrupted update from its journal', t => {
    const dir = root(t), state = path.join(dir, '.paracci-updater'); fs.mkdirSync(state);
    const original = fs.readFileSync(path.join(dir, 'manifest.json')).toString('base64'); fs.writeFileSync(path.join(dir, 'manifest.json'), '{broken');
    fs.writeFileSync(path.join(state, 'journal.json'), JSON.stringify({ committed: false, files: [{ path: 'manifest.json', previous: original }] }));
    assert.equal(recover(dir), true); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'))).version, '1.12.0');
});
test('development checkouts and extension identity changes are rejected', t => {
    const dir = root(t); fs.mkdirSync(path.join(dir, '.git')); assert.throws(() => install(dir, fixture()), /Development checkout/); fs.rmdirSync(path.join(dir, '.git'));
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version: '1.12.0', key: 'existing' })); assert.throws(() => install(dir, fixture()), /identity/);
});
test('GitHub candidate is verified and pinned to release URL/version', async t => {
    const dir = root(t); let foreign = false;
    const updater = createUpdater({ root: dir, publicKey: pair.publicKey, request: async url => url.includes('/releases/latest') ? Buffer.from(JSON.stringify({ tag_name: 'v1.13.0', assets: [{ name: ASSET, browser_download_url: foreign ? 'https://evil.test/update' : `https://github.com/Paracci/x-auto-ad-blocker/releases/download/v1.13.0/${ASSET}` }] })) : sign(fixture()) });
    assert.equal((await updater.check()).status, 'available'); foreign = true; await assert.rejects(updater.check(), /Unexpected/); assert.throws(() => updater.apply('1.13.0'), /Check/);
});
