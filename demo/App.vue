<script setup>
import { computed, onUnmounted, reactive, ref } from 'vue';
import rotary from '../equipment-format/examples/rotary-01.json';
import stick from '../equipment-format/examples/stick-01.json';
import { createMockSource } from '../equipment-format/mock/mock-source.mjs';
import { formatValue, isOutOfRange } from '../src/index.js';
import EquipmentTab from './EquipmentTab.vue';

// GLB가 아직 없는 설비
const tubular = { ...stick, id: 'tubular-01', name: '튜블라 포장기 1호 (모델 없음)', model: { url: 'tubular.glb' } };
const equipments = [stick, rotary, tubular];

const source = createMockSource(equipments);
const latest = reactive({});
const unsubscribe = source.subscribe(({ equipmentId, values }) => { latest[equipmentId] = values; });
source.start();
onUnmounted(() => { unsubscribe(); source.stop(); });

const selected = ref(stick);
const show3d = ref(true);
const status = ref('');
const values = computed(() => latest[selected.value.id] ?? {});
const faults = computed(() => source.faults(selected.value.id));
</script>

<template>
  <div class="page">
    <nav>
      <button v-for="e in equipments" :key="e.id" :class="{ on: e === selected }" @click="selected = e">
        {{ e.name }}<small>{{ formatValue(e.data[1], latest[e.id]?.status) }}</small>
      </button>
      <button @click="show3d = !show3d">{{ show3d ? '다른 탭으로 이동' : '3D 탭으로 돌아오기' }}</button>
    </nav>
    <main>
      <keep-alive>
        <EquipmentTab v-if="show3d" :equipment="selected" :values="values" @status="status = $event.state" />
      </keep-alive>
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
      <button @click="source.setPower(selected.id, !values.power)">전원 {{ values.power ? '끄기' : '켜기' }}</button>
      <button v-for="f in faults" :key="f.name" @click="source.setFault(selected.id, f.name)">{{ f.label }}</button>
      <button @click="source.setFault(selected.id, null)">정상 복귀</button>
    </aside>
  </div>
</template>

<style>
body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #2b333b; }
.page { display: grid; grid-template-columns: 220px minmax(0, 1fr) 260px; height: 100vh; }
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
