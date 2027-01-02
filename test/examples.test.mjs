import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkEquipment, readGlbNames } from '../equipment-format/check-equipment.mjs';
import { profiles } from '../equipment-format/mock/profiles.mjs';
import { evaluateRules, isOutOfRange } from '../src/rules.js';

const examples = new URL('../equipment-format/examples/', import.meta.url);
const models = new URL('../public/factoryEquipment/', import.meta.url);
const all = readdirSync(examples).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(f, examples))));

for (const equipment of all) {
  test(`예시 ${equipment.id}: 데모 모델, 가상 값, 경광등이 맞는다`, () => {
    const glb = readFileSync(new URL(equipment.model.url.split('/').pop(), models));
    assert.deepEqual(checkEquipment(equipment, readGlbNames(glb)), []);
    const profile = profiles[equipment.id];
    assert.ok(profile, '가상 운전 값이 없다');
    const normal = { is_on: true, ...Object.fromEntries(Object.entries(profile.values ?? {}).map(([key, v]) => [key, v.set])) };
    const red = values => evaluateRules(equipment, values).colors.get('LampRed').glow > 0;
    for (const key of Object.keys(normal)) assert.ok(equipment.data.some(d => d.key === key), key);
    assert.equal(red(normal), false);
    if (!equipment.data.some(d => 'min' in d || 'max' in d)) return;
    for (const { set } of Object.values(profile.faults)) {
      const values = { ...normal, ...set };
      assert.ok(equipment.data.some(d => isOutOfRange(d, values[d.key])));
      assert.equal(red(values), true);
      assert.equal(red({ ...values, is_on: false }), false); // 정지하면 이상으로 보지 않는다
    }
  });
}
