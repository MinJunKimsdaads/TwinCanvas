/* 사용법: node check.mjs examples/stick-01.json examples/rotary-01.json */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { checkEquipment, readGlbNames } from './check-equipment.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('확인할 설비 JSON 경로를 적어 주세요.');
  process.exit(1);
}

for (const file of files) {
  try {
    const equipment = JSON.parse(await readFile(file, 'utf8'));
    const glb = await readFile(resolve(dirname(file), equipment.model.url)).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    const names = glb && readGlbNames(glb);
    const errors = checkEquipment(equipment, names);
    if (errors.length) process.exitCode = 1;
    console.log(errors.length ? `✗ ${file}\n  ${errors.join('\n  ')}` : `✓ ${file} (${names ? `애니메이션: ${names.animations.join(', ') || '없음'}` : 'GLB가 없어 이름은 확인하지 못함'})`);
  } catch (error) {
    process.exitCode = 1;
    console.log(`✗ ${file}\n  ${error.message}`);
  }
}
