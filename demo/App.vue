<script setup>
import { computed, onUnmounted, reactive, ref, shallowRef } from 'vue';
import { createMockSource } from '../equipment-format/mock/mock-source.mjs';
import { formatValue, isOutOfRange } from '../src/index.js';
import { TwinCanvasView } from '../src/vue.js';
import { groups, profiles } from './equipments.js';
import { chartsFor, createHistory, sampleEvents } from './history.js';
import TimeChart from './TimeChart.vue';

const equipments = groups.flatMap(group => group.items.map(item => item.equipment));
const source = createMockSource(equipments, { profiles });
const selected = ref(equipments[0]);
const latest = reactive({});
const history = createHistory();
const updated = shallowRef(0); // 고른 설비의 기록이 늘면 차트를 다시 그린다
source.history({ minutes: 70, events: sampleEvents(equipments.map(e => e.id), source.faults) }).forEach(history.add);
const unsubscribe = source.subscribe(message => {
  latest[message.equipmentId] = message.values;
  history.add(message);
  if (message.equipmentId === selected.value.id) updated.value += 1;
});
source.start();
onUnmounted(() => { unsubscribe(); source.stop(); });

const status = ref('');
// GitHub Pages처럼 하위 경로에 올려도 모델을 찾도록 배포 경로를 붙인다
const modelBase = `${import.meta.env.BASE_URL}factoryEquipment/`;
const licenses = `${import.meta.env.BASE_URL}open-source-licenses.txt`; // 빌드할 때 만들어진다
const values = computed(() => latest[selected.value.id] ?? {});
const faults = computed(() => source.faults(selected.value.id));
const minutes = ref(30);
const asTable = ref(false);
const charts = computed(() => (updated.value, chartsFor(selected.value, history.rows(selected.value.id), minutes.value)));
const activeFaults = reactive({}); // 설비별로 지금 일으킨 이상 상황

function setFault(name) {
  activeFaults[selected.value.id] = name;
  source.setFault(selected.value.id, name);
}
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
      <button class="power" :class="{ stop: values.is_on }" @click="source.setPower(selected.id, !values.is_on)">
        {{ values.is_on ? '정지하기' : '가동하기' }}
      </button>
      <div class="faults">
        <h2>이상 상황 시험</h2>
        <button
          v-for="f in faults" :key="f.name" class="fault"
          :aria-pressed="activeFaults[selected.id] === f.name" @click="setFault(f.name)"
        >{{ f.label }}</button>
        <button class="reset" :disabled="!activeFaults[selected.id]" @click="setFault(null)">정상 복귀</button>
      </div>
    </aside>
    <div class="charts">
      <div class="tools">
        <h2>속성 차트 <small>가상 데이터</small></h2>
        <button v-for="m in [10, 30, 60]" :key="m" :class="{ on: minutes === m }" :aria-pressed="minutes === m" @click="minutes = m">{{ m === 60 ? '1시간' : `${m}분` }}</button>
        <button :class="{ on: asTable }" :aria-pressed="asTable" @click="asTable = !asTable">표로 보기</button>
      </div>
      <TimeChart v-for="(c, i) in charts" :key="`${selected.id}-${c.id}`" :class="{ wide: i === 0 && charts.length % 2 }" :chart="c" :as-table="asTable" />
    </div>
    <footer>© 2026 MinJun Kim <a :href="licenses" target="_blank">오픈소스 라이선스</a></footer>
  </div>
</template>

<style>
body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #2b333b; }
.page { display: grid; grid-template: "nav main aside" minmax(0, 1fr) "nav charts aside" 46vh "footer footer footer" auto / 220px minmax(0, 1fr) 320px; height: 100vh; }
nav { grid-area: nav; }
aside { grid-area: aside; }
footer { grid-area: footer; display: flex; gap: 12px; padding: 6px 16px; border-top: 1px solid #e1e5e9; color: #5c6670; font-size: 12px; }
footer a { color: inherit; }
nav, aside { display: flex; flex-direction: column; gap: 8px; padding: 16px; overflow: auto; }
main { grid-area: main; min-height: 0; }
.charts { grid-area: charts; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(max(300px, 40%), 100%), 1fr)); align-content: start; gap: 12px; padding: 12px; overflow: auto; border-top: 1px solid #e1e5e9; background: #f7f8fa; }
.charts .wide { grid-column: 1 / -1; }
.tools { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.tools h2 { flex: 1 0 auto; }
.tools small { display: inline; margin-left: 4px; font-weight: 400; }
.tools button { padding: 4px 10px; }
section { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
section button { flex: 1 0 auto; }
h1 { margin: 0; font-size: 16px; }
h2 { flex-basis: 100%; margin: 0; font-size: 13px; }
p { margin: 0; }
button { padding: 8px 10px; border: 1px solid #c5ccd3; border-radius: 6px; background: #fff; font: inherit; text-align: left; cursor: pointer; }
button:hover:not(:disabled) { border-color: #8a96a3; background: #f5f7f9; }
button:focus-visible { outline: 2px solid #1f6feb; outline-offset: 2px; }
button.on, button.on:hover { border-color: #1f6feb; background: #eaf2ff; }
aside button { min-height: 40px; text-align: center; }
.power, .power:hover:not(:disabled) { border-color: #1f6feb; background: #1f6feb; color: #fff; font-weight: 600; }
.power:hover:not(:disabled) { background: #1a5fcb; }
.power.stop, .power.stop:hover:not(:disabled) { border-color: #2b333b; background: #2b333b; }
.power.stop:hover:not(:disabled) { background: #3d4751; }
.faults { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; padding-top: 16px; border-top: 1px solid #e1e5e9; }
.faults h2, .reset { grid-column: 1 / -1; }
.fault[aria-pressed="true"], .fault[aria-pressed="true"]:hover { border-color: #d8231c; background: #fdecea; color: #b01a14; font-weight: 600; }
.reset:disabled { border-color: #e1e5e9; background: #f5f7f9; color: #6b7580; cursor: default; }
small { display: block; color: #5c6670; }
dl { display: grid; grid-template-columns: 1fr auto; gap: 6px; margin: 8px 0; }
dd { margin: 0; font-variant-numeric: tabular-nums; }
.bad { color: #d8231c; font-weight: 600; }
@media (max-width: 800px) { .page { grid-template: "nav" auto "main" 60vh "aside" auto "charts" auto "footer" auto / minmax(0, 1fr); height: auto; } }
</style>
