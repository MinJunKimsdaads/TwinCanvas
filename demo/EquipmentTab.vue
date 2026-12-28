<script setup>
import { TwinCanvasView } from '../src/vue.js';

defineProps({ equipment: Object, values: Object });
defineEmits(['status']);
</script>

<template>
  <div style="height: 100%">
    <TwinCanvasView :equipment="equipment" :values="values" @status="$emit('status', $event)" />
  </div>
</template>
