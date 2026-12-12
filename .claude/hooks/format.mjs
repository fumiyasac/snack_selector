#!/usr/bin/env node
// PostToolUse hook: Edit/Write/MultiEdit 対象ファイルにだけ整形をかける。
// jq を使わず Node 標準ライブラリで stdin から JSON を読む。
// 対象外のファイル・ツール未インストール・エラー時は無害に exit 0。
//
// 期待される stdin (抜粋):
//   { "tool_input": { "file_path": "..." } }
//   { "tool_input": { "edits": [{ "file_path": "..." }, ...] } }  // MultiEdit

import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, relative, isAbsolute } from 'node:path';

const REPO_ROOT = resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function extractFilePaths(input) {
  const paths = new Set();
  const ti = input?.tool_input;
  if (!ti) return [];
  if (typeof ti.file_path === 'string') paths.add(ti.file_path);
  // MultiEdit
  if (Array.isArray(ti.edits)) {
    for (const e of ti.edits) {
      if (typeof e?.file_path === 'string') paths.add(e.file_path);
    }
  }
  // Write/Edit で path キーだったバージョン互換
  if (typeof ti.path === 'string') paths.add(ti.path);
  return [...paths];
}

function toRepoRelative(p) {
  const abs = isAbsolute(p) ? p : resolve(REPO_ROOT, p);
  const rel = relative(REPO_ROOT, abs);
  if (rel.startsWith('..') || isAbsolute(rel)) return null;
  return { abs, rel };
}

function toolExists(cmd) {
  const r = spawnSync('command', ['-v', cmd], { shell: true, stdio: 'ignore' });
  return r.status === 0;
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', timeout: 4000 });
  return r.status === 0;
}

function main() {
  const raw = readStdin();
  if (!raw) process.exit(0);
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }

  const paths = extractFilePaths(input)
    .map(toRepoRelative)
    .filter((x) => x !== null);
  if (paths.length === 0) process.exit(0);

  const backendTs = paths.filter((p) => /^snack_selector_backend\/.*\.ts$/.test(p.rel));
  const mobileDart = paths.filter((p) => /^snack_selector_mobile\/.*\.dart$/.test(p.rel));

  const backendDir = resolve(REPO_ROOT, 'snack_selector_backend');

  // backend TS: prettier --write → eslint --fix
  if (backendTs.length > 0 && existsSync(resolve(backendDir, 'node_modules'))) {
    const files = backendTs.map((p) => p.abs);
    // npx 経由だと遅いため node_modules/.bin を直接叩く
    const prettier = resolve(backendDir, 'node_modules/.bin/prettier');
    const eslint = resolve(backendDir, 'node_modules/.bin/eslint');
    if (existsSync(prettier)) {
      run(prettier, ['--write', ...files], backendDir);
    }
    if (existsSync(eslint)) {
      run(eslint, ['--fix', ...files], backendDir);
    }
  }

  // mobile Dart: dart format
  if (mobileDart.length > 0 && toolExists('dart')) {
    const files = mobileDart.map((p) => p.abs);
    run('dart', ['format', ...files]);
  }

  process.exit(0);
}

try {
  main();
} catch {
  // どんな例外でもハーネスを止めないため 0 で抜ける
  process.exit(0);
}
