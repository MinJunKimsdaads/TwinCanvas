<script setup>
/* 시간축 차트 하나: 이력 띠(bands), 선(lines), 막대(columns) */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { formatDuration, MINUTE, ticks } from './history.js';

const props = defineProps({ chart: { type: Object, required: true }, asTable: Boolean });

const HEIGHT = 150, TOP = 10, BOTTOM = 22;
const box = ref(null);
const width = ref(320);
const active = ref(null);
const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width) width.value = entry.contentRect.width; });
onMounted(() => observer.observe(box.value));
onBeforeUnmount(() => observer.disconnect());

const clock = (t, seconds) => new Date(t).toLocaleTimeString('ko-KR', { hour12: false, hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) });
const isLines = computed(() => props.chart.kind === 'lines');
const isBands = computed(() => props.chart.kind === 'bands');
const left = computed(() => isBands.value ? 34 : 44);
const right = computed(() => width.value - (isLines.value ? 46 : 6));
const x = t => left.value + (t - props.chart.start) / (props.chart.end - props.chart.start) * (right.value - left.value);

const yTicks = computed(() => {
  if (isBands.value) return [];
  if (!isLines.value) return ticks(0, Math.max(4, ...props.chart.columns.map(c => c.value)));
  const all = props.chart.points.flatMap(p => p.v).filter(Number.isFinite);
  if (!all.length) return [0, 1];
  let low = Math.min(...all), high = Math.max(...all);
  // 거의 변하지 않는 값의 작은 흔들림이 크게 보이지 않도록 폭을 넓힌다
  const extra = Math.max(0, (Math.abs(high) * 0.2 || 1) - (high - low)) / 2;
  return ticks(low >= 0 ? Math.max(0, low - extra) : low - extra, high + extra);
});
const digits = computed(() => Math.max(0, ...yTicks.value.map(v => (String(v).split('.')[1] ?? '').length)));
const tickText = v => v.toLocaleString('ko-KR', { minimumFractionDigits: digits.value });
const y = v => {
  const low = yTicks.value[0], high = yTicks.value.at(-1);
  return TOP + (high - v) / (high - low) * (HEIGHT - TOP - BOTTOM);
};

const xTicks = computed(() => {
  const { start, end } = props.chart;
  const step = [2, 5, 10, 15, 30].map(m => m * MINUTE).find(s => (end - start) / s <= Math.max(2, (right.value - left.value) / 55)) ?? 60 * MINUTE;
  const result = [];
  for (let t = Math.ceil(start / step) * step; t <= end; t += step) if (x(t) > left.value + 12 && x(t) < width.value - 16) result.push(t);
  return result;
});

const paths = computed(() => props.chart.series.map((_, i) => props.chart.points
  .filter(p => Number.isFinite(p.v[i]))
  .map((p, n) => `${n ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v[i]).toFixed(1)}`).join('')));
const ends = computed(() => {
  const last = props.chart.points.at(-1);
  if (!last) return [];
  const list = props.chart.series.map((s, i) => ({ ...s, value: last.v[i] })).filter(e => Number.isFinite(e.value)).map(e => ({ ...e, y: y(e.value) }));
  // 끝점이 너무 가까우면 글자가 겹치므로 숨긴다. 값은 말풍선과 표에 있다
  return list.map(e => ({ ...e, label: list.every(o => o === e || Math.abs(o.y - e.y) >= 13) }));
});

function columnPath({ t0, t1, value }) {
  const slot = x(t1) - x(t0), w = Math.min(24, Math.max(2, slot - 2)), x0 = x(t0) + (slot - w) / 2;
  const base = y(0), h = base - y(value), r = Math.min(4, h, w / 2);
  return h > 0 ? `M${x0} ${base}V${base - h + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${base}z` : '';
}

const bandY = i => props.chart.bands.length === 1 ? 14 : 4 + i * 30;
const bandHeight = computed(() => props.chart.bands.length * 30 + (props.chart.bands.length === 1 ? 14 : 4) + BOTTOM);
const flat = computed(() => isBands.value ? props.chart.bands.flatMap((band, row) => band.segments.map(s => ({ ...s, row, band, state: band.states[s.value] }))) : []);
const legend = computed(() => {
  if (isLines.value) return props.chart.series.length > 1 ? props.chart.series.map(s => ({ label: s.name, color: s.color })) : [];
  if (!isBands.value) return [];
  const seen = new Map(flat.value.filter(s => s.state).map(s => [s.state.label, s.state]));
  return [...seen.values()];
});
const shareTotal = computed(() => (props.chart.share || []).reduce((sum, s) => sum + s.seconds, 0));

const marks = computed(() => isBands.value ? flat.value : isLines.value ? props.chart.points : props.chart.columns);
const index = computed(() => active.value === null || !marks.value.length ? null : active.value.t === undefined
  ? Math.min(active.value.i, marks.value.length - 1) : find(active.value));
const tip = computed(() => {
  const m = marks.value[index.value];
  if (!m) return null;
  if (isLines.value) return { x: x(m.t), title: clock(m.t, true), rows: props.chart.series.map((s, i) => ({ color: s.color, value: s.format(m.v[i]), name: s.name })) };
  const range = `${clock(m.t0)}~${clock(m.t1)}`;
  const middle = (x(m.t0) + x(m.t1)) / 2;
  if (isBands.value) return { x: middle, title: `${m.band.name} ${range}`, rows: [{ color: m.state?.color, value: m.state?.label ?? '-', name: formatDuration((m.t1 - m.t0) / 1000) }] };
  return { x: middle, title: range + (index.value === marks.value.length - 1 ? ' (진행 중)' : ''), rows: m.details.map(([name, value]) => ({ value, name })) };
});

function find({ t, row }) {
  if (isLines.value) {
    let best = 0;
    marks.value.forEach((p, i) => { if (Math.abs(p.t - t) < Math.abs(marks.value[best].t - t)) best = i; });
    return best;
  }
  const i = marks.value.findIndex(m => (row === undefined || m.row === row) && t >= m.t0 && t < m.t1);
  return i < 0 ? null : i;
}
function point(event) {
  const rect = box.value.getBoundingClientRect();
  const px = Math.min(right.value - 0.5, Math.max(left.value, event.clientX - rect.left));
  const t = props.chart.start + (px - left.value) / (right.value - left.value) * (props.chart.end - props.chart.start);
  const row = isBands.value ? Math.min(props.chart.bands.length - 1, Math.max(0, Math.floor((event.clientY - rect.top - bandY(0)) / 30))) : undefined;
  active.value = { t, row };
}
function key(event) {
  const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!move) return;
  event.preventDefault();
  active.value = { i: Math.min(marks.value.length - 1, Math.max(0, (index.value ?? marks.value.length) + move)) };
}
function focus(event) {
  if (event.target.matches(':focus-visible')) active.value = { i: marks.value.length - 1 };
}

const table = computed(() => {
  const { chart } = props;
  if (isBands.value) return { head: ['항목', '상태', '시작', '길이'], rows: [...flat.value].sort((a, b) => b.t0 - a.t0).map(s => [s.band.name, s.state?.label ?? '-', clock(s.t0), formatDuration((s.t1 - s.t0) / 1000)]) };
  if (isLines.value) {
    const every = Math.max(1, Math.ceil(chart.points.length / 12));
    return { head: ['시각', ...chart.series.map(s => s.name)], rows: [...chart.points].reverse().filter((_, i) => i % every === 0).map(p => [clock(p.t), ...p.v.map((v, i) => chart.series[i].format(v))]) };
  }
  return { head: ['시작', ...chart.columns[0].details.map(d => d[0])], rows: [...chart.columns].reverse().map(c => [clock(c.t0), ...c.details.map(d => d[1])]) };
});
</script>

<template>
  <figure class="chart">
    <figcaption><b>{{ chart.title }}</b><span>{{ chart.note }}</span></figcaption>
    <ul v-if="legend.length && !asTable" class="legend">
      <li v-for="l in legend" :key="l.label"><i :class="{ line: isLines }" :style="{ background: l.color }" />{{ l.label }}</li>
    </ul>
    <div ref="box" class="plot">
      <div v-if="asTable" class="table" tabindex="0" role="region" :aria-label="`${chart.title} 표`">
        <table>
          <thead><tr><th v-for="h in table.head" :key="h">{{ h }}</th></tr></thead>
          <tbody><tr v-for="(r, i) in table.rows" :key="i"><td v-for="(c, n) in r" :key="n">{{ c }}</td></tr></tbody>
        </table>
      </div>
      <svg
        v-else :width="width" :height="isBands ? bandHeight : HEIGHT" role="img" tabindex="0"
        :aria-label="`${chart.title} 차트. 좌우 화살표로 값을 볼 수 있습니다.`"
        @pointermove="point" @pointerdown="point" @pointerleave="active = null" @focus="focus" @blur="active = null" @keydown="key"
      >
        <rect :width="width" height="100%" fill="transparent" />
        <g v-for="v in yTicks" :key="v">
          <line class="grid" :class="{ base: v === yTicks[0] }" :x1="left" :x2="right" :y1="y(v)" :y2="y(v)" />
          <text :x="left - 6" :y="y(v) + 4" text-anchor="end">{{ tickText(v) }}</text>
        </g>
        <text v-for="t in xTicks" :key="t" :x="x(t)" :y="(isBands ? bandHeight : HEIGHT) - 5" text-anchor="middle">{{ clock(t) }}</text>

        <template v-if="isBands">
          <text v-for="(b, i) in chart.bands" :key="b.name" x="0" :y="bandY(i) + 15">{{ b.name }}</text>
          <rect
            v-for="(s, i) in flat" :key="i" :x="x(s.t0)" :y="bandY(s.row)" :width="Math.max(2, x(s.t1) - x(s.t0) - 2)" height="22" rx="3"
            :fill="s.state?.color ?? '#6b7580'" :opacity="index === null || index === i ? 1 : 0.55"
          />
        </template>
        <template v-else-if="isLines">
          <line v-if="tip" class="cursor" :x1="tip.x" :x2="tip.x" :y1="TOP" :y2="HEIGHT - BOTTOM" />
          <path v-for="(d, i) in paths" :key="i" :d="d" fill="none" :stroke="chart.series[i].color" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
          <g v-for="e in ends" :key="e.name">
            <circle :cx="right" :cy="e.y" r="4" :fill="e.color" stroke="#fff" stroke-width="2" />
            <text v-if="e.label" class="value" :x="right + 7" :y="e.y + 4">{{ e.short(e.value) }}</text>
          </g>
        </template>
        <template v-else>
          <path v-for="(c, i) in chart.columns" :key="c.t0" :d="columnPath(c)" :fill="chart.color" :opacity="index === null || index === i ? 1 : 0.55" />
        </template>
      </svg>
      <div v-if="tip && !asTable" class="tip" :style="tip.x > width / 2 ? { right: `${width - tip.x + 10}px` } : { left: `${tip.x + 10}px` }">
        <div>{{ tip.title }}</div>
        <p v-for="r in tip.rows" :key="r.name"><i v-if="r.color" :style="{ background: r.color }" /><b>{{ r.value }}</b> {{ r.name }}</p>
      </div>
    </div>
    <template v-if="chart.share && shareTotal > 0">
      <div class="share" role="img" :aria-label="chart.share.map(s => `${s.label} ${formatDuration(s.seconds)}`).join(', ')">
        <template v-for="s in chart.share" :key="s.label">
          <span v-if="s.seconds > 0" :style="{ flexGrow: s.seconds, background: s.color }">{{ s.seconds / shareTotal > 0.12 ? `${Math.round(s.seconds / shareTotal * 100)}%` : '' }}</span>
        </template>
      </div>
      <ul class="legend"><li v-for="s in chart.share" :key="s.label"><i :style="{ background: s.color }" />누적 {{ s.label }} {{ formatDuration(s.seconds) }}</li></ul>
    </template>
  </figure>
</template>

<style>
.chart { min-width: 0; margin: 0; padding: 12px; border: 1px solid #e1e5e9; border-radius: 8px; background: #fff; }
.chart figcaption { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; font-size: 13px; }
.chart figcaption span { color: #5c6670; font-size: 12px; }
.plot { position: relative; }
.chart svg { display: block; touch-action: pan-y; }
.chart svg:focus-visible { outline: 2px solid #1f6feb; outline-offset: 2px; }
.chart text { fill: #5c6670; font-size: 11px; font-variant-numeric: tabular-nums; }
.chart text.value { fill: #2b333b; font-weight: 600; }
.chart .grid { stroke: #e7e7e7; }
.chart .grid.base { stroke: #c2c2c2; }
.chart .cursor { stroke: #8a96a3; }
.legend { display: flex; flex-wrap: wrap; gap: 2px 12px; margin: 0 0 4px; padding: 0; list-style: none; color: #5c6670; font-size: 12px; }
.legend i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 2px; }
.legend i.line { height: 3px; vertical-align: middle; }
.share { display: flex; gap: 2px; margin: 8px 0 6px; }
.share span { box-sizing: border-box; min-width: 2px; height: 28px; border-radius: 4px; color: #fff; font-size: 12px; font-weight: 600; line-height: 28px; text-indent: 8px; }
.tip { position: absolute; z-index: 1; top: 0; padding: 6px 9px; border-radius: 6px; background: #1d242b; color: #d5dbe1; font-size: 12px; white-space: nowrap; pointer-events: none; }
.tip b { color: #fff; }
.tip i { display: inline-block; width: 10px; height: 3px; margin-right: 6px; vertical-align: middle; }
.table { max-height: 150px; overflow: auto; }
.table table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
.table th, .table td { padding: 3px 6px; border-bottom: 1px solid #e1e5e9; text-align: right; white-space: nowrap; }
.table th { position: sticky; top: 0; background: #fff; }
.table th:first-child, .table td:first-child { text-align: left; }
</style>
