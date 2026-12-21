<script setup>
import { computed } from 'vue';
import ToolbarItem from './ToolbarItem.vue';

const props = defineProps({
  editor: { type: Object, required: true },
  /** Array of groups; each group is an array of registered button names. */
  layout: { type: Array, required: true },
  tick: { type: Number, default: 0 }
});

/** Resolve names to registry entries, dropping anything whose plugin is absent. */
const groups = computed(() =>
  props.layout
    .map((group) => group.map((name) => props.editor.ui.buttons.get(name)).filter(Boolean))
    .filter((group) => group.length)
);
</script>

<template>
  <!-- Items are flattened into one wrapping flex row rather than kept in atomic
       group boxes: a whole group used to wrap to a new line even when only part
       of it didn't fit, stranding a few buttons on a sparse bottom row while the
       row above still had space. Flat items pack every row fully; a thin divider
       between groups keeps the visual grouping. -->
  <div class="sv-toolbar" role="toolbar">
    <template v-for="(group, gi) in groups" :key="gi">
      <div v-if="gi > 0" class="sv-toolbar__sep" aria-hidden="true" />
      <ToolbarItem
        v-for="item in group"
        :key="item.name"
        :item="item"
        :editor="editor"
        :tick="tick"
      />
    </template>
  </div>
</template>
