/**
 * PIZZA LAB'ning yangi versiyasini Railway'ga joylaydi: `npm run deploy`
 * Serverga butun papka emas, faqat kerakli fayllarning toza nusxasi ketadi. Unda `.env` dagi biror sir uchrasa, joylash to'xtaydi.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SERVICE = 'pizza-lab';
const PARTS = ['apps', 'packages', 'infra', 'tools', 'package.json', 'package-lock.json', 'tsconfig.base.json', 'Dockerfile', '.dockerignore'];
const SKIP = /(^|\/)(node_modules|dist|test|\.data|\.DS_Store)(\/|$)|(^|\/)\.env|\.log$|\.test\.ts$|(^|\/)(index|start)\.mjs$/;

const secrets = existsSync(`${ROOT}.env`)
  ? [...readFileSync(`${ROOT}.env`, 'utf8').matchAll(/^[A-Z_]*(?:TOKEN|KEY|SECRET|PASSWORD|DATABASE_URL)[A-Z_]*=(.{8,})$/gm)].map((m) => m[1]!.trim()) : [];
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });

const copy = mkdtempSync(join(tmpdir(), 'pizza-lab-'));
let code = 1;
try {
  for (const part of PARTS) cpSync(`${ROOT}${part}`, join(copy, part), { recursive: true, filter: (src) => !SKIP.test(src.slice(ROOT.length)) });
  const leak = files(copy).find((f) => { const text = readFileSync(f); return secrets.some((s) => text.includes(s)); });
  if (leak) console.error(`To‘xtatildi: ${leak.slice(copy.length + 1)} faylida .env dagi sir bor.`);
  else {
    console.log('Railway’ga yuborilyapti, yig‘ish 1–2 daqiqa oladi…');
    code = spawnSync('railway', ['up', copy, '--path-as-root', '--service', SERVICE, '--environment', 'production', '--ci'], { cwd: ROOT, stdio: 'inherit' }).status ?? 1;
    console.log(code === 0 ? 'Yangi versiya ishga tushdi.' : 'Joylanmadi: yuqoridagi xabarni ko‘ring. Eski versiya ishlashda davom etadi.');
  }
} finally { rmSync(copy, { recursive: true, force: true }); }
process.exit(code);
