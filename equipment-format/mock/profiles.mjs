/* 설비별 가상 운전 값. 모두 예시이며 실제 설비가 정해지면 바꾼다.
   idleLimit: 비가동 허용 횟수
   inspectionsPerMinute, failRate, undeterminedRate: 비전 검사 속도와 불합격·판정 불가 비율
   values: number 항목의 목표 값(set)과 흔들림(noise). heat가 true면 천천히 변하고, 정지하면 식는다. off는 정지했을 때의 값
   faults: 이름을 골라 일으키는 이상 상황. set은 값을, visionStatus는 비전 상태를(그동안 검사도 멈춘다), failRate는 불합격 비율을 바꾼다 */

const vision = {
  idleLimit: 5,
  failRate: 0.006,
  undeterminedRate: 0.002,
  faults: {
    visionError: { label: '비전 오류', visionStatus: 'error' },
    visionDisconnected: { label: '비전 통신 끊김', visionStatus: 'disconnected' },
    manyFailures: { label: '불합격 증가', failRate: 0.15 },
  },
};

export const profiles = {
  'stick-01': { ...vision, inspectionsPerMinute: 400 },
  'rotary-01': { ...vision, inspectionsPerMinute: 140 },
  'sterilizer-01': { ...vision, inspectionsPerMinute: 30 },
  'conveyor-01': {
    idleLimit: 5,
    values: { belt_speed: { set: 12, noise: 0.05, off: 0 } },
    faults: { slowBelt: { label: '벨트 속도 저하', set: { belt_speed: 5 } } },
  },
  'tank-01': {
    idleLimit: 5,
    values: {
      weight: { set: 2000, noise: 2 },
      sterilization_temperature: { set: 121, noise: 0.3, heat: true },
      pasteurization_temperature: { set: 85, noise: 0.3, heat: true },
      cooling_temperature: { set: 30, noise: 0.3, heat: true },
      pressure: { set: 0.15, noise: 0.002 },
    },
    faults: {
      highPressure: { label: '압력 상승', set: { pressure: 0.35 } },
      lowTemperature: { label: '살균 온도 저하', set: { pasteurization_temperature: 65 } },
    },
  },
  // 여기부터는 설비리스트에 없는 예시 설비
  'metal-detector-01': {
    inspectionsPerMinute: 70, failRate: 0.0006, undeterminedRate: 0,
    values: { metal_signal: { set: 14, noise: 4, off: 0 }, belt_speed: { set: 18, noise: 0.1, off: 0 } },
    faults: { metalFound: { label: '금속 검출', set: { metal_signal: 92 }, failRate: 0.1 } },
  },
  'checkweigher-01': {
    inspectionsPerMinute: 70, failRate: 0.006, undeterminedRate: 0,
    values: { average_weight: { set: 150, noise: 0.6 }, belt_speed: { set: 18, noise: 0.1, off: 0 } },
    faults: { overWeight: { label: '중량 초과', set: { average_weight: 159 }, failRate: 0.3 } },
  },
  'case-packer-01': {
    values: { box_speed: { set: 8, noise: 0.2, off: 0 }, air_pressure: { set: 0.6, noise: 0.008 }, tape_left: { set: 64, noise: 0.2 } },
    faults: { lowAir: { label: '공기압 저하', set: { air_pressure: 0.31 } } },
  },
  'palletizer-01': {
    values: { stack_speed: { set: 8, noise: 0.2, off: 0 }, grip_pressure: { set: 0.55, noise: 0.008 }, servo_temperature: { set: 46, noise: 0.4, heat: true } },
    faults: { lowGrip: { label: '그리퍼 압력 저하', set: { grip_pressure: 0.27 } } },
  },
  'powder-mixer-01': {
    values: { motor_current: { set: 12.4, noise: 0.3, off: 0 }, mix_speed: { set: 30, noise: 0.3, off: 0 }, input_weight: { set: 180, noise: 0.5 } },
    faults: { overload: { label: '모터 과부하', set: { motor_current: 21 } } },
  },
  'cip-unit-01': {
    values: { wash_temperature: { set: 78, noise: 0.4, heat: true }, wash_flow: { set: 210, noise: 3, off: 0 }, wash_strength: { set: 1.8, noise: 0.02 } },
    faults: { lowWashTemperature: { label: '세척 온도 저하', set: { wash_temperature: 52 } } },
  },
  'boiler-01': {
    values: { steam_pressure: { set: 0.7, noise: 0.008 }, water_level: { set: 62, noise: 0.6 }, exhaust_temperature: { set: 185, noise: 1, heat: true } },
    faults: { highSteam: { label: '증기 압력 상승', set: { steam_pressure: 0.98 } } },
  },
  'compressor-01': {
    values: { oil_temperature: { set: 82, noise: 0.5, heat: true }, output_pressure: { set: 0.72, noise: 0.008 } },
    faults: { hotOil: { label: '오일 온도 상승', set: { oil_temperature: 114 } } },
  },
};
