/* 데모에 보일 설비 목록. 열 수와 용량만 다른 설비는 예시 JSON에서 이름, 모델, 카메라만 바꿔 만든다. */
import conveyor from '../equipment-format/examples/conveyor-01.json';
import rotary from '../equipment-format/examples/rotary-01.json';
import sterilizer from '../equipment-format/examples/sterilizer-01.json';
import stick from '../equipment-format/examples/stick-01.json';
import tank from '../equipment-format/examples/tank-01.json';
import { profiles as baseProfiles } from '../equipment-format/mock/profiles.mjs';

export const profiles = { ...baseProfiles };

// 10열은 예시와 같은 모델이다
const sticks = [[5, 'stickpack-5.glb'], [8, 'stickpack-8.glb'], [10, 'stickpack.glb']].map(([lanes, file]) => {
  const id = `stick-${lanes}lane`;
  profiles[id] = { ...baseProfiles['stick-01'], inspectionsPerMinute: lanes * 40 };
  return { label: `${lanes}열`, equipment: { ...stick, id, name: `스틱충전기 ${lanes}열`, model: { ...stick.model, url: file } } };
});

// 3톤은 예시와 같은 모델이다. zoom은 3톤 카메라를 기준으로 한 거리 배율
const tanks = [
  [0.5, 'tank-0.5t.glb', 0.614], [1, 'tank-1t.glb', 0.73], [2, 'tank-2t.glb', 0.888], [3, 'tank.glb', 1],
  [5, 'tank-5t.glb', 1.126], [7, 'tank-7t.glb', 1.214], [14, 'tank-14t.glb', 1.437],
].map(([tons, file, zoom]) => {
  const { position, target, fov } = tank.view.camera;
  const camera = { position: position.map(v => v * zoom), target: target.map(v => v * zoom), fov };
  return makeTank(`tank-${tons * 1000}kg`, `탱크 ${tons}톤`, tons, file, camera);
});

// 반구형은 노드와 재질 이름이 원통형과 같아 규칙을 그대로 쓴다
const hemiTanks = [
  [1, [2.13, 1.94, 5.83], [-0.09, 1.34, 0]],
  [2, [2.56, 2.34, 7.02], [-0.11, 1.61, 0]],
  [3, [2.86, 2.61, 7.84], [-0.12, 1.8, 0]],
].map(([tons, position, target]) =>
  makeTank(`tank-hemi-${tons * 1000}kg`, `반구형 탱크 ${tons}톤`, tons, `tank-hemi-${tons}t.glb`, { position, target, fov: 30 }));

function makeTank(id, name, tons, url, camera) {
  const base = baseProfiles['tank-01'];
  profiles[id] = { ...base, values: { ...base.values, weight: { set: tons * 700, noise: tons } } };
  return { label: `${tons}톤`, equipment: { ...tank, id, name, model: { url }, view: { ...tank.view, camera } } };
}

export const groups = [
  { name: '스틱충전기', items: sticks },
  { name: '탱크 (원통형)', items: tanks },
  { name: '탱크 (반구형)', items: hemiTanks },
  { name: '그 밖의 설비', items: [rotary, sterilizer, conveyor].map(equipment => ({ label: equipment.name, equipment })) },
];
