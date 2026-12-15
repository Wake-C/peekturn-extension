#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

if (manifest.version !== pkg.version) {
  throw new Error(`Version mismatch: manifest.json (${manifest.version}) !== package.json (${pkg.version})`);
}

const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });
const outFile = path.join(distDir, `peekturn-extension-${manifest.version}.zip`);
if (fs.existsSync(outFile)) fs.unlinkSync(outFile);

const allowlist = [
  'manifest.json',
  'popup.html',
  'options.html',
  'LICENSE',
  'NOTICE',
  'icons',
  'licenses',
  'src'
];

execFileSync('zip', ['-r', '-X', outFile, ...allowlist, '-x', '*.DS_Store'], {
  cwd: root,
  stdio: 'inherit'
});

const stat = fs.statSync(outFile);
console.log(`Built ${path.relative(root, outFile)} (${(stat.size / 1024).toFixed(1)} KB)`);
