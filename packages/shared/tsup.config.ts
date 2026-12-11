import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  entry: ['src/index.ts', 'src/color.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  // Not in watch mode: `npm run dev` builds first, then the API starts while the watcher's first build runs;
  // cleaning dist/ at that moment made the API crash with "Cannot find module …/dist/index.js".
  clean: !options.watch,
  target: 'es2022',
}));
