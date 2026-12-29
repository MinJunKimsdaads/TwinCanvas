import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 데모에 함께 묶이는 라이브러리의 라이선스 고지. 모두 고지 전문을 같이 배포해야 한다
const bundled = {
  three: ['LICENSE'], vue: ['LICENSE'], echarts: ['NOTICE', 'LICENSE', 'licenses/LICENSE-d3'], zrender: ['LICENSE'], tslib: ['LICENSE.txt'],
  '@fontsource/ibm-plex-sans-kr': ['LICENSE'],
};
const openSource = {
  name: 'open-source-licenses',
  generateBundle() {
    const source = Object.entries(bundled).map(([name, files]) => {
      const read = file => readFileSync(new URL(`./node_modules/${name}/${file}`, import.meta.url), 'utf8').trim();
      return `${name} ${JSON.parse(read('package.json')).version}\n\n${files.map(read).join('\n\n')}\n`;
    }).join(`\n${'-'.repeat(60)}\n\n`);
    this.emitFile({ type: 'asset', fileName: 'open-source-licenses.txt', source });
  },
};

// 데모 전용 설정. 라이브러리는 빌드 없이 src를 그대로 쓴다.
export default defineConfig({ plugins: [vue(), openSource] });
