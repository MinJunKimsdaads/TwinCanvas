# 설비 JSON 형식 (버전 1)

TwinCanvas가 내보내고 TwinCanvasView가 읽는 파일입니다. 설비 한 대에 JSON 하나를 씁니다.

| 파일 | 내용 |
|---|---|
| `equipment.schema.json` | 형식 정의. VS Code가 `$schema`를 읽어 자동 완성과 오류 표시를 해 줍니다 |
| `examples/` | 스틱 포장기, 로터리 포장기 예시와 GLB |
| `check-equipment.mjs` | GLB에 있는 이름 목록 읽기, JSON이 없는 이름을 가리키는지 확인 |
| `check.mjs` | 위 확인을 터미널에서 실행 |
| `mock/mock-source.mjs` | 가상 데이터 생성기 |
| `mock/profiles.mjs` | 설비별 가상 운전 값과 이상 상황 |

예시의 온도·압력 범위, 속도, 이상 값은 모두 가정입니다. 실제 설비가 정해지면 바꿔야 합니다.

## 구조

| 항목 | 내용 |
|---|---|
| `version` | 형식 버전. 지금은 `1` |
| `id`, `name` | 고유 ID와 화면 이름 |
| `model` | GLB 경로(JSON 파일 기준)와 보정 값 |
| `view` | 배경색, 바닥색, 시작 카메라 |
| `data` | 데이터 항목. `boolean`, `number`, `enum`, `string` |
| `rules` | 조건(`when`)과 동작(`do`) |

**좌표**: 단위는 미터, 위쪽은 +Y입니다. `model`의 `position`, `rotation`(도), `scale`은 설비 바닥 중앙이 원점, 정면이 +Z가 되도록 GLB를 맞추는 값입니다. 크기, 회전, 이동 순서로 적용합니다. 공장 안의 위치가 아니며, 배치는 나중에 별도 JSON으로 추가합니다.

**정상 범위**: `min`과 `max`는 경계값까지 정상입니다. 하나만 적어도 됩니다.

**라벨**: `labelNode`에 GLB 노드 이름을 적으면 그 위치에 값을 띄웁니다.

## 규칙

- `when`의 조건이 모두 참인 동안만 동작하고, 거짓이 되면 원래 상태로 돌아갑니다.
- `when`이 빈 배열이면 항상 적용합니다. 꺼진 램프 색 같은 기본 모습에 씁니다.
- 위에서 아래로 적용합니다. 같은 대상을 바꾸는 규칙이 겹치면 아래 규칙이 이깁니다.
- 아직 값을 받지 못한 항목의 조건은 연산자와 상관없이 거짓입니다.
- 비교는 `==` `!=` `>` `>=` `<` `<=`, 그리고 `min`·`max`를 벗어났는지 보는 `outOfRange`입니다.

| `do.type` | 필드 |
|---|---|
| `playAnimation` | `name`, `speed`(배속 숫자, 또는 `{ "key": "speed", "base": 450 }` = 값 ÷ 450배속) |
| `setColor` | `material`, `color`, `glow`(빛나는 세기) |
| `setVisible` | `node`, `visible` |

애니메이션, 재질, 노드는 GLB에 있는 이름만 쓸 수 있습니다. 편집기는 `readGlbNames(glb)`가 돌려주는 목록에서 고르게 하면 됩니다. 저장하기 전에는 `checkEquipment(equipment, names)`로 확인합니다.

```bash
node check.mjs examples/stick-01.json examples/rotary-01.json
```

`setColor`는 같은 재질을 쓰는 모든 부품에 적용됩니다.

## 실시간 데이터

실시간 값, API 주소, PLC 태그는 JSON에 넣지 않습니다. View는 아래 메시지만 받습니다. `equipmentId`는 설비의 `id`, `values`의 키는 `data`의 `key`입니다. `time`은 시간대가 있는 ISO 8601입니다.

```json
{ "equipmentId": "stick-01", "time": "2026-12-28T00:10:00.000Z", "values": { "power": true, "speed": 402 } }
```

## 가상 데이터

```js
import stick from './examples/stick-01.json';
import rotary from './examples/rotary-01.json';
import { createMockSource } from './mock/mock-source.mjs';

const source = createMockSource([stick, rotary], { interval: 1000 });

// 차트용 지난 1시간. 40분 전부터 5분 동안 온도 이상을 넣는다
const past = source.history({
  minutes: 60,
  events: [
    { minutesAgo: 40, id: 'stick-01', fault: 'overheat' },
    { minutesAgo: 35, id: 'stick-01', fault: null },
  ],
});

const unsubscribe = source.subscribe(message => console.log(message));
source.start();

source.setPower('stick-01', false);       // 정지. 다시 켜면 예열(대기) 후 가동
source.setFault('rotary-01', 'lowAir');   // 공압 저하로 멈춤
source.setFault('rotary-01', null);       // 정상 복귀

// 화면을 떠날 때
unsubscribe();
source.stop();
```

온도 이상(`overheat`)은 서서히 올라가므로 알람까지 30초쯤 걸립니다. `profiles.mjs`에 없는 설비도 `min`·`max`의 가운데 값으로 움직입니다.

나중에 소켓을 붙일 때는 `subscribe`, `start`, `stop`이 같은 수신부를 만들어 `createMockSource` 자리에 넣으면 됩니다.
