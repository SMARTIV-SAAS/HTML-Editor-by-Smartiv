/**
 * Font size / family / colour.
 *
 * Text colour is independent of the background theme on purpose. The theme only
 * sets the document default (`--sv-color`); an explicit colour is written as an
 * inline style on a <span>, which outranks the theme in the cascade and travels
 * with the HTML all the way into the Android TV document. Picking white text
 * stays white after the operator switches the background to light, and vice
 * versa — the two settings never overwrite each other.
 *
 * Sizes are expressed in rem against a 16px root so one document scales between
 * the 1080p and 720p panels by moving the root font-size alone.
 */
import { FONTS, fontOptions } from '../fonts.js';

// The player renders Smartiv content with :root font-size = 13px (measured on the
// units), so the real pixel size on the TV panel is rem × 13 — not rem × 16. The
// toolbar speaks that TV pixel number: the operator types/reads the size they get
// on the panel, and it is stored as rem so existing content and the player are
// untouched. (rem = TV_px / 13; TV_px = rem × 13.)
const TV_ROOT_PX = 13;

export function typographyPlugin(editor) {
  // Plain TV-pixel numbers like a word processor, and free-typed sizes are allowed
  // (editable:true). Body text default is 1.5rem ≈ 20, h1 is 4rem = 52.
  const sizes = editor.options.fontSizes ?? [
    10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 52, 64
  ].map((px) => ({ value: String(px), text: String(px) }));

  // `fontCatalog` is the merged list the host supplies — bundled fonts plus
  // whatever GET /api/fonts returned. A family offered here but missing on the
  // player falls back to a system face on the TV without any warning, so the
  // catalogue is the contract between the two sides.
  // Read through `editor.fontCatalog` at call time, not once at init: the host
  // replaces it whenever the shared store loads or an upload lands, and the
  // dropdown has to follow without the editor being remounted.
  editor.fontCatalog = editor.options.fontCatalog ?? FONTS;
  const fonts = editor.options.fontFamilies
    ? () => editor.options.fontFamilies
    : () => fontOptions(editor.fontCatalog, { grouped: true });

  editor.addCommand('fontSize', (value) => applyInlineStyle(editor, 'fontSize', tvPxToRem(value)));
  editor.addCommand('fontFamily', (value) => applyInlineStyle(editor, 'fontFamily', value));
  editor.addCommand('foreColor', (value) => applyInlineStyle(editor, 'color', value));
  editor.addCommand('backColor', (value) => applyInlineStyle(editor, 'backgroundColor', value));

  editor.ui.addSelect('fontSize', {
    label: 'Size (TV px)', width: 96, editable: true, options: sizes, command: 'fontSize',
    value: () => currentSizePx(editor)
  });
  editor.ui.addSelect('fontFamily', {
    label: 'Font', width: 168, options: fonts, command: 'fontFamily',
    // Render each option in its own face so the operator sees the font, not just
    // its name. Needs a custom popup — native <option> font-family is ignored by
    // Chrome. The preview only shows the real face when the host injected the
    // @font-face (bundledBase/remoteBase); otherwise it degrades to the fallback.
    preview: true,
    value: () => currentStyle(editor, 'fontFamily', fonts())
  });
  editor.ui.addColor('foreColor', {
    icon: 'A',
    label: 'Text colour',
    command: 'foreColor',
    resetLabel: 'Use theme colour',
    swatches: editor.options.textColors,
    current: () => currentColor(editor, 'color')
  });
  editor.ui.addColor('backColor', {
    icon: '▣',
    label: 'Highlight colour',
    command: 'backColor',
    resetLabel: 'No highlight',
    swatches: editor.options.bgColors,
    current: () => currentColor(editor, 'backgroundColor')
  });
}
typographyPlugin.pluginName = 'typography';

/**
 * Wrap the selection in a <span> carrying one style property.
 * document.execCommand('fontSize') only speaks the legacy 1-7 scale and emits
 * <font> tags, so the wrapping is done here instead.
 *
 * An empty value clears the property, handing the run back to the theme default.
 */
function applyInlineStyle(editor, prop, value) {
  const range = editor.selection.range();
  if (!range) return false;

  if (!value) return clearInlineStyle(editor, prop);

  if (range.collapsed) {
    // Nothing selected: drop a styled empty span and park the caret inside it.
    const span = document.createElement('span');
    span.style[prop] = value;
    span.appendChild(document.createTextNode('​'));
    editor.selection.insert(span);
    const r = document.createRange();
    r.setStart(span.firstChild, 1);
    r.collapse(true);
    editor.selection.set(r);
    return true;
  }

  const span = document.createElement('span');
  span.style[prop] = value;
  try {
    span.appendChild(range.extractContents());
    range.insertNode(span);
    cleanupNested(span, prop);
    const after = document.createRange();
    after.selectNodeContents(span);
    editor.selection.set(after);
  } catch {
    // extractContents throws on selections that straddle block boundaries.
    editor.native('insertHTML', `<span style="${cssName(prop)}:${value}">${editor.selection.text()}</span>`);
  }
  return true;
}

/** Strip the property from every element the selection touches. */
function clearInlineStyle(editor, prop) {
  const range = editor.selection.range();
  if (!range) return false;

  const scope = range.commonAncestorContainer.nodeType === 1
    ? range.commonAncestorContainer
    : range.commonAncestorContainer.parentElement;

  const targets = [scope, ...(scope?.querySelectorAll('[style]') ?? [])];
  for (const el of targets) {
    if (!el?.style?.[prop]) continue;
    if (el !== scope && !range.intersectsNode(el)) continue;
    el.style[prop] = '';
    if (!el.getAttribute('style')) el.removeAttribute('style');
    unwrapIfBare(el);
  }
  return true;
}

/** Remove the same property from descendants so the outer span actually wins. */
function cleanupNested(span, prop) {
  span.querySelectorAll('[style]').forEach((child) => {
    if (child.style[prop]) child.style[prop] = '';
    if (!child.getAttribute('style')) child.removeAttribute('style');
    unwrapIfBare(child);
  });
}

function unwrapIfBare(el) {
  if (el.tagName !== 'SPAN' || el.attributes.length) return;
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

/** A TV-pixel number the operator typed/picked → the rem string stored inline. */
function tvPxToRem(value) {
  if (value === '' || value == null) return '';
  const px = parseFloat(value);
  if (!isFinite(px) || px <= 0) return '';
  return `${+(px / TV_ROOT_PX).toFixed(4)}rem`;
}

/**
 * Current size at the caret as a TV-pixel number. getComputedStyle reports px
 * against the editor's own root (16px here), so convert back to rem and re-express
 * in TV pixels (× 13) — the number the operator reads on the panel. Block defaults
 * resolve too, so a caret in an h1 shows 52, matching the TV.
 */
function currentSizePx(editor) {
  const el = editor.selection.element();
  if (!el) return '';
  const px = parseFloat(getComputedStyle(el).fontSize);
  if (!isFinite(px)) return '';
  const rootPx = parseFloat(getComputedStyle(el.ownerDocument.documentElement).fontSize) || 16;
  return String(Math.round((px / rootPx) * TV_ROOT_PX));
}

function currentStyle(editor, prop, options) {
  const el = editor.selection.element();
  if (!el) return '';
  const computed = getComputedStyle(el)[prop];

  // Font family is a *list*: the computed value is the full resolved stack
  // ("Roboto, system-ui, sans-serif") while an option value carries the family
  // plus a single fallback ('"Roboto", sans-serif'). A whole-string compare
  // never matches, so the Font picker showed its "Font" placeholder even when a
  // face was clearly in use. Match on the primary family token alone — the same
  // rule usedFonts() relies on — so the trigger label reflects the caret's font.
  if (prop === 'fontFamily') {
    const want = primaryFamily(computed);
    if (!want) return '';
    const match = options.find((o) => primaryFamily(o.value) === want);
    return match?.value ?? '';
  }

  const match = options.find((o) => sameStyleValue(o.value, computed, el));
  return match?.value ?? '';
}

/** First family of a font-family value, unquoted and lowercased, for matching. */
function primaryFamily(value) {
  return String(value ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
}

/**
 * Whether an option value and the resolved computed value are the same size.
 * The options are authored in rem but getComputedStyle always reports px, so a
 * plain string compare never matches and the Size dropdown would show its
 * placeholder even after a size was applied. Resolve both to px for lengths;
 * fall back to a normalised string compare for everything else (font-family).
 */
function sameStyleValue(a, b, el) {
  const pa = toPx(a, el);
  const pb = toPx(b, el);
  if (pa != null && pb != null) return Math.abs(pa - pb) < 0.5;
  return normalize(a) === normalize(b);
}

function toPx(value, el) {
  const m = String(value).trim().match(/^(-?[\d.]+)(px|rem|em)$/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === 'px') return n;
  const doc = el.ownerDocument;
  const rootPx = parseFloat(getComputedStyle(doc.documentElement).fontSize) || 16;
  if (unit === 'rem') return n * rootPx;
  const parentPx = parseFloat(getComputedStyle(el.parentElement || el).fontSize) || rootPx;
  return n * parentPx; // em, relative to the parent's font-size
}

/**
 * Resolved colour at the caret as a hex string, or '' when there is none —
 * a transparent background means "no highlight", and the toolbar should show an
 * empty bar rather than a misleading solid black one.
 */
function currentColor(editor, prop) {
  const el = editor.selection.element();
  if (!el) return '';
  return rgbToHex(getComputedStyle(el)[prop]);
}

function rgbToHex(value) {
  const m = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (!m) return /^#[0-9a-f]{6}$/i.test(value) ? value : '';
  if (m[4] !== undefined && Number(m[4]) === 0) return ''; // fully transparent
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

function normalize(v) {
  return String(v).toLowerCase().replace(/["']/g, '').replace(/\s+/g, '');
}

function cssName(prop) {
  return prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}
