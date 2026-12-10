<script setup lang="ts">
/**
 * Button at the upper left of a content editor's attributes panel that
 * collapses the panel to a narrow strip, giving the content the full width
 * while writing, and expands it again from that strip. The choice is a saved
 * preference, so it carries from one item to the next.
 */
const { tweaks, setTweak } = useTweaks()

const shown = computed(() => tweaks.value.showAttributes)
const label = computed(() => shown.value ? 'Hide attributes' : 'Show attributes')
</script>

<template>
  <!-- The preference lives in the browser, so the server cannot render it. -->
  <ClientOnly>
    <button
      type="button"
      class="attributes-panel-toggle"
      :title="label"
      :aria-label="label"
      :aria-pressed="shown"
      @click="setTweak('showAttributes', !shown)"
    >
      <Icon :name="shown ? 'panel-right-close' : 'panel-right-open'" :size="14" color="var(--fg-2)" />
    </button>
  </ClientOnly>
</template>

<style scoped>
/* Same footprint as the status row's other icon button (active jobs). */
.attributes-panel-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--r-xs);
  background: transparent;
  cursor: pointer;
  transition: background 0.12s;
}
.attributes-panel-toggle:hover { background: var(--bg-3); }
</style>
