/* 설비 한 대. 모델을 불러와 값에 따라 움직인다. 화면, 카메라, 조명은 모른다.
   나중에 한 화면에 여러 대를 놓을 때는 이것을 여러 개 만들어 object의 위치만 정하면 된다. */
import { AnimationMixer, Color, Group, MathUtils, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { checkEquipment, readGlbNames } from '../equipment-format/check-equipment.mjs';
import { evaluateRules, formatValue, isOutOfRange } from './rules.js';

const LABEL_STYLE = 'padding:4px 8px;border-radius:6px;background:rgba(20,26,33,.82);color:#fff;'
  + 'font:12px/1.4 system-ui,sans-serif;white-space:nowrap;pointer-events:none';

function parseGlb(buffer) {
  const loader = new GLTFLoader();
  // 기본 로더는 내장 텍스처를 fetch(blob:)로 읽어 connect-src CSP에 막힌다. img로 읽으면 img-src만 있으면 된다
  loader.register(parser => {
    parser.textureLoader = new TextureLoader(parser.options.manager);
    return { name: 'TWINCANVAS_image_textures' };
  });
  return loader.parseAsync(buffer, '');
}

const group = (map, key, value) => map.has(key) ? map.get(key).push(value) : map.set(key, [value]);

export async function createEquipment(equipment, buffer, { labels = true } = {}) {
  const problems = checkEquipment(equipment, readGlbNames(buffer));
  if (problems.length) console.warn(`[TwinCanvasView] ${equipment.id}\n- ${problems.join('\n- ')}`);

  const gltf = await parseGlb(buffer);
  const { position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 } = equipment.model;
  const correction = new Group();
  correction.position.fromArray(position);
  correction.rotation.set(...rotation.map(MathUtils.degToRad));
  correction.scale.setScalar(scale);
  correction.add(gltf.scene);
  const object = new Group();
  object.name = equipment.id;
  object.add(correction);

  const nodes = new Map(); // GLB 노드 이름 → [{ node, visible }]
  const materials = new Map(); // 재질 이름 → [{ material, color, emissive, glow }]
  const seen = new Set();
  gltf.scene.traverse(node => {
    // three는 node.name의 공백과 기호를 바꾸므로 userData에 남는 원래 이름을 쓴다
    if (node.userData.name) group(nodes, node.userData.name, { node, visible: node.visible });
    if (!node.isMesh) return;
    node.castShadow = node.receiveShadow = true;
    for (const material of [node.material].flat()) {
      if (seen.has(material)) continue;
      seen.add(material);
      group(materials, material.name, {
        material,
        color: material.color?.clone(),
        emissive: material.emissive?.clone(),
        glow: material.emissiveIntensity,
      });
    }
  });

  const mixer = new AnimationMixer(gltf.scene);
  const actions = new Map();
  for (const clip of gltf.animations) {
    if (actions.has(clip.name)) continue;
    const action = mixer.clipAction(clip);
    action.paused = true;
    action.play();
    actions.set(clip.name, action);
  }

  const labelViews = [];
  for (const item of labels ? equipment.data : []) {
    const anchor = nodes.get(item.labelNode)?.[0].node;
    if (!anchor) continue;
    const element = document.createElement('div');
    element.style.cssText = LABEL_STYLE;
    const label = new CSS2DObject(element);
    label.center.set(0.5, 1);
    anchor.add(label);
    labelViews.push({ item, element, label });
  }

  const paint = new Color();

  return {
    object,
    /** 지금까지 받은 값 전체로 모습을 다시 정한다. */
    apply(values) {
      const state = evaluateRules(equipment, values);
      // 멈출 때 처음 자세로 튀지 않도록 그 자리에서 멈춘다
      for (const [name, action] of actions) {
        action.paused = !state.animations.has(name);
        action.timeScale = state.animations.get(name) ?? 0;
      }
      for (const [name, entries] of materials) {
        const rule = state.colors.get(name);
        for (const { material, color, emissive, glow } of entries) {
          if (color) material.color.copy(rule ? paint.set(rule.color) : color);
          if (!emissive) continue;
          material.emissive.copy(rule ? paint.set(rule.color) : emissive);
          material.emissiveIntensity = rule ? rule.glow : glow;
        }
      }
      for (const [name, entries] of nodes) {
        for (const { node, visible } of entries) node.visible = state.visibles.get(name) ?? visible;
      }
      for (const { item, element } of labelViews) {
        element.textContent = `${item.name} ${formatValue(item, values[item.key])}`;
        element.style.background = isOutOfRange(item, values[item.key]) ? '#d8231c' : 'rgba(20,26,33,.82)';
      }
    },
    advance(seconds) {
      mixer.update(seconds);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(gltf.scene);
      object.removeFromParent();
      labelViews.forEach(({ label, element }) => { label.removeFromParent(); element.remove(); });
      gltf.scene.traverse(node => {
        node.geometry?.dispose();
        node.skeleton?.dispose();
      });
      for (const material of seen) {
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    },
  };
}
