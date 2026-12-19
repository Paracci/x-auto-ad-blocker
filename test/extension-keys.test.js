'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { createUpdater } = require('../native-host/app-updater');
const root = path.resolve(__dirname, '..');

test('packaged extension files contain no PEM files', () => {
    function check(directory) {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const file = path.join(directory, entry.name);
            if (entry.isDirectory()) check(file);
            else assert.doesNotMatch(entry.name, /\.pem$/i, file);
        }
    }
    for (const dir of ['native-host', 'src', 'icons', '_locales']) check(path.join(root, dir));
});

test('updater loads the pinned Ed25519 public key from the packaged file', () => {
    const pem = fs.readFileSync(path.join(root, 'native-host/update-public-key.pub'), 'utf8');
    assert.match(pem, /^-----BEGIN PUBLIC KEY-----/);
    assert.equal(crypto.createPublicKey(pem).asymmetricKeyType, 'ed25519');
    assert.equal(typeof createUpdater({ root, request: async () => {} }).check, 'function');
});
