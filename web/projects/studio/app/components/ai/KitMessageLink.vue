<script setup lang="ts">
import { safeHarnessLink } from '~/utils/kitHarness'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ href?: string; title?: string }>()
const destination = computed(() => safeHarnessLink(props.href))
</script>

<template>
  <NuxtLink v-if="destination?.startsWith('/')" :to="destination" :title="title"><slot /></NuxtLink>
  <a
    v-else-if="destination"
    :href="destination"
    :title="title"
    target="_blank"
    rel="noopener noreferrer"><slot /></a>
  <span v-else><slot /></span>
</template>
