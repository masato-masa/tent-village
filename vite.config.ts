import { defineConfig } from 'vite';

// GitHub Pages のプロジェクトページは /tent-village/ 配下。本番ビルドだけベースパスを付ける。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/tent-village/' : '/',
}));
