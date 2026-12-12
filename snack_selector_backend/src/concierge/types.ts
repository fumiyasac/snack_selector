// LLMに渡す候補レシピの最小情報 (steps / description は渡さない)
export interface ConciergeCandidate {
  id: number;
  name: string;
  category: string;
  difficulty: string;
  prepTime: number;
  calories: number | null;
  tags: string[];
  ingredients: string[];
}

// お気に入りから抽出する軽量ヒント
export interface ConciergeFavoriteHint {
  name: string;
  tags: string[];
}

export interface ConciergeLlmInput {
  query: string;
  candidates: ConciergeCandidate[];
  favoriteHints: ConciergeFavoriteHint[];
}

// LLMからの生応答 (zodで検証した後の形)
export interface RawConciergeItem {
  recipeId: number;
  reason: string;
}

export interface RawConciergeSuggestion {
  items: RawConciergeItem[];
  message: string;
  // 使用トークン数などのメタ情報 (ログ・eval 用)。
  // cacheCreationTokens / cacheReadTokens はプロンプトキャッシュを使っていない
  // 場合は 0 になる。latencyMs は API 呼び出し全体の壁時計時間 (ms)。
  usage?: {
    inputTokens: number;
    outputTokens: number;
    cacheCreationTokens: number;
    cacheReadTokens: number;
    latencyMs: number;
  };
}

export interface ConciergeLlm {
  suggest(input: ConciergeLlmInput): Promise<RawConciergeSuggestion>;
}

// 時計の注入点。レート制限のテスト用。
export interface Clock {
  nowMs(): number;
}

export const systemClock: Clock = {
  nowMs: () => Date.now(),
};
