/* GLB 파일의 위치를 정하고 내려받는다. */

export const DEFAULT_MODEL_BASE = '/factoryEquipment/';

/** 폴더는 modelBase 하나로 고정하고, JSON의 model.url에서는 파일 이름만 쓴다. */
export function modelUrl(equipment, modelBase = DEFAULT_MODEL_BASE) {
  const file = equipment.model.url.split(/[\\/]/).pop();
  return `${modelBase.replace(/\/*$/, '/')}${encodeURIComponent(file)}`;
}

const isGlb = buffer => buffer.byteLength >= 20 && new DataView(buffer).getUint32(0, true) === 0x46546c67;

/** GLB를 ArrayBuffer로 돌려준다. 파일이 없으면 null, 그 밖의 문제는 예외다. */
export async function fetchModel(url, signal) {
  const response = await fetch(url, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`모델을 받지 못했습니다. (HTTP ${response.status})`);
  const buffer = await response.arrayBuffer();
  if (isGlb(buffer)) return buffer;
  // Vite 같은 SPA 서버는 없는 파일에도 200과 index.html을 돌려준다
  if (response.headers.get('content-type')?.includes('text/html')) return null;
  throw new Error('GLB 파일이 아닙니다.');
}
