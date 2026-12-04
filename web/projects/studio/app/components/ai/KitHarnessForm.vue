<script setup lang="ts">
import { Button } from '@bosca/ui'
import type { HarnessForm, HarnessFormAnswers, HarnessFormField, HarnessFormValue } from '~/utils/kitHarness'

const props = defineProps<{
  form: HarnessForm
  options: { optionId: string; name: string }[]
  busy: boolean
}>()
const emit = defineEmits<{ decide: [optionId: string, answers?: HarnessFormAnswers] }>()

const schema = props.form.requestedSchema
const fields = Object.entries(schema.properties).map(([name, field], index) => ({
  name,
  field,
  id: `kit-question-field-${index}`,
  required: schema.required?.includes(name) ?? false,
  choices: field.oneOf ?? field.items?.anyOf
    ?? (field.enum ?? field.items?.enum)?.map(value => ({ const: value, title: value, description: undefined })),
}))
const answers = reactive(new Map<string, HarnessFormValue>())
for (const { name, field, required } of fields) {
  if (field.default != null) answers.set(name, field.default)
  else if (required && field.type === 'array') answers.set(name, [])
}

function inputType(field: HarnessFormField) {
  if (field.type === 'integer' || field.type === 'number') return 'number'
  if (field.format === 'email' || field.format === 'date') return field.format
  if (field.format === 'uri') return 'url'
  return 'text'
}

function onInput(name: string, input: HTMLInputElement) {
  if (!input.value) answers.delete(name)
  else answers.set(name, input.type === 'number' ? input.valueAsNumber : input.value)
}

function onSelect(name: string, select: HTMLSelectElement, field: HarnessFormField, required: boolean) {
  if (field.type === 'array') {
    const values = Array.from(select.selectedOptions, option => option.value)
    if (values.length || required) answers.set(name, values)
    else answers.delete(name)
  } else if (select.selectedIndex === 0) {
    answers.delete(name)
  } else {
    answers.set(name, field.type === 'boolean' ? select.value === 'true' : select.value)
  }
}

function selectionContains(name: string, value: string) {
  const selected = answers.get(name)
  return Array.isArray(selected) ? selected.includes(value) : String(selected) === value
}

const invalidSelection = computed(() => fields.some(({ name, field }) => {
  const selected = answers.get(name)
  return Array.isArray(selected) && (selected.length < (field.minItems ?? 0) || selected.length > (field.maxItems ?? Infinity))
}))

function submit() {
  if (!props.busy && !invalidSelection.value) emit('decide', 'accept', Object.fromEntries(answers))
}
</script>

<template>
  <form class="kit-question" @submit.prevent="submit">
    <p v-if="form.message" class="kit-question-message">{{ form.message }}</p>
    <strong v-if="schema.title">{{ schema.title }}</strong>
    <p v-if="schema.description">{{ schema.description }}</p>
    <div v-for="{ name, field, id, required, choices } in fields" :key="name" class="kit-question-field">
      <label :for="id">{{ field.title || name }}</label>
      <p v-if="field.description" :id="`${id}-description`">{{ field.description }}</p>
      <select
        v-if="choices || field.type === 'boolean'"
        :id="id"
        :aria-describedby="field.description ? `${id}-description` : undefined"
        :multiple="field.type === 'array'"
        :required="required && field.type !== 'array'"
        @change="onSelect(name, $event.target as HTMLSelectElement, field, required)"
      >
        <option
          v-if="field.type !== 'array'"
          value=""
          :selected="!answers.has(name)"
          :disabled="required"
        >Select an answer</option>
        <template v-if="choices">
          <option
            v-for="option in choices"
            :key="option.const"
            :value="option.const"
            :selected="selectionContains(name, option.const)"
          >
            {{ option.title }}{{ option.description ? ' — ' + option.description : '' }}
          </option>
        </template>
        <template v-else>
          <option value="true" :selected="answers.get(name) === true">Yes</option>
          <option value="false" :selected="answers.get(name) === false">No</option>
        </template>
      </select>
      <div v-if="field.suggestions?.length" class="kit-question-suggestions">
        <Button
          v-for="suggestion in field.suggestions"
          :key="suggestion"
          size="sm"
          type="button"
          :aria-pressed="answers.get(name) === suggestion"
          :disabled="busy"
          @click="answers.set(name, suggestion)"
        >{{ suggestion }}</Button>
      </div>
      <input
        v-if="!choices && field.type !== 'boolean'"
        :id="id"
        :aria-describedby="field.description ? `${id}-description` : undefined"
        :type="inputType(field)"
        :required="required"
        :minlength="field.minLength"
        :maxlength="field.maxLength"
        :min="field.minimum"
        :max="field.maximum"
        :step="field.type === 'integer' ? '1' : 'any'"
        :value="answers.get(name)"
        autocomplete="off"
        @input="onInput(name, $event.target as HTMLInputElement)"
      >
      <small v-if="field.type === 'array' && (field.minItems || field.maxItems !== undefined)">
        <span v-if="field.minItems">Select at least {{ field.minItems }}. </span>
        <span v-if="field.maxItems !== undefined">Select up to {{ field.maxItems }}.</span>
      </small>
    </div>
    <div class="kit-question-actions">
      <Button
        v-for="option in options"
        :key="option.optionId"
        size="sm"
        :type="option.optionId === 'accept' ? 'submit' : 'button'"
        :disabled="busy || (option.optionId === 'accept' && invalidSelection)"
        @click="option.optionId !== 'accept' && emit('decide', option.optionId)"
      >{{ option.name }}</Button>
    </div>
  </form>
</template>

<style scoped>
.kit-question, .kit-question-field { display: grid; gap: 8px; }
.kit-question p { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.kit-question-message { font-weight: 500; }
.kit-question-field { margin-top: 4px; min-width: 0; }
.kit-question-field label { font-weight: 600; overflow-wrap: anywhere; white-space: pre-wrap; }
.kit-question-field input, .kit-question-field select {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  background: var(--bg-2);
  color: var(--fg-0);
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  font: inherit;
}
.kit-question-suggestions, .kit-question-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
</style>
