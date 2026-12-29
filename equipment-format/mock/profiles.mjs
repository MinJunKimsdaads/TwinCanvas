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
};
