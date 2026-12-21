/**
 * Font carriage checker.
 *
 * Answers one question in three places: "are the fonts this editor offers
 * actually carried all the way to where they render?"
 *
 *   android            Every registry face is present in the APK assets, and
 *                      fonts.css references only files that exist.
 *   html <file.html>   An exported screen embeds (or at least references) a
 *                      @font-face for every family it actually uses.
 *   cms <baseURL>      The CMS serves every bundled .ttf at its fontBundledBase
 *                      (HTTP 200), so the editor preview and player agree.
 *
 * Usage:
 *   node scripts/check-fonts.mjs android
 *   node scripts/check-fonts.mjs html path/to/smartiv-screen.html
 *   node scripts/check-fonts.mjs cms https://cms.smartiv.tv/fonts/
 *   node scripts/check-fonts.mjs all https://cms.smartiv.tv/fonts/
 *
 * Exit code is non-zero when anything is missing, so it drops into CI.
 */
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FONTS, fileFonts, bundledFontFiles, usedFonts } from '../src/fonts.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const ASSET_FONT_DIR = join(root, 'android/htmleditor/src/main/assets/fonts');
const FONTS_CSS = join(root, 'android/htmleditor/src/main/assets/smartiv/fonts.css');

const ok = (s) => `\x1b[32m✓\x1b[0m ${s}`;
const bad = (s) => `\x1b[31m✗\x1b[0m ${s}`;
const head = (s) => `\n\x1b[1m${s}\x1b[0m`;

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

/** Faces registered in src/fonts.js that need a real file (skips system stacks). */
function registeredFaces() {
  return fileFonts(FONTS).flatMap((f) =>
    (f.faces?.length ? f.faces : [{ file: f.file }]).map((face) => ({
      family: f.family, file: face.file, source: f.source ?? 'bundled'
    }))
  );
}

async function checkAndroid() {
  console.log(head('Android — APK assets'));
  let failures = 0;

  // 1) Every bundled file the registry names exists under assets/fonts/.
  for (const file of bundledFontFiles(FONTS)) {
    if (await exists(join(ASSET_FONT_DIR, file))) {
      console.log(ok(`assets/fonts/${file}`));
    } else {
      console.log(bad(`assets/fonts/${file} — MISSING (font falls back on the TV)`));
      failures++;
    }
  }

  // 2) fonts.css references only files that exist, and names every family.
  if (await exists(FONTS_CSS)) {
    const css = await readFile(FONTS_CSS, 'utf8');
    for (const { family, file, source } of registeredFaces()) {
      if (source === 'remote') continue; // remote faces are not in the APK
      const hasFace = css.includes(`font-family: '${family}'`) || css.includes(`font-family: "${family}"`);
      const hasFile = css.includes(file);
      if (hasFace && hasFile) {
        console.log(ok(`fonts.css declares @font-face ${family} → ${file}`));
      } else {
        console.log(bad(`fonts.css missing ${!hasFace ? `@font-face ${family}` : `url for ${file}`}`));
        failures++;
      }
    }
  } else {
    console.log(bad('fonts.css not found — run: npm run build && node scripts/sync-android-assets.mjs'));
    failures++;
  }

  // 3) Flag variable fonts: old TV WebViews render these poorly or not at all.
  const variable = bundledFontFiles(FONTS).filter((f) => /VariableFont|Flex/i.test(f));
  if (variable.length) {
    console.log(head('Note — variable fonts (verify on a real TV, old WebViews may fall back)'));
    variable.forEach((f) => console.log(`  • ${f}`));
  }
  return failures;
}

async function checkHtml(file) {
  console.log(head(`HTML export — ${file}`));
  if (!file) { console.log(bad('pass the exported .html path')); return 1; }
  const html = await readFile(file, 'utf8');
  const used = usedFonts(html, FONTS).filter((f) => f.family); // system stacks need no face
  if (!used.length) {
    console.log(ok('document uses only system fonts — nothing to embed'));
    return 0;
  }
  let failures = 0;
  for (const f of used) {
    const hasFace = new RegExp(`font-family:\\s*['"]${f.family}['"]`, 'i').test(html);
    const embedded = hasFace && /src:\s*url\(data:font/i.test(html);
    const referenced = hasFace && /src:\s*url\(/i.test(html);
    if (embedded) {
      console.log(ok(`${f.family} — embedded (base64, self-contained)`));
    } else if (referenced) {
      console.log(ok(`${f.family} — @font-face present (url() — needs the CMS reachable)`));
    } else {
      console.log(bad(`${f.family} — USED but no @font-face; TV will show a fallback face`));
      failures++;
    }
  }
  return failures;
}

async function checkCms(base) {
  console.log(head(`CMS — bundled fonts served at ${base}`));
  if (!base) { console.log(bad('pass the fontBundledBase URL')); return 1; }
  const withSlash = base.endsWith('/') ? base : `${base}/`;
  let failures = 0;
  for (const file of bundledFontFiles(FONTS)) {
    const url = withSlash + encodeURI(file);
    try {
      let res = await fetch(url, { method: 'HEAD' });
      if (res.status === 405 || res.status === 501) res = await fetch(url); // some hosts reject HEAD
      if (res.ok) console.log(ok(`${res.status} ${file}`));
      else { console.log(bad(`${res.status} ${file}`)); failures++; }
    } catch (e) {
      console.log(bad(`ERR ${file} — ${e.message}`));
      failures++;
    }
  }
  return failures;
}

const [cmd, arg] = process.argv.slice(2);
let failures = 0;
switch (cmd) {
  case 'android': failures = await checkAndroid(); break;
  case 'html':    failures = await checkHtml(arg); break;
  case 'cms':     failures = await checkCms(arg); break;
  case 'all':
    failures += await checkAndroid();
    if (arg) failures += await checkCms(arg);
    break;
  default:
    console.log('Usage: node scripts/check-fonts.mjs <android|html <file>|cms <baseURL>|all [baseURL]>');
    process.exit(2);
}

console.log(failures === 0
  ? ok(`\nAll good — ${cmd} fonts carried.`)
  : bad(`\n${failures} problem(s) — see above.`));
process.exit(failures === 0 ? 0 : 1);
