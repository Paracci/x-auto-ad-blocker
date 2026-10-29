'use strict';
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]); }
for (const file of ['src', 'native-host', 'scripts', 'test'].flatMap(walk).filter(f => /\.(?:js|mjs)$/.test(f))) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
const manifest = JSON.parse(fs.readFileSync('manifest.json'));
for (const file of [manifest.background.service_worker, manifest.action.default_popup, ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap(c => c.js)]) if (!fs.existsSync(file)) throw new Error('Missing manifest resource: ' + file);
console.log('JavaScript syntax and manifest resources passed.');
