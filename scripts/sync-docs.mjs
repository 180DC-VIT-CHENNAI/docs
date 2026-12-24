#!/usr/bin/env node
/**
 * Syncs docs/ folders from 180DC source repos into src/content/docs/<slug>/.
 * Also regenerates src/sidebar.generated.mjs.
 *
 * Usage:
 *   node scripts/sync-docs.mjs            # sync all sources
 *   node scripts/sync-docs.mjs --slug X   # sync one source
 *
 * Requires: git, node 18+
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const SOURCES_FILE = path.join(ROOT, 'docs-sources.json');
const CONTENT_ROOT = path.join(ROOT, 'src', 'content', 'docs');
const GENERATED_SIDEBAR = path.join(ROOT, 'src', 'sidebar.generated.mjs');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { stdio: 'pipe', encoding: 'utf8', ...opts });
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function rmDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function copyDir(src, dest) {
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

function walkFiles(dir, exts = new Set(['.md', '.mdx'])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.has(path.extname(entry.name).toLowerCase())) out.push(full);
  }
  return out.sort();
}

function titleFromName(name) {
  return name
    .replace(/\.(md|mdx)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();
}

// Lucide icon name for a sidebar link, inferred from its slug/label.
// Rendered by src/components/SidebarSublist.astro via the `data-lucide` attr.
function iconFor(slug = '', label = '') {
  const s = String(slug).toLowerCase();
  const l = String(label).toLowerCase();
  if (l.includes('quickstart')) return 'zap';
  if (s.endsWith('dictionary') || l.includes('dictionary')) return 'table';
  if (l.includes('scoring') || l.includes('simulator')) return 'calculator';
  if (l.includes('backup')) return 'database-backup';
  if (l.includes('deploy')) return 'rocket';
  if (l.includes('newsletter') || l.includes('mail') || l.includes('ses') || l.includes('spacemail')) return 'mail';
  if (l.includes('testing')) return 'flask-conical';
  if (s.includes('/architecture/') || l.includes('architecture')) return 'network';
  if (s.includes('/decisions/') || l.startsWith('adr-')) return 'git-branch';
  if (s.includes('/compatibility/')) return 'plug-zap';
  if (s.includes('/contracts/')) return 'scroll-text';
  if (s.includes('/design/') || l.includes('design')) return 'palette';
  if (s.includes('/domain/')) return 'globe';
  if (s.includes('/execution/')) return 'list-checks';
  if (s.includes('/operations/')) return 'server-cog';
  if (s.includes('/product/')) return 'briefcase';
  if (s.includes('/quality/')) return 'shield-check';
  if (l.includes('data model')) return 'database';
  if (l.includes('documentation index') || l.includes('overview')) return 'book-open';
  return 'file-text';
}

function readFrontmatterTitle(file) {
  try {
    const txt = fs.readFileSync(file, 'utf8');
    const m = txt.match(/^---\s*\n([\s\S]*?)\n---/);
    if (!m) return null;
    const tm = m[1].match(/^title:\s*["']?(.+?)["']?\s*$/m);
    return tm ? tm[1].trim() : null;
  } catch {
    return null;
  }
}

function stripDuplicateH1(txt) {
  const fm = txt.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
  if (!fm) return txt;
  const body = txt.slice(fm[0].length);
  // Remove a leading H1 in the body (Starlight renders frontmatter title as H1).
  const bodyWithoutH1 = body.replace(/^\s*#\s+.+\n+/, '\n');
  if (bodyWithoutH1 !== body) return fm[0] + bodyWithoutH1.replace(/^\n/, '');
  return txt;
}

function ensureFrontmatterTitle(file) {
  let txt = fs.readFileSync(file, 'utf8');
  const fm = txt.match(/^---\s*\n([\s\S]*?)\n---/);
  if (fm) {
    if (!/^title\s*:/m.test(fm[1])) {
      // Add title to existing frontmatter
      const heading = txt.match(/^#\s+(.+)$/m);
      const title = (heading ? heading[1].trim() : titleFromName(path.basename(file))).replace(/"/g, '\\"');
      txt = txt.replace(/^---\s*\n/, `---\ntitle: "${title}"\n`);
    }
  } else {
    // No frontmatter at all - add it
    const heading = txt.match(/^#\s+(.+)$/m);
    const title = (heading ? heading[1].trim() : titleFromName(path.basename(file))).replace(/"/g, '\\"');
    txt = `---\ntitle: "${title}"\ndescription: "${title}"\n---\n\n${txt}`;
  }
  txt = stripDuplicateH1(txt);
  fs.writeFileSync(file, txt, 'utf8');
}

function normalizeMdx(file) {
  ensureFrontmatterTitle(file);
  // Light Mintlify -> Starlight compatibility tweaks.
  let txt = fs.readFileSync(file, 'utf8');
  const before = txt;
  txt = txt.replace(/<CardGroup(\s[^>]*)?>/g, '<CardGrid$1>');
  txt = txt.replace(/<\/CardGroup>/g, '</CardGrid>');
  if (txt !== before) fs.writeFileSync(file, txt, 'utf8');
}

function sidebarFromMintlifyDocsJson(docsJson, slugPrefix) {
  const nav = docsJson?.navigation;
  if (!nav) return null;

  function mapPage(entry) {
    if (typeof entry === 'string') {
      const s = entry.replace(/^\//, '');
      const label = titleFromName(path.basename(s));
      const slug = (path.posix.join(slugPrefix, s).replace(/\/index$/i, '').replace(/^index$/i, '') || slugPrefix).toLowerCase();
      return { label, slug, attrs: { 'data-lucide': iconFor(slug, label) } };
    }
    if (!entry || typeof entry !== 'object') return null;
    if (entry.pages) {
      const items = entry.pages.map(mapPage).filter(Boolean);
      if (entry.root) {
        const rootSlug = (path.posix.join(slugPrefix, String(entry.root).replace(/^\//, '')).replace(/\/index$/i, '') || slugPrefix).toLowerCase();
        const rootLabel = entry.group || entry.tab || titleFromName(path.basename(String(entry.root)));
        if (!items.some((i) => i.slug === rootSlug)) items.unshift({ label: rootLabel, slug: rootSlug, attrs: { 'data-lucide': iconFor(rootSlug, rootLabel) } });
      }
      return {
        label: entry.group || entry.tab || titleFromName(String(entry.root || 'Section')),
        collapsed: entry.expanded === false,
        items,
      };
    }
    return null;
  }

  if (Array.isArray(nav.tabs)) {
    const items = [];
    for (const tab of nav.tabs) {
      const mapped = (tab.pages || []).map(mapPage).filter(Boolean);
      if (mapped.length === 0) continue;
      // Flatten a single wrapping group that just repeats the tab name.
      if (mapped.length === 1 && mapped[0].items) items.push(mapped[0]);
      else items.push({ label: tab.tab || 'Docs', items: mapped });
    }
    return items.length ? items : null;
  }
  if (Array.isArray(nav)) {
    const items = nav.map(mapPage).filter(Boolean);
    return items.length ? items : null;
  }
  if (Array.isArray(nav.pages)) {
    const items = nav.pages.map(mapPage).filter(Boolean);
    return items.length ? items : null;
  }
  return null;
}

function fileItem(destDir, slugPrefix, file) {
  const rel = path.relative(destDir, file).replace(/\\/g, '/');
  const slug = (path.posix.join(slugPrefix, rel.replace(/\.(md|mdx)$/i, '').replace(/\/index$/i, '').replace(/^index$/i, '')) || slugPrefix).toLowerCase();
  const t = readFrontmatterTitle(file) || titleFromName(path.basename(rel));
  return { label: t, slug, attrs: { 'data-lucide': iconFor(slug, t) } };
}

function sidebarFromFilesystem(destDir, slugPrefix) {
  const files = walkFiles(destDir);
  if (files.length === 0) return [];

  const items = [];
  const rootIndex = files.find((f) => /^index\.(md|mdx)$/i.test(path.basename(f)) && path.dirname(f) === destDir);
  if (rootIndex) items.push(fileItem(destDir, slugPrefix, rootIndex));

  const dirs = fs.readdirSync(destDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const dirName of dirs) {
    const dirPath = path.join(destDir, dirName);
    const dirFiles = walkFiles(dirPath);
    const groupItems = [];
    const idx = dirFiles.find((f) => /^index\.(md|mdx)$/i.test(path.basename(f)) && path.dirname(f) === dirPath);
    if (idx) groupItems.push(fileItem(destDir, slugPrefix, idx));
    for (const f of dirFiles) {
      if (f === idx) continue;
      groupItems.push(fileItem(destDir, slugPrefix, f));
    }
    if (groupItems.length) {
      items.push({ label: titleFromName(dirName), collapsed: true, items: groupItems });
    }
  }

  // Loose root files (non-index)
  for (const f of files) {
    if (path.dirname(f) !== destDir) continue;
    if (/^index\.(md|mdx)$/i.test(path.basename(f))) continue;
    items.push(fileItem(destDir, slugPrefix, f));
  }

  // Deduplicate
  const seen = new Set();
  return items.filter((it) => {
    const k = it.slug || (it.label + '|' + (it.items?.length || 0));
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function flattenTop(items, label) {
  if (!items) return [];
  if (items.length === 1 && items[0] && Array.isArray(items[0].items) && items[0].label === label) {
    return items[0].items;
  }
  return items;
}

function syncOne(source, tmpRoot) {
  const { slug, label, repo, ref } = source;
  const repoDir = path.join(tmpRoot, slug.replace(/[^a-z0-9._-]/gi, '_'));
  rmDir(repoDir);
  const branch = ref || '';
  console.log(`\n==> ${label} (${repo}${branch ? `#${branch}` : ''})`);

  const cloneArgs = ['clone', '--depth', '1', '--filter=blob:none', '--sparse'];
  if (branch) cloneArgs.push('--branch', branch);
  cloneArgs.push(`https://github.com/${repo}.git`, repoDir);
  execFileSync('git', cloneArgs, { stdio: 'inherit' });
  execFileSync('git', ['-C', repoDir, 'sparse-checkout', 'set', 'docs'], { stdio: 'inherit' });

  const srcDocs = path.join(repoDir, 'docs');
  if (!fs.existsSync(srcDocs)) {
    console.warn(`  ! no docs/ folder found in ${repo}, skipping`);
    return { slug, label, items: [{ label: 'Overview', slug, attrs: { 'data-lucide': 'book-open' } }] };
  }

  const dest = path.join(CONTENT_ROOT, slug);
  rmDir(dest);
  copyDir(srcDocs, dest);

  for (const f of walkFiles(dest)) normalizeMdx(f);

  let items = null;
  const docsJsonPath = path.join(dest, 'docs.json');
  if (fs.existsSync(docsJsonPath)) {
    try {
      const dj = readJson(docsJsonPath);
      items = sidebarFromMintlifyDocsJson(dj, slug);
    } catch (e) {
      console.warn(`  ! failed to parse docs.json for ${slug}: ${e.message}`);
    }
  }
  if (!items) items = sidebarFromFilesystem(dest, slug);

  const finalItems = flattenTop(items, label);
  return { slug, label, items: finalItems.length ? finalItems : [{ label: 'Overview', slug, attrs: { 'data-lucide': 'book-open' } }] };
}

function writeGeneratedSidebar(entries) {
  const sidebar = entries.map((e) => ({
    label: e.label,
    collapsed: true,
    items: e.items,
  }));
  const clean = JSON.parse(JSON.stringify(sidebar));
  const content = `// Auto-updated by scripts/sync-docs.mjs. Do not hand-edit.\nexport const generatedSidebar = ${JSON.stringify(clean, null, 2)};\n`;
  fs.writeFileSync(GENERATED_SIDEBAR, content, 'utf8');
  console.log(`\nWrote ${path.relative(ROOT, GENERATED_SIDEBAR)}`);
}

function main() {
  const args = process.argv.slice(2);
  const onlySlugIdx = args.indexOf('--slug');
  const onlySlug = onlySlugIdx >= 0 ? args[onlySlugIdx + 1] : null;

  const config = readJson(SOURCES_FILE);
  let sources = config.sources || [];
  if (onlySlug) sources = sources.filter((s) => s.slug === onlySlug);
  if (sources.length === 0) {
    console.error('No sources to sync.');
    process.exit(1);
  }

  ensureDir(CONTENT_ROOT);
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), '180dc-docs-'));

  const entries = [];
  const failures = [];
  for (const source of sources) {
    try {
      entries.push(syncOne(source, tmpRoot));
    } catch (e) {
      console.error(`  ! failed to sync ${source.repo}: ${e.message}`);
      failures.push({ repo: source.repo, error: e.message });
      const dest = path.join(CONTENT_ROOT, source.slug);
      ensureDir(dest);
      const indexPath = path.join(dest, 'index.mdx');
      if (!fs.existsSync(indexPath)) {
        fs.writeFileSync(indexPath, `---\ntitle: "${source.label}"\ndescription: "Docs for ${source.label}."\n---\n\nDocs for this repo have not been synced yet. Run the sync workflow or \`npm run sync-docs -- --slug ${source.slug}\`.\n`, 'utf8');
      }
      entries.push({ slug: source.slug, label: source.label, items: [{ label: 'Overview', slug: source.slug, attrs: { 'data-lucide': 'book-open' } }] });
    }
  }

  writeGeneratedSidebar(entries);
  rmDir(tmpRoot);

  if (failures.length) {
    console.log(`\nDone with ${failures.length} failure(s).`);
    for (const f of failures) console.log(` - ${f.repo}: ${f.error}`);
  } else {
    console.log('\nAll sources synced.');
  }
}

main();
