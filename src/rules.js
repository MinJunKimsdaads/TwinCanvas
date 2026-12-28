/* 설비 JSON의 규칙을 계산한다. 화면과 상관없는 순수 함수만 둔다. */

const compare = {
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
};

const isEmpty = value => value === undefined || value === null;

export function isOutOfRange(item, value) {
  return typeof value === 'number' && (value < item?.min || value > item?.max);
}

function matches(condition, items, values) {
  const value = values[condition.key];
  if (isEmpty(value)) return false; // 아직 받지 못한 값의 조건은 항상 거짓
  if (condition.op === 'outOfRange') return isOutOfRange(items.get(condition.key), value);
  return compare[condition.op]?.(value, condition.value) ?? false;
}

function playSpeed(speed = 1, values) {
  if (typeof speed === 'number') return speed;
  const value = values[speed.key];
  return typeof value === 'number' ? value / speed.base : 0;
}

/**
 * 지금 값에서 적용할 동작을 대상별로 돌려준다. 같은 대상이면 아래 규칙이 이긴다.
 * 여기에 없는 대상은 원래 상태여야 한다.
 */
export function evaluateRules(equipment, values) {
  const items = new Map(equipment.data.map(item => [item.key, item]));
  const result = { animations: new Map(), colors: new Map(), visibles: new Map() };
  for (const { when, do: action } of equipment.rules) {
    if (!when.every(condition => matches(condition, items, values))) continue;
    if (action.type === 'playAnimation') result.animations.set(action.name, playSpeed(action.speed, values));
    else if (action.type === 'setColor') result.colors.set(action.material, { color: action.color, glow: action.glow ?? 0 });
    else if (action.type === 'setVisible') result.visibles.set(action.node, action.visible);
  }
  return result;
}

/** 값을 화면에 보일 글자로 바꾼다. */
export function formatValue(item, value) {
  if (isEmpty(value)) return '-';
  if (item.type === 'boolean') return value ? '켜짐' : '꺼짐';
  if (item.type === 'enum') return item.options.find(option => option.value === value)?.label ?? String(value);
  if (item.type === 'datetime') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'medium' });
  }
  if (item.type !== 'number' && item.type !== 'integer') return String(value);
  const text = Number(value).toLocaleString('ko-KR', {
    minimumFractionDigits: item.decimals ?? 0,
    maximumFractionDigits: item.type === 'integer' ? 0 : item.decimals ?? 2,
  });
  return item.unit ? `${text} ${item.unit}` : text;
}
