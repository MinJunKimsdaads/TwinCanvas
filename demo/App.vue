<script setup>
import { computed, onUnmounted, reactive, ref } from 'vue';
import rotary from '../equipment-format/examples/rotary-01.json';
import sterilizer from '../equipment-format/examples/sterilizer-01.json';
import stick from '../equipment-format/examples/stick-01.json';
import tank from '../equipment-format/examples/tank-01.json';
import { createMockSource } from '../equipment-format/mock/mock-source.mjs';
import { formatValue, isOutOfRange } from '../src/index.js';
import { TwinCanvasView } from '../src/vue.js';

// 살균기와 탱크는 GLB가 아직 없다
const equipments = [stick, rotary, sterilizer, tank];

const source = createMockSource(equipments);
const latest = reactive({});
const unsubscribe = source.subscribe(({ equipmentId, values }) => { latest[equipmentId] = values; });
source.start();
onUnmounted(() => { unsubscribe(); source.stop(); });

const selected = ref(stick);
const status = ref('');
// GitHub Pages처럼 하위 경로에 올려도 모델을 찾도록 배포 경로를 붙인다
const modelBase = `${import.meta.env.BASE_URL}factoryEquipment/`;
const values = computed(() => latest[selected.value.id] ?? {});
const faults = computed(() => source.faults(selected.value.id));
</script>

<template>
  <div class="page">
    <nav>
      <button v-for="e in equipments" :key="e.id" :class="{ on: e === selected }" @click="selected = e">
        {{ e.name }}<small>{{ latest[e.id]?.is_on ? '가동' : '정지' }}</small>
      </button>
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
h1 { margin: 0; font-size: 16px; }
p { margin: 0; }
button { padding: 8px 10px; border: 1px solid #c5ccd3; border-radius: 6px; background: #fff; font: inherit; text-align: left; cursor: pointer; }
button.on { border-color: #1f6feb; background: #eaf2ff; }
small { display: block; color: #5c6670; }
dl { display: grid; grid-template-columns: 1fr auto; gap: 6px; margin: 8px 0; }
dd { margin: 0; font-variant-numeric: tabular-nums; }
.bad { color: #d8231c; font-weight: 600; }
@media (max-width: 800px) { .page { grid-template-columns: 1fr; grid-template-rows: auto 60vh auto; height: auto; } }
</style>
