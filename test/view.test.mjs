import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { fetchModel, modelUrl } from '../src/model-file.js';
import { evaluateRules, formatValue, isOutOfRange } from '../src/rules.js';

const stick = JSON.parse(readFileSync(new URL('../equipment-format/examples/stick-01.json', import.meta.url)));
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('값이 없으면 항상 적용하는 규칙만 남는다', () => {
  const state = evaluateRules(stick, {});
  assert.equal(state.animations.size, 0);
  assert.deepEqual([...state.colors.keys()], ['LampGreen', 'LampYellow', 'LampRed']);
});

test('받지 못한 값은 != 조건도 거짓이다', () => {
  const rule = { when: [{ key: 'status', op: '!=', value: 'run' }], do: { type: 'setVisible', node: 'A', visible: false } };
  const equipment = { ...stick, rules: [rule] };
  assert.equal(evaluateRules(equipment, {}).visibles.size, 0);
  assert.equal(evaluateRules(equipment, { status: 'stop' }).visibles.get('A'), false);
});

test('가동 중에는 속도에 맞춰 재생하고 아래 규칙이 이긴다', () => {
  const state = evaluateRules(stick, { status: 'run', speed: 225 });
  assert.equal(state.animations.get('Run'), 0.5);
  assert.deepEqual(state.colors.get('LampGreen'), { color: '#18a838', glow: 1.6 });
});

test('알람이고 범위를 벗어난 부품만 색이 바뀐다', () => {
  const { colors } = evaluateRules(stick, { status: 'alarm', verticalSealTemperature: 160, horizontalSealTemperature: 210 });
  assert.equal(colors.has('VSealBar'), false);
  assert.equal(colors.has('HSealBar'), true);
});

test('경계값은 정상이고 min만 있어도 된다', () => {
  assert.equal(isOutOfRange({ min: 1, max: 2 }, 2), false);
  assert.equal(isOutOfRange({ min: 1, max: 2 }, 2.1), true);
  assert.equal(isOutOfRange({ min: 1 }, 99), false);
  assert.equal(isOutOfRange({ min: 1 }, 0.9), true);
});

test('값 표시', () => {
  assert.equal(formatValue({ type: 'number', unit: '개', decimals: 0 }, 12345), '12,345 개');
  assert.equal(formatValue({ type: 'number', unit: '℃', decimals: 1 }, 160), '160.0 ℃');
  assert.equal(formatValue({ type: 'boolean' }, false), '꺼짐');
  assert.equal(formatValue(stick.data[1], 'alarm'), '알람');
  assert.equal(formatValue({ type: 'number' }, undefined), '-');
});

test('GLB는 factoryEquipment 폴더에서 파일 이름으로 찾는다', () => {
  assert.equal(modelUrl(stick), '/factoryEquipment/stickpack.glb');
  assert.equal(modelUrl(stick, '/app/models'), '/app/models/stickpack.glb');
});

test('404와 SPA의 index.html은 파일 없음, 다른 문제는 오류다', async () => {
  const reply = (body, status, type) => { globalThis.fetch = async () => new Response(body, { status, headers: { 'content-type': type } }); };
  reply('', 404, 'text/plain');
  assert.equal(await fetchModel('/x.glb'), null);
  reply('<!doctype html><title>앱 화면</title>', 200, 'text/html');
  assert.equal(await fetchModel('/x.glb'), null);
  reply('이것은 GLB가 아닌 다른 파일입니다', 200, 'application/octet-stream');
  await assert.rejects(fetchModel('/x.glb'), /GLB 파일이 아닙니다/);
  reply('', 500, 'text/plain');
  await assert.rejects(fetchModel('/x.glb'), /HTTP 500/);
});
