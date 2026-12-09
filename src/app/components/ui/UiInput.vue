<script setup lang="ts">
const model = defineModel<string>({ required: true })
</script>

<template>
  <input v-model="model" class="field" />
</template>

<style scoped>
.field { min-height: 40px; }
</style>
