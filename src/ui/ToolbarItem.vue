<script setup>
import { computed, ref, onBeforeUnmount } from 'vue';
import { iconSvg, hasIcon } from './icons.js';

const props = defineProps({
  item: { type: Object, required: true },
  editor: { type: Object, required: true },
  // Bumped by the parent on every selection change so the computeds re-run.
  tick: { type: Number, default: 0 }
});

const open = ref(false);

const isActive = computed(() => (props.tick, props.item.active?.() ?? false));
const isEnabled = computed(() => (props.tick, props.item.enabled?.() ?? true));
// Context-only controls (e.g. the key-value panel's Colon / Label width selects)
// opt into vanishing when they do not apply, instead of sitting greyed out and
// looking like broken fields. They reappear the moment the caret enters a panel
// that uses them.
const hidden = computed(() => !!props.item.hideWhenDisabled && !isEnabled.value);
const currentValue = computed(() => (props.tick, props.item.value?.() ?? ''));

// A vector icon when the button name maps to one; the plugin's text glyph
// otherwise. Keeps every plugin free of icon markup.
const svg = computed(() => iconSvg(props.item.name));
const useSvg = computed(() => hasIcon(props.item.name));

// Options may be a function so a plugin can serve a list that changes at
// runtime — the font dropdown grows the moment a font is uploaded elsewhere.
const options = computed(() =>
  (props.tick, typeof props.item.options === 'function' ? props.item.options() : props.item.options ?? [])
);

// When options carry a `group`, render them under <optgroup> headings, keeping
// the given order (e.g. uploaded fonts first). Null means a plain flat list.
const optionGroups = computed(() => {
  const opts = options.value;
  if (!opts.some((o) => o.group)) return null;
  const groups = [];
  for (const opt of opts) {
    const label = opt.group || '';
    let last = groups[groups.length - 1];
    if (!last || last.label !== label) {
      last = { label, items: [] };
      groups.push(last);
    }
    last.items.push(opt);
  }
  return groups;
});

// Label for the currently selected font, shown on the picker's trigger button.
const currentLabel = computed(() => {
  const match = options.value.find((o) => o.value === currentValue.value);
  return match?.text ?? props.item.label;
});

function choose(value) {
  open.value = false;
  run(value);
}

/** Editable combo (Size): apply what the operator typed, blank clears the size. */
function commit(value) {
  open.value = false;
  const v = String(value ?? '').trim();
  run(v === '' ? '' : v);
}

const swatches = computed(() => props.item.swatches ?? [
  '#ffffff', '#e6edf3', '#9aa7b4', '#5b6773', '#1c2430', '#000000', '#ffd166', '#f4a261',
  '#e63946', '#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#43aa8b', '#0b63c5', '#1fbfd4'
]);

// '' means no colour set (e.g. no highlight); the bar shows transparent while
// the native picker still needs a concrete hex to seed with.
const currentColor = computed(() => (props.tick, props.item.current?.() ?? ''));

function run(value) {
  props.editor.execCommand(props.item.command, value);
}

// Icon menu (e.g. alignment): the option whose value is currently active drives
// the trigger icon; picking one runs that option's own command.
const menuActive = computed(() =>
  (props.tick, options.value.find((o) => o.value === currentValue.value) ?? options.value[0])
);
function chooseMenu(opt) {
  open.value = false;
  props.editor.execCommand(opt.command);
}

function pick(color) {
  open.value = false;
  run(color);
}

/** Clearing hands the run back to the theme default rather than painting it. */
function clear() {
  open.value = false;
  run('');
}

function onClickOutside(e) {
  if (!e.target.closest?.('.sv-color, .sv-fontpick, .sv-combo, .sv-iconmenu')) open.value = false;
}
document.addEventListener('click', onClickOutside);
onBeforeUnmount(() => document.removeEventListener('click', onClickOutside));
</script>

<template>
  <div v-if="item.type === 'separator'" class="sv-toolbar__sep" />

  <div
    v-else-if="item.type === 'select' && item.preview"
    class="sv-fontpick"
    :class="{ 'is-disabled': !isEnabled, 'is-open': open }"
  >
    <button
      type="button"
      class="sv-fontpick__btn"
      :style="{ width: item.width ? item.width + 'px' : null, fontFamily: currentValue || null }"
      :title="item.label"
      :aria-label="item.label"
      :aria-expanded="open"
      :disabled="!isEnabled"
      @mousedown.prevent
      @click.stop="open = !open"
    >
      <span class="sv-fontpick__label">{{ currentLabel }}</span>
      <svg class="sv-select__caret" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <div v-if="open" class="sv-fontpick__panel" role="listbox">
      <template v-if="optionGroups">
        <div v-for="g in optionGroups" :key="g.label" class="sv-fontpick__group">
          <div class="sv-fontpick__grouplabel">{{ g.label }}</div>
          <button
            v-for="opt in g.items"
            :key="opt.value"
            type="button"
            role="option"
            class="sv-fontpick__opt"
            :class="{ 'is-current': opt.value === currentValue }"
            :aria-selected="opt.value === currentValue"
            :style="{ fontFamily: opt.value }"
            @mousedown.prevent
            @click="choose(opt.value)"
          >{{ opt.text }}</button>
        </div>
      </template>
      <template v-else>
        <button
          v-for="opt in options"
          :key="opt.value"
          type="button"
          role="option"
          class="sv-fontpick__opt"
          :class="{ 'is-current': opt.value === currentValue }"
          :aria-selected="opt.value === currentValue"
          :style="{ fontFamily: opt.value }"
          @mousedown.prevent
          @click="choose(opt.value)"
        >{{ opt.text }}</button>
      </template>
    </div>
  </div>

  <div
    v-else-if="item.type === 'select' && item.editable"
    class="sv-combo"
    :class="{ 'is-disabled': !isEnabled, 'is-open': open }"
  >
    <input
      class="sv-combo__input"
      type="text"
      inputmode="numeric"
      :style="{ width: item.width ? item.width + 'px' : null }"
      :value="currentValue"
      :title="item.label"
      :aria-label="item.label"
      :disabled="!isEnabled"
      @keydown.enter.prevent="commit($event.target.value); $event.target.blur()"
      @blur="commit($event.target.value)"
      @focus="open = true"
    >
    <button
      type="button"
      class="sv-combo__caret"
      :aria-label="item.label"
      :aria-expanded="open"
      :disabled="!isEnabled"
      @mousedown.prevent
      @click.stop="open = !open"
    >
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <div v-if="open" class="sv-combo__panel" role="listbox">
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        role="option"
        class="sv-combo__opt"
        :class="{ 'is-current': opt.value === currentValue }"
        :aria-selected="opt.value === currentValue"
        @mousedown.prevent
        @click="choose(opt.value)"
      >{{ opt.text }}</button>
    </div>
  </div>

  <label
    v-else-if="item.type === 'select' && !hidden"
    class="sv-select"
    :class="{ 'is-disabled': !isEnabled }"
    :title="item.label"
  >
    <select
      :style="{ width: item.width ? item.width + 'px' : null }"
      :aria-label="item.label"
      :disabled="!isEnabled"
      :value="currentValue"
      @change="run($event.target.value)"
    >
      <option value="" disabled>{{ item.label }}</option>
      <template v-if="optionGroups">
        <optgroup v-for="g in optionGroups" :key="g.label" :label="g.label">
          <option v-for="opt in g.items" :key="opt.value" :value="opt.value">{{ opt.text }}</option>
        </optgroup>
      </template>
      <template v-else>
        <option v-for="opt in options" :key="opt.value" :value="opt.value">{{ opt.text }}</option>
      </template>
    </select>
    <svg class="sv-select__caret" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </label>

  <div v-else-if="item.type === 'color'" class="sv-color">
    <button
      type="button"
      class="sv-btn sv-btn--color"
      :title="item.label"
      :aria-label="item.label"
      :aria-expanded="open"
      :disabled="!isEnabled"
      @click.stop="open = !open"
    >
      <span class="sv-btn__ico" v-if="useSvg" v-html="svg" />
      <span class="sv-btn__ico" v-else>{{ item.icon }}</span>
      <span class="sv-color__bar" :class="{ 'is-empty': !currentColor }" :style="{ background: currentColor || 'transparent' }" />
    </button>
    <div v-if="open" class="sv-color__panel">
      <button
        v-for="color in swatches"
        :key="color"
        type="button"
        class="sv-color__swatch"
        :class="{ 'is-current': color.toLowerCase() === currentColor.toLowerCase() }"
        :style="{ background: color }"
        :title="color"
        @click="pick(color)"
      />
      <label class="sv-color__custom">
        <span>Custom</span>
        <input type="color" :value="currentColor || '#000000'" @change="pick($event.target.value)" />
      </label>
      <button type="button" class="sv-color__reset" @click="clear">
        {{ item.resetLabel ?? 'Clear' }}
      </button>
    </div>
  </div>

  <div
    v-else-if="item.type === 'menu' && !hidden"
    class="sv-iconmenu"
    :class="{ 'is-open': open, 'is-disabled': !isEnabled }"
  >
    <button
      type="button"
      class="sv-btn sv-iconmenu__btn"
      :title="item.label"
      :aria-label="item.label"
      :aria-expanded="open"
      :disabled="!isEnabled"
      @mousedown.prevent
      @click.stop="open = !open"
    >
      <span class="sv-btn__ico" v-if="hasIcon(menuActive?.name)" v-html="iconSvg(menuActive?.name)" />
      <span class="sv-btn__ico sv-btn__ico--glyph" v-else>{{ menuActive?.icon }}</span>
      <svg class="sv-select__caret" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
        <path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <div v-if="open" class="sv-iconmenu__panel" role="listbox">
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        role="option"
        class="sv-btn sv-iconmenu__opt"
        :class="{ 'sv-btn--active': opt.value === currentValue }"
        :title="opt.label"
        :aria-label="opt.label"
        :aria-selected="opt.value === currentValue"
        @mousedown.prevent
        @click="chooseMenu(opt)"
      >
        <span class="sv-btn__ico" v-if="hasIcon(opt.name)" v-html="iconSvg(opt.name)" />
        <span class="sv-btn__ico sv-btn__ico--glyph" v-else>{{ opt.icon }}</span>
      </button>
    </div>
  </div>

  <button
    v-else-if="!hidden"
    type="button"
    class="sv-btn"
    :class="{ 'sv-btn--active': isActive }"
    :title="item.label"
    :aria-label="item.label"
    :aria-pressed="isActive"
    :disabled="!isEnabled"
    @mousedown.prevent
    @click="run()"
  >
    <span class="sv-btn__ico" v-if="useSvg" v-html="svg" />
    <span class="sv-btn__ico sv-btn__ico--glyph" v-else>{{ item.icon }}</span>
  </button>
</template>
