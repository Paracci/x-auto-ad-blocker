'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { verify, allowed } = require('../native-host/app-updater');
const root = path.resolve(__dirname, '..');
const keyFile = process.env.PARACCI_UPDATE_SIGNING_KEY;
if (!keyFile) throw new Error('Set PARACCI_UPDATE_SIGNING_KEY to the private Ed25519 PEM outside this repository.');
const key = crypto.createPrivateKey(fs.readFileSync(keyFile));
const publicKey = fs.readFileSync(path.join(root, 'native-host/update-public-key.pem'));
if (crypto.createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== crypto.createPublicKey(publicKey).export({ type: 'spki', format: 'pem' })) throw new Error('Signing key does not match the installed trust root.');
function walk(name) {
    const target = path.join(root, name);
    if (fs.lstatSync(target).isSymbolicLink()) throw new Error('Cannot publish symbolic links.');
    return fs.statSync(target).isDirectory() ? fs.readdirSync(target).sort().flatMap(n => walk(name + '/' + n)) : [name];
}
const names = ['manifest.json', ...['src', '_locales', 'icons'].flatMap(walk), 'native-host/native-host.js'];
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')));
const files = names.map(name => {
    if (!allowed(name)) throw new Error('Unexpected release path: ' + name);
    const bytes = fs.readFileSync(path.join(root, name));
    return { path: name, content: bytes.toString('base64'), sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
});
const payload = Buffer.from(JSON.stringify({ protocol: 1, repository: 'Paracci/x-auto-ad-blocker', version: manifest.version, files }));
const envelope = Buffer.from(JSON.stringify({ payload: payload.toString('base64'), signature: crypto.sign(null, payload, key).toString('base64') }));
verify(envelope, publicKey, '0.0.0');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true }); fs.writeFileSync(path.join(root, 'dist/paracci-update.json'), envelope);
console.log('Verified signed package: ' + manifest.version + ', ' + files.length + ' files, ' + envelope.length + ' bytes.');
