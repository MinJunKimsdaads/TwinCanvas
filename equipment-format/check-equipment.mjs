/* 설비 JSON이 GLB에 실제로 있는 것만 가리키는지 확인한다. 브라우저와 Node에서 모두 쓸 수 있다.
   필드 이름과 타입 같은 구조 검사는 equipment.schema.json이 맡는다. */

/** GLB(ArrayBuffer 또는 Uint8Array)에서 편집기가 고르게 할 이름 목록을 꺼낸다. */
export function readGlbNames(glb) {
  const bytes = glb instanceof Uint8Array ? glb : new Uint8Array(glb);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('GLB 파일이 아닙니다.');
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))));
  const names = list => [...new Set((list ?? []).map(item => item.name).filter(Boolean))];
  return { animations: names(gltf.animations), materials: names(gltf.materials), nodes: names(gltf.nodes) };
}

const isNumeric = item => item?.type === 'number' || item?.type === 'integer';

/** 문제를 설명하는 문장 배열을 돌려준다. 문제가 없으면 빈 배열이다. glbNames가 null이면 GLB 이름은 확인하지 않는다. */
export function checkEquipment(equipment, glbNames) {
  const errors = [];
  const items = new Map();

  const requireName = (kind, label, name, where) => {
    if (glbNames && !glbNames[kind].includes(name)) errors.push(`${where}: GLB에 ${label} "${name}"이(가) 없습니다.`);
  };

  equipment.data.forEach((item, i) => {
    const where = `data[${i}] ${item.key}`;
    if (items.has(item.key)) errors.push(`${where}: 같은 key가 두 번 나옵니다.`);
    items.set(item.key, item);
    if (item.min > item.max) errors.push(`${where}: min이 max보다 큽니다.`);
    if (item.labelNode) requireName('nodes', '노드', item.labelNode, where);
  });

  equipment.rules.forEach((rule, i) => {
    rule.when.forEach((condition, j) => checkCondition(condition, `rules[${i}].when[${j}]`));
    checkAction(rule.do, `rules[${i}].do`);
  });

  function checkCondition({ key, op, value }, where) {
    const item = items.get(key);
    if (!item) return errors.push(`${where}: data에 "${key}" 항목이 없습니다.`);
    if (op === 'outOfRange') {
      if (item.min === undefined && item.max === undefined) errors.push(`${where}: "${key}"에 min이나 max가 없습니다.`);
      return;
    }
    if (item.type === 'datetime') return errors.push(`${where}: datetime 항목은 조건에 쓸 수 없습니다.`);
    const expected = item.type === 'enum' ? 'string' : isNumeric(item) ? 'number' : item.type;
    if (typeof value !== expected) errors.push(`${where}: "${key}"은(는) ${item.type} 타입인데 비교 값이 ${JSON.stringify(value)}입니다.`);
    else if (item.type === 'enum' && !item.options.some(option => option.value === value)) errors.push(`${where}: "${key}"의 options에 "${value}"이(가) 없습니다.`);
    if (!isNumeric(item) && op !== '==' && op !== '!=') errors.push(`${where}: ${op} 비교는 number와 integer에만 쓸 수 있습니다.`);
  }

  function checkAction(action, where) {
    if (action.type === 'playAnimation') {
      requireName('animations', '애니메이션', action.name, where);
      const key = action.speed?.key;
      if (key && !isNumeric(items.get(key))) errors.push(`${where}.speed: "${key}"은(는) data의 number나 integer 항목이 아닙니다.`);
    } else if (action.type === 'setColor') {
      requireName('materials', '재질', action.material, where);
    } else if (action.type === 'setVisible') {
      requireName('nodes', '노드', action.node, where);
    }
  }

  return errors;
}
