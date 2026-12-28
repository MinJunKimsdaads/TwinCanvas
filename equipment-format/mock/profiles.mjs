/* 설비별 가상 운전 값. 모두 예시이며 실제 설비가 정해지면 바꾼다.
   kind: heat = 천천히 데워지고 식는 온도, steady = 거의 일정한 값,
         speed = 가동 중에만 나오는 속도, counter = 속도만큼 쌓이는 수량, reject = 그중 불량
   faults: 이름을 골라 일으키는 이상 상황. stops가 true면 설비가 멈춘다. */

const packer = {
  airPressure: { kind: 'steady', set: 0.6, noise: 0.004 },
  totalCount: { kind: 'counter' },
  rejectCount: { kind: 'reject', rate: 0.006, alarmRate: 0.12 },
};
const lowAir = { label: '공압 저하', key: 'airPressure', value: 0.32, stops: true };

export const profiles = {
  'stick-01': {
    values: {
      ...packer,
      verticalSealTemperature: { kind: 'heat', set: 160, noise: 0.5 },
      horizontalSealTemperature: { kind: 'heat', set: 175, noise: 0.5 },
      speed: { kind: 'speed', set: 400 },
    },
    faults: { overheat: { label: '가로 접합 온도 상승', key: 'horizontalSealTemperature', value: 212 }, lowAir },
  },
  'rotary-01': {
    values: {
      ...packer,
      sealTemperature: { kind: 'heat', set: 180, noise: 0.5 },
      speed: { kind: 'speed', set: 140 },
    },
    faults: { overheat: { label: '접합 온도 상승', key: 'sealTemperature', value: 214 }, lowAir },
  },
};
