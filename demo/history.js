/* 차트에 쓸 지난 기록을 모으고, 설비의 data 항목에 맞는 차트를 고른다. */
import { formatValue } from '../src/rules.js';

export const MINUTE = 60000;
const KEEP = 70 * MINUTE;
const STEP = 10000; // 기록 간격. 상태가 바뀐 순간은 더 촘촘히 남긴다
const COLORS = ['#2370cd', '#f47230', '#00b894'];
const FAIL_COLOR = '#c4242a';
// 상태 색은 3D 모델의 경광등(가동 초록, 정지 노랑, 이상 빨강)에 맞춘다
const POWER = { true: { label: '가동', color: '#4f9f76' }, false: { label: '정지', color: '#d99a1c' } };
const VISION_COLORS = { run: '#4f9f76', idle: '#a9b4be', stop: '#d99a1c', error: '#c4242a', disconnected: '#56606a' };
const GROUP_NAMES = { '℃': '온도' };
// 이력, 비율, 막대로 따로 그리는 숫자 항목
const NOT_LINES = ['operating_time', 'idle_time', 'idle_count', 'vision_success_count', 'vision_failure_count', 'vision_total_count'];

export function createHistory() {
  const byId = new Map();
  return {
    rows: id => byId.get(id) ?? [],
    add({ equipmentId, time, values }) {
      if (!byId.has(equipmentId)) byId.set(equipmentId, []);
      const rows = byId.get(equipmentId);
      const row = { t: Date.parse(time), values };
      const last = rows.at(-1), before = rows.at(-2);
      const sameState = last && last.values.is_on === values.is_on && last.values.vision_status === values.vision_status;
      const lastIsStart = before && (before.values.is_on !== last.values.is_on || before.values.vision_status !== last.values.vision_status);
      if (before && sameState && !lastIsStart && row.t - before.t < STEP) rows[rows.length - 1] = row;
      else rows.push(row);
      while (rows[0].t < row.t - KEEP) rows.shift();
    },
  };
}

/** 데모를 열자마자 볼 것이 있도록 설비마다 이상 상황과 정지를 조금씩 다른 때에 넣는다. */
export function sampleEvents(ids, faultsOf) {
  return ids.flatMap((id, i) => {
    const shift = i % 4;
    const faults = faultsOf(id).flatMap(({ name }, n) => {
      const start = 54 - n * 12 + shift;
      return [{ id, minutesAgo: start, fault: name }, { id, minutesAgo: start - 4, fault: null }];
    });
    return [...faults, { id, minutesAgo: 14 + shift, power: false }, { id, minutesAgo: 11 + shift, power: true }];
  });
}

/** 같은 값이 이어진 구간: [{ t0, t1, value }] */
export function segments(rows, key, start, end) {
  const result = [];
  for (const { t, values } of rows) {
    if (t > end) break;
    const last = result.at(-1);
    if (last?.value === values[key]) continue;
    if (last) last.t1 = t;
    result.push({ t0: t, t1: end, value: values[key] });
  }
  return result.filter(s => s.t1 > start).map(s => ({ ...s, t0: Math.max(s.t0, start) }));
}

/** 누적 횟수를 구간마다 늘어난 만큼으로 바꾼다: [{ t0, t1, counts }] */
export function countsPerBucket(rows, keys, end, minutes, step) {
  const first = Math.floor(end / step) * step - (Math.round(minutes * MINUTE / step) - 1) * step;
  const buckets = [];
  let i = 0;
  let previous = rows[0];
  while (i < rows.length && rows[i].t < first) previous = rows[i++];
  for (let t0 = first; t0 <= end; t0 += step) {
    let last = previous;
    while (i < rows.length && rows[i].t < t0 + step) last = rows[i++];
    buckets.push({ t0, t1: t0 + step, counts: keys.map(key => Math.max(0, last.values[key] - previous.values[key])) });
    previous = last;
  }
  return buckets;
}

export function formatDuration(seconds) {
  const s = Math.round(seconds), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? `${h}시간 ${m}분` : m ? `${m}분 ${s % 60}초` : `${s}초`;
}

/** 설비 하나의 차트 목록. 새 숫자 항목은 단위가 같은 것끼리 선 차트에 들어간다. */
export function chartsFor(equipment, rows, minutes) {
  if (!rows.length) return [];
  const end = rows.at(-1).t, start = end - minutes * MINUTE;
  const now = rows.at(-1).values;
  const item = key => equipment.data.find(d => d.key === key);
  const has = (...keys) => keys.every(item);
  const charts = [];

  if (has('is_on')) {
    const bands = [{ name: '가동', states: POWER, segments: segments(rows, 'is_on', start, end) }];
    if (has('vision_status')) {
      const states = Object.fromEntries(item('vision_status').options.map(o => [o.value, { label: o.label, color: VISION_COLORS[o.value] ?? '#6b7580' }]));
      bands.push({ name: '비전', states, segments: segments(rows, 'vision_status', start, end) });
    }
    const stops = bands[0].segments.filter((s, i) => i > 0 && s.value === false).length;
    const totals = [[has('idle_count') ? `멈춤 (허용 ${now.idle_count}회)` : '멈춤', `${stops}회`]];
    const share = has('operating_time', 'idle_time') && [
      { ...POWER.true, seconds: now.operating_time }, { ...POWER.false, label: '비가동', seconds: now.idle_time },
    ];
    charts.push({ id: 'state', kind: 'bands', title: '가동 이력', note: `최근 ${minutes === 60 ? '1시간' : `${minutes}분`}`, totals, start, end, bands, share });
  }

  const groups = new Map();
  for (const d of lineItems(equipment)) groups.set(d.unit ?? d.key, [...(groups.get(d.unit ?? d.key) ?? []), d]);
  const visible = rows.filter(r => r.t >= start);
  for (const items of groups.values()) {
    // 색은 세 가지까지만 구분이 잘 되므로 그보다 많으면 차트를 나눈다
    for (let i = 0; i < items.length; i += COLORS.length) {
      const part = items.slice(i, i + COLORS.length);
      charts.push({
        id: `line-${part[0].key}`, kind: 'lines', start, end,
        title: part.length === 1 ? part[0].name : GROUP_NAMES[part[0].unit] ?? part.map(d => d.name).join(', '),
        note: part[0].unit ?? '',
        series: part.map((d, n) => ({ name: d.name, color: COLORS[n], format: v => formatValue(d, v) })),
        points: visible.map(r => ({ t: r.t, v: part.map(d => r.values[d.key]) })),
      });
    }
  }

  if (has('vision_total_count', 'vision_success_count', 'vision_failure_count')) {
    const step = minutes <= 10 ? 1 : minutes <= 30 ? 2 : 5;
    const buckets = countsPerBucket(rows, ['vision_total_count', 'vision_success_count', 'vision_failure_count'], end, minutes, step * MINUTE);
    const count = n => `${n.toLocaleString('ko-KR')} 회`;
    const sum = n => buckets.reduce((total, b) => total + b.counts[n], 0);
    const rate = (part, total) => total ? `${(part / total * 100).toFixed(1)}%` : '-';
    // 비전 설비가 아니면(금속 검출기 등) 항목 이름을 그대로 쓴다
    const vision = has('vision_status');
    const words = vision
      ? { total: '비전 검사 횟수', fail: '비전 실패 횟수', pass: '성공', bad: '실패', badRate: '실패율' }
      : { total: item('vision_total_count').name, fail: item('vision_failure_count').name, pass: '통과', bad: '걸러냄', badRate: '비율' };
    const base = { kind: 'columns', note: `${step}분마다, 회`, start: buckets[0].t0, end: buckets.at(-1).t1 };
    charts.push({
      ...base, id: 'inspections', title: words.total, color: COLORS[0], totals: [['합계', count(sum(0))], [`${words.pass}률`, rate(sum(1), sum(0))]],
      columns: buckets.map(({ t0, t1, counts: [total, pass, fail] }) => ({
        t0, t1, value: total, details: [['총 검사', count(total)], [words.pass, count(pass)], [words.bad, count(fail)], ...(vision ? [['판정 불가', count(total - pass - fail)]] : [])],
      })),
    }, {
      ...base, id: 'failures', title: words.fail, color: FAIL_COLOR, totals: [['합계', count(sum(2))], [words.badRate, rate(sum(2), sum(0))]],
      columns: buckets.map(({ t0, t1, counts: [total, , fail] }) => ({
        t0, t1, value: fail, details: [[words.bad, count(fail)], [words.badRate, rate(fail, total)]],
      })),
    });
  }
  return charts;
}

function lineItems({ data }) {
  return data.filter(d => (d.type === 'number' || d.type === 'integer') && !NOT_LINES.includes(d.key));
}

/** 읽기 쉬운 눈금 */
export function ticks(low, high, count = 3) {
  const raw = (high - low) / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(k => k * power >= raw * 0.999) * power;
  const result = [];
  for (let n = Math.floor(low / step + 1e-9); ; n += 1) {
    result.push(Number((n * step).toFixed(6)));
    if (n * step >= high - step * 1e-6) return result;
  }
}
