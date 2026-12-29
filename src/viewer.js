/* 화면, 카메라, 조명을 맡고 설비 한 대를 보여 준다. 데이터가 어디서 오는지는 모른다. */
import {
  Box3, CircleGeometry, Color, DirectionalLight, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PMREMGenerator, Scene, ShadowMaterial, Sphere, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { createEquipment } from './equipment.js';
import { fetchModel, modelUrl } from './model-file.js';

const FORMAT_VERSION = 1;
const FLOOR_RADIUS = 6; // m
const LIGHT_DIRECTION = new Vector3(4, 8, 5).normalize();
const MAX_STEP = 0.1; // 멈췄다 돌아왔을 때 애니메이션이 건너뛰지 않게 하는 한 프레임 최대 시간(초)

/**
 * @param {HTMLElement} container 크기가 정해진 요소. 이 안을 가득 채운다
 * @param {{modelBase?: string, labels?: boolean, onStatus?: (status: {state: 'loading'|'ready'|'missing'|'error', url?: string, message?: string}) => void}} [options]
 */
export function createTwinCanvasView(container, { modelBase, labels = true, onStatus } = {}) {
  const root = document.createElement('div');
  root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden';

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.domElement.style.display = 'block';

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';

  const notice = document.createElement('div');
  notice.setAttribute('role', 'status');
  notice.style.cssText = 'position:absolute;inset:0;display:none;flex-direction:column;align-items:center;'
    + 'justify-content:center;gap:6px;padding:24px;text-align:center;pointer-events:none;'
    + 'font:14px/1.5 system-ui,sans-serif;overflow-wrap:anywhere';
  const noticeTitle = document.createElement('strong');
  noticeTitle.style.fontSize = '18px';
  const noticeDetail = document.createElement('span');
  notice.append(noticeTitle, noticeDetail);

  root.append(renderer.domElement, labelRenderer.domElement, notice);
  container.append(root);

  const scene = new Scene();
  scene.background = new Color('#eef1f4');
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.7;

  const light = new DirectionalLight('#ffffff', 2);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.02;

  const floorGeometry = new CircleGeometry(FLOOR_RADIUS, 96).rotateX(-Math.PI / 2);
  const floor = new Mesh(floorGeometry, new MeshBasicMaterial({ color: '#cfd4d9' }));
  floor.position.y = -0.01;
  const shadow = new Mesh(floorGeometry, new ShadowMaterial({ opacity: 0.22 }));
  shadow.position.y = -0.005;
  shadow.receiveShadow = true;
  scene.add(light, light.target, floor, shadow);

  const camera = new PerspectiveCamera(30, 1, 0.05, 200);
  camera.position.set(4, 3, 7);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.02; // 바닥 아래로 내려가지 않게
  controls.minDistance = 0.5;
  controls.maxDistance = 30;

  let current = null; // 지금 보여 주는 설비 JSON
  let machine = null; // 모델이 준비된 설비
  let values = {};
  let loading = null;
  let paused = false;
  let disposed = false;
  let last = null;
  let size = [0, 0];

  function setStatus(status) {
    const text = {
      loading: ['모델을 불러오는 중입니다', ''],
      missing: ['모델 파일이 없습니다', `${status.url} 위치에 GLB 파일을 넣어 주세요.`],
      error: ['모델을 표시할 수 없습니다', status.message],
    }[status.state];
    notice.style.display = text ? 'flex' : 'none';
    [noticeTitle.textContent, noticeDetail.textContent] = text ?? ['', ''];
    onStatus?.(status);
    return status;
  }

  function clearMachine() {
    machine?.dispose();
    machine = null;
  }

  function resetCamera() {
    if (!current) return;
    const { position, target, fov } = current.view.camera;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.fromArray(position);
    controls.target.fromArray(target);
    controls.update();
  }

  function applyBackground({ background, floorColor }) {
    scene.background.set(background);
    floor.material.color.set(floorColor);
    const { r, g, b } = new Color(background).convertLinearToSRGB();
    notice.style.color = 0.299 * r + 0.587 * g + 0.114 * b > 0.5 ? '#2b333b' : '#f4f6f8';
  }

  /* 그림자가 잘리지 않도록 조명 범위를 모델 크기에 맞춘다 */
  function fitLight(object) {
    const { center, radius } = new Box3().setFromObject(object).getBoundingSphere(new Sphere());
    const r = Math.max(radius, 0.1);
    light.target.position.copy(center);
    light.position.copy(center).addScaledVector(LIGHT_DIRECTION, r * 2);
    Object.assign(light.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.5, far: r * 6 });
    light.shadow.camera.updateProjectionMatrix();
  }

  function render(time) {
    if (!size[0] || !size[1]) return; // 숨겨진 동안에는 그리지 않는다
    const seconds = last === null ? 0 : Math.min((time - last) / 1000, MAX_STEP);
    last = time;
    machine?.advance(seconds);
    controls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  }

  function updateLoop() {
    last = null;
    renderer.setAnimationLoop(paused || disposed ? null : render);
  }

  const resizeObserver = new ResizeObserver(() => {
    size = [root.clientWidth, root.clientHeight];
    if (!size[0] || !size[1]) return;
    camera.aspect = size[0] / size[1];
    camera.updateProjectionMatrix();
    renderer.setSize(...size);
    labelRenderer.setSize(...size);
    renderer.render(scene, camera); // 크기를 바꾸면 캔버스가 지워지므로 바로 다시 그린다
  });
  resizeObserver.observe(root);
  updateLoop();

  function merge(next) {
    Object.assign(values, next);
    machine?.apply(values);
  }

  return {
    /**
     * 설비를 바꾼다. 이전 모델은 정리한다. 실패해도 예외 대신 상태를 돌려준다.
     * 불러오는 중에 다른 설비로 바뀌면 null을 돌려준다.
     */
    async load(equipment) {
      if (disposed) return null;
      loading?.abort();
      const job = loading = new AbortController();
      const { signal } = job;
      clearMachine();
      current = null;
      values = {};
      let url;
      try {
        if (equipment?.version !== FORMAT_VERSION) {
          throw new Error(`지원하지 않는 형식 버전입니다: ${equipment?.version}`);
        }
        url = modelUrl(equipment, modelBase);
        current = equipment;
        applyBackground(equipment.view);
        resetCamera();
        setStatus({ state: 'loading', url });
        const buffer = await fetchModel(url, signal);
        if (signal.aborted) return null;
        if (!buffer) return setStatus({ state: 'missing', url });
        const next = await createEquipment(equipment, buffer, { labels });
        if (signal.aborted) {
          next.dispose();
          return null;
        }
        machine = next;
        machine.apply(values);
        scene.add(machine.object);
        fitLight(machine.object);
        return setStatus({ state: 'ready', url });
      } catch (error) {
        if (signal.aborted) return null;
        console.error('[TwinCanvasView]', error);
        return setStatus({ state: 'error', url, message: error.message });
      }
    },
    /** 실시간 메시지를 받는다. 지금 보여 주는 설비의 것이 아니면 무시한다. */
    update(message) {
      if (current && message.equipmentId === current.id) merge(message.values);
    },
    /** 지금 설비의 값만 직접 넣는다. */
    setValues: merge,
    resetCamera,
    /** 그리기를 멈춘다. 값은 계속 받아 두고 resume() 때 최신 모습으로 보인다. */
    pause() {
      paused = true;
      updateLoop();
    },
    resume() {
      paused = false;
      updateLoop();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      loading?.abort();
      updateLoop();
      resizeObserver.disconnect();
      controls.dispose();
      clearMachine();
      floorGeometry.dispose();
      floor.material.dispose();
      shadow.material.dispose();
      light.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // 브라우저의 WebGL 개수 제한에 걸리지 않게 바로 돌려준다
      root.remove();
    },
  };
}
