'use strict';
// Applies the real signed artifact to a disposable installation, including its
// full runtime inventory. Never writes to the development checkout/loaded folder.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { verify, install, recover } = require('../native-host/app-updater');
const root = path.resolve(__dirname, '..');
const bytes = fs.readFileSync(path.join(root, 'dist/paracci-update.json'));
const data = verify(bytes, fs.readFileSync(path.join(root, 'native-host/update-public-key.pub')), '1.11.0');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'paracci-x-release-'));
try {
    fs.writeFileSync(path.join(temporary, 'manifest.json'), JSON.stringify({ manifest_version: 3, version: '1.11.0' }));
    fs.writeFileSync(path.join(temporary, 'settings-must-survive.txt'), 'unchanged');
    assert.equal(install(temporary, data).status, 'installed');
    for (const file of data.files) assert.deepEqual(fs.readFileSync(path.join(temporary, file.path)), Buffer.from(file.content, 'base64'));
    assert.equal(fs.readFileSync(path.join(temporary, 'settings-must-survive.txt'), 'utf8'), 'unchanged');
    assert.equal(recover(temporary), false);
    console.log(`Signed ${data.version} artifact installed; all ${data.files.length} files match; unrelated settings survived.`);
} finally {
    const resolved = path.resolve(temporary);
    if (!resolved.startsWith(path.resolve(os.tmpdir()) + path.sep) || !path.basename(resolved).startsWith('paracci-x-release-')) throw new Error('Unexpected temporary path.');
    fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
