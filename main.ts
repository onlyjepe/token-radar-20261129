// Token launch radar — entrypoint (Node 22, standard library only).
//
// Reads the sealed snapshot, builds the radar with lib/model.ts, and writes
// everything the gate reads into the output directory:
//   board.json    the ranked board (rows with farm steps)
//   data.js       the same data for the dashboard page
//   dashboard/    the page itself (index.html, app.css, app.js)
//   screenshots/  the three screenshots of the page
//   dossier.json  buildDossier's dossier of dashboard/ and screenshots/
//
// Usage:
//   node main.ts --input <snapshot.json or a directory holding it>
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// The output directory is MAKEFUN_OUTPUT_DIR, else /output. The input
// defaults to /input/snapshot.json, the path the grader mounts. Two runs on
// the same input write the same bytes.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

/** The value of --name on the command line, or null. */
function flagValue(name: string): string | null {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name && i + 1 < args.length) return args[i + 1]!;
    if (args[i]!.startsWith(`${name}=`)) return args[i]!.slice(name.length + 1);
  }
  return null;
}

/** The snapshot path: a file, or a directory holding snapshot.json. */
function snapshotPath(input: string): string {
  if (existsSync(input) && statSync(input).isDirectory()) return join(input, 'snapshot.json');
  return input;
}

/** Copy every regular file from one directory to another (no recursion needed here). */
function copyDir(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    copyFileSync(join(from, entry.name), join(to, entry.name));
  }
}

function main(): void {
  const input = flagValue('--input') ?? '/input/snapshot.json';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const snapFile = snapshotPath(input);

  const snapshot = JSON.parse(readFileSync(snapFile, 'utf8'));
  const radar = buildRadar(snapshot);

  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(outDir, 'dashboard'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });

  // The board: rows only, in rank order, as the gate reads them.
  const board = { rows: radar.rows };
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify(board, null, 2)}\n`, 'utf8');

  // The dashboard's data, as one global the page reads.
  const data = {
    meta: radar.meta,
    rows: radar.rows,
    setAside: radar.setAside,
    live: radar.live,
    multiples: radar.multiples,
  };
  writeFileSync(join(outDir, 'data.js'), `window.RADAR = ${JSON.stringify(data)};\n`, 'utf8');

  // The page and its screenshots, copied as they are.
  copyDir(join(REPO_ROOT, 'dashboard'), join(outDir, 'dashboard'));
  copyDir(join(REPO_ROOT, 'screenshots'), join(outDir, 'screenshots'));

  // The dossier, exactly as buildDossier writes it from this output.
  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  console.log(
    `radar ${radar.meta.model_version}: ${radar.rows.length} ranked, ` +
      `${radar.setAside.length} set aside, ${radar.live.length} live, ` +
      `top ${radar.rows[0]!.slug} $${radar.rows[0]!.implied_value_usd.toLocaleString('en-US')}`,
  );
}

main();
