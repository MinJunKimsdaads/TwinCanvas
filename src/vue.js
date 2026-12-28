/* 코어를 감싼 얇은 Vue 컴포넌트. 빌드 없이 쓰도록 렌더 함수로 적었다. */
import { defineComponent, h, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue';
import { createTwinCanvasView } from './viewer.js';

export const TwinCanvasView = defineComponent({
  name: 'TwinCanvasView',
  props: {
    /** 설비 JSON */
    equipment: { type: Object, required: true },
    /** 이 설비의 최신 값: { [data의 key]: 값 } */
    values: { type: Object, default: () => ({}) },
    /** GLB 폴더 주소. 처음 만들 때만 읽는다 */
    modelBase: { type: String, default: undefined },
    /** 3D 위에 값을 띄울지. 처음 만들 때만 읽는다 */
    labels: { type: Boolean, default: true },
  },
  emits: ['status'],
  setup(props, { emit, expose }) {
    const container = ref(null);
    let view = null;

    function load() {
      view.load(props.equipment);
      view.setValues(props.values);
    }

    onMounted(() => {
      view = createTwinCanvasView(container.value, {
        modelBase: props.modelBase,
        labels: props.labels,
        onStatus: status => emit('status', status),
      });
      load();
    });
    // 설비와 값이 함께 바뀌면 설비를 먼저 바꾼다
    watch(() => props.equipment, () => view && load());
    watch(() => props.values, values => view?.setValues(values), { deep: true });
    // <keep-alive>로 화면이 남아 있는 동안에는 그리지 않는다
    onActivated(() => view?.resume());
    onDeactivated(() => view?.pause());
    onBeforeUnmount(() => {
      view?.dispose();
      view = null;
    });

    expose({ resetCamera: () => view?.resetCamera() });
    return () => h('div', { ref: container, style: { width: '100%', height: '100%' } });
  },
});
