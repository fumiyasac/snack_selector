// LLM-as-judge: 本番とは別のモデルで提案理由 (reason) を 1〜5 で採点する。
// run.ts の --judge オプションでのみ呼ばれる。
//
// ルーブリック (下記 RUBRIC を参照):
//   5 = ユーザー要望への該当根拠が明示されており、レシピ事実と矛盾しない自然な日本語
//   4 = 概ね満たすが語彙がやや固い、または理由がわずかに薄い
//   3 = 条件の一部を言及、または抽象的な理由のみ
//   2 = レシピ事実と軽い矛盾、または条件に触れていない
//   1 = 事実と明確に矛盾、または意味不明
//
// tool use で構造化出力を取る。実 API を呼ぶため、CI では使わない。

import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { ConciergeCandidate } from '../src/concierge/types';

export const DEFAULT_JUDGE_MODEL = 'claude-sonnet-5-5';
const JUDGE_MAX_TOKENS = 512;

export const RUBRIC = `以下の3観点を各1〜5で判定し、平均を最終スコアとする:
1) 条件適合: ユーザーの要望 (時間・アレルゲン・難易度・カテゴリ等) に触れているか
2) 事実整合: レシピの name/category/difficulty/prepTime/ingredients/tags と矛盾していないか
3) 言語品質: 自然で読みやすい日本語か (80字以内の制約内で簡潔か)

採点例:
- 5: 「わらび餅は卵を使わず、こね上げまで20分で仕上がります」(条件2つ+事実根拠)
- 3: 「シンプルで美味しいクッキーです」(条件への言及なし)
- 1: 「このマカロンは1時間以内で作れます」(事実 prepTime=120分 と矛盾)`;

const JUDGE_SYSTEM_PROMPT = `あなたはレシピ提案の説明文を採点する評価者です。
以下のルーブリックに厳密に従い、score_reason ツールで結果を返してください。
ユーザー要望・レシピ事実・提案理由の3つを対照して、客観的に判定してください。

${RUBRIC}

- スコアは1〜5の整数
- 2行以内の日本語で comment を添える`;

const JUDGE_TOOL = {
  name: 'score_reason',
  description: '提案理由を1〜5で採点して返す',
  input_schema: {
    type: 'object' as const,
    properties: {
      score: { type: 'integer', minimum: 1, maximum: 5 },
      comment: { type: 'string', description: '2行以内の判定理由 (日本語)' },
    },
    required: ['score', 'comment'],
  },
};

const scoreSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string(),
});

export interface JudgeInput {
  query: string;
  recipe: ConciergeCandidate;
  reason: string;
}

export interface JudgeOutput {
  score: number;
  comment: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface Judge {
  score(input: JudgeInput): Promise<JudgeOutput>;
}

// 本番用 Judge。Anthropic SDK を import するのはここだけ。
export class AnthropicJudge implements Judge {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(opts: { apiKey: string; model?: string; timeoutMs?: number }) {
    this.client = new Anthropic({
      apiKey: opts.apiKey,
      timeout: opts.timeoutMs ?? 15_000,
      maxRetries: 1,
    });
    this.model = opts.model ?? DEFAULT_JUDGE_MODEL;
  }

  async score(input: JudgeInput): Promise<JudgeOutput> {
    const startedAt = Date.now();
    const userMessage = `<user_query>
${input.query}
</user_query>

<recipe>
${JSON.stringify(
  {
    name: input.recipe.name,
    category: input.recipe.category,
    difficulty: input.recipe.difficulty,
    prepTime: input.recipe.prepTime,
    calories: input.recipe.calories,
    tags: input.recipe.tags,
    ingredients: input.recipe.ingredients,
  },
  null,
  2
)}
</recipe>

<reason>
${input.reason}
</reason>

上記3つを対照して採点してください。`;

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: JUDGE_MAX_TOKENS,
      system: JUDGE_SYSTEM_PROMPT,
      tools: [JUDGE_TOOL],
      tool_choice: { type: 'tool', name: JUDGE_TOOL.name },
      messages: [{ role: 'user', content: userMessage }],
    });

    const latencyMs = Date.now() - startedAt;
    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('judge did not return tool_use');
    }
    const parsed = scoreSchema.parse(toolUse.input);
    return {
      score: parsed.score,
      comment: parsed.comment,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      latencyMs,
    };
  }
}
