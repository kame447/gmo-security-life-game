import { defineConfig } from 'vitest/config';
import { worldEditorSavePlugin } from './scripts/world-editor-save.mjs';

// ローカル確認専用。ブラウザを自動で開かない（open: false）。
export default defineConfig({
  plugins: [worldEditorSavePlugin()],
  base: './',
  server: { host: '127.0.0.1', port: 5173, open: false },
  preview: { host: '127.0.0.1', port: 4173, open: false },
  build: {
    target: 'es2022', sourcemap: false,
    rollupOptions: { input: { game: 'index.html', editor: 'editor.html', editorPreview: 'editor-preview.html', openingPreview: 'opening-preview.html', worldEditor: 'world-editor.html' } },
  },
  // 電車の1周期（90秒）をなめる検査は、並列実行の負荷で5秒の既定を超えることがあるため延ばす。
  test: { environment: 'node', include: ['tests/**/*.test.ts', 'src/ui/password-manager-ignore.test.ts'], testTimeout: 20_000 },
});
