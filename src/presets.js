import { historyPlugin } from './plugins/history.js';
import { inlinePlugin } from './plugins/inline.js';
import { blocksPlugin } from './plugins/blocks.js';
import { alignPlugin } from './plugins/align.js';
import { listsPlugin } from './plugins/lists.js';
import { typographyPlugin } from './plugins/typography.js';
import { fieldListPlugin } from './plugins/fieldList.js';
import { linkPlugin } from './plugins/link.js';
import { imagePlugin } from './plugins/image.js';
import { imageResizePlugin } from './plugins/imageResize.js';
import { tablePlugin } from './plugins/table.js';
import { sourceViewPlugin } from './plugins/sourceView.js';
import { tvPlugin } from './plugins/tv.js';
import { surfacePlugin } from './plugins/surface.js';
import { spacingPlugin } from './plugins/spacing.js';

export const defaultPlugins = [
  surfacePlugin,
  historyPlugin,
  inlinePlugin,
  blocksPlugin,
  alignPlugin,
  listsPlugin,
  typographyPlugin,
  spacingPlugin,
  fieldListPlugin,
  linkPlugin,
  imagePlugin,
  imageResizePlugin,
  tablePlugin,
  sourceViewPlugin,
  tvPlugin
];

export const defaultToolbar = [
  ['undo', 'redo'],
  ['blockFormat', 'fontFamily', 'fontSize'],
  ['bold', 'italic', 'underline', 'strikethrough', 'removeFormat'],
  ['foreColor', 'backColor'],
  ['align', 'lineSpacing'],
  ['bulletList', 'numberList', 'outdent', 'indent'],
  ['fieldList', 'panels', 'panelColumns', 'table', 'tableAddRow', 'tableAddColumn', 'tableDeleteRow', 'tableDeleteColumn'],
  ['link', 'unlink', 'image', 'hr'],
  // Context-only selects live at the very end: they stay hidden until the caret
  // enters a field list, so appearing/disappearing changes only the trailing
  // edge and never reflows the controls ahead of them.
  ['darkMode', 'source', 'exportTv', 'fieldListColon', 'fieldListLabelWidth']
];

/** Cut-down bar for CMS forms that only need the signage essentials. */
export const compactToolbar = [
  ['undo', 'redo'],
  ['blockFormat', 'fontSize'],
  ['bold', 'italic', 'underline'],
  ['foreColor'],
  ['align'],
  ['fieldList', 'panels', 'panelColumns'],
  ['darkMode', 'fieldListColon']
];
