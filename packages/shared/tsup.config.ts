import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/color.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  // Never empty dist/: the API and the Next dev server read it while running, and `npm run typecheck` /
  // `npm run build` rebuild shared. Cleaning made them fail with "Cannot find module …/dist/index.js" (API) or
  // "Failed to read source code from …/dist/index.js" (web). Files are overwritten in place; an old chunk-*.js
  // that nothing imports any more is harmless (dist/ is git-ignored). `npm run clean -w @scanzaa/shared` wipes it.
  clean: false,
  target: 'es2022',
});
