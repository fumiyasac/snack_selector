#!/usr/bin/env node
// Stop hook: セッション中に変更されたパッケージについて軽い検証を実行する。
// backend なら `npm run typecheck && npm run lint`
// mobile なら `flutter analyze --no-fatal-infos`
// 失敗したら stderr にエラー要約を出して exit 2 で AI に修正させる。
//
// 入力: { "stop_hook_active": bool, ... }
// stop_hook_active が true の場合はループ防止のため何もせず exit 0。
//
// テストなど重い検証はここでは実行しない。

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const REPO_ROOT = resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());

function readStdinJson() {
  try {
    const raw = readFileSync(0, 'utf8');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function changedFiles() {
  const r = spawnSync('git', ['diff', '--name-only', 'HEAD'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  if (r.status !== 0) return [];
  return r.stdout
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function hasPrefix(files, prefix) {
  return files.some((f) => f.startsWith(prefix));
}

function toolExists(cmd) {
  const r = spawnSync('command', ['-v', cmd], { shell: true, stdio: 'ignore' });
  return r.status === 0;
}

// シェル (sh) 経由で実行し、タイムアウトと出力取得を一元化する
function runCapture(cmd, cwd, timeoutMs) {
  const r = spawnSync('sh', ['-c', cmd], {
    cwd,
    encoding: 'utf8',
    timeout: timeoutMs,
  });
  return {
    ok: r.status === 0,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    cmd,
  };
}

function summarize(output, limit = 2000) {
  if (!output) return '(no output)';
  return output.length <= limit ? output : output.slice(-limit);
}

function main() {
  const input = readStdinJson();
  if (input.stop_hook_active === true) {
    process.exit(0);
  }

  const files = changedFiles();
  if (files.length === 0) process.exit(0);

  const tasks = [];
  if (hasPrefix(files, 'snack_selector_backend/')) {
    tasks.push({
      label: 'backend typecheck',
      cmd: 'npm run typecheck',
      cwd: resolve(REPO_ROOT, 'snack_selector_backend'),
      timeout: 60_000,
    });
    tasks.push({
      label: 'backend lint',
      cmd: 'npm run lint',
      cwd: resolve(REPO_ROOT, 'snack_selector_backend'),
      timeout: 60_000,
    });
  }
  if (hasPrefix(files, 'snack_selector_mobile/')) {
    if (toolExists('flutter')) {
      tasks.push({
        label: 'mobile analyze',
        cmd: 'flutter analyze --no-fatal-infos',
        cwd: resolve(REPO_ROOT, 'snack_selector_mobile'),
        timeout: 120_000,
      });
    }
  }

  if (tasks.length === 0) process.exit(0);

  const failures = [];
  for (const t of tasks) {
    const r = runCapture(t.cmd, t.cwd, t.timeout);
    if (!r.ok) {
      failures.push({ label: t.label, cmd: t.cmd, output: r.stdout + '\n' + r.stderr });
    }
  }

  if (failures.length === 0) process.exit(0);

  // 失敗を stderr に出して exit 2
  const lines = ['Stop hook: 変更パッケージの検証に失敗しました。以下を直してください。', ''];
  for (const f of failures) {
    lines.push(`--- ${f.label}: ${f.cmd} ---`);
    lines.push(summarize(f.output));
    lines.push('');
  }
  process.stderr.write(lines.join('\n'));
  process.exit(2);
}

try {
  main();
} catch (err) {
  // ハーネスを止めないため、hook 自体の例外は 0 で抜ける
  process.stderr.write(`stop-verify hook internal error: ${err?.message ?? err}\n`);
  process.exit(0);
}
