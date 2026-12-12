import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { SYSTEM_PROMPT, SUGGEST_TOOL, buildUserMessageBlocks } from './prompt';
import type {
  ConciergeLlm,
  ConciergeLlmInput,
  RawConciergeSuggestion,
} from './types';

const DEFAULT_MODEL = 'claude-haiku-5-5';
const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TIMEOUT_MS = 15_000;

// LLMからのtool入力はzodで検証する。
// recipeId が integer でない場合や余計なフィールドはここで弾く。
const toolInputSchema = z.object({
  items: z
    .array(
      z.object({
        recipeId: z.number().int(),
        reason: z.string(),
      })
    )
    .default([]),
  message: z.string().default(''),
});

export interface AnthropicConciergeLlmOptions {
  apiKey: string;
  model?: string;
  maxTokens?: number;
  timeoutMs?: number;
}

// 本番用 ConciergeLlm 実装。Anthropic SDK を import するのはここだけ。
export class AnthropicConciergeLlm implements ConciergeLlm {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(opts: AnthropicConciergeLlmOptions) {
    this.client = new Anthropic({
      apiKey: opts.apiKey,
      timeout: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: 1,
    });
    this.model = opts.model ?? DEFAULT_MODEL;
    this.maxTokens = opts.maxTokens ?? DEFAULT_MAX_TOKENS;
  }

  async suggest(input: ConciergeLlmInput): Promise<RawConciergeSuggestion> {
    const startedAt = Date.now();
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      // システムプロンプトも stable なので cache_control を付ける。
      // これでプレフィックス全体 (system + tools + user[0]) がキャッシュ対象。
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      tools: [SUGGEST_TOOL],
      // suggest_recipes ツールを強制的に呼ばせて構造化出力を得る
      tool_choice: { type: 'tool', name: SUGGEST_TOOL.name },
      messages: [
        {
          role: 'user',
          // 先頭ブロック (候補リスト) に cache_control が付与されている。
          // 2つ目のブロック (お気に入り + ユーザー要望) は volatile。
          content: buildUserMessageBlocks(
            input.query,
            input.candidates,
            input.favoriteHints
          ),
        },
      ],
    });

    const latencyMs = Date.now() - startedAt;

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('LLM did not return a tool_use block');
    }

    const parsed = toolInputSchema.parse(toolUse.input);

    return {
      items: parsed.items,
      message: parsed.message,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        // プロンプトキャッシュ未使用時は undefined が返るため 0 で埋める
        cacheCreationTokens: response.usage.cache_creation_input_tokens ?? 0,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        latencyMs,
      },
    };
  }
}
