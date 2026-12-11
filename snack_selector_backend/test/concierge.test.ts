import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { setup, fixtureRecipeRow, PrismaMock } from './helpers';
import type {
  ConciergeLlm,
  ConciergeLlmInput,
  RawConciergeSuggestion,
} from '../src/concierge/types';

// テスト用のモックLLM。呼び出し履歴と戻り値を注入できる。
interface MockLlm extends ConciergeLlm {
  lastInput?: ConciergeLlmInput;
  callCount: number;
}
function mockLlm(
  response:
    | RawConciergeSuggestion
    | ((input: ConciergeLlmInput) => Promise<RawConciergeSuggestion> | RawConciergeSuggestion)
): MockLlm {
  const llm: MockLlm = {
    callCount: 0,
    suggest: async (input) => {
      llm.lastInput = input;
      llm.callCount++;
      return typeof response === 'function' ? response(input) : response;
    },
  };
  return llm;
}

// 時計を外部から進められるテスト用Clock
function fakeClock(start = 1_700_000_000_000) {
  let now = start;
  return {
    clock: { nowMs: () => now },
    advance(ms: number) {
      now += ms;
    },
  };
}

function seedRecipes(prisma: PrismaMock, count: number) {
  const recipes = Array.from({ length: count }, (_, i) =>
    fixtureRecipeRow({ id: i + 1, name: `レシピ${i + 1}` })
  );
  // mockDeep の型は PrismaPromise を要求するため、any キャストで単純化する
  (prisma.snackRecipe.findMany as any).mockImplementation(async (args: any) => {
    if (args?.orderBy && 'id' in args.orderBy) return recipes;
    const inList = args?.where?.id?.in as number[] | undefined;
    if (inList) return recipes.filter((r) => inList.includes(r.id));
    return recipes;
  });
}

describe('POST /api/concierge', () => {
  let app: Express;
  let prisma: PrismaMock;

  describe('入力検証 (LLM未呼び出しのケース)', () => {
    beforeEach(() => {
      const ctx = setup({ conciergeLlm: mockLlm({ items: [], message: '' }) });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);
    });

    it('userIdが空の場合400', async () => {
      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: '', query: 'クッキー' });
      expect(res.status).toBe(400);
    });

    it('userIdが64文字超の場合400', async () => {
      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'a'.repeat(65), query: 'クッキー' });
      expect(res.status).toBe(400);
    });

    it('queryが空白のみの場合400 (trim後0文字)', async () => {
      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: '   ' });
      expect(res.status).toBe(400);
    });

    it('queryが200文字超の場合400', async () => {
      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'a'.repeat(201) });
      expect(res.status).toBe(400);
    });
  });

  describe('LLMを使う正常系', () => {
    it('正常系: itemsとmessageを返し、serializeRecipeされたrecipeが入ること', async () => {
      const llm = mockLlm({
        items: [
          { recipeId: 1, reason: 'さくさくで時間もかからないので' },
          { recipeId: 2, reason: 'お気に入りの傾向に合うので' },
        ],
        message: 'おすすめを2件選びました',
      });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: '10分で作れるお菓子' });

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0].recipe.id).toBe(1);
      expect(res.body.items[0].recipe.ingredients).toEqual(['a', 'b']);
      expect(res.body.items[0].recipe.tags).toEqual(['tag1', 'tag2']);
      expect(res.body.items[0].reason).toContain('さくさく');
      expect(res.body.message).toBe('おすすめを2件選びました');
      expect(llm.callCount).toBe(1);
    });

    it('0件: itemsが空配列でmessageだけ返ること', async () => {
      const llm = mockLlm({
        items: [],
        message: '条件に合うレシピが見つかりませんでした',
      });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'ラーメンが食べたい' });

      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([]);
      expect(res.body.message).toContain('見つかりませんでした');
    });

    it('候補外のidと重複は黙って除外されること', async () => {
      const llm = mockLlm({
        items: [
          { recipeId: 999, reason: 'ハルシネーション' },
          { recipeId: 1, reason: '正しい提案' },
          { recipeId: 1, reason: '重複' },
          { recipeId: 2, reason: '正しい提案2' },
        ],
        message: '完了',
      });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });

      expect(res.status).toBe(200);
      expect(res.body.items.map((i: { recipe: { id: number } }) => i.recipe.id)).toEqual([1, 2]);
    });

    it('3件を超える応答は3件に切り詰められること', async () => {
      const llm = mockLlm({
        items: [
          { recipeId: 1, reason: 'r1' },
          { recipeId: 2, reason: 'r2' },
          { recipeId: 3, reason: 'r3' },
          { recipeId: 1, reason: 'r4' },
        ],
        message: '完了',
      });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 5);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3);
    });

    it('reasonとmessageが長すぎる場合は80文字に切り詰められること', async () => {
      const longText = 'あ'.repeat(200);
      const llm = mockLlm({
        items: [{ recipeId: 1, reason: longText }],
        message: longText,
      });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });

      expect(res.status).toBe(200);
      expect(res.body.items[0].reason.length).toBeLessThanOrEqual(80);
      expect(res.body.message.length).toBeLessThanOrEqual(80);
    });

    it('お気に入りがある場合、最新5件のname/tagsがLLM入力に含まれること', async () => {
      const llm = mockLlm({ items: [], message: '' });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 10);

      // 新しい順に8件のlikedスワイプ (name=レシピ1〜8)
      prisma.userSwipe.findMany.mockResolvedValue(
        Array.from({ length: 8 }, (_, i) => ({
          id: i + 1,
          recipeId: i + 1,
          userId: 'u1',
          liked: true,
          createdAt: new Date(2026, 0, 8 - i),
        }))
      );

      await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: '今日のおやつ' });

      expect(llm.lastInput?.favoriteHints).toHaveLength(5);
      expect(llm.lastInput?.favoriteHints[0].name).toBe('レシピ1');
    });

    it('お気に入りが無い場合、favoriteHintsは空配列でLLMに渡ること', async () => {
      const llm = mockLlm({ items: [], message: '' });
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: '今日のおやつ' });

      expect(llm.lastInput?.favoriteHints).toEqual([]);
    });
  });

  describe('エラー系', () => {
    it('LLMが未設定の場合503を返すこと', async () => {
      const ctx = setup({});
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });

      expect(res.status).toBe(503);
      expect(res.body).toEqual({ error: 'Concierge is not configured' });
    });

    it('LLMが例外を投げた場合502を返すこと', async () => {
      const llm: ConciergeLlm = {
        suggest: async () => {
          throw new Error('timeout');
        },
      };
      const ctx = setup({ conciergeLlm: llm });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });

      expect(res.status).toBe(502);
      expect(res.body).toEqual({ error: 'Concierge is temporarily unavailable' });
    });

    it('同じuserIdから1分間に6回目を呼ぶと429を返すこと', async () => {
      const clockCtl = fakeClock();
      const llm = mockLlm({ items: [], message: '' });
      const ctx = setup({ conciergeLlm: llm, clock: clockCtl.clock });
      app = ctx.app;
      prisma = ctx.prisma;
      seedRecipes(prisma, 3);
      prisma.userSwipe.findMany.mockResolvedValue([]);

      for (let i = 0; i < 5; i++) {
        const ok = await request(app)
          .post('/api/concierge')
          .send({ userId: 'u1', query: 'テスト' });
        expect(ok.status).toBe(200);
      }

      const limited = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });
      expect(limited.status).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();

      // 時計を1分進めると復活する
      clockCtl.advance(60_001);
      const recovered = await request(app)
        .post('/api/concierge')
        .send({ userId: 'u1', query: 'テスト' });
      expect(recovered.status).toBe(200);
    });
  });
});
