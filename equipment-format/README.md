# 설비 JSON 형식 (버전 1)

TwinCanvas가 내보내고 TwinCanvasView가 읽는 파일입니다. 설비 한 대에 JSON 하나를 씁니다.

| 파일 | 내용 |
|---|---|
| `equipment.schema.json` | 형식 정의. VS Code가 `$schema`를 읽어 자동 완성과 오류 표시를 해 줍니다 |
| `attribute-sets.json` | 설비리스트의 공통·탱크·비전 속성을 `data` 형식으로 옮긴 것 |
| `examples/` | 스틱충전기, 로터리 포장기, 살균기, 탱크, 컨베이어벨트 예시와 GLB. 금속 검출기, 중량 선별기, 박스 포장기, 팔레타이저, 분말 혼합기, CIP 세척 설비, 증기 보일러, 공기압축기는 설비리스트에 없는 가상 설비 |
| `check-equipment.mjs` | GLB에 있는 이름 목록 읽기, JSON이 없는 이름을 가리키는지 확인 |
| `check.mjs` | 위 확인을 터미널에서 실행 |
| `mock/mock-source.mjs` | 가상 데이터 생성기 |
| `mock/profiles.mjs` | 설비별 가상 운전 값과 이상 상황 |

가상 데이터의 온도, 압력, 검사 속도, 이상 값은 모두 가정입니다. 실제 설비가 정해지면 바꿔야 합니다. 가상 설비 8종은 모양, 치수, 정상 범위(`min`, `max`)도 가정입니다. 금속 검출기와 중량 선별기의 검사 횟수는 `vision_` 횟수 항목의 key를 이름만 바꿔 함께 씁니다.

## 구조

| 항목 | 내용 |
|---|---|
| `version` | 형식 버전. 지금은 `1` |
| `id`, `name` | 고유 ID와 화면 이름 |
| `model` | GLB 경로(JSON 파일 기준)와 보정 값 |
| `view` | 배경색, 바닥색, 시작 카메라 |
| `data` | 데이터 항목. `boolean`, `number`, `integer`, `datetime`, `enum`, `string` |
| `rules` | 조건(`when`)과 동작(`do`) |

**좌표**: 단위는 미터, 위쪽은 +Y입니다. `model`의 `position`, `rotation`(도), `scale`은 설비 바닥 중앙이 원점, 정면이 +Z가 되도록 GLB를 맞추는 값입니다. 크기, 회전, 이동 순서로 적용합니다. 공장 안의 위치가 아니며, 배치는 나중에 별도 JSON으로 추가합니다.

**정상 범위**: `min`과 `max`는 경계값까지 정상입니다. 하나만 적어도 됩니다.

**빈 값**: 값이 없으면 메시지에 `null`을 보냅니다. 화면에는 `-`로 보입니다.

**시간**: `datetime` 값은 시간대가 있는 ISO 8601 문자열입니다. 규칙의 조건에는 쓸 수 없습니다.

**라벨**: `labelNode`에 GLB 노드 이름을 적으면 그 위치에 값을 띄웁니다.

## 속성 묶음

설비마다 `attribute-sets.json`의 묶음을 `data`에 그대로 넣습니다. 키는 설비리스트의 필드명과 같습니다.

| 설비 | 묶음 |
|---|---|
| 탱크 | `common` + `tank` |
| 살균기, 스틱충전기, 로터리 | `common` + `vision` |
| 컨베이어벨트 | `common` + `belt_speed`(임시) |

- `is_off`는 `is_on`의 반대라서 넣지 않았습니다.
- `idle_count`는 실제로 멈춘 횟수가 아니라 **허용 한도**입니다.
- `end_time`은 가동 중이면 `null`입니다.
- `pressure`의 단위는 MPa이며 바뀔 수 있습니다. 바뀌면 묶음과 각 설비 JSON의 `unit`을 함께 고칩니다.

아래는 **아직 확정되지 않은 임시 기준**입니다.

| 항목 | 임시 기준 |
|---|---|
| `belt_speed` | 벨트 속도(m/min). 설비리스트에 없어 임시로 정한 항목 |
| `vision_status` | `run` 가동, `idle` 대기, `stop` 정지, `error` 오류, `disconnected` 통신 끊김 |
| `vision_result` | `pass` 합격, `fail` 불합격, `undetermined` 판정 불가 |
| `vision_success_count` | 합격 횟수 |
| `vision_failure_count` | 불합격 횟수 |
| `vision_total_count` | 합격 + 불합격 + 판정 불가. 성공 + 실패보다 클 수 있습니다 |

## 규칙

- `when`의 조건이 모두 참인 동안만 동작하고, 거짓이 되면 원래 상태로 돌아갑니다.
- `when`이 빈 배열이면 항상 적용합니다. 꺼진 램프 색 같은 기본 모습에 씁니다.
- 위에서 아래로 적용합니다. 같은 대상을 바꾸는 규칙이 겹치면 아래 규칙이 이깁니다.
- 아직 값을 받지 못한 항목의 조건은 연산자와 상관없이 거짓입니다.
- 비교는 `==` `!=` `>` `>=` `<` `<=`, 그리고 `min`·`max`를 벗어났는지 보는 `outOfRange`입니다.

| `do.type` | 필드 |
|---|---|
| `playAnimation` | `name`, `speed`(배속 숫자, 또는 `{ "key": "speed", "base": 450 }` = `speed` 값 ÷ 450배속) |
| `setColor` | `material`, `color`, `glow`(빛나는 세기) |
| `setVisible` | `node`, `visible` |

애니메이션, 재질, 노드는 GLB에 있는 이름만 쓸 수 있습니다. 편집기는 `readGlbNames(glb)`가 돌려주는 목록에서 고르게 하면 됩니다. 저장하기 전에는 `checkEquipment(equipment, names)`로 확인합니다.

```bash
node check.mjs examples/stick-01.json examples/tank-01.json
```

`setColor`는 같은 재질을 쓰는 모든 부품에 적용됩니다.

## 실시간 데이터

실시간 값, API 주소, PLC 태그는 JSON에 넣지 않습니다. View는 아래 메시지만 받습니다. `equipmentId`는 설비의 `id`, `values`의 키는 `data`의 `key`입니다. `time`은 시간대가 있는 ISO 8601입니다.

```json
{ "equipmentId": "stick-01", "time": "2026-12-28T00:10:00.000Z", "values": { "is_on": true, "end_time": null, "vision_result": "pass" } }
```

## 가상 데이터

```js
import stick from './examples/stick-01.json';
import tank from './examples/tank-01.json';
import { createMockSource } from './mock/mock-source.mjs';

const source = createMockSource([stick, tank], { interval: 1000 });

// 차트용 지난 1시간. 40분 전부터 5분 동안 불합격을 늘린다
const past = source.history({
  minutes: 60,
  events: [
    { minutesAgo: 40, id: 'stick-01', fault: 'manyFailures' },
    { minutesAgo: 35, id: 'stick-01', fault: null },
  ],
});

const unsubscribe = source.subscribe(message => console.log(message));
source.start();

source.setPower('stick-01', false);             // 정지. true면 다시 가동
source.setFault('stick-01', 'visionError');     // 비전 오류. 검사 횟수가 늘지 않는다
source.setFault('tank-01', 'highPressure');     // 압력 상승
source.setFault('tank-01', null);               // 정상 복귀

// 화면을 떠날 때
unsubscribe();
source.stop();
```

이상 상황의 이름은 `source.faults(id)`로 볼 수 있습니다. `profiles.mjs`에 없는 설비도 움직이며, 범위가 있는 숫자는 `min`·`max`의 가운데 값을 씁니다.

나중에 소켓을 붙일 때는 `subscribe`, `start`, `stop`이 같은 수신부를 만들어 `createMockSource` 자리에 넣으면 됩니다.
