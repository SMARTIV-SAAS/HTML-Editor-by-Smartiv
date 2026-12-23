/**
 * Images — inserted as an external URL only.
 *
 * The src is a link to a hosted file (e.g. a transparent .webp signature), never
 * inlined base64, so the stored HTML stays small and the sanitizer's http/https
 * rule keeps it safe. The dialog is raised through editor.events.emit('dialog',…)
 * so the Vue layer owns the markup and this plugin stays DOM-only, like links.
 */
export function imagePlugin(editor) {
  editor.addCommand('image', (payload) => {
    if (payload?.src) return insertImage(editor, payload);
    const existing = currentImage(editor);
    editor.events.emit('dialog', {
      id: 'image',
      title: existing ? 'Edit image' : 'Insert image',
      fields: [
        {
          name: 'src',
          label: 'Image URL (.webp only, https://…)',
          // Empty by default so pasting a full URL can't produce "https://https://…".
          value: existing?.getAttribute('src') ?? '',
          placeholder: 'https://…/image.webp',
          required: true,
          // Must be an https URL ending in .webp (an optional ?query / #hash is fine).
          pattern: 'https?://.+\\.[Ww][Ee][Bb][Pp]([?#].*)?',
          title: 'Must be an https:// URL ending in .webp'
        }
      ],
      caret: editor.selection.save(),
      onSubmit: (values) => editor.execCommand('image', values)
    });
    return true;
  });

  editor.ui.addButton('image', {
    icon: '🖼',
    label: 'Insert image (URL)',
    command: 'image',
    active: () => !!currentImage(editor)
  });
}
imagePlugin.pluginName = 'image';

function currentImage(editor) {
  return editor.selection.closest((n) => n.nodeType === 1 && n.tagName === 'IMG');
}

function insertImage(editor, { src }) {
  const url = String(src ?? '').trim();
  // https URL ending in .webp only (an optional ?query / #hash is allowed). URL,
  // never a data: URI, keeps the stored HTML small; .webp is the one format the
  // signage requires. The dialog enforces the same pattern for the user.
  if (!/^https?:\/\/.+\.webp(?:[?#].*)?$/i.test(url)) return false;

  const existing = currentImage(editor);
  const img = existing ?? document.createElement('img');
  img.setAttribute('src', url);
  // Inline max-width/height so the image never overflows the screen even on a TV
  // app whose bundled CSS predates the img rule — the style travels with the
  // stored HTML. setProperty keeps any existing width (from a prior resize).
  img.style.setProperty('max-width', '100%');
  img.style.setProperty('height', 'auto');
  if (!existing) editor.selection.insert(img);
  return true;
}
