import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/** Build tugagach js/css fayllarining .br va .gz nusxasini yozadi; API ularni brauzer qo'llasa beradi. */
export function precompress(): Plugin {
  let dir = '';
  return {
    name: 'precompress', apply: 'build',
    configResolved(c) { dir = join(c.root, c.build.outDir, 'assets'); },
    closeBundle() {
      for (const f of readdirSync(dir)) {
        if (!/\.(js|css)$/.test(f)) continue;
        const src = readFileSync(join(dir, f));
        writeFileSync(join(dir, `${f}.br`), brotliCompressSync(src, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
        writeFileSync(join(dir, `${f}.gz`), gzipSync(src, { level: 9 }));
      }
    },
  };
}
