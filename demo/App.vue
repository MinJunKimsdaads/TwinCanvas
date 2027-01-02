<script setup>
import { computed, onUnmounted, reactive, ref, shallowRef } from 'vue';
import { createMockSource } from '../equipment-format/mock/mock-source.mjs';
import { formatValue, isOutOfRange } from '../src/index.js';
import { evaluateRules } from '../src/rules.js';
import { TwinCanvasView } from '../src/vue.js';
import { groups, profiles } from './equipments.js';
import { chartsFor, createHistory, formatDuration, sampleEvents } from './history.js';
import LampTower from './LampTower.vue';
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
const ranges = [[10, '10분'], [30, '30분'], [60, '1시간']];
const minutes = ref(30);
const asTable = ref(false);
const charts = computed(() => (updated.value, chartsFor(selected.value, history.rows(selected.value.id), minutes.value)));
const activeFaults = reactive({}); // 설비별로 지금 일으킨 이상 상황

const LAMPS = [['red', 'LampRed', '이상'], ['yellow', 'LampYellow', '정지'], ['green', 'LampGreen', '가동']];
/** 3D 모델의 경광등과 같은 규칙으로 상태를 정한다. */
function lampOf(equipment) {
  const { colors } = evaluateRules(equipment, latest[equipment.id] ?? {});
  const [lit, , label] = LAMPS.find(([, material]) => colors.get(material)?.glow > 0) ?? [null, null, '-'];
  return { lit, label };
}
const lamps = computed(() => Object.fromEntries(equipments.map(e => [e.id, lampOf(e)])));
const lamp = computed(() => lamps.value[selected.value.id]);

const clock = time => new Date(time).toLocaleTimeString('ko-KR', { hour12: false, hour: '2-digit', minute: '2-digit' });
function rangeOf(item) {
  const { min, max } = item;
  if (min === undefined) return `${formatValue(item, max)} 이하`;
  if (max === undefined) return `${formatValue(item, min)} 이상`;
  return `${formatValue(item, min)}~${formatValue(item, max)}`;
}
const sentence = computed(() => {
  const v = values.value;
  if (v.is_on === undefined) return '';
  if (!v.is_on) return `${clock(v.end_time)}에 정지했습니다.`;
  const bad = lamp.value.lit === 'red' && selected.value.data.find(d => isOutOfRange(d, v[d.key]));
  if (bad) return `${bad.name} ${formatValue(bad, v[bad.key])}, 정상 범위(${rangeOf(bad)})를 벗어났습니다.`;
  if (lamp.value.lit === 'red') return `비전 ${formatValue(selected.value.data.find(d => d.key === 'vision_status'), v.vision_status)} 상태라서 검사가 멈췄습니다.`;
  return `${clock(v.start_time)}부터 가동하고 있습니다.`;
});

/** 초로 오는 시간은 읽기 쉽게 시간과 분으로 보인다. */
const show = (item, value) => (item.unit === '초' && typeof value === 'number' ? formatDuration(value) : formatValue(item, value));

function setFault(name) {
  activeFaults[selected.value.id] = name;
  source.setFault(selected.value.id, name);
}
function select(id) {
  selected.value = equipments.find(e => e.id === id);
}
</script>

<template>
  <div class="page">
    <header class="side">
      <div class="brand"><b>TwinCanvas</b><span>설비 {{ equipments.length }}대, 가상 데이터</span></div>
      <select class="picker" aria-label="설비 선택" :value="selected.id" @change="select($event.target.value)">
        <optgroup v-for="group in groups" :key="group.name" :label="group.name">
          <option v-for="{ equipment: e } in group.items" :key="e.id" :value="e.id">{{ e.name }} ({{ lamps[e.id].label }})</option>
        </optgroup>
      </select>
      <nav aria-label="설비">
        <section v-for="group in groups" :key="group.name">
          <h2>{{ group.name }}</h2>
          <button v-for="{ label, equipment: e } in group.items" :key="e.id" :aria-current="e.id === selected.id || null" @click="select(e.id)">
            <LampTower :lit="lamps[e.id].lit" /><span>{{ label }}</span><small>{{ lamps[e.id].label }}</small>
          </button>
        </section>
      </nav>
    </header>

    <main :data-status="status">
      <div class="title">
        <LampTower :lit="lamp.lit" :size="40" />
        <div>
          <h1>{{ selected.name }}</h1>
          <p aria-live="polite">{{ sentence }}</p>
        </div>
        <button class="power" @click="source.setPower(selected.id, !values.is_on)">{{ values.is_on ? '정지하기' : '가동하기' }}</button>
      </div>

      <div class="machine">
        <div class="stage">
          <TwinCanvasView :equipment="selected" :values="values" :model-base="modelBase" @status="status = $event.state" />
          <p v-if="status === 'loading'" class="loading">모델을 불러오는 중입니다.</p>
        </div>
        <aside>
          <h2>지금 값</h2>
          <dl>
            <div v-for="item in selected.data" :key="item.key">
              <dt>{{ item.name }}</dt>
              <dd :class="{ bad: isOutOfRange(item, values[item.key]) }">{{ show(item, values[item.key]) }}</dd>
            </div>
          </dl>
          <div class="faults">
            <h2>이상 상황 시험</h2>
            <button
              v-for="f in faults" :key="f.name" class="fault"
              :aria-pressed="activeFaults[selected.id] === f.name" @click="setFault(f.name)"
            >{{ f.label }}</button>
            <button class="reset" :disabled="!activeFaults[selected.id]" @click="setFault(null)">정상 복귀</button>
          </div>
        </aside>
      </div>

      <div class="tools">
        <h2>속성 차트 <span>가상 데이터</span></h2>
        <div class="ranges" role="group" aria-label="기간">
          <button v-for="[m, label] in ranges" :key="m" :aria-pressed="minutes === m" @click="minutes = m">{{ label }}</button>
        </div>
        <button :aria-pressed="asTable" @click="asTable = !asTable">{{ asTable ? '차트로 보기' : '표로 보기' }}</button>
      </div>
      <div class="charts" :style="{ '--columns': Math.max(1, charts.length - 1), '--columns-narrow': charts.length === 5 ? 2 : Math.max(1, charts.length - 1) }">
        <TimeChart v-for="c in charts" :key="`${selected.id}-${c.id}`" :class="c.kind" :chart="c" :as-table="asTable" />
      </div>

      <footer>© 2026 MinJun Kim <a :href="licenses" target="_blank">오픈소스 라이선스</a></footer>
    </main>
  </div>
</template>

<style>
.page { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; }
.side { position: sticky; top: 0; height: 100vh; padding: 20px 8px; overflow: auto; scrollbar-width: thin; }
.brand { padding: 0 12px 4px; }
.brand b { display: block; font-size: 16px; line-height: 24px; font-weight: 600; }
.brand span { color: var(--muted); font-size: 12px; }
.picker { display: none; }
nav h2 { padding: 16px 12px 4px; color: var(--muted); font-size: 12px; line-height: 16px; font-weight: 500; }
nav button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 32px; padding: 0 12px; border: 0; background: none; text-align: left; }
nav button:hover:not(:disabled) { background: #e4eaf0; }
nav button[aria-current] { background: var(--active); font-weight: 600; }
nav button:focus-visible { outline-offset: -2px; }
nav span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
nav small { color: var(--muted); font-size: 12px; font-weight: 400; }

main { min-width: 0; margin: 8px 8px 8px 0; padding: 20px var(--pad) 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); }
.title { display: flex; align-items: center; gap: 14px; margin-bottom: var(--gap); }
.title > div { flex: 1; min-width: 0; }
.title p { min-height: 20px; color: var(--muted); }
.power, .power:hover:not(:disabled) { min-width: 104px; min-height: 36px; border-color: var(--text); background: var(--text); color: #fff; font-weight: 500; }
.power:hover:not(:disabled) { background: #333b43; }
.power:active:not(:disabled) { background: #000; }

.machine { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: var(--pad); }
.stage { position: relative; min-height: 380px; border-radius: var(--radius); overflow: hidden; background: #eef1f4; }
.stage > div { position: absolute; inset: 0; }
.loading { position: absolute; left: 16px; bottom: 12px; color: var(--muted); }
aside dl { margin-top: 4px; }
aside dl div { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border-bottom: 1px solid var(--rule); }
aside dt { color: var(--muted); }
aside dd { text-align: right; }
aside .bad { color: var(--negative); font-weight: 600; }
.faults { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 16px; }
.faults h2, .faults .reset:nth-child(even) { grid-column: 1 / -1; } /* 시험 버튼이 짝수면 정상 복귀가 한 줄을 채운다 */
.faults h2 { margin-bottom: -4px; }
.fault[aria-pressed="true"], .fault[aria-pressed="true"]:hover { border-color: var(--negative); background: #ffedea; color: #831c1e; font-weight: 500; }

.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 24px 0 12px; }
.tools h2 { flex: 1; white-space: nowrap; }
.tools h2 span { margin-left: 6px; color: var(--muted); font-size: 12px; font-weight: 400; }
.ranges { display: flex; gap: 4px; }
.ranges button, .ranges button:hover:not(:disabled) { padding: 5px 8px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; color: var(--muted); }
.ranges button:hover:not(:disabled) { color: var(--text); }
.ranges button[aria-pressed="true"], .ranges button[aria-pressed="true"]:hover { border-bottom-color: var(--accent); color: var(--text); font-weight: 500; }
.charts { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: var(--gap); }
.charts .bands { grid-column: 1 / -1; }
footer { display: flex; gap: 12px; margin-top: 20px; color: var(--muted); font-size: 12px; }

@media (max-width: 1100px) {
  .page { display: block; }
  .side { z-index: 5; display: flex; align-items: center; gap: 12px; height: auto; padding: 8px 16px; background: var(--frame); overflow: visible; }
  .side nav, .brand span { display: none; }
  .brand { padding: 0; }
  .picker { display: block; flex: 1; min-width: 0; max-width: 320px; min-height: 44px; margin-left: auto; padding: 0 10px; border: 1px solid var(--control); border-radius: var(--radius-control); background: var(--surface); }
  main { margin: 0; padding: 16px; border-width: 1px 0 0; border-radius: 0; }
  .charts { grid-template-columns: repeat(var(--columns-narrow), minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .machine { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .stage { min-height: 0; height: 46vh; }
  main button { min-height: 44px; }
  .tools h2 { flex-basis: 100%; }
  .tools { justify-content: space-between; }
  .charts { grid-template-columns: minmax(0, 1fr); }
}
</style>
