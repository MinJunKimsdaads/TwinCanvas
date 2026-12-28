<script setup>
import { TwinCanvasView } from '../src/vue.js';

defineProps({ equipment: Object, values: Object });
defineEmits(['status']);

// GitHub Pages처럼 하위 경로에 올려도 모델을 찾도록 배포 경로를 붙인다
const modelBase = `${import.meta.env.BASE_URL}factoryEquipment/`;
</script>

<template>
  <div style="height: 100%">
    <TwinCanvasView :equipment="equipment" :values="values" :model-base="modelBase" @status="$emit('status', $event)" />
  </div>
</template>
