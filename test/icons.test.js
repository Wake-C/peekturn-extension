import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ICON_PATHS, PHOSPHOR_VIEWBOX, icon } from '../src/icons.js';

test('all icons in src/icons.js use official Phosphor 256x256 pre-outlined geometry and Regular+Fill pairs', () => {
  assert.equal(PHOSPHOR_VIEWBOX, '0 0 256 256');
  const keys = Object.keys(ICON_PATHS);
  assert.ok(keys.length >= 25, `Expected full Phosphor icon inventory, got ${keys.length}`);

  const requiredPairs = [
    ['speaker', 'speakerFill'],
    ['stop', 'stopFill'],
    ['play', 'playFill'],
    ['follow', 'followFill'],
    ['captions', 'captionsFill'],
    ['settings', 'settingsFill'],
    ['sparkle', 'sparkleFill'],
    ['bookOpen', 'bookOpenFill'],
  ];
  for (const [reg, fill] of requiredPairs) {
    assert.ok(Array.isArray(ICON_PATHS[reg]) && ICON_PATHS[reg].length > 0, `Missing regular icon: ${reg}`);
    assert.ok(Array.isArray(ICON_PATHS[fill]) && ICON_PATHS[fill].length > 0, `Missing fill icon: ${fill}`);
    assert.notDeepEqual(ICON_PATHS[reg], ICON_PATHS[fill], `Regular and fill paths must differ for ${reg}`);
  }

  // Exercise SVG creation with a minimal mock document.
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElementNS(ns, tag) {
      const attrs = new Map();
      const children = [];
      return {
        ns,
        tag,
        attrs,
        children,
        setAttribute(k, v) { attrs.set(k, v); },
        getAttribute(k) { return attrs.get(k); },
        append(child) { children.push(child); },
      };
    },
  };
  try {
    for (const key of keys) {
      const svg = icon(key);
      assert.equal(svg.getAttribute('viewBox'), '0 0 256 256');
      assert.equal(svg.getAttribute('fill'), 'currentColor');
      assert.equal(svg.getAttribute('stroke'), undefined);
      assert.ok(svg.children.length > 0, `Icon ${key} should have at least one path`);
      for (const path of svg.children) {
        assert.ok(path.getAttribute('d').length > 10, `Icon ${key} path data unexpectedly short`);
      }
    }
    assert.throws(() => icon('nonexistent-icon'), /Unknown Phosphor icon/);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('inline SVGs across extension pages use Phosphor 256x256 viewBox and MIT license is bundled', () => {
  const license = fs.readFileSync(new URL('../licenses/LICENSE-Phosphor.txt', import.meta.url), 'utf8');
  assert.match(license, /MIT License/);
  assert.match(license, /Phosphor Icons/);

  const notice = fs.readFileSync(new URL('../NOTICE', import.meta.url), 'utf8');
  assert.match(notice, /Phosphor Icons/);
  assert.doesNotMatch(notice, /Lucide/);

  for (const rel of ['../popup.html', '../options.html', '../src/options.css']) {
    const content = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    const viewBoxes = [...content.matchAll(/viewBox=['"]([^'"]+)['"]/g)].map(m => m[1]);
    assert.ok(viewBoxes.length > 0, `Expected Phosphor SVG in ${rel}`);
    for (const vb of viewBoxes) {
      assert.equal(vb, '0 0 256 256', `Found non-Phosphor viewBox "${vb}" in ${rel}`);
    }
  }
});
