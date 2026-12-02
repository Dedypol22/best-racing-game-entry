// main.ts — hand-in program for SLIPSTREAM SURGE (make.fun
// best-racing-game-20261202-2000). Copies game/ and screenshots/ into the
// output directory and writes dossier.json with the vendored library.
// The repo root comes from import.meta.url, never from the working
// directory, so the grader can run `node /bot/main.ts` from anywhere.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(name: string): void {
  const src = join(repoRoot, name);
  if (!existsSync(src)) {
    throw new Error('missing required directory: ' + name);
  }
  cpSync(src, join(outDir, name), { recursive: true });
}

try {
  mkdirSync(outDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('SLIPSTREAM SURGE hand-in written to ' + outDir);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused: ' + err.message);
  } else {
    console.error('hand-in failed: ' + (err instanceof Error ? err.message : String(err)));
  }
  process.exitCode = 1;
}
