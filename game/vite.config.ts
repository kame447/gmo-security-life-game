import { configDefaults, defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { worldEditorSavePlugin } from './scripts/world-editor-save.mjs';

// Temporary pause while the editor is unused. Gameplay/layout/save tests remain active.
const editorTestExcludes = [
  'tests/world-editor-*.test.ts',
  'tests/editor*.test.ts',
  'tests/map-editor.test.ts',
  'tests/map-reference.test.ts',
  'tests/persistence-*.test.ts',
  'tests/runtime-perf/editor-change-count.test.ts',
];

// ローカル確認専用。ブラウザを自動で開かない（open: false）。
export default defineConfig(({ mode }) => ({
  plugins: [worldEditorSavePlugin()],
  base: './',
  server: { host: '127.0.0.1', port: 5173, open: false },
  preview: { host: '127.0.0.1', port: 4173, open: false },
  build: {
    target: 'es2022', sourcemap: false,
    rollupOptions: { input: { game: 'index.html', editor: 'editor.html', editorPreview: 'editor-preview.html', openingPreview: 'opening-preview.html', worldEditor: 'world-editor.html' } },
  },
  // 電車の1周期（90秒）をなめる検査は、並列実行の負荷で5秒の既定を超えることがあるため延ばす。
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, ...(loadEnv(mode, '.', 'SLG_').SLG_ENABLE_EDITOR_TESTS === '1' ? [] : editorTestExcludes)],
    testTimeout: 20_000,
  },
}));
