/* 가상 데이터 생성기. 실제 설비가 연결되면 같은 메시지를 보내는 소켓 수신부로 바꾼다.
   메시지: { equipmentId, time, values: { [data의 key]: 값 } } */
import { profiles as defaultProfiles } from './profiles.mjs';

const AMBIENT = 25; // 정지한 뒤 식는 온도(℃)
const HEAT_UP = 40, COOL_DOWN = 500, SETTLE = 3; // 값이 목표에 다가가는 시간 상수(초)
const MAX_STEP = 10; // 한 번에 계산하는 최대 시간(초)
const DEFAULT_PROFILE = { idleLimit: 5, inspectionsPerMinute: 60, failRate: 0.006, undeterminedRate: 0.002 };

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
      m.advance(elapsed, now);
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
    /** 설비를 가동하거나 정지한다. */
    setPower(id, on) {
      machine(id).setPower(on, Date.now());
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
          if ('power' in event) machine(event.id).setPower(event.power, t);
          if ('fault' in event) machine(event.id).setFault(event.fault);
        }
        for (const m of machines.values()) {
          m.advance(stepSeconds, t);
          messages.push(m.message(t));
        }
      }
      return messages;
    },
  };
}

function createMachine(equipment, customProfile, random) {
  const profile = { ...DEFAULT_PROFILE, ...customProfile };
  const faults = profile.faults ?? {};
  const state = {
    on: true, fault: null, startTime: null, endTime: null, operating: 0, idle: 0,
    pendingInspections: 0, result: null, pass: 0, fail: 0, undetermined: 0,
  };
  // 아래 standard에 없는 숫자 항목은 목표 값 근처에서 움직인다
  const analogs = equipment.data
    .filter(item => (item.type === 'number' || item.type === 'integer') && !(item.key in standard(state, profile)))
    .map(item => ({ item, ...(profile.values?.[item.key] ?? guess(item)) }));
  const exact = Object.fromEntries(analogs.map(a => [a.item.key, a.set]));
  const shown = { ...exact };

  function step(dt) {
    const fault = faults[state.fault];
    if (state.on) state.operating += dt;
    else state.idle += dt;

    for (const { item: { key }, set, noise, heat, off } of analogs) {
      const goal = !state.on && heat ? AMBIENT : !state.on && off !== undefined ? off : fault?.set?.[key] ?? set;
      const tau = heat ? (state.on ? HEAT_UP : COOL_DOWN) : SETTLE;
      exact[key] = goal + (exact[key] - goal) * Math.exp(-dt / tau);
      shown[key] = Math.max(0, exact[key] + (!state.on && off !== undefined ? 0 : (random() + random() - 1) * noise));
    }

    if (!state.on || fault?.visionStatus) return;
    state.pendingInspections += profile.inspectionsPerMinute * dt / 60;
    const failRate = fault?.failRate ?? profile.failRate;
    for (; state.pendingInspections >= 1; state.pendingInspections -= 1) {
      const r = random();
      state.result = r < failRate ? 'fail' : r < failRate + profile.undeterminedRate ? 'undetermined' : 'pass';
      state[state.result] += 1;
    }
  }

  return {
    faults,
    setPower(on, time) {
      if (on === state.on) return;
      state.on = on;
      if (on) {
        state.startTime = time;
        state.endTime = null;
      } else {
        state.endTime = time;
      }
    },
    setFault(name) {
      if (name !== null && !faults[name]) throw new Error(`"${equipment.id}"에 이상 상황 "${name}"이(가) 없습니다.`);
      state.fault = name;
    },
    advance(seconds, time) {
      state.startTime ??= time;
      for (let left = seconds; left > 0; left -= MAX_STEP) step(Math.min(left, MAX_STEP));
    },
    message(time) {
      const known = standard(state, profile, faults[state.fault]);
      const values = {};
      for (const item of equipment.data) {
        if (item.key in known) values[item.key] = known[item.key];
        else if (item.key in shown) values[item.key] = round(item, shown[item.key]);
        else values[item.key] = null; // 흉내 낼 방법을 모르는 항목
      }
      return { equipmentId: equipment.id, time: new Date(time).toISOString(), values };
    },
  };
}

/* 설비리스트의 공통 속성과 비전 속성 */
function standard(state, profile, fault) {
  return {
    is_on: state.on,
    start_time: toIso(state.startTime),
    end_time: toIso(state.endTime),
    operating_time: Math.floor(state.operating),
    idle_time: Math.floor(state.idle),
    idle_count: profile.idleLimit,
    vision_status: fault?.visionStatus ?? (state.on ? 'run' : 'stop'),
    vision_result: state.result,
    vision_success_count: state.pass,
    vision_failure_count: state.fail,
    vision_total_count: state.pass + state.fail + state.undetermined,
  };
}

const toIso = time => time === null ? null : new Date(time).toISOString();

/* 프로필이 없는 항목은 정상 범위 가운데 값으로 움직인다 */
function guess({ unit, min, max }) {
  const set = min !== undefined && max !== undefined ? (min + max) / 2 : min !== undefined ? min * 1.2 : max !== undefined ? max * 0.8 : 50;
  return { set, noise: Math.abs(set) * 0.005, heat: unit === '℃' };
}

/* number는 표시 자릿수보다 한 자리 더 보낸다 */
function round({ type, decimals = 2 }, value) {
  return type === 'integer' ? Math.round(value) : Number(value.toFixed(decimals + 1));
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
