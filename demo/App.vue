<script setup>
import { ref } from 'vue';
import '../src/styles/editor.css';

// One editor plus a shared Fonts tab, the way a CMS embeds it. A font uploaded on
// the Fonts tab reaches the editor without it being remounted.
const tab = ref('screen');

const screen = ref(`
<div class="sv-panels" data-sv-block="panels" data-sv-columns="1">
  <div class="sv-panel">
    <h1 class="sv-panel__title">MEETING IN PROGRESS</h1>
    <dl class="sv-fields" data-sv-colon="align">
      <dt>Event</dt><dd>Coordination &amp; Technical Briefing</dd>
      <dt>Host</dt><dd>Media Team</dd>
      <dt>Time</dt><dd>14.00 – 16.00</dd>
      <dt>Status</dt><dd><span style="color: #e63946">Occupied</span></dd>
    </dl>
    <p><em>Please keep quiet — a recording session is in progress.</em></p>
  </div>
</div>
`.trim());

const tv = { title: 'Smartiv Room Display', rootFontSize: '16px' };

const fontsUsed = ref([]);
</script>

<template>
  <h1 style="font-size:20px;margin:0 0 4px">Smartiv HTML Editor</h1>
  <p style="margin:0 0 14px;color:#5b6773;font-size:14px">
    One editor and a shared font catalogue: upload on the <strong>Fonts</strong>
    tab and the dropdown picks it up immediately.
  </p>

  <nav style="display:flex;gap:8px;margin-bottom:16px">
    <button
      v-for="t in ['screen', 'fonts']"
      :key="t"
      :style="{
        padding: '7px 16px', borderRadius: '6px', cursor: 'pointer', font: 'inherit',
        border: '1px solid ' + (tab === t ? '#0b63c5' : '#d8dee7'),
        background: tab === t ? '#0b63c5' : 'transparent',
        color: tab === t ? '#fff' : 'inherit'
      }"
      @click="tab = t"
    >{{ t === 'screen' ? 'Screen' : 'Fonts' }}</button>
  </nav>

  <!-- Kept mounted: switching tabs must not reset the editor. -->
  <div v-show="tab === 'screen'">
    <SmartivEditor
      v-model="screen"
      :options="{ tv, autoDownload: false, fontBundledBase: '/bundled-fonts/' }"
      min-height="360px"
      @update:fonts="fontsUsed = $event"
    />
    <p style="margin:6px 0 0;font-size:12px;color:#5b6773">
      Fonts used: <code>{{ fontsUsed.length ? fontsUsed.join(', ') : 'none' }}</code>
    </p>
  </div>

  <div v-show="tab === 'fonts'">
    <SmartivFontManager />
  </div>
</template>
