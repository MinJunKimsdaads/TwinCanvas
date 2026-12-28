/* 가상 데이터 생성기. 실제 설비가 연결되면 같은 메시지를 보내는 소켓 수신부로 바꾼다.
   메시지: { equipmentId, time, values: { [data의 key]: 값 } } */
import { profiles as defaultProfiles } from './profiles.mjs';

const AMBIENT = 25; // 전원이 꺼진 뒤 식는 온도(℃)
const HEAT_UP = 40, COOL_DOWN = 500, SETTLE = 3; // 값이 목표에 다가가는 시간 상수(초)
const MAX_STEP = 10; // 한 번에 계산하는 최대 시간(초)

/**
 * @param {object[]} equipments 설비 JSON 배열
 * @param {{interval?: number, seed?: number, profiles?: object}} [options] interval은 전송 간격(ms), seed가 같으면 같은 값이 나온다
 */
export function createMockSource(equipments, { interval = 1000, seed = 1, profiles = defaultProfiles } = {}) {
  const random = createRandom(seed);
  const machines = new Map(equipments.map(e => [e.id, createMachine(e, profiles[e.id], random)]));
  const listeners = new Set();
  let timer = null;
  let last = 0;

  const machine = id => {
    const found = machines.get(id);
    if (!found) throw new Error(`설비 "${id}"이(가) 없습니다.`);
    return found;
  };

  function tick() {
    const now = Date.now();
    // 탭이 가려져 타이머가 늦게 불려도 지난 시간만큼 이어서 계산한다
    const elapsed = Math.max(0, (now - last) / 1000);
    last = now;
    for (const m of machines.values()) {
      m.advance(elapsed);
      const message = m.message(now);
      listeners.forEach(listener => listener(message));
    }
  }

  return {
    /** 메시지를 받을 함수를 등록한다. 돌려받은 함수를 부르면 해제된다. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      if (timer !== null) return;
      last = Date.now();
      timer = setInterval(tick, interval);
      tick();
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
    setPower(id, on) {
      machine(id).setPower(on);
    },
    /** 고를 수 있는 이상 상황 목록: [{ name, label }] */
    faults(id) {
      return Object.entries(machine(id).faults).map(([name, { label }]) => ({ name, label }));
    },
    /** 이상 상황을 일으킨다. name이 null이면 정상으로 돌린다. */
    setFault(id, name) {
      machine(id).setFault(name);
    },
    /**
     * 차트에 쓸 지난 기록을 만들어 시간순 메시지 배열로 돌려준다. start()보다 먼저 한 번 부른다.
     * events: [{ minutesAgo, id, power }] 또는 [{ minutesAgo, id, fault }]
     */
    history({ minutes, stepSeconds = 10, events = [] }) {
      if (timer !== null) throw new Error('history()는 start()보다 먼저 불러야 합니다.');
      const end = Date.now();
      const queue = [...events].sort((a, b) => b.minutesAgo - a.minutesAgo);
      const messages = [];
      for (let t = end - minutes * 60000; t < end; t += stepSeconds * 1000) {
        while (queue.length && t >= end - queue[0].minutesAgo * 60000) {
          const event = queue.shift();
          if ('power' in event) machine(event.id).setPower(event.power);
          if ('fault' in event) machine(event.id).setFault(event.fault);
        }
        for (const m of machines.values()) {
          m.advance(stepSeconds);
          messages.push(m.message(t));
        }
      }
      return messages;
    },
  };
}

function createMachine(equipment, profile, random) {
  const faults = profile?.faults ?? {};
  const numbers = equipment.data.filter(item => item.type === 'number')
    .map(item => ({ item, ...(profile?.values[item.key] ?? guess(item)) }))
    // 속도가 정해진 뒤 수량을, 수량이 정해진 뒤 불량을 계산한다
    .sort((a, b) => order(a.kind) - order(b.kind));
  const state = { power: true, warming: false, fault: null, status: 'run' };
  const exact = Object.fromEntries(numbers.map(n => [n.item.key, n.set ?? 0]));
  const shown = { ...exact };
  const isOut = ({ item }) => shown[item.key] < item.min || shown[item.key] > item.max;

  function step(dt) {
    const fault = faults[state.fault];
    for (const n of numbers.filter(n => n.kind === 'heat' || n.kind === 'steady')) {
      const { key } = n.item;
      const heat = n.kind === 'heat';
      const goal = heat && !state.power ? AMBIENT : fault?.key === key ? fault.value : n.set;
      const tau = heat ? (state.power ? HEAT_UP : COOL_DOWN) : SETTLE;
      exact[key] = goal + (exact[key] - goal) * Math.exp(-dt / tau);
      shown[key] = Math.max(0, exact[key] + (random() + random() - 1) * n.noise);
    }

    const out = numbers.some(isOut);
    // 예열 중에는 온도가 낮아도 알람이 아니다
    if (!numbers.some(n => n.kind === 'heat' && shown[n.item.key] < n.item.min)) state.warming = false;
    state.status = !state.power ? 'stop' : state.warming ? 'idle' : out ? 'alarm' : 'run';
    const moving = state.status === 'run' || (state.status === 'alarm' && !fault?.stops);

    let produced = 0;
    for (const n of numbers) {
      const { key } = n.item;
      if (n.kind === 'speed') {
        shown[key] = moving ? n.set * (1 + (random() - 0.5) * 0.02) : 0;
        produced = shown[key] * dt / 60;
      } else if (n.kind === 'counter') {
        shown[key] = exact[key] += produced;
      } else if (n.kind === 'reject') {
        shown[key] = exact[key] += produced * (state.status === 'alarm' ? n.alarmRate : n.rate);
      }
    }
  }

  return {
    faults,
    setPower(on) {
      if (on === state.power) return;
      state.power = on;
      state.warming = on;
    },
    setFault(name) {
      if (name !== null && !faults[name]) throw new Error(`"${equipment.id}"에 이상 상황 "${name}"이(가) 없습니다.`);
      state.fault = name;
    },
    advance(seconds) {
      for (let left = seconds; left > 0; left -= MAX_STEP) step(Math.min(left, MAX_STEP));
    },
    message(time) {
      const values = {};
      for (const item of equipment.data) {
        if (item.type === 'number') values[item.key] = display(item, shown[item.key]);
        else if (item.type === 'boolean') values[item.key] = state.power;
        else if (item.type === 'enum') values[item.key] = item.options.some(o => o.value === state.status) ? state.status : item.options[0].value;
        else values[item.key] = '';
      }
      return { equipmentId: equipment.id, time: new Date(time).toISOString(), values };
    },
  };
}

/* 프로필이 없는 설비는 정상 범위 가운데 값으로 움직인다 */
function guess({ unit, min, max }) {
  const set = min !== undefined && max !== undefined ? (min + max) / 2 : min !== undefined ? min * 1.2 : max !== undefined ? max * 0.8 : 50;
  return { kind: unit === '℃' ? 'heat' : 'steady', set, noise: Math.abs(set) * 0.005 };
}

const order = kind => ['heat', 'steady', 'speed', 'counter', 'reject'].indexOf(kind);

/* 수량은 내림해서 다 만든 것만 센다. 나머지는 표시 자릿수보다 한 자리 더 보낸다 */
function display({ decimals = 2 }, value) {
  return decimals === 0 ? Math.floor(value) : Number(value.toFixed(decimals + 1));
}

function createRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
