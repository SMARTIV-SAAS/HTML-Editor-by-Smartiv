/**
 * Font registry.
 *
 * Two tiers, on purpose:
 *
 *   bundled — shipped inside the APK under assets/fonts/. Always available,
 *             zero network, the safe default for signage.
 *   remote  — hosted by the CMS and cached on the player's disk. The CMS
 *             downloads the .woff2 from Google once at import time (OFL/Apache
 *             permit self-hosting), so the player never talks to Google and the
 *             file cannot change under us when Google updates a family.
 *
 * A remote font costs one network round trip on the *first* play only. After
 * that the player serves it from filesDir and it is exactly as fast as bundled.
 *
 * `family` must match the @font-face name exactly — that string is what ends up
 * inline in stored HTML, so renaming it orphans existing content.
 */

/** Bundled in the APK. */
export const FONTS = [
  { id: 'roboto', label: 'Roboto', family: 'Roboto', file: 'RobotoFlex.ttf', aliases: ['robotoflex'] },
  { id: 'montserrat', label: 'Montserrat', family: 'Montserrat', file: 'Montserrat-VariableFont_wght.ttf' },
  {
    id: 'lexend',
    label: 'Lexend Deca',
    family: 'LexendDeca',
    file: 'LexendDeca-VariableFont_wght.ttf',
    aliases: ['lexenddeca', 'lexend-deca']
  },
  {
    id: 'funnel',
    label: 'Funnel Sans',
    family: 'FunnelSans',
    file: 'FunnelSans-VariableFont_wght.ttf',
    aliases: ['funnelsans', 'funnel-sans']
  },
  // The comma in this filename is legal but must stay inside the quotes in url().
  { id: 'newsreader', label: 'Newsreader', family: 'Newsreader', file: 'Newsreader-VariableFont_opsz,wght.ttf', fallback: 'serif' },
  { id: 'monbaiti', label: 'Mongolian Baiti', family: 'Monbaiti', file: 'monbaiti.ttf' },
  {
    id: 'greatvibes',
    label: 'Great Vibes',
    family: 'GreatVibes',
    file: 'GreatVibes-Regular.ttf',
    fallback: 'cursive',
    aliases: ['great-vibes']
  },
  {
    id: 'monsieur',
    label: 'Monsieur La Doulaise',
    family: 'Monsieur',
    file: 'MonsieurLaDoulaise-Regular.ttf',
    fallback: 'cursive',
    aliases: ['monsieurladoulaise', 'monsieur-la-doulaise']
  },
  {
    id: 'lavishly',
    label: 'Lavishly Yours',
    family: 'Lavishly',
    file: 'LavishlyYours-Regular.ttf',
    fallback: 'cursive',
    aliases: ['lavishlyyours', 'lavishly-yours']
  },
  {
    id: 'luxurious',
    label: 'Luxurious Script',
    family: 'Luxurious',
    file: 'LuxuriousScript-Regular.ttf',
    fallback: 'cursive',
    aliases: ['luxuriousscript', 'luxurious-script']
  },
  { id: 'pacifico', label: 'Pacifico', family: 'Pacifico', file: 'Pacifico-Regular.ttf', fallback: 'cursive' },
  { id: 'zap', label: 'Zap', family: 'Zap', file: 'ZAP.ttf', fallback: 'cursive' },

  // Not a file — always available, safe when an asset is missing.
  { id: 'system', label: 'System sans', stack: 'system-ui, -apple-system, sans-serif' },
  { id: 'mono', label: 'Monospace', stack: '"Courier New", monospace' }
];

/** All Quill class suffixes that resolve to a font (`id` + historical aliases). */
function fontClassIds(font) {
  return [font.id, ...(font.aliases ?? [])];
}

/**
 * Shape of a remote entry, as returned by the CMS `GET /api/fonts`:
 *
 *   {
 *     id: 'oswald',
 *     label: 'Oswald',
 *     family: 'Oswald',          // must match what the .woff2 declares
 *     fallback: 'sans-serif',
 *     source: 'remote',
 *     faces: [
 *       { file: 'oswald-400.woff2', weight: 400 },
 *       { file: 'oswald-600.woff2', weight: 600 }
 *     ]
 *   }
 *
 * `file` is relative to the CMS font base URL so the same record works for the
 * editor preview and the player.
 */

/** Normalise `file` shorthand into the `faces` array both tiers share. */
function facesOf(font) {
  if (font.faces?.length) return font.faces;
  if (font.file) return [{ file: font.file, weight: font.weight ?? null, style: font.style ?? null }];
  return [];
}

/** Fonts that need a download of some kind (i.e. not a pure system stack). */
export function fileFonts(fonts) {
  return fonts.filter((f) => facesOf(f).length > 0);
}

/**
 * File names of the bundled faces, as shipped under the package's `dist/fonts/`.
 * A CMS serves these at some path and points `fontBundledBase` at it, so the
 * editor preview and the standalone export both read byte-identical files.
 */
export function bundledFontFiles(fonts = FONTS) {
  return fileFonts(fonts)
    .filter((f) => f.source !== 'remote')
    .flatMap((f) => facesOf(f).map((face) => face.file));
}

/** The CSS font-family value written into the document. */
export function fontStack(font) {
  if (font.stack) return font.stack;
  return `"${font.family}", ${font.fallback ?? 'sans-serif'}`;
}

/** True for a font the operator uploaded, as opposed to a shipped standard one. */
export function isCustomFont(font) {
  return font.source === 'remote';
}

/**
 * Options for the editor's Font select.
 *
 * With `grouped`, uploaded fonts are floated to the top under a "Your fonts"
 * heading so the operator reaches their own faces first; the shipped set follows
 * under "Standard fonts". Without any uploads the list stays flat and ungrouped.
 */
export function fontOptions(fonts = FONTS, { grouped = false } = {}) {
  const toOpt = (f, group) => ({ value: fontStack(f), text: f.label, group });
  // Alphabetical by label so the operator scans the list like a word processor.
  const byLabel = (a, b) => a.label.localeCompare(b.label);
  if (!grouped) return [...fonts].sort(byLabel).map((f) => toOpt(f));

  const custom = fonts.filter(isCustomFont).sort(byLabel);
  const standard = fonts.filter((f) => !isCustomFont(f)).sort(byLabel);
  if (!custom.length) return standard.map((f) => toOpt(f));
  return [
    ...custom.map((f) => toOpt(f, 'Your fonts')),
    ...standard.map((f) => toOpt(f, 'Standard fonts'))
  ];
}

function formatOf(file) {
  if (file.endsWith('.woff2')) return 'woff2';
  if (file.endsWith('.woff')) return 'woff';
  if (file.endsWith('.otf')) return 'opentype';
  return 'truetype';
}

/**
 * @font-face declarations.
 *
 * Bundled and remote fonts resolve against different bases — assets on the
 * player, the CMS host for everything else — so both are passed separately.
 * Either may be omitted; entries whose base is missing are skipped rather than
 * emitted with a broken URL.
 */
export function fontFaceCss({ bundledBase, remoteBase } = {}, fonts = FONTS) {
  const withSlash = (b) => (b.endsWith('/') ? b : `${b}/`);

  return fileFonts(fonts)
    .flatMap((font) => {
      const base = font.source === 'remote' ? remoteBase : bundledBase;
      if (!base) return [];
      return facesOf(font).map((face) => {
        const lines = [
          `  font-family: '${font.family}';`,
          `  src: url('${withSlash(base)}${face.file}') format('${formatOf(face.file)}');`,
          `  font-display: swap;`
        ];
        if (face.weight) lines.splice(2, 0, `  font-weight: ${face.weight};`);
        if (face.style) lines.splice(2, 0, `  font-style: ${face.style};`);
        return `@font-face {\n${lines.join('\n')}\n}`;
      });
    })
    .join('\n');
}

const FONT_MIME = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  opentype: 'font/otf',
  truetype: 'font/ttf'
};

/** ArrayBuffer → base64, chunked so large fonts don't blow the call stack. */
function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  if (typeof btoa === 'function') {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  // Node (tests / SSR)
  return Buffer.from(bytes).toString('base64');
}

/**
 * @font-face declarations with the font bytes inlined as base64 data URIs.
 *
 * This is what makes a standalone export self-contained: the document carries
 * its own fonts, so a "dumb" viewer (a transparent WebView with no asset base
 * and no network) still renders the exact faces the operator chose, offline.
 *
 * Each face is fetched from its base URL and inlined. A face that cannot be
 * fetched (CORS, offline at export time) falls back to a plain `url()` so the
 * output still works where the file is reachable, rather than dropping the font.
 * Only the families the document actually uses are embedded, to bound size.
 */
export async function embeddedFontFaceCss({ bundledBase, remoteBase } = {}, fonts = FONTS, { fetchImpl } = {}) {
  const doFetch = fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
  const withSlash = (b) => (b.endsWith('/') ? b : `${b}/`);

  const blocks = [];
  for (const font of fileFonts(fonts)) {
    const base = font.source === 'remote' ? remoteBase : bundledBase;
    if (!base) continue;
    for (const face of facesOf(font)) {
      const url = `${withSlash(base)}${face.file}`;
      const format = formatOf(face.file);
      let src = `url('${url}') format('${format}')`;
      if (doFetch) {
        try {
          const res = await doFetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const b64 = toBase64(await res.arrayBuffer());
          src = `url(data:${FONT_MIME[format] ?? 'font/ttf'};base64,${b64}) format('${format}')`;
        } catch {
          /* keep the url() fallback */
        }
      }
      const lines = [
        `  font-family: '${font.family}';`,
        `  src: ${src};`,
        `  font-display: swap;`
      ];
      if (face.weight) lines.splice(2, 0, `  font-weight: ${face.weight};`);
      if (face.style) lines.splice(2, 0, `  font-style: ${face.style};`);
      blocks.push(`@font-face {\n${lines.join('\n')}\n}`);
    }
  }
  return blocks.join('\n');
}

/**
 * Legacy class map. Existing content carries `class="ql-font-<id>"`, so
 * these must keep resolving. `.ql-font-greatvibes` is new: the original
 * stylesheet declared `.ql-font-monsieur` twice, and the second rule silently
 * shadowed the Great Vibes mapping.
 *
 * `aliases` cover hyphenated / concatenated Quill class names still present in
 * older Mobile-TV / Velolu HTML (e.g. `ql-font-great-vibes`).
 */
export function legacyFontClassCss(fonts = FONTS) {
  return fileFonts(fonts)
    .map((f) => {
      const selectors = fontClassIds(f).map((id) => `.ql-font-${id}`).join(', ');
      return `${selectors} { font-family: ${fontStack(f)}; }`;
    })
    .join('\n');
}

/**
 * Which registered fonts a document actually uses.
 *
 * Matches the inline `font-family` the editor writes and the legacy
 * `ql-font-*` classes. The result is what gets stored in the screen's `fonts`
 * column, so the player can warm its cache before the screen is due.
 */
export function usedFonts(html, fonts = FONTS) {
  const source = String(html ?? '');
  const candidates = fileFonts(fonts);

  // A bare `source.includes(family)` is wrong two ways: it flags a font whose
  // name merely appears in body text ("Interview" → "Inter"), and it lets
  // "Roboto" match inside "Roboto Condensed". Browsers also drop the quotes
  // around single-word families on serialisation (`font-family: Roboto`) but
  // keep them for multi-word ones (`"Roboto Condensed"`), so a quote-only match
  // misses the former. The reliable answer is to read the parsed font-family
  // off each element and compare the primary token exactly.
  if (typeof document !== 'undefined' && document.implementation) {
    const doc = document.implementation.createHTMLDocument('sv');
    doc.body.innerHTML = source;

    const families = new Set();
    const classes = new Set();
    for (const el of doc.body.querySelectorAll('[style]')) {
      const primary = el.style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
      if (primary) families.add(primary);
    }
    for (const el of doc.body.querySelectorAll('[class]')) {
      el.classList.forEach((c) => { if (c.startsWith('ql-font-')) classes.add(c); });
    }
    return candidates.filter(
      (f) =>
        (f.family && families.has(f.family)) ||
        fontClassIds(f).some((id) => classes.has(`ql-font-${id}`))
    );
  }

  // No DOM (server-side): bounded best-effort match. Quoted forms, or the family
  // as a whole token immediately after `font-family:`.
  const uses = (family) => {
    if (
      source.includes(`&quot;${family}&quot;`) ||
      source.includes(`"${family}"`) ||
      source.includes(`'${family}'`)
    ) return true;
    const esc = family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`font-family:\\s*${esc}\\s*[,;]`, 'i').test(source);
  };
  return candidates.filter(
    (f) =>
      (f.family && uses(f.family)) ||
      fontClassIds(f).some((id) => source.includes(`ql-font-${id}`))
  );
}

/** Just the family names — the compact form worth persisting. */
export function usedFontNames(html, fonts = FONTS) {
  return usedFonts(html, fonts).map((f) => f.family);
}
