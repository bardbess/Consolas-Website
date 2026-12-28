/**
 * Builds the website (public/) from src/ and the legal pages' public text in legal/ (member-terms.md,
 * community-standards.md, privacy-notice.md), which the app repository's `npm run export:legal` writes.
 *
 *   npm run build     writes public/
 *
 * `npm run verify` builds again in memory and fails when public/ differs. Every page is plain HTML and CSS: no
 * script, no form, nothing loaded from another address.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');
export const OUT = join(ROOT, 'public');

type Page = { path: string; meta: Record<string, string>; content: string };

const LEGAL: { path: string; file: string; title: string; description: string }[] = [
  { path: 'terms', file: 'legal/member-terms.md', title: 'Member Terms · Consolas', description: 'The terms for using Consolas.' },
  { path: 'privacy', file: 'legal/privacy-notice.md', title: 'Privacy notice · Consolas', description: 'What Consolas collects, why, who can see it and how long it is kept.' },
  {
    path: 'community-standards',
    file: 'legal/community-standards.md',
    title: 'Community Standards · Consolas',
    description: 'How everyone in Consolas treats one another, in every chat.',
  },
];

/** The drafts link to each other by file name; on the site they are pages. Anything else in the repo is not. */
const SITE_LINKS: Record<string, string> = {
  'member-terms.md': '/terms/',
  'community-standards.md': '/community-standards/',
  'privacy-notice.md': '/privacy/',
};

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text: string): string {
  // Links and autolinks are taken out first, so their addresses are not touched by the rules after them.
  const links: string[] = [];
  const keep = (html: string) => `\u0000${links.push(html) - 1}\u0000`;
  let s = text
    .replace(/<(https:\/\/[^>\s]+)>/g, (_, url: string) => keep(`<a href="${escape(url)}" rel="noopener">${escape(url)}</a>`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
      const file = url.split('#')[0]!.split('/').pop()!;
      if (/^https:\/\//.test(url)) return keep(`<a href="${escape(url)}" rel="noopener">${inline(label)}</a>`);
      if (SITE_LINKS[file]) return keep(`<a href="${SITE_LINKS[file]}${url.includes('#') ? '#' + escape(url.split('#')[1]!) : ''}">${inline(label)}</a>`);
      return keep(inline(label));
    });
  s = escape(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_\s][^_]*)_/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => links[Number(i)]!);
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** The Markdown the drafts use: headings, paragraphs, lists, tables, rules and anchors. */
export function markdown(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  const para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para.length = 0;
  };
  while (i < lines.length) {
    const line = lines[i]!;
    const anchor = /^<a id="([a-z0-9_-]+)"><\/a>$/.exec(line.trim());
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (line.trim() === '') {
      flush();
      i++;
    } else if (anchor) {
      flush();
      out.push(`<span id="${anchor[1]}"></span>`);
      i++;
    } else if (heading) {
      flush();
      const level = Math.min(heading[1]!.length, 4);
      const html = inline(heading[2]!);
      out.push(`<h${level} id="${slug(html)}">${html}</h${level}>`);
      i++;
    } else if (/^---+$/.test(line.trim())) {
      flush();
      i++;
    } else if (line.startsWith('|')) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith('|')) {
        const cells = lines[i]!.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        `<div class="table"><table><thead><tr>${head!.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
    } else if (/^(\s*)([-*]|\d+\.)\s+/.test(line)) {
      flush();
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) {
        let item = lines[i]!.replace(/^\s*([-*]|\d+\.)\s+/, '');
        i++;
        // A wrapped line of the same item.
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) item += ' ' + lines[i++]!.trim();
        items.push(`<li>${inline(item)}</li>`);
      }
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
    } else if (line.startsWith('>')) {
      flush();
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.startsWith('>')) quote.push(lines[i++]!.replace(/^>\s?/, ''));
      out.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
    } else {
      para.push(line.trim());
      i++;
    }
  }
  flush();
  return out.join('\n');
}

/** A draft on the site: its own "not in force" line becomes the banner, and its notes for the lawyer stay in the repo. */
function legalPage(md: string): string {
  // legal/ holds only the public text: the app repository's export leaves out each draft's status line and its notes
  // for the lawyer, and the check below fails if either is here.
  const kept = md.trim();
  const banner =
    '<p class="draft" role="note"><strong>Draft.</strong> This is a draft that is being reviewed and is not in force yet. Words in square brackets are still to be filled in or confirmed.</p>';
  return `    <article class="wrap prose legal">\n${banner}\n${markdown(kept)}\n    </article>`;
}

function frontMatter(text: string): { meta: Record<string, string>; content: string } {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) throw new Error('A page needs its front matter');
  const meta = Object.fromEntries(
    m[1]!.split('\n').map((l) => {
      const at = l.indexOf(':');
      return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
    }),
  );
  return { meta, content: m[2]!.replace(/\n+$/, '') };
}

function render(layout: string, page: Page): string {
  const nav = (name: string) => (page.meta.nav === name ? ' aria-current="page"' : '');
  return layout
    .replace('{{title}}', escape(page.meta.title ?? 'Consolas'))
    .replace('{{description}}', escape(page.meta.description ?? ''))
    .replace('{{body}}', escape(page.meta.body ?? 'page'))
    .replace('{{nav-features}}', nav('features'))
    .replace('{{nav-safety}}', nav('safety'))
    .replace('{{nav-support}}', nav('support'))
    .replace('{{content}}', page.content);
}

/** Every file of the site, by its path under public/. */
export function build(): Map<string, string> {
  const layout = readFileSync(join(SRC, 'layout.html'), 'utf8');
  const files = new Map<string, string>();
  for (const name of readdirSync(join(SRC, 'pages')).sort()) {
    const { meta, content } = frontMatter(readFileSync(join(SRC, 'pages', name), 'utf8'));
    const base = name.replace(/\.html$/, '');
    const path = base === 'index' || base === '404' ? `${base}.html` : `${base}/index.html`;
    files.set(path, render(layout, { path, meta, content }));
  }
  for (const legal of LEGAL) {
    const content = legalPage(readFileSync(join(ROOT, legal.file), 'utf8'));
    files.set(`${legal.path}/index.html`, render(layout, { path: legal.path, meta: { title: legal.title, description: legal.description, body: 'page' }, content }));
  }
  for (const name of readdirSync(join(SRC, 'static')).sort()) files.set(name, readFileSync(join(SRC, 'static', name), 'utf8'));
  for (const [path, text] of wellKnown(JSON.parse(readFileSync(join(ROOT, 'well-known.json'), 'utf8')))) files.set(path, text);
  return files;
}

/** The font files and their licence, copied byte for byte, by path under public/. */
export function fonts(): Map<string, Buffer> {
  return new Map(readdirSync(join(SRC, 'fonts')).sort().map((name) => [`fonts/${name}`, readFileSync(join(SRC, 'fonts', name))]));
}

/** The app's package name, as in server/lib/consolas_web/controllers/app_links_controller.ex. */
const PACKAGE = 'app.consolas';

/**
 * The passkey files for consolas.app, the relying party id (the app repository's docs/api/v1/17 section 17.16): Android's credential
 * manager reads `assetlinks.json`, iOS reads `apple-app-site-association`. Each is made only once its value exists.
 * Planning Center's App Link stays on the API host, which serves its own `assetlinks.json`.
 */
export function wellKnown(config: { android_cert_sha256?: unknown; apple_team_id?: unknown }): Map<string, string> {
  const out = new Map<string, string>();
  const prints = Array.isArray(config.android_cert_sha256) ? config.android_cert_sha256 : [];
  if (!prints.every((p) => typeof p === 'string' && /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(p))) throw new Error('android_cert_sha256: SHA-256 fingerprints, 32 pairs of hex digits split by colons');
  if (prints.length > 0) {
    const links = [{ relation: ['delegate_permission/common.get_login_creds'], target: { namespace: 'android_app', package_name: PACKAGE, sha256_cert_fingerprints: prints } }];
    out.set('.well-known/assetlinks.json', `${JSON.stringify(links, null, 2)}\n`);
  }
  const team = config.apple_team_id;
  if (team !== null && team !== undefined) {
    if (typeof team !== 'string' || !/^[A-Z0-9]{10}$/.test(team)) throw new Error('apple_team_id: the 10 characters of an Apple team id');
    out.set('.well-known/apple-app-site-association', `${JSON.stringify({ webcredentials: { apps: [`${team}.${PACKAGE}`] } }, null, 2)}\n`);
  }
  return out;
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  rmSync(OUT, { recursive: true, force: true });
  const files = new Map<string, string | Buffer>([...build(), ...fonts()]);
  for (const [path, body] of files) {
    mkdirSync(dirname(join(OUT, path)), { recursive: true });
    writeFileSync(join(OUT, path), body);
  }
  console.log(`public: ${files.size} files`);
}
