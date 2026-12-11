// 実際のAnthropic APIを叩いてプロンプト/モデル変更の影響を手動で確認するためのスクリプト。
// CIからは呼ばれない。`npm run eval:concierge` で実行。
// APIキーが無い場合は0件スキップで正常終了する。

import { PrismaClient } from '@prisma/client';
import { AnthropicConciergeLlm } from '../src/concierge/anthropic_llm';
import type { ConciergeCandidate } from '../src/concierge/types';
import { CASES } from './concierge.cases';

async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.log('ANTHROPIC_API_KEY が未設定のため eval をスキップしました。');
    process.exit(0);
  }

  const prisma = new PrismaClient();
  try {
    const rows = await prisma.snackRecipe.findMany({ orderBy: { id: 'asc' } });
    const candidates: ConciergeCandidate[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      difficulty: r.difficulty,
      prepTime: r.prepTime,
      calories: r.calories,
      tags: r.tags.split(','),
      ingredients: JSON.parse(r.ingredients),
    }));
    const byId = new Map(candidates.map((c) => [c.id, c]));

    const llm = new AnthropicConciergeLlm({
      apiKey,
      model: process.env.ANTHROPIC_MODEL || undefined,
    });

    let passCount = 0;
    const results: { name: string; pass: boolean; reason: string }[] = [];

    for (const c of CASES) {
      const started = Date.now();
      try {
        const res = await llm.suggest({
          query: c.query,
          candidates,
          favoriteHints: [],
        });
        const accepted = res.items
          .map((i) => byId.get(i.recipeId))
          .filter((r): r is ConciergeCandidate => !!r);
        const verdict = c.predicate(accepted, candidates);
        if (verdict.pass) passCount++;
        const dur = Date.now() - started;
        results.push({ name: c.name, pass: verdict.pass, reason: verdict.reason });
        console.log(
          `${verdict.pass ? '✓' : '✗'} ${c.name} (${dur}ms, ${accepted.length}件): ${verdict.reason}`
        );
      } catch (err) {
        results.push({ name: c.name, pass: false, reason: `例外: ${(err as Error).message}` });
        console.log(`✗ ${c.name}: 例外 ${(err as Error).message}`);
      }
    }

    const total = CASES.length;
    const rate = ((passCount / total) * 100).toFixed(1);
    console.log(`\n合格率: ${passCount}/${total} (${rate}%)`);

    // 合格率が 50% 未満ならexit1 (手動運用のサイン)
    process.exit(passCount >= total * 0.5 ? 0 : 1);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
