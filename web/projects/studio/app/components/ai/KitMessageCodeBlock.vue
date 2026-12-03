<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

defineProps<{ code?: string; language?: string }>()
const MermaidDiagram = defineAsyncComponent(() => import('~/components/document/MermaidDiagram.vue').then(module => module.default))
</script>

<template>
  <MermaidDiagram v-if="language === 'mermaid' && code" :content="code" />
  <pre v-else><slot /></pre>
</template>
