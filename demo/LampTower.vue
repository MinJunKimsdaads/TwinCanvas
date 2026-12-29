<script setup>
/* 3D 모델 위의 경광등을 작게 그린 표시. 모델과 같은 규칙으로 켜진다. */
defineProps({ lit: { type: String, default: null }, size: { type: Number, default: 18 } });
const lamps = ['red', 'yellow', 'green'];
</script>

<template>
  <svg class="tower" :width="size / 2" :height="size" viewBox="0 0 9 18" aria-hidden="true">
    <rect v-for="(lamp, i) in lamps" :key="lamp" x="1" :y="i * 5" width="7" height="4.4" rx="0.8" :fill="`var(--lamp-${lamp === lit ? lamp : 'off'})`" />
    <rect x="3.5" y="15" width="2" height="3" fill="#8a95a0" />
  </svg>
</template>

<style>
.tower { flex: none; }
.tower rect { transition: fill 0.2s; }
</style>
