// 実際のAnthropic APIを叩いてプロンプト/モデル変更の影響を手動で確認するためのスクリプト。
// CIからは呼ばれない。`npm run eval:concierge` で実行。
// APIキーが無い場合は0件スキップで正常終了する。
//
// オプション:
//   --json <path>    結果を JSON で保存する
//   --markdown       結果を Markdown で標準出力に出す
//   --judge          結果の reason を別モデル (EVAL_JUDGE_MODEL) で 1〜5 採点する
//   --runs N         各ケースを N 回実行する (デフォルト1)。応答のばらつき確認用
//   --models a,b,c   複数モデルをカンマ区切りで指定し、比較表を出す
//                    未指定の場合は ANTHROPIC_MODEL (or default) を1つだけ使う

import * as fs from 'node:fs';
import * as path from 'node:path';
import { AnthropicConciergeLlm } from '../src/concierge/anthropic_llm';
import type { ConciergeCandidate, RawConciergeSuggestion } from '../src/concierge/types';
import { snackRecipes } from '../prisma/seed-data';
import { CASES, type CaseCategory } from './concierge.cases';
import { AnthropicJudge, DEFAULT_JUDGE_MODEL, type Judge } from './judge';
import { estimateCostUsd, lookupPricing } from './pricing';

// ================================================================
// 型
// ================================================================

interface JudgeScore {
  recipeId: number;
  recipeName: string;
  reason: string;
  score: number;
  comment: string;
}

interface RunResult {
  // ケース識別
  caseName: string;
  caseCategory: CaseCategory;
  runIndex: number;
  // 判定
  pass: boolean;
  reasonText: string;
  accepted: number;
  // usage/cost
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheCreationTokens: number | null;
  cacheReadTokens: number | null;
  costUsd: number | null;
  // judge
  judgeScores?: JudgeScore[];
  judgeAverage?: number | null;
  // 例外
  error?: string;
}

interface CaseAggregate {
  caseName: string;
  category: CaseCategory;
  runs: number;
  passCount: number;
  passRate: number;
  judgeAverage: number | null;
}

interface CategorySummary {
  category: CaseCategory;
  total: number;
  pass: number;
  rate: number;
}

interface ModelReport {
  model: string;
  runs: number;
  totalRuns: number;
  passCount: number;
  passRate: number;
  byCategory: CategorySummary[];
  cases: CaseAggregate[];
  rawResults: RunResult[];
  // latency / tokens / cost サマリ
  latencyP50: number | null;
  latencyP95: number | null;
  avgInputTokens: number | null;
  avgOutputTokens: number | null;
  avgCacheReadTokens: number | null;
  totalCostUsd: number | null;
  costPerCallUsd: number | null;
  // judge
  judgeModel?: string;
  judgeAverageOverall?: number | null;
}

interface FullReport {
  timestamp: string;
  args: CliArgs;
  models: ModelReport[];
}

interface CliArgs {
  jsonPath?: string;
  markdown: boolean;
  judge: boolean;
  runs: number;
  models: string[]; // 空なら ANTHROPIC_MODEL (or 'default') を使う
}

// ================================================================
// CLI
// ================================================================

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = { markdown: false, judge: false, runs: 1, models: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') {
      out.jsonPath = argv[++i];
    } else if (a === '--markdown') {
      out.markdown = true;
    } else if (a === '--judge') {
      out.judge = true;
    } else if (a === '--runs') {
      out.runs = Math.max(1, parseInt(argv[++i], 10) || 1);
    } else if (a === '--models') {
      out.models = (argv[++i] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return out;
}

// ================================================================
// 候補
// ================================================================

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

// ================================================================
// 1回分の実行
// ================================================================

async function runOnce(
  llm: AnthropicConciergeLlm,
  judge: Judge | null,
  modelId: string,
  c: (typeof CASES)[number],
  runIndex: number,
  candidates: ConciergeCandidate[],
  byId: Map<number, ConciergeCandidate>
): Promise<RunResult> {
  let res: RawConciergeSuggestion | null = null;
  try {
    res = await llm.suggest({
      query: c.query,
      candidates,
      favoriteHints: [],
    });
  } catch (err) {
    const msg = (err as Error).message;
    return {
      caseName: c.name,
      caseCategory: c.category,
      runIndex,
      pass: false,
      reasonText: `例外: ${msg}`,
      accepted: 0,
      latencyMs: null,
      inputTokens: null,
      outputTokens: null,
      cacheCreationTokens: null,
      cacheReadTokens: null,
      costUsd: null,
      error: msg,
    };
  }

  const acceptedWithReason = res.items
    .map((i) => {
      const r = byId.get(i.recipeId);
      return r ? { recipe: r, reason: i.reason } : null;
    })
    .filter((x): x is { recipe: ConciergeCandidate; reason: string } => x !== null);
  const accepted = acceptedWithReason.map((x) => x.recipe);
  const verdict = c.predicate(accepted, candidates);

  const usage = res.usage;
  const costUsd =
    usage != null
      ? estimateCostUsd(modelId, {
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          cacheCreationTokens: usage.cacheCreationTokens,
          cacheReadTokens: usage.cacheReadTokens,
        })
      : null;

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

  return {
    caseName: c.name,
    caseCategory: c.category,
    runIndex,
    pass: verdict.pass,
    reasonText: verdict.reason,
    accepted: accepted.length,
    latencyMs: usage?.latencyMs ?? null,
    inputTokens: usage?.inputTokens ?? null,
    outputTokens: usage?.outputTokens ?? null,
    cacheCreationTokens: usage?.cacheCreationTokens ?? null,
    cacheReadTokens: usage?.cacheReadTokens ?? null,
    costUsd,
    judgeScores,
    judgeAverage,
  };
}

// ================================================================
// 集計
// ================================================================

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(p * sorted.length));
  return sorted[idx];
}

function aggregateCase(results: RunResult[]): CaseAggregate {
  const head = results[0];
  const passCount = results.filter((r) => r.pass).length;
  const judgeAvgs = results
    .map((r) => r.judgeAverage)
    .filter((x): x is number => typeof x === 'number');
  return {
    caseName: head.caseName,
    category: head.caseCategory,
    runs: results.length,
    passCount,
    passRate: passCount / results.length,
    judgeAverage: judgeAvgs.length > 0 ? judgeAvgs.reduce((s, x) => s + x, 0) / judgeAvgs.length : null,
  };
}

function summarizeByCategory(cases: CaseAggregate[]): CategorySummary[] {
  const map = new Map<CaseCategory, { total: number; pass: number }>();
  for (const c of cases) {
    const e = map.get(c.category) ?? { total: 0, pass: 0 };
    e.total += c.runs;
    e.pass += c.passCount;
    map.set(c.category, e);
  }
  return [...map.entries()].map(([category, e]) => ({
    category,
    total: e.total,
    pass: e.pass,
    rate: e.pass / e.total,
  }));
}

function buildModelReport(
  modelId: string,
  runs: number,
  rawResults: RunResult[],
  judgeModel: string | null
): ModelReport {
  // ケース毎にグループ化
  const byCase = new Map<string, RunResult[]>();
  for (const r of rawResults) {
    const arr = byCase.get(r.caseName) ?? [];
    arr.push(r);
    byCase.set(r.caseName, arr);
  }
  const caseAggregates = [...byCase.values()].map(aggregateCase);

  const passCount = rawResults.filter((r) => r.pass).length;
  const totalRuns = rawResults.length;

  const latencies = rawResults
    .map((r) => r.latencyMs)
    .filter((x): x is number => typeof x === 'number');
  const inputs = rawResults
    .map((r) => r.inputTokens)
    .filter((x): x is number => typeof x === 'number');
  const outputs = rawResults
    .map((r) => r.outputTokens)
    .filter((x): x is number => typeof x === 'number');
  const cacheReads = rawResults
    .map((r) => r.cacheReadTokens)
    .filter((x): x is number => typeof x === 'number');
  const costs = rawResults
    .map((r) => r.costUsd)
    .filter((x): x is number => typeof x === 'number');

  const totalCostUsd = costs.length > 0 ? costs.reduce((s, x) => s + x, 0) : null;

  const judgeAverages = rawResults
    .map((r) => r.judgeAverage)
    .filter((x): x is number => typeof x === 'number');

  return {
    model: modelId,
    runs,
    totalRuns,
    passCount,
    passRate: totalRuns === 0 ? 0 : passCount / totalRuns,
    byCategory: summarizeByCategory(caseAggregates),
    cases: caseAggregates,
    rawResults,
    latencyP50: percentile(latencies, 0.5),
    latencyP95: percentile(latencies, 0.95),
    avgInputTokens: inputs.length > 0 ? inputs.reduce((s, x) => s + x, 0) / inputs.length : null,
    avgOutputTokens:
      outputs.length > 0 ? outputs.reduce((s, x) => s + x, 0) / outputs.length : null,
    avgCacheReadTokens:
      cacheReads.length > 0 ? cacheReads.reduce((s, x) => s + x, 0) / cacheReads.length : null,
    totalCostUsd,
    costPerCallUsd: totalCostUsd != null && totalRuns > 0 ? totalCostUsd / totalRuns : null,
    judgeModel: judgeModel ?? undefined,
    judgeAverageOverall:
      judgeAverages.length > 0
        ? judgeAverages.reduce((s, x) => s + x, 0) / judgeAverages.length
        : null,
  };
}

// ================================================================
// Markdown 出力
// ================================================================

function fmtMoney(usd: number | null): string {
  if (usd == null) return '未設定';
  return `$${usd.toFixed(4)}`;
}
function fmtNum(x: number | null, digits = 1): string {
  return x == null ? '-' : x.toFixed(digits);
}

function renderSingleModel(report: ModelReport): string {
  const lines: string[] = [];
  lines.push(`## Eval 結果 (${report.model})`);
  lines.push('');
  const runsNote = report.runs > 1 ? ` — 各ケース ${report.runs} 回` : '';
  lines.push(
    `合格率: **${report.passCount}/${report.totalRuns}** (${(report.passRate * 100).toFixed(1)}%)${runsNote}`
  );
  lines.push('');
  lines.push(
    `レイテンシ p50/p95: ${fmtNum(report.latencyP50, 0)} / ${fmtNum(report.latencyP95, 0)} ms | 平均 in/out tokens: ${fmtNum(report.avgInputTokens, 0)} / ${fmtNum(report.avgOutputTokens, 0)} | 平均 cache read: ${fmtNum(report.avgCacheReadTokens, 0)}`
  );
  lines.push('');
  lines.push(`総コスト: ${fmtMoney(report.totalCostUsd)} / 1回: ${fmtMoney(report.costPerCallUsd)}`);
  if (report.judgeModel) {
    lines.push('');
    lines.push(
      `judge 全体平均: **${fmtNum(report.judgeAverageOverall ?? null, 2)} / 5** (model: \`${report.judgeModel}\`)`
    );
  }
  lines.push('');
  lines.push('### カテゴリ別');
  lines.push('');
  lines.push('| カテゴリ | 合格 | 件数 | 率 |');
  lines.push('|---|---:|---:|---:|');
  for (const c of report.byCategory) {
    lines.push(`| ${c.category} | ${c.pass} | ${c.total} | ${(c.rate * 100).toFixed(0)}% |`);
  }
  lines.push('');
  lines.push('### ケース別');
  lines.push('');
  const showJudge = report.judgeModel != null;
  lines.push(
    `| | カテゴリ | ケース | 合格/回 |${showJudge ? ' judge平均 |' : ''}`
  );
  lines.push(`|---|---|---|---:|${showJudge ? '---:|' : ''}`);
  for (const c of report.cases) {
    const mark = c.passCount === c.runs ? '✅' : c.passCount === 0 ? '❌' : '◻️';
    const judgeCol = showJudge
      ? ` ${c.judgeAverage != null ? c.judgeAverage.toFixed(2) : '-'} |`
      : '';
    lines.push(
      `| ${mark} | ${c.category} | ${c.caseName} | ${c.passCount}/${c.runs} |${judgeCol}`
    );
  }
  return lines.join('\n');
}

function renderComparison(models: ModelReport[]): string {
  const lines: string[] = [];
  lines.push(`## モデル比較 (${models.length} 件)`);
  lines.push('');
  lines.push('| モデル | 合格率 | p50 (ms) | p95 (ms) | 平均 in tok | 平均 out tok | 平均 cache read | 1回コスト | 総コスト | judge平均 |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const m of models) {
    const rate = `${m.passCount}/${m.totalRuns} (${(m.passRate * 100).toFixed(0)}%)`;
    lines.push(
      `| \`${m.model}\` | ${rate} | ${fmtNum(m.latencyP50, 0)} | ${fmtNum(m.latencyP95, 0)} | ${fmtNum(m.avgInputTokens, 0)} | ${fmtNum(m.avgOutputTokens, 0)} | ${fmtNum(m.avgCacheReadTokens, 0)} | ${fmtMoney(m.costPerCallUsd)} | ${fmtMoney(m.totalCostUsd)} | ${fmtNum(m.judgeAverageOverall ?? null, 2)} |`
    );
  }
  lines.push('');
  lines.push('### カテゴリ別 合格率');
  lines.push('');
  const cats = new Set<CaseCategory>();
  for (const m of models) m.byCategory.forEach((c) => cats.add(c.category));
  const catArr = [...cats];
  const header = ['| カテゴリ', ...models.map((m) => `\`${m.model}\``)].join(' | ') + ' |';
  const sep = ['|---', ...models.map(() => '---:')].join('|') + '|';
  lines.push(header);
  lines.push(sep);
  for (const cat of catArr) {
    const cells = models.map((m) => {
      const c = m.byCategory.find((x) => x.category === cat);
      return c ? `${c.pass}/${c.total} (${(c.rate * 100).toFixed(0)}%)` : '-';
    });
    lines.push(`| ${cat} | ${cells.join(' | ')} |`);
  }
  // 未設定単価の注釈
  const missing = models.filter((m) => lookupPricing(m.model)?.inputPerM == null);
  if (missing.length > 0) {
    lines.push('');
    lines.push(
      `> ⚠ 単価未設定のモデル: ${missing.map((m) => `\`${m.model}\``).join(', ')}。コスト列は「未設定」と表示。eval/pricing.ts を埋めてください。`
    );
  }
  return lines.join('\n');
}

// ================================================================
// main
// ================================================================

async function runOneModel(
  modelId: string,
  args: CliArgs,
  apiKey: string,
  candidates: ConciergeCandidate[],
  byId: Map<number, ConciergeCandidate>
): Promise<ModelReport> {
  const llm = new AnthropicConciergeLlm({ apiKey, model: modelId });
  const judgeModelName = process.env.EVAL_JUDGE_MODEL || DEFAULT_JUDGE_MODEL;
  const judge = args.judge ? new AnthropicJudge({ apiKey, model: judgeModelName }) : null;

  const rawResults: RunResult[] = [];
  for (const c of CASES) {
    for (let i = 0; i < args.runs; i++) {
      const r = await runOnce(llm, judge, modelId, c, i, candidates, byId);
      rawResults.push(r);
      const judgeStr = r.judgeAverage != null ? ` judge=${r.judgeAverage.toFixed(2)}` : '';
      console.log(
        `${r.pass ? '✓' : '✗'} [${r.caseCategory}] ${r.caseName} #${i} (${r.latencyMs ?? '?'}ms, ${r.accepted}件${judgeStr})`
      );
    }
  }
  return buildModelReport(modelId, args.runs, rawResults, args.judge ? judgeModelName : null);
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

  const modelsToRun =
    args.models.length > 0 ? args.models : [process.env.ANTHROPIC_MODEL || 'default'];

  const reports: ModelReport[] = [];
  for (const m of modelsToRun) {
    console.log(`\n=== model: ${m} (runs=${args.runs}) ===`);
    reports.push(await runOneModel(m, args, apiKey, candidates, byId));
  }

  // 全体サマリ (stdout に簡易表示)
  for (const r of reports) {
    console.log(
      `\n[${r.model}] 合格 ${r.passCount}/${r.totalRuns} (${(r.passRate * 100).toFixed(1)}%)` +
        ` p50=${fmtNum(r.latencyP50, 0)}ms p95=${fmtNum(r.latencyP95, 0)}ms cost=${fmtMoney(r.totalCostUsd)}`
    );
  }

  const full: FullReport = {
    timestamp: new Date().toISOString(),
    args,
    models: reports,
  };

  if (args.jsonPath) {
    fs.mkdirSync(path.dirname(args.jsonPath), { recursive: true });
    fs.writeFileSync(args.jsonPath, JSON.stringify(full, null, 2) + '\n', 'utf8');
    console.log(`JSON を書き込みました: ${args.jsonPath}`);
  }

  if (args.markdown) {
    console.log('');
    if (reports.length === 1) {
      console.log(renderSingleModel(reports[0]));
    } else {
      console.log(renderComparison(reports));
      console.log('');
      // 各モデルの詳細も続けて出す
      for (const r of reports) {
        console.log('');
        console.log(renderSingleModel(r));
      }
    }
  }

  // 1つのモデルでも合格率50%未満ならexit1 (手動運用のサイン)
  const worst = reports.reduce((m, r) => (r.passRate < m ? r.passRate : m), 1);
  process.exit(worst >= 0.5 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
