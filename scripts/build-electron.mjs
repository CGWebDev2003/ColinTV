// Bundles the Electron main and preload scripts into dist-electron/ as CommonJS.
import { build, context } from 'esbuild';
import { fileURLToPath } from 'node:url';

/** @type {import('esbuild').BuildOptions} */
export const electronBuildOptions = {
  entryPoints: {
    main: 'electron/main.ts',
    preload: 'electron/preload.ts',
  },
  outdir: 'dist-electron',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  sourcemap: true,
  logLevel: 'info',
};

export async function watchElectron(onRebuild) {
  const ctx = await context({
    ...electronBuildOptions,
    plugins: [{ name: 'notify', setup(b) { b.onEnd((r) => { if (r.errors.length === 0) onRebuild(); }); } }],
  });
  await ctx.watch();
  return ctx;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build({ ...electronBuildOptions, minify: true, sourcemap: false });
}
