<script setup lang="ts">
defineOptions({ inheritAttrs: false })
const props = defineProps<{ src?: string; alt?: string }>()
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const metadataId = computed(() => {
  if (!props.src?.startsWith('/') || props.src.startsWith('//')) return null
  const url = new URL(props.src, 'https://studio.invalid')
  if (url.origin !== 'https://studio.invalid') return null
  const id = url.pathname === '/api/v1/content/metadata/download'
    ? url.searchParams.get('id')
    : url.pathname.startsWith('/content/image/') ? url.pathname.slice('/content/image/'.length).split('.')[0] : null
  return id && uuidPattern.test(id) ? id : null
})
const label = computed(() => props.alt?.trim() || 'Generated image')
const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
</script>

<template>
  <span
    v-if="metadataId"
    class="kit-message-image-result"
    role="group"
    :aria-label="label">
    <span v-if="failed" class="kit-message-image-error">
      Couldn’t load {{ label }}.
      <a :href="src" target="_blank" rel="noopener noreferrer">Open image</a>
    </span>
    <a
      v-else
      class="kit-message-image-link"
      :href="src"
      target="_blank"
      rel="noopener noreferrer">
      <img
        class="kit-message-image"
        :src="src"
        :alt="label"
        loading="lazy"
        @error="failed = true">
    </a>
    <span class="kit-message-image-actions" aria-label="Generated image actions">
      <NuxtLink class="kit-message-image-metadata-link" :to="`/cms/metadata/${metadataId}`" :aria-label="`View metadata for ${label}`">
        <Icon name="database" :size="12" />
        <span>View metadata</span>
      </NuxtLink>
    </span>
  </span>
  <span v-else>![{{ alt ?? '' }}]({{ src ?? '' }})</span>
</template>

<style scoped>
.kit-message-image-result { display: flex; flex-direction: column; width: fit-content; max-width: 100%; margin: 8px 0; }
.kit-message-image-link { display: block; width: fit-content; max-width: 100%; }
.kit-message-image { display: block; max-width: 100%; max-height: 520px; object-fit: contain; border-radius: var(--r-sm); background: var(--bg-2); }
.kit-message-image-error { display: block; margin: 8px 0; color: var(--fg-2); font-size: 12.5px; }
.kit-message-image-error a { color: var(--accent, var(--fg-0)); text-decoration: underline; }
.kit-message-image-actions { display: flex; justify-content: flex-end; margin-top: 6px; }
.kit-message-image-metadata-link { display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid var(--line-2); border-radius: var(--r-sm); background: var(--bg-2); color: var(--fg-1); font-size: 12px; font-weight: 500; line-height: 1; text-decoration: none; }
.kit-message-image-metadata-link:hover { background: var(--bg-3); }
</style>
