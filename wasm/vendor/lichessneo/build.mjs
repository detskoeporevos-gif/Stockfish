// Rebuild the checked-in, offline runtime from the vendored MIT source.
// npm ci && npm run build, in this directory. No network is used at runtime.
import * as esbuild from 'esbuild';

for (const name of ['coach', 'mascot']) {
  await esbuild.build({
    entryPoints: [`src/standalone/${name}.ts`],
    outfile: `${name}.bundle.mjs`,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    banner: { js: '/*! LichessNeo © 2026 Théophile Wallez, MIT; see LICENSE, three.LICENSE and zod.LICENSE. */' },
    legalComments: 'inline',
  });
}
