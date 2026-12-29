import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartsFor, countsPerBucket, createHistory, segments, ticks } from '../demo/history.js';

const M = 60000;
const row = (t, values) => ({ t, values });

test('이어진 상태를 구간으로 묶고 창 밖은 자른다', () => {
  const rows = [row(0, { on: true }), row(5, { on: true }), row(10, { on: false }), row(20, { on: true })];
  assert.deepEqual(segments(rows, 'on', 4, 30), [
    { t0: 4, t1: 10, value: true }, { t0: 10, t1: 20, value: false }, { t0: 20, t1: 30, value: true },
  ]);
});

test('누적 횟수를 구간별로 나눠도 합이 맞는다', () => {
  const rows = Array.from({ length: 61 }, (_, i) => row(i * 10000, { n: i * 3 }));
  const buckets = countsPerBucket(rows, ['n'], 10 * M, 5, M);
  assert.equal(buckets.length, 5);
  assert.deepEqual(buckets.map(b => b.counts[0]), [18, 18, 18, 18, 3]); // 마지막은 진행 중인 구간
  assert.equal(buckets.at(-1).t0, 10 * M);
});

test('기록은 10초 간격으로 남기되 상태가 바뀐 순간은 지우지 않는다', () => {
  const history = createHistory();
  for (let s = 0; s <= 60; s += 1) history.add({ equipmentId: 'a', time: new Date(s * 1000).toISOString(), values: { is_on: s < 33 } });
  const rows = history.rows('a');
  assert.ok(rows.length <= 10, `${rows.length}개`);
  assert.equal(rows.find(r => !r.values.is_on).t, 33000);
  assert.equal(rows.at(-1).t, 60000);
});

test('숫자 항목은 단위별로 묶고, 비전 항목이 없으면 비전 차트도 없다', () => {
  const equipment = { data: [
    { key: 'is_on', name: '가동', type: 'boolean' },
    { key: 'a', name: '가', type: 'number', unit: '℃' }, { key: 'b', name: '나', type: 'number', unit: '℃' },
    { key: 'p', name: '압력', type: 'number', unit: 'MPa' },
  ] };
  const charts = chartsFor(equipment, [row(0, { is_on: true, a: 1, b: 2, p: 3 }), row(M, { is_on: true, a: 1, b: 2, p: 3 })], 10);
  assert.deepEqual(charts.map(c => c.title), ['가동 이력', '온도', '압력']);
});

test('눈금은 값의 범위를 덮는다', () => {
  for (const [low, high] of [[0, 4], [0.13, 0.17], [1890, 2310], [23, 122]]) {
    const t = ticks(low, high);
    assert.ok(t[0] <= low && t.at(-1) >= high && t.length <= 6, `${low}~${high}: ${t}`);
  }
});
