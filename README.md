# TwinCanvasView

설비 JSON을 읽어 설비 한 대를 3D로 보여 주고, 들어오는 값에 따라 움직이는 라이브러리입니다. `viewLib` 브랜치에서 개발합니다.

## 규칙

1. **모델 위치**: GLB는 라이브러리를 쓰는 앱의 `public/factoryEquipment/`에 둡니다. 하위 폴더는 쓰지 않습니다. JSON의 `model.url`은 파일 이름만 읽습니다. `models/stickpack.glb`라고 적혀 있어도 `/factoryEquipment/stickpack.glb`를 찾습니다.
2. **모델이 없을 때**: 오류로 멈추지 않고 배경과 바닥 위에 "모델 파일이 없습니다"와 찾은 경로를 표시합니다.
3. **설비 JSON**: [equipment-format](equipment-format/README.md)의 버전 1을 그대로 씁니다. 다른 버전이면 안내를 표시합니다.
4. **데이터**: View는 값만 받습니다. API 주소, 소켓, PLC 태그는 쓰는 앱이 맡습니다.
5. **한 번에 한 대**: 설비를 바꾸면 이전 모델을 메모리에서 정리합니다.
6. **애니메이션**: 조건이 거짓이 되면 처음 자세로 돌아가지 않고 그 자리에서 멈춥니다.
7. **코드 분리**: 설비 한 대는 `src/equipment.js`, 화면·카메라·조명은 `src/viewer.js`가 맡습니다. Vue 코드는 `src/vue.js`에만 둡니다.

## Vue에서 쓰기

```vue
<script setup>
import { TwinCanvasView } from 'twincanvas-view/vue';
</script>

<template>
  <div style="height: 600px">
    <TwinCanvasView :equipment="equipment" :values="latest[equipment.id]" @status="onStatus" />
  </div>
</template>
```

높이는 감싸는 요소가 정합니다. `<keep-alive>`로 화면이 남아 있는 동안에는 그리기를 멈추고, 돌아오면 이어서 그립니다.

| 속성 | 내용 |
|---|---|
| `equipment` | 설비 JSON |
| `values` | 이 설비의 최신 값. 설비별로 최신 값을 모아 두고 고른 설비의 것을 넘깁니다 |
| `modelBase` | GLB 폴더 주소. 기본값 `/factoryEquipment/`. 앱을 하위 경로에 배포할 때만 바꿉니다 |
| `labels` | 3D 위에 값을 띄울지. 기본값 `true` |

`status` 이벤트의 `state`는 `loading`, `ready`, `missing`(파일 없음), `error` 중 하나입니다. 템플릿 ref로 `resetCamera()`를 부를 수 있습니다.

## Vue 없이 쓰기

```js
import { createTwinCanvasView } from 'twincanvas-view';

const view = createTwinCanvasView(container);
await view.load(equipment);
view.update({ equipmentId: 'stick-01', time: '2026-12-28T00:10:00.000Z', values: { is_on: true } });

view.pause();   // 값은 계속 받고 그리기만 멈춤
view.resume();
view.dispose(); // 화면을 없앨 때
```

## 가상 데이터

```js
import { createMockSource } from 'twincanvas-view/mock';
```

사용법은 [equipment-format](equipment-format/README.md#가상-데이터)에 있습니다.

## 개발

```bash
npm install
npm run dev    # 데모
npm test
```

라이브러리는 빌드하지 않고 `src`를 그대로 내보냅니다. `demo/`와 `public/`은 확인용이며 설치되는 파일에는 들어가지 않습니다.

## 라이선스

Copyright (c) 2026 MinJun Kim. All rights reserved. 허락 없이 사용하거나 배포할 수 없습니다. 자세한 내용은 [LICENSE](LICENSE)에 있습니다.

Three.js와 Vue는 MIT, 데모에만 쓰는 Apache ECharts는 Apache 2.0, IBM Plex Sans KR 글꼴은 OFL 1.1 라이선스입니다. 데모를 빌드하면 고지 전문이 `open-source-licenses.txt`로 함께 나옵니다.
