<script setup>
import { ref, shallowRef, watch, computed, inject, onMounted, onBeforeUnmount } from 'vue';
import { FONT_STORE_KEY } from './fontStore.js';
import { Editor } from './core/Editor.js';
import { defaultPlugins, defaultToolbar } from './presets.js';
import { prettyPrint } from './plugins/sourceView.js';
import { FONTS, usedFontNames } from './fonts.js';
import { ensureContentStyles } from './styles/inject.js';
import Toolbar from './ui/Toolbar.vue';
import EditorDialog from './ui/EditorDialog.vue';
import TvPreview from './ui/TvPreview.vue';

const props = defineProps({
  modelValue: { type: String, default: '' },
  /** Plugin factories; defaults to the full Smartiv set. */
  plugins: { type: Array, default: () => defaultPlugins },
  /** Array of groups of registered button names. */
  toolbar: { type: Array, default: () => defaultToolbar },
  options: { type: Object, default: () => ({}) },
  placeholder: { type: String, default: 'Write the screen content here…' },
  minHeight: { type: String, default: '320px' },
  maxHeight: { type: String, default: '60vh' },
  dark: { type: Boolean, default: false },
  /** Paint the editing surface with the TV background instead of white. */
  tvSurface: { type: Boolean, default: true },
  readonly: { type: Boolean, default: false }
});

const emit = defineEmits([
  'update:modelValue', 'update:fonts', 'change', 'init', 'export'
]);

const rootEl = ref(null);
const stageBox = ref(null);
const editor = shallowRef(null);
const mode = ref('wysiwyg');

// --- Scaled 1920 stage -----------------------------------------------------
// The editing surface is laid out at the TV design width (1920px) and scaled
// down to the box, exactly as the player's WebView does (useWideViewPort +
// loadWithOverviewMode) and as TvPreview does. Because rem resolves against the
// host :root, a 1920-wide surface at a 16px root renders byte-for-byte the TV
// layout — so what the operator edits is what the panel shows, same scale.
const STAGE_WIDTH = 1920;
const stageScale = ref(1);
const stageHeight = ref(0);      // scaled height, reserved so the box scrolls right
const stageContentMinH = ref(0); // unscaled min-height so a short screen still fills the box
let stageRO;

function fitStage() {
  if (!props.tvSurface || !stageBox.value || !rootEl.value) return;
  const s = getComputedStyle(stageBox.value);
  const inner = stageBox.value.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  if (inner <= 0) return; // hidden (source/preview mode): leave the last fit alone
  const scale = Math.min(1, inner / STAGE_WIDTH);
  stageScale.value = scale;
  // Keep the surface at least as tall as the box so there is no dead, un-clickable
  // strip below a short screen.
  const outerMin = parseFloat(s.minHeight) || 320;
  stageContentMinH.value = scale > 0 ? outerMin / scale : 0;
  stageHeight.value = rootEl.value.offsetHeight * scale; // offsetHeight ignores the transform
}
const sourceText = ref('');
const safeArea = ref(true);
const dialog = ref(null);
const tick = ref(0);
const words = ref(0);

let syncing = false;

/** Config passed to the TV preview and the standalone export. */
const tvOptions = computed(() => props.options.tv ?? {});

// Dark-mode writing aid. Purely a preview of the editing surface — it never
// touches the content, the stored HTML, the TV output or the export. Lets an
// operator see light-coloured text while authoring.
const darkMode = ref(false);

const surfaceStyle = computed(() => ({
  '--sv-min-height': props.minHeight,
  '--sv-max-height': props.maxHeight,
  ...(darkMode.value
    ? {
        '--sv-bg': '#0f1216',
        '--sv-color': '#f2f5f8',
        '--sv-rule': 'rgba(255, 255, 255, .22)',
        '--sv-rule-soft': 'rgba(255, 255, 255, .08)'
      }
    : {})
}));

const notice = ref('');
let noticeTimer;

// Shared across every editor in the app: a font uploaded on the font manager
// page shows up here without this component being remounted.
const fontStore = inject(FONT_STORE_KEY, null);

const fontCatalog = computed(
  () => props.options.fontCatalog ?? fontStore?.catalog.value ?? FONTS
);

/**
 * Which families this document needs, published so the host can persist them
 * next to the HTML. The player reads that list to warm its font cache before
 * the screen is due, which is what keeps text from re-flowing mid-rotation.
 */
let lastFonts = '';
function emitFonts(html) {
  const names = usedFontNames(html, fontCatalog.value);
  const key = names.join('|');
  if (key === lastFonts) return;
  lastFonts = key;
  emit('update:fonts', names);
}

const modeLabel = computed(() => ({
  source: 'HTML source mode',
  preview: 'Preview 1920×1080'
}[mode.value] ?? 'WYSIWYG mode'));

const isEmpty = computed(() => {
  const html = props.modelValue?.replace(/<[^>]*>/g, '').trim();
  return !html;
});

onMounted(() => {
  ensureContentStyles(document, {
    bundledBase: props.options.fontBundledBase,
    remoteBase: props.options.fontRemoteBase ?? fontStore?.remoteBase,
    catalog: fontCatalog.value
  });

  const instance = new Editor(rootEl.value, {
    ...props.options,
    fontCatalog: fontCatalog.value
  });
  for (const plugin of props.plugins) instance.use(plugin);

  // Apply the remembered dark-mode preference the surface plugin read from
  // localStorage (undefined when that plugin is not loaded).
  darkMode.value = instance.darkMode ?? false;

  instance.events.on('change', (html) => {
    syncing = true;
    words.value = countWords(html);
    emitFonts(html);
    emit('update:modelValue', html);
    emit('change', html);
    tick.value++;
    // Let the modelValue watcher see the flag, then clear it.
    queueMicrotask(() => { syncing = false; });
  });

  instance.events.on('selectionchange', () => { tick.value++; });

  instance.events.on('dark-mode', (on) => {
    darkMode.value = on;
    tick.value++;
  });

  instance.events.on('notice', (message) => {
    notice.value = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.value = ''; }, 4000);
  });

  instance.events.on('dialog', (spec) => {
    dialog.value = { ...spec, restore: () => instance.selection.restore(spec.caret) };
  });

  instance.events.on('toggle-source', () => {
    if (mode.value === 'source') {
      instance.setContent(sourceText.value);
      mode.value = 'wysiwyg';
    } else {
      sourceText.value = prettyPrint(instance.getContent());
      mode.value = 'source';
    }
  });

  instance.events.on('toggle-preview', () => {
    mode.value = mode.value === 'preview' ? 'wysiwyg' : 'preview';
  });

  instance.events.on('toggle-safe-area', () => { safeArea.value = !safeArea.value; });

  instance.events.on('export', (payload) => {
    emit('export', payload);
    if (props.options.autoDownload !== false) download(payload);
  });

  instance.init(props.modelValue);
  emitFonts(instance.getContent());
  instance.root.setAttribute('contenteditable', String(!props.readonly));
  editor.value = instance;
  words.value = countWords(instance.getContent());
  emit('init', instance);

  // Re-fit the stage on box-width changes and on content-height changes (typing).
  if (props.tvSurface && stageBox.value) {
    fitStage();
    stageRO = new ResizeObserver(fitStage);
    stageRO.observe(stageBox.value);
    stageRO.observe(rootEl.value);
  }
});

onBeforeUnmount(() => {
  clearTimeout(noticeTimer);
  stageRO?.disconnect();
  editor.value?.destroy();
});

watch(() => props.modelValue, (value) => {
  if (syncing || !editor.value) return;
  if (value !== editor.value.getContent()) editor.value.setContent(value, { silent: true });
});

// The catalogue is live. Refresh the @font-face block, hand the new list to the
// typography plugin, and bump the tick so the dropdown re-renders.
watch(fontCatalog, (catalog) => {
  ensureContentStyles(document, {
    bundledBase: props.options.fontBundledBase,
    remoteBase: props.options.fontRemoteBase ?? fontStore?.remoteBase,
    catalog
  });
  if (editor.value) {
    editor.value.fontCatalog = catalog;
    tick.value++;
  }
});

watch(() => props.readonly, (ro) => {
  editor.value?.root.setAttribute('contenteditable', String(!ro));
});

// Returning to the WYSIWYG stage from source/preview: the box width is only
// readable once it is shown again, so re-fit on the next frame.
watch(mode, (m) => {
  if (m === 'wysiwyg') requestAnimationFrame(fitStage);
});

function applySource() {
  editor.value.setContent(sourceText.value);
  mode.value = 'wysiwyg';
}

function download({ filename, html }) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function countWords(html) {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

defineExpose({
  getEditor: () => editor.value,
  /** Families this document needs — persist alongside the HTML. */
  getUsedFonts: () => usedFontNames(editor.value?.getContent() ?? '', fontCatalog.value),
  getContent: (opts) => editor.value?.getContent(opts),
  setContent: (html) => editor.value?.setContent(html),
  exportTv: () => editor.value?.execCommand('exportTv')
});
</script>

<template>
  <div class="sv-editor" :class="{ 'sv-editor--dark': dark || darkMode }">
    <Toolbar v-if="editor" :editor="editor" :layout="toolbar" :tick="tick" />

    <div class="sv-surface" :style="surfaceStyle">
      <!-- The contenteditable stays mounted in every mode: unmounting it would
           throw away the undo stack and the caret. In TV mode it is laid out at
           the 1920 design width and scaled to the box, so the editing surface
           matches the player and the preview exactly. -->
      <div
        v-show="mode === 'wysiwyg'"
        ref="stageBox"
        class="sv-stage"
        :class="{ 'sv-stage--plain': !tvSurface }"
      >
        <div
          class="sv-stage__scaler"
          :style="tvSurface ? { height: stageHeight + 'px' } : null"
        >
          <div
            ref="rootEl"
            class="sv-content"
            :class="{ 'sv-content--tv': tvSurface, 'sv-content--stage': tvSurface }"
            :style="tvSurface ? { transform: `scale(${stageScale})`, minHeight: stageContentMinH + 'px' } : null"
            :data-placeholder="placeholder"
            :data-empty="isEmpty"
            role="textbox"
            aria-multiline="true"
          />
        </div>
      </div>

      <textarea
        v-if="mode === 'source'"
        v-model="sourceText"
        class="sv-source"
        spellcheck="false"
        @blur="applySource"
      />

      <TvPreview
        v-if="mode === 'preview'"
        :html="modelValue"
        :tv="tvOptions"
        :safe-area="safeArea"
      />
    </div>

    <div class="sv-status">
      <span>{{ words }} {{ words === 1 ? 'word' : 'words' }}</span>
      <span v-if="notice" class="sv-status__notice">{{ notice }}</span>
      <span>{{ modeLabel }}</span>
    </div>

    <EditorDialog :spec="dialog" @close="dialog = null" />
  </div>
</template>
