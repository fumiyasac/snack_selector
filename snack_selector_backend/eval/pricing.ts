// Claude モデルの単価表 (USD per 1M tokens)。
//
// IMPORTANT: 値は記憶に頼らず、Anthropic の公式料金ページで確認したものを入れること。
// 確認できない場合は null のままにして、コスト列を「未設定」と表示する。
//
// 参考: https://www.anthropic.com/pricing
// 確認日: null (このリポジトリでは未確認。作者が設定後に本コメントも更新する)

export interface ModelPricing {
  // USD per 1,000,000 input tokens
  inputPerM: number | null;
  // USD per 1,000,000 output tokens
  outputPerM: number | null;
  // USD per 1,000,000 tokens that WRITE the cache (通常 1.25x input)
  cacheWritePerM: number | null;
  // USD per 1,000,000 tokens that READ the cache (通常 0.1x input)
  cacheReadPerM: number | null;
  // いつ確認したか (ISO 日付)
  verifiedAt: string | null;
  // 参照先
  sourceUrl: string | null;
}

// モデルID → 価格。モデル名が完全一致しない場合は startsWith で検索する。
// 値が null の時は、cost 計算がスキップされ「未設定」と表示される。
export const PRICING: Record<string, ModelPricing> = {
  // === 以下は未確認のため全て null。実測時に Anthropic 公式ページを見て埋める。 ===
  'claude-opus-4-7': {
    inputPerM: null,
    outputPerM: null,
    cacheWritePerM: null,
    cacheReadPerM: null,
    verifiedAt: null,
    sourceUrl: 'https://www.anthropic.com/pricing',
  },
  'claude-sonnet-5-5': {
    inputPerM: null,
    outputPerM: null,
    cacheWritePerM: null,
    cacheReadPerM: null,
    verifiedAt: null,
    sourceUrl: 'https://www.anthropic.com/pricing',
  },
  'claude-sonnet-4-6': {
    inputPerM: null,
    outputPerM: null,
    cacheWritePerM: null,
    cacheReadPerM: null,
    verifiedAt: null,
    sourceUrl: 'https://www.anthropic.com/pricing',
  },
  'claude-haiku-5-5': {
    inputPerM: null,
    outputPerM: null,
    cacheWritePerM: null,
    cacheReadPerM: null,
    verifiedAt: null,
    sourceUrl: 'https://www.anthropic.com/pricing',
  },
  'claude-haiku-4-5': {
    inputPerM: null,
    outputPerM: null,
    cacheWritePerM: null,
    cacheReadPerM: null,
    verifiedAt: null,
    sourceUrl: 'https://www.anthropic.com/pricing',
  },
};

// 1回分の usage から USD 概算コストを計算する。
// 単価が1つでも null の場合は null を返す (呼び出し側で「未設定」と表示する)。
export function estimateCostUsd(
  modelId: string,
  usage: {
    inputTokens: number;
    outputTokens: number;
    cacheCreationTokens?: number;
    cacheReadTokens?: number;
  }
): number | null {
  const p = lookupPricing(modelId);
  if (!p) return null;
  if (
    p.inputPerM == null ||
    p.outputPerM == null ||
    p.cacheWritePerM == null ||
    p.cacheReadPerM == null
  ) {
    return null;
  }
  const inputCost = (usage.inputTokens / 1_000_000) * p.inputPerM;
  const outputCost = (usage.outputTokens / 1_000_000) * p.outputPerM;
  const cacheWriteCost = ((usage.cacheCreationTokens ?? 0) / 1_000_000) * p.cacheWritePerM;
  const cacheReadCost = ((usage.cacheReadTokens ?? 0) / 1_000_000) * p.cacheReadPerM;
  return inputCost + outputCost + cacheWriteCost + cacheReadCost;
}

export function lookupPricing(modelId: string): ModelPricing | null {
  // 完全一致を優先、次に prefix 一致
  if (PRICING[modelId]) return PRICING[modelId];
  for (const key of Object.keys(PRICING)) {
    if (modelId.startsWith(key)) return PRICING[key];
  }
  return null;
}
