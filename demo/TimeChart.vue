<script setup>
/* 속성 차트 카드 하나: 이력 띠(bands), 선(lines), 막대(columns) */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { init } from './echarts.js';
import { formatDuration, MINUTE, ticks } from './history.js';

const props = defineProps({ chart: { type: Object, required: true }, asTable: Boolean });

const MUTED = '#56606a', GRID = '#e8ecf0', AXIS = '#b9c2cb';
const FONT = '"IBM Plex Sans KR", system-ui, sans-serif';
const plot = ref(null);
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let view = null;
let observer = null;
let index = null; // 키보드로 보고 있는 자리

const clock = (t, seconds) => new Date(t).toLocaleTimeString('ko-KR', { hour12: false, hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) });
const kind = computed(() => props.chart.kind);
const flat = computed(() => kind.value === 'bands'
  ? props.chart.bands.flatMap((band, row) => band.segments.map(s => ({ ...s, row, band, state: band.states[s.value] ?? { label: '-', color: '#6b7580' } }))) : []);
const legend = computed(() => [...new Map(flat.value.map(s => [s.state.label, s.state])).values()]);
const shareTotal = computed(() => (props.chart.share || []).reduce((sum, s) => sum + s.seconds, 0));
// 카드 위에 크게 보일 값: 이력은 가동률과 멈춤, 선은 지금 값, 막대는 기간 합계
const figures = computed(() => {
  if (kind.value === 'columns') return props.chart.totals.map(([name, value]) => ({ name, value }));
  if (kind.value === 'bands') {
    const [on, off] = props.chart.share || [];
    return [
      ...(shareTotal.value ? [{ name: '가동률', value: `${Math.round(on.seconds / shareTotal.value * 100)}%` }, { name: '누적 가동', value: formatDuration(on.seconds) }, { name: '누적 비가동', value: formatDuration(off.seconds) }] : []),
      ...props.chart.totals.map(([name, value]) => ({ name, value })),
    ];
  }
  const last = props.chart.points.at(-1);
  return props.chart.series.map((s, i) => ({ name: props.chart.series.length > 1 ? s.name : '지금', color: props.chart.series.length > 1 ? s.color : null, value: last ? s.format(last.v[i]) : '-' }));
});

/* 이름과 값은 데이터에서 오므로 HTML 문자열이 아니라 글자로 넣는다 */
function tipContent(title, rows) {
  const box = document.createElement('div');
  box.className = 'tip';
  const head = document.createElement('div');
  head.textContent = title;
  box.append(head, ...rows.map(({ color, value, name }) => {
    const row = document.createElement('p'), key = document.createElement('i'), strong = document.createElement('b'), label = document.createElement('span');
    key.style.background = color ?? 'transparent';
    strong.textContent = value;
    label.textContent = name;
    row.append(key, label, strong);
    return row;
  }));
  return box;
}

const tooltip = {
  confine: true, transitionDuration: 0.1, backgroundColor: '#1d242b', borderWidth: 0, padding: [8, 11],
  textStyle: { color: '#d5dbe1', fontSize: 12, fontFamily: FONT }, extraCssText: 'border-radius: 6px; box-shadow: 0 4px 12px rgba(20, 28, 36, 0.18);',
};
const axisLabel = { color: MUTED, fontSize: 11, fontFamily: FONT };

function timeAxis({ start, end }) {
  const width = (plot.value?.clientWidth || 320) - 50;
  const step = [2, 5, 10, 15, 30].map(m => m * MINUTE).find(s => (end - start) / s * 52 <= width) ?? 60 * MINUTE;
  const values = [];
  for (let t = Math.ceil(start / step) * step; t <= end; t += step) values.push(t);
  return {
    type: 'time', min: start, max: end, axisLine: { lineStyle: { color: AXIS } }, axisTick: { show: false }, splitLine: { show: false },
    axisLabel: { ...axisLabel, customValues: values, formatter: t => clock(t), hideOverlap: true },
  };
}

function valueAxis(low, high) {
  const marks = ticks(low, high);
  const digits = Math.max(...marks.map(v => (String(v).split('.')[1] ?? '').length));
  return {
    type: 'value', min: marks[0], max: marks.at(-1), interval: marks[1] - marks[0],
    axisLabel: { ...axisLabel, formatter: v => v.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) },
    splitLine: { lineStyle: { color: GRID } },
  };
}

const grid = { left: 48, right: 14, top: 12, bottom: 24 };

function lineOption({ series, points, start, end }) {
  const all = points.flatMap(p => p.v).filter(Number.isFinite);
  const low = all.length ? Math.min(...all) : 0, high = all.length ? Math.max(...all) : 1;
  // 거의 변하지 않는 값의 작은 흔들림이 크게 보이지 않도록 폭을 넓힌다
  const extra = Math.max(0, (Math.abs(high) * 0.2 || 1) - (high - low)) / 2;
  const last = points.at(-1);
  return {
    grid, xAxis: timeAxis({ start, end }),
    yAxis: valueAxis(low >= 0 ? Math.max(0, low - extra) : low - extra, high + extra),
    tooltip: {
      ...tooltip, trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: '#8a96a3', type: 'solid' } },
      formatter: items => {
        const p = points[items.find(i => i.seriesType === 'line')?.dataIndex];
        return p ? tipContent(clock(p.t, true), series.map((s, i) => ({ color: s.color, value: s.format(p.v[i]), name: s.name }))) : '';
      },
    },
    series: [
      ...series.map((s, i) => ({
        id: `line${i}`, type: 'line', name: s.name, data: points.map(p => [p.t, p.v[i]]), showSymbol: false,
        lineStyle: { width: 2, color: s.color, cap: 'round', join: 'round' }, itemStyle: { color: s.color, borderColor: '#fff', borderWidth: 2 }, symbolSize: 9,
        ...(series.length === 1 && { areaStyle: { color: s.color, opacity: 0.1, origin: 'start' } }), emphasis: { disabled: true },
      })),
      {
        id: 'now', type: 'scatter', silent: true, symbolSize: 10, z: 5, tooltip: { show: false }, clip: false,
        data: last ? series.map((s, i) => ({ value: [last.t, last.v[i]], itemStyle: { color: s.color, borderColor: '#fff', borderWidth: 2 } })) : [],
      },
    ],
  };
}

function columnOption({ columns, color }) {
  const every = Math.ceil(50 * columns.length / ((plot.value?.clientWidth || 320) - 62)); // 시각 글자가 붙지 않을 간격
  return {
    grid,
    xAxis: { type: 'category', data: columns.map(c => clock(c.t0)), axisLine: { lineStyle: { color: AXIS } }, axisTick: { show: false }, axisLabel: { ...axisLabel, interval: i => i % every === 0 } },
    yAxis: valueAxis(0, Math.max(4, ...columns.map(c => c.value))),
    tooltip: {
      ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(43, 51, 59, 0.06)' } },
      formatter: ([{ dataIndex }]) => {
        const c = columns[dataIndex];
        return c ? tipContent(`${clock(c.t0)}~${clock(c.t1)}${dataIndex === columns.length - 1 ? ' (진행 중)' : ''}`, c.details.map(([name, value], i) => ({ color: i ? null : color, value, name }))) : '';
      },
    },
    series: [{
      id: 'columns', type: 'bar', barMaxWidth: 24, barCategoryGap: '28%',
      // 진행 중인 마지막 구간은 아직 다 차지 않았으므로 옅게 그린다
      data: columns.map((c, i) => ({ value: c.value, itemStyle: { opacity: i === columns.length - 1 ? 0.55 : 1 } })),
      itemStyle: { color, borderRadius: [2, 2, 0, 0] },
    }],
  };
}

function bandOption({ bands, start, end }) {
  const items = flat.value;
  return {
    grid: { ...grid, left: 38, top: 4 }, xAxis: timeAxis({ start, end }),
    yAxis: { type: 'category', data: bands.map(b => b.name), inverse: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel },
    tooltip: {
      ...tooltip, trigger: 'item',
      formatter: ({ dataIndex }) => {
        const s = items[dataIndex];
        return s ? tipContent(`${s.band.name} ${clock(s.t0)}~${clock(s.t1)}`, [{ color: s.state.color, value: formatDuration((s.t1 - s.t0) / 1000), name: s.state.label }]) : '';
      },
    },
    series: [{
      id: 'bands', type: 'custom', animation: false, encode: { x: [1, 2], y: 0 }, data: items.map(s => [s.row, s.t0, s.t1]),
      renderItem: ({ dataIndex }, api) => {
        const [x0, y] = api.coord([api.value(1), api.value(0)]), [x1] = api.coord([api.value(2), api.value(0)]);
        const height = Math.min(22, api.size([0, 1])[1] * 0.7);
        return {
          type: 'rect', shape: { x: x0, y: y - height / 2, width: Math.max(2, x1 - x0 - 2), height, r: 3 },
          style: { fill: items[dataIndex].state.color }, emphasis: { style: { opacity: 0.8 } },
        };
      },
    }],
  };
}

function draw() {
  if (!view) return;
  const option = { lines: lineOption, columns: columnOption, bands: bandOption }[kind.value](props.chart);
  view.setOption({
    animation: motion, animationDuration: 700, animationDurationUpdate: kind.value === 'columns' ? 300 : 0, animationEasing: 'cubicOut',
    aria: { enabled: false }, textStyle: { fontFamily: FONT }, ...option,
  });
}

function open() {
  if (!plot.value || view) return;
  view = init(plot.value);
  observer = new ResizeObserver(() => { view?.resize(); draw(); });
  observer.observe(plot.value);
  draw();
}
function close() {
  observer?.disconnect();
  view?.dispose();
  view = observer = null;
}
onMounted(open);
document.fonts?.ready.then(draw); // 글꼴이 늦게 오면 캔버스 글자를 다시 그린다
onBeforeUnmount(close);
watch(() => props.chart, draw, { flush: 'post' });
// 표로 바꾸면 그림 자리가 사라지므로 닫고, 돌아오면 다시 연다
watch(() => props.asTable, () => { close(); open(); }, { flush: 'post' });

function show(i) {
  index = i;
  view.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: i });
}
const size = () => ({ lines: () => props.chart.points.length, columns: () => props.chart.columns.length, bands: () => flat.value.length })[kind.value]();
function key(event) {
  const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!move) return;
  event.preventDefault();
  show(Math.min(size() - 1, Math.max(0, (index ?? size()) + move)));
}
function blur() {
  index = null;
  view?.dispatchAction({ type: 'hideTip' });
}

const table = computed(() => {
  const { chart } = props;
  if (kind.value === 'bands') return { head: ['항목', '상태', '시작', '길이'], rows: [...flat.value].sort((a, b) => b.t0 - a.t0).map(s => [s.band.name, s.state.label, clock(s.t0), formatDuration((s.t1 - s.t0) / 1000)]) };
  if (kind.value === 'lines') {
    const every = Math.max(1, Math.ceil(chart.points.length / 12));
    return { head: ['시각', ...chart.series.map(s => s.name)], rows: [...chart.points].reverse().filter((_, i) => i % every === 0).map(p => [clock(p.t), ...p.v.map((v, i) => chart.series[i].format(v))]) };
  }
  return { head: ['시작', ...chart.columns[0].details.map(d => d[0])], rows: [...chart.columns].reverse().map(c => [clock(c.t0), ...c.details.map(d => d[1])]) };
});
</script>

<template>
  <figure class="chart">
    <figcaption><h3>{{ chart.title }}</h3><span>{{ chart.note }}</span></figcaption>
    <dl class="figures" :class="{ many: kind !== 'bands' && figures.length > 2 }">
      <div v-for="f in figures" :key="f.name"><dt><i v-if="f.color" :style="{ background: f.color }" />{{ f.name }}</dt><dd>{{ f.value }}</dd></div>
    </dl>
    <div v-if="asTable" class="table" tabindex="0" role="region" :aria-label="`${chart.title} 표`">
      <table>
        <thead><tr><th v-for="h in table.head" :key="h">{{ h }}</th></tr></thead>
        <tbody><tr v-for="(r, i) in table.rows" :key="i"><td v-for="(c, n) in r" :key="n">{{ c }}</td></tr></tbody>
      </table>
    </div>
    <div v-else class="time">
      <div
        ref="plot" class="plot" :style="kind === 'bands' ? { height: `${chart.bands.length * 30 + 30}px` } : null"
        role="img" tabindex="0" :aria-label="`${chart.title} 차트. 좌우 화살표로 값을 볼 수 있습니다.`" @keydown="key" @blur="blur"
      />
      <ul v-if="legend.length" class="legend"><li v-for="l in legend" :key="l.label"><i :style="{ background: l.color }" />{{ l.label }}</li></ul>
    </div>
  </figure>
</template>

<style>
.chart { display: flex; flex-direction: column; min-width: 0; padding: 14px 16px 12px; border: 1px solid var(--border); border-radius: var(--radius); }
.chart figcaption { display: flex; justify-content: space-between; gap: 8px; }
.chart figcaption span { color: var(--muted); font-size: 12px; }
.figures { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 6px 0 8px; }
.figures dt { color: var(--muted); font-size: 12px; line-height: 16px; white-space: nowrap; }
.figures dd { font-size: 20px; line-height: 28px; font-weight: 500; white-space: nowrap; }
.figures.many { gap: 4px 14px; }
.figures.many dd { font-size: 16px; }
.figures i { display: inline-block; width: 10px; height: 2px; margin-right: 5px; vertical-align: middle; }
.time { min-width: 0; }
.plot { height: 160px; }
.legend { display: flex; flex-wrap: wrap; gap: 2px 14px; margin: 4px 0 0 38px; list-style: none; color: var(--muted); font-size: 12px; }
.legend i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 2px; vertical-align: -1px; }
.tip p { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
.tip b { margin-left: auto; padding-left: 12px; color: #fff; font-weight: 500; }
.tip i { width: 10px; height: 2px; }
.table { flex: 1; max-height: 184px; overflow: auto; scrollbar-width: thin; }
.table table { width: 100%; border-collapse: collapse; font-size: 13px; }
.table th, .table td { padding: 4px 6px; border-bottom: 1px solid var(--rule); text-align: right; white-space: nowrap; }
.table th { position: sticky; top: 0; background: var(--surface); color: var(--muted); font-size: 12px; font-weight: 500; }
.table th:first-child, .table td:first-child { padding-left: 0; text-align: left; }
@media (min-width: 761px) {
  .chart.bands { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 40px; }
  .chart.bands figcaption { grid-column: 1 / -1; }
  .chart.bands .figures { align-content: start; }
}
@media (max-width: 1100px) { .chart.bands .figures { display: grid; grid-template-columns: auto auto; justify-content: start; gap: 4px 28px; } }
@media (min-width: 1101px) { .chart.bands .figures { gap: 4px 28px; } }
</style>
