/**
 * The website stays static and up to date: public/ is what `npm run build` makes from src/ and the legal drafts
 * in legal/; no page runs a script or sends a form; nothing is
 * loaded from another address, and nothing reaches the app's server. Links out are plain links, to https pages only.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { build, fonts, OUT, wellKnown } from './build.ts';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const built = build();
const files = walk(OUT).map((f) => relative(OUT, f));
const pages = [...built.keys()].filter((f) => f.endsWith('.html'));

describe('the website', () => {
  it('is what npm run build makes, file for file', () => {
    assert.deepEqual([...files].sort(), [...built.keys(), ...fonts().keys()].sort(), 'run npm run build');
    for (const [path, text] of built) assert.equal(readFileSync(join(OUT, path), 'utf8'), text, `${path}: run npm run build`);
    for (const [path, bytes] of fonts()) assert.ok(readFileSync(join(OUT, path)).equals(bytes), `${path}: run npm run build`);
  });

  it('has its pages: home, help, account deletion, terms, privacy, standards, not found', () => {
    for (const p of ['index.html', '404.html', 'support/index.html', 'delete-account/index.html', 'terms/index.html', 'privacy/index.html', 'community-standards/index.html'])
      assert.ok(built.has(p), p);
  });

  it('runs no script and sends no form', () => {
    for (const page of pages) {
      const html = built.get(page)!;
      assert.doesNotMatch(html, /<script|<form|<iframe|<object|<embed/i, page);
      assert.doesNotMatch(html, /\son[a-z]+=/i, page);
      assert.doesNotMatch(html, /javascript:/i, page);
      assert.doesNotMatch(html, /\sstyle=/i, page);
    }
  });

  it('loads nothing from anywhere else, and never the app server', () => {
    for (const [name, body] of built) {
      if (!/\.(html|css|svg)$/.test(name)) continue;
      // What a page loads: src, srcset, a <link>'s href, CSS url() and @import. Only its own files.
      const loads = [
        ...[...body.matchAll(/\s(?:src|srcset)="([^"]+)"/g)].map((m) => m[1]!),
        ...[...body.matchAll(/<link[^>]*\shref="([^"]+)"/g)].map((m) => m[1]!),
        ...[...body.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]!),
      ];
      // A reference inside the same file, such as the logo's url(#g0) gradients, loads nothing.
      for (const url of loads) assert.match(url, /^(\/[a-z0-9./-]*|#[a-z0-9_-]+)$/i, `${name} loads ${url}`);
      assert.doesNotMatch(body, /@import/, name);
      assert.doesNotMatch(body, /api\.consolas\.app/, name);
      // A link out is a plain https link a person follows.
      for (const m of body.matchAll(/\shref="([^"]+)"/g)) assert.match(m[1]!, /^(\/|#|mailto:support@consolas\.app|https:\/\/)/, `${name} links to ${m[1]}`);
    }
  });

  it('keeps only the public text in legal/: no status line, no notes for the lawyer', () => {
    for (const name of readdirSync(join(import.meta.dirname, '..', 'legal'))) {
      const md = readFileSync(join(import.meta.dirname, '..', 'legal', name), 'utf8');
      assert.doesNotMatch(md, /Open questions for the lawyer|For the lawyer|not to be published|Draft for legal review/i, name);
    }
  });

  it('shows every legal page as published: dated, with no draft banner, blank or notes for the lawyer', () => {
    for (const p of ['terms/index.html', 'privacy/index.html', 'community-standards/index.html']) {
      const html = built.get(p)!;
      assert.match(html, /Last updated \d{1,2} [A-Z][a-z]+ \d{4}\./, p);
      assert.doesNotMatch(html, /class="draft"|not in force|Open questions for the lawyer|not to be published/i, p);
      assert.doesNotMatch(html.replace(/<[^>]*>/g, ''), /\[[^\]]*\]/, p);
    }
  });

  it('makes the passkey files only once their values exist, for the release app alone', () => {
    assert.equal(wellKnown({ android_cert_sha256: [], apple_team_id: null }).size, 0);
    const print = Array.from({ length: 32 }, () => 'AB').join(':');
    const both = wellKnown({ android_cert_sha256: [print], apple_team_id: 'ABCDE12345' });
    const links = JSON.parse(both.get('.well-known/assetlinks.json')!);
    assert.deepEqual(links[0].relation, ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds']);
    assert.equal(links[0].target.package_name, 'app.consolas');
    assert.deepEqual(JSON.parse(both.get('.well-known/apple-app-site-association')!), { webcredentials: { apps: ['ABCDE12345.app.consolas'] } });
    for (const bad of [{ android_cert_sha256: ['ab:cd'] }, { apple_team_id: 'short' }]) assert.throws(() => wellKnown(bad));
    assert.match(built.get('_headers')!, /\/\.well-known\/apple-app-site-association\n {2}Content-Type: application\/json/);
  });

  it('says so in its headers: nothing but its own files, never framed, HTTPS only', () => {
    const headers = built.get('_headers')!;
    assert.match(headers, /default-src 'none'/);
    assert.match(headers, /frame-ancestors 'none'/);
    assert.match(headers, /X-Content-Type-Options: nosniff/);
    assert.match(headers, /Strict-Transport-Security: max-age=31536000/);
  });
});
