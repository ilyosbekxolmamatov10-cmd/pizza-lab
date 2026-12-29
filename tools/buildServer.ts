/** Server kodini oldindan yig'adi (konteyner uchun): ishga tushish tezlashadi va xotira ikki barobar kam ketadi, chunki tsx kerak bo'lmaydi. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Natija manba faylning yoniga yoziladi: fayl ichidagi nisbiy yo'llar (rasmlar, migratsiyalar) o'zgarmaydi */
const ENTRIES = [['apps/api', 'src/index.ts'], ['apps/bot', 'src/index.ts'], ['.', 'tools/start.ts']] as const;
for (const [dir, file] of ENTRIES) {
  const deps = Object.keys((JSON.parse(readFileSync(`${ROOT}${dir}/package.json`, 'utf8')) as { dependencies?: object }).dependencies ?? {});
  await build({ absWorkingDir: ROOT, entryPoints: [`${dir}/${file}`], outfile: `${dir}/${file.replace(/\.ts$/, '.mjs')}`, bundle: true, platform: 'node', target: 'node22', format: 'esm', external: [...deps.filter((d) => !d.startsWith('@pizza-lab/')), 'zod'], legalComments: 'none', logLevel: 'warning' });
}
