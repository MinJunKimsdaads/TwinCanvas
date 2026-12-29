<script setup>
import { computed, onUnmounted, reactive, ref } from 'vue';
import { createMockSource } from '../equipment-format/mock/mock-source.mjs';
import { formatValue, isOutOfRange } from '../src/index.js';
import { TwinCanvasView } from '../src/vue.js';
import { groups, profiles } from './equipments.js';

const equipments = groups.flatMap(group => group.items.map(item => item.equipment));
const source = createMockSource(equipments, { profiles });
const latest = reactive({});
const unsubscribe = source.subscribe(({ equipmentId, values }) => { latest[equipmentId] = values; });
source.start();
onUnmounted(() => { unsubscribe(); source.stop(); });

const selected = ref(equipments[0]);
const status = ref('');
// GitHub Pages처럼 하위 경로에 올려도 모델을 찾도록 배포 경로를 붙인다
const modelBase = `${import.meta.env.BASE_URL}factoryEquipment/`;
const values = computed(() => latest[selected.value.id] ?? {});
const faults = computed(() => source.faults(selected.value.id));
</script>

<template>
  <div class="page">
    <nav>
      <section v-for="group in groups" :key="group.name">
        <h2>{{ group.name }}</h2>
        <button v-for="{ label, equipment: e } in group.items" :key="e.id" :class="{ on: e.id === selected.id }" @click="selected = e">
          {{ label }}<small>{{ latest[e.id]?.is_on ? '가동' : '정지' }}</small>
        </button>
      </section>
    </nav>
    <main>
      <TwinCanvasView :equipment="selected" :values="values" :model-base="modelBase" @status="status = $event.state" />
    </main>
    <aside>
      <h1>{{ selected.name }}</h1>
      <p>모델 상태: {{ status }}</p>
      <dl>
        <template v-for="item in selected.data" :key="item.key">
          <dt>{{ item.name }}</dt>
          <dd :class="{ bad: isOutOfRange(item, values[item.key]) }">{{ formatValue(item, values[item.key]) }}</dd>
        </template>
      </dl>
      <button @click="source.setPower(selected.id, !values.is_on)">{{ values.is_on ? '정지하기' : '가동하기' }}</button>
      <button v-for="f in faults" :key="f.name" @click="source.setFault(selected.id, f.name)">{{ f.label }}</button>
      <button @click="source.setFault(selected.id, null)">정상 복귀</button>
    </aside>
  </div>
</template>

<style>
body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #2b333b; }
.page { display: grid; grid-template-columns: 220px minmax(0, 1fr) 320px; height: 100vh; }
nav, aside { display: flex; flex-direction: column; gap: 8px; padding: 16px; overflow: auto; }
main { min-height: 0; }
section { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
section button { flex: 1 0 auto; }
h1 { margin: 0; font-size: 16px; }
h2 { flex-basis: 100%; margin: 0; font-size: 13px; }
p { margin: 0; }
button { padding: 8px 10px; border: 1px solid #c5ccd3; border-radius: 6px; background: #fff; font: inherit; text-align: left; cursor: pointer; }
button.on { border-color: #1f6feb; background: #eaf2ff; }
small { display: block; color: #5c6670; }
dl { display: grid; grid-template-columns: 1fr auto; gap: 6px; margin: 8px 0; }
dd { margin: 0; font-variant-numeric: tabular-nums; }
.bad { color: #d8231c; font-weight: 600; }
@media (max-width: 800px) { .page { grid-template-columns: 1fr; grid-template-rows: auto 60vh auto; height: auto; } }
</style>
