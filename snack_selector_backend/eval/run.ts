// 実際のAnthropic APIを叩いてプロンプト/モデル変更の影響を手動で確認するためのスクリプト。
// CIからは呼ばれない。`npm run eval:concierge` で実行。
// APIキーが無い場合は0件スキップで正常終了する。
//
// オプション:
//   --json <path>   結果を JSON で保存する
//   --markdown      結果を Markdown テーブルで標準出力に出す
//   --judge         結果の reason を別モデル (EVAL_JUDGE_MODEL) で 1〜5 採点する

import * as fs from 'node:fs';
import * as path from 'node:path';
import { AnthropicConciergeLlm } from '../src/concierge/anthropic_llm';
import type { ConciergeCandidate, RawConciergeSuggestion } from '../src/concierge/types';
import { snackRecipes } from '../prisma/seed-data';
import { CASES, type CaseCategory } from './concierge.cases';
import { AnthropicJudge, DEFAULT_JUDGE_MODEL } from './judge';

interface JudgeScore {
  recipeId: number;
  recipeName: string;
  reason: string;
  score: number;
  comment: string;
}

interface EvalResult {
  name: string;
  category: CaseCategory;
  query: string;
  pass: boolean;
  reason: string;
  accepted: number;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheCreationTokens: number | null;
  cacheReadTokens: number | null;
  // --judge 指定時のみ埋まる
  judgeScores?: JudgeScore[];
  judgeAverage?: number | null;
}

interface CategorySummary {
  category: CaseCategory;
  total: number;
  pass: number;
  rate: number;
}

interface EvalReport {
  model: string;
  timestamp: string;
  totalCases: number;
  passCount: number;
  passRate: number;
  byCategory: CategorySummary[];
  results: EvalResult[];
  // --judge 指定時のみ埋まる
  judgeModel?: string;
  judgeAverageOverall?: number | null;
}

interface CliArgs {
  jsonPath?: string;
  markdown: boolean;
  judge: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = { markdown: false, judge: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--json') {
      out.jsonPath = argv[i + 1];
      i++;
    } else if (argv[i] === '--markdown') {
      out.markdown = true;
    } else if (argv[i] === '--judge') {
      out.judge = true;
    }
  }
  return out;
}

// seed-data.ts から候補を組み立てる。id は配列順に 1 から振る。
// DB がなくても eval できるよう、Prisma は一切 import しない。
function buildCandidatesFromSeed(): ConciergeCandidate[] {
  return snackRecipes.map((r, index) => ({
    id: index + 1,
    name: r.name,
    category: r.category,
    difficulty: r.difficulty,
    prepTime: r.prepTime,
    calories: r.calories,
    tags: r.tags.split(','),
    ingredients: JSON.parse(r.ingredients),
  }));
}

function summarizeByCategory(results: EvalResult[]): CategorySummary[] {
  const map = new Map<CaseCategory, { total: number; pass: number }>();
  for (const r of results) {
    const e = map.get(r.category) ?? { total: 0, pass: 0 };
    e.total++;
    if (r.pass) e.pass++;
    map.set(r.category, e);
  }
  return [...map.entries()].map(([category, e]) => ({
    category,
    total: e.total,
    pass: e.pass,
    rate: e.pass / e.total,
  }));
}

function toMarkdown(report: EvalReport): string {
  const lines: string[] = [];
  lines.push(`## Eval 結果 (${report.model})`);
  lines.push('');
  lines.push(
    `合格率: **${report.passCount}/${report.totalCases}** (${(report.passRate * 100).toFixed(1)}%) — ${report.timestamp}`
  );
  lines.push('');
  // カテゴリ別サマリ
  lines.push('### カテゴリ別');
  lines.push('');
  lines.push('| カテゴリ | 合格 | 件数 | 率 |');
  lines.push('|---|---:|---:|---:|');
  for (const c of report.byCategory) {
    lines.push(
      `| ${c.category} | ${c.pass} | ${c.total} | ${(c.rate * 100).toFixed(0)}% |`
    );
  }
  lines.push('');
  // ケース詳細
  lines.push('### ケース別');
  lines.push('');
  const judgeCol = report.judgeModel ? ' | judge平均 |' : '';
  const judgeSep = report.judgeModel ? ' ---:|' : '';
  lines.push(
    `| | カテゴリ | ケース | 件数 | レイテンシ(ms) | in/out tokens |${judgeCol} 判定理由 |`
  );
  lines.push(`|---|---|---|---:|---:|---|${judgeSep}---|`);
  for (const r of report.results) {
    const mark = r.pass ? '✅' : '❌';
    const tokens =
      r.inputTokens !== null ? `${r.inputTokens}/${r.outputTokens}` : '-';
    const latency = r.latencyMs !== null ? String(r.latencyMs) : '-';
    const reason = r.reason.replace(/\|/g, '\\|');
    const judgeCell = report.judgeModel
      ? ` ${r.judgeAverage != null ? r.judgeAverage.toFixed(2) : '-'} |`
      : '';
    lines.push(
      `| ${mark} | ${r.category} | ${r.name} | ${r.accepted} | ${latency} | ${tokens} |${judgeCell} ${reason} |`
    );
  }
  if (report.judgeModel && report.judgeAverageOverall != null) {
    lines.push('');
    lines.push(
      `**judge 全体平均**: ${report.judgeAverageOverall.toFixed(2)} / 5 (model: \`${report.judgeModel}\`)`
    );
  }
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.log('ANTHROPIC_API_KEY が未設定のため eval をスキップしました。');
    process.exit(0);
  }

  const candidates = buildCandidatesFromSeed();
  const byId = new Map(candidates.map((c) => [c.id, c]));

  const llm = new AnthropicConciergeLlm({
    apiKey,
    model: process.env.ANTHROPIC_MODEL || undefined,
  });

  const judgeModelName = process.env.EVAL_JUDGE_MODEL || DEFAULT_JUDGE_MODEL;
  const judge = args.judge ? new AnthropicJudge({ apiKey, model: judgeModelName }) : null;

  const results: EvalResult[] = [];
  let passCount = 0;

  for (const c of CASES) {
    let res: RawConciergeSuggestion | null = null;
    let verdict: { pass: boolean; reason: string } = { pass: false, reason: '' };
    let acceptedWithReason: { recipe: ConciergeCandidate; reason: string }[] = [];
    try {
      res = await llm.suggest({
        query: c.query,
        candidates,
        favoriteHints: [],
      });
      acceptedWithReason = res.items
        .map((i) => {
          const r = byId.get(i.recipeId);
          return r ? { recipe: r, reason: i.reason } : null;
        })
        .filter((x): x is { recipe: ConciergeCandidate; reason: string } => x !== null);
      const accepted = acceptedWithReason.map((x) => x.recipe);
      verdict = c.predicate(accepted, candidates);
      if (verdict.pass) passCount++;

      // --judge: reason を採点する。失敗したケースは skip (理由と相関を見づらくなるため)
      let judgeScores: JudgeScore[] | undefined;
      let judgeAverage: number | null | undefined;
      if (judge && acceptedWithReason.length > 0) {
        judgeScores = [];
        for (const item of acceptedWithReason) {
          try {
            const out = await judge.score({
              query: c.query,
              recipe: item.recipe,
              reason: item.reason,
            });
            judgeScores.push({
              recipeId: item.recipe.id,
              recipeName: item.recipe.name,
              reason: item.reason,
              score: out.score,
              comment: out.comment,
            });
          } catch (err) {
            console.warn(`  judge例外 (recipe ${item.recipe.id}): ${(err as Error).message}`);
          }
        }
        judgeAverage =
          judgeScores.length > 0
            ? judgeScores.reduce((s, x) => s + x.score, 0) / judgeScores.length
            : null;
      }

      results.push({
        name: c.name,
        category: c.category,
        query: c.query,
        pass: verdict.pass,
        reason: verdict.reason,
        accepted: accepted.length,
        latencyMs: res.usage?.latencyMs ?? null,
        inputTokens: res.usage?.inputTokens ?? null,
        outputTokens: res.usage?.outputTokens ?? null,
        cacheCreationTokens: res.usage?.cacheCreationTokens ?? null,
        cacheReadTokens: res.usage?.cacheReadTokens ?? null,
        judgeScores,
        judgeAverage,
      });
      const judgeStr = judgeAverage != null ? ` judge=${judgeAverage.toFixed(2)}` : '';
      console.log(
        `${verdict.pass ? '✓' : '✗'} [${c.category}] ${c.name} (${res.usage?.latencyMs ?? '?'}ms, ${accepted.length}件${judgeStr}): ${verdict.reason}`
      );
    } catch (err) {
      const msg = (err as Error).message;
      results.push({
        name: c.name,
        category: c.category,
        query: c.query,
        pass: false,
        reason: `例外: ${msg}`,
        accepted: 0,
        latencyMs: null,
        inputTokens: null,
        outputTokens: null,
        cacheCreationTokens: null,
        cacheReadTokens: null,
      });
      console.log(`✗ [${c.category}] ${c.name}: 例外 ${msg}`);
    }
  }

  const total = CASES.length;
  const rate = passCount / total;
  console.log(`\n合格率: ${passCount}/${total} (${(rate * 100).toFixed(1)}%)`);
  const byCategory = summarizeByCategory(results);
  for (const c of byCategory) {
    console.log(`  ${c.category}: ${c.pass}/${c.total} (${(c.rate * 100).toFixed(0)}%)`);
  }

  // judge 平均の全体値
  let judgeAverageOverall: number | null | undefined;
  if (judge) {
    const judged = results.filter(
      (r): r is EvalResult & { judgeAverage: number } =>
        typeof r.judgeAverage === 'number'
    );
    if (judged.length > 0) {
      judgeAverageOverall =
        judged.reduce((s, r) => s + r.judgeAverage, 0) / judged.length;
      console.log(
        `  judge (${judgeModelName}): 平均 ${judgeAverageOverall.toFixed(2)} / 5 (対象 ${judged.length} ケース)`
      );
    } else {
      judgeAverageOverall = null;
    }
  }

  const report: EvalReport = {
    model: process.env.ANTHROPIC_MODEL || 'default',
    timestamp: new Date().toISOString(),
    totalCases: total,
    passCount,
    passRate: rate,
    byCategory,
    results,
    judgeModel: judge ? judgeModelName : undefined,
    judgeAverageOverall,
  };

  if (args.jsonPath) {
    fs.mkdirSync(path.dirname(args.jsonPath), { recursive: true });
    fs.writeFileSync(args.jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(`JSON を書き込みました: ${args.jsonPath}`);
  }

  if (args.markdown) {
    console.log('');
    console.log(toMarkdown(report));
  }

  // 合格率が 50% 未満ならexit1 (手動運用のサイン)
  process.exit(passCount >= total * 0.5 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
