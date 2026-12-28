import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 데모 전용 설정. 라이브러리는 빌드 없이 src를 그대로 쓴다.
export default defineConfig({ plugins: [vue()] });
