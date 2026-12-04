// main.ts — hands in the Ember Reach entry (Node 22, standard library only).
// It copies this repo's game/ and screenshots/ beside it into the output
// directory and writes output/dossier.json with make.fun's vendored library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output is deterministic: same files in, same bytes out, every run.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer itself enforces: 4 screenshots at most, each under
// 256 KiB; game/ under 993 entries and 48 MiB; dossier text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shotCount = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  console.log(`dossier written: ${join(out, 'dossier.json')} (${shotCount} screenshots)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written — buildDossier refused: ${err.message}`);
  console.error(listRefusals(out));
  process.exitCode = 1;
}

// Walk the output the way the dossier builder does and list every cap or
// shape problem found, so a failed local run says exactly what to fix.
function listRefusals(dir: string): string {
  const lines: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const stack = [gameDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let children;
    try {
      children = readdirSync(current, { withFileTypes: true });
    } catch {
      lines.push(`dossier: ${current} cannot be read`);
      continue;
    }
    for (const child of children) {
      entries += 1;
      const path = join(current, child.name);
      const rel = path.slice(gameDir.length + 1);
      if (Buffer.byteLength(rel) > 1000) {
        lines.push(`dossier cap: game/${rel} is a path over 1000 bytes`);
      }
      const st = lstatSync(path);
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) bytes += st.size;
      else lines.push(`dossier: game/${rel} is not a plain file or directory`);
    }
  }
  if (entries > 993) lines.push(`dossier cap: game/ has ${fmt(entries)} entries (max 993)`);
  if (bytes > 50331648) lines.push(`dossier cap: game/ is ${fmt(bytes)} bytes (max 48 MiB)`);
  const indexSize = (() => {
    try {
      return lstatSync(join(gameDir, 'index.html')).size;
    } catch {
      return -1;
    }
  })();
  if (indexSize === -1) lines.push('dossier: game/index.html is missing');
  else if (indexSize > 1048576) lines.push(`dossier cap: game/index.html is ${fmt(indexSize)} bytes (max 1 MiB)`);

  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.'))
      .sort();
  } catch {
    lines.push('dossier: screenshots/ is missing or unreadable');
  }
  if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
  if (shots.length > 4) lines.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
  for (const name of shots) {
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > 262144) lines.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max 256 KiB)`);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      lines.push(`dossier: screenshots/${name} has an invalid name`);
    }
  }
  return lines.length > 0 ? lines.map((l) => `  ${l}`).join('\n') : '  (no further detail found by the local walk)';
}
