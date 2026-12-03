<script setup lang="ts">
import CommonMarkdown from '~/components/common/CommonMarkdown.vue'
import KitMessageCodeBlock from './KitMessageCodeBlock.vue'
import KitMessageLink from './KitMessageLink.vue'
import KitMessageImage from './KitMessageImage.vue'

defineProps<{ text: string }>()
const components = { a: KitMessageLink, img: KitMessageImage, pre: KitMessageCodeBlock }
</script>

<template>
  <!-- Keep the reply readable while MDC's async setup is pending. -->
  <Suspense>
    <CommonMarkdown class="kit-message-content" :value="text" :components="components" />
    <template #fallback>
      <div class="kit-message-content kit-message-fallback">{{ text }}</div>
    </template>
  </Suspense>
</template>

<style scoped>
.kit-message-content { white-space: normal; }
.kit-message-fallback { white-space: pre-wrap; }
</style>
