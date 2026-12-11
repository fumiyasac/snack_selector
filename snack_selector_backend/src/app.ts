import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';

// /api/recipes の limit に受け付ける最大値
export const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

// クエリパラメータを正の整数として解釈する。
// 1以上の整数でなければnullを返す。parseIntで "1abc" が通ってしまう問題を避ける。
function parsePositiveInt(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  if (!/^[1-9]\d*$/.test(value)) return null;
  return parseInt(value, 10);
}

// DBに保存されているレシピの生データをAPIレスポンス用に変換する
// ingredients/steps: JSON文字列 → 配列
// tags: カンマ区切り文字列 → 配列
export function serializeRecipe<T extends {
  ingredients: string;
  steps: string;
  tags: string;
}>(recipe: T): Omit<T, 'ingredients' | 'steps' | 'tags'> & {
  ingredients: string[];
  steps: string[];
  tags: string[];
} {
  return {
    ...recipe,
    ingredients: JSON.parse(recipe.ingredients),
    steps: JSON.parse(recipe.steps),
    tags: recipe.tags.split(','),
  };
}

export function createApp(prisma: PrismaClient): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  // レシピ一覧取得（ページネーション対応）
  app.get('/api/recipes', async (req: Request, res: Response) => {
    try {
      // page/limitを正規化する。page:1未満や数値でない値は1。
      // limit:1未満や数値でない値はデフォルト(10)、MAX_LIMIT(50)を超える値は50に丸める。
      const page = parsePositiveInt(req.query.page) ?? 1;
      const parsedLimit = parsePositiveInt(req.query.limit);
      const limit = parsedLimit === null ? DEFAULT_LIMIT : Math.min(parsedLimit, MAX_LIMIT);
      const skip = (page - 1) * limit;
      const category = req.query.category as string | undefined;
      const difficulty = req.query.difficulty as string | undefined;

      const where: Record<string, string> = {};
      if (category) where.category = category;
      if (difficulty) where.difficulty = difficulty;

      const [recipes, total] = await Promise.all([
        prisma.snackRecipe.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.snackRecipe.count({ where }),
      ]);

      res.json({
        recipes: recipes.map(serializeRecipe),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasMore: skip + limit < total,
        },
      });
    } catch (error) {
      console.error('Error fetching recipes:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // レシピ詳細取得
  app.get('/api/recipes/:id', async (req: Request, res: Response) => {
    try {
      // parseIntは "1abc" を 1 として解釈するため、正の整数であることを厳密に判定する
      if (!/^[1-9]\d*$/.test(req.params.id)) {
        return res.status(400).json({ error: 'Invalid recipe id' });
      }
      const id = parseInt(req.params.id, 10);
      const recipe = await prisma.snackRecipe.findUnique({
        where: { id },
      });

      if (!recipe) {
        return res.status(404).json({ error: 'Recipe not found' });
      }

      res.json(serializeRecipe(recipe));
    } catch (error) {
      console.error('Error fetching recipe:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Swipe結果保存
  app.post('/api/swipes', async (req: Request, res: Response) => {
    try {
      const { recipeId, userId, liked } = req.body;

      // recipeIdは正の整数の数値リテラル、userIdは1〜64文字の非空文字列、likedはboolean。
      // likedはfalseも有効なためtypeofで判定する。
      const recipeIdValid =
        typeof recipeId === 'number' &&
        Number.isInteger(recipeId) &&
        recipeId > 0;
      const userIdValid =
        typeof userId === 'string' && userId.length > 0 && userId.length <= 64;
      if (!recipeIdValid || !userIdValid || typeof liked !== 'boolean') {
        return res.status(400).json({ error: 'Invalid request body' });
      }

      // 対象レシピの存在確認
      const recipe = await prisma.snackRecipe.findUnique({ where: { id: recipeId } });
      if (!recipe) {
        return res.status(404).json({ error: 'Recipe not found' });
      }

      const swipe = await prisma.userSwipe.create({
        data: { recipeId, userId, liked },
      });

      res.json(swipe);
    } catch (error) {
      console.error('Error saving swipe:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ユーザーのお気に入りレシピ取得
  // お気に入りの定義: レシピごとの「最新のスワイプ」が liked=true であるもの。
  // like→dislikeとなっているレシピは除外し、重複は排除する。
  app.get('/api/favorites/:userId', async (req: Request, res: Response) => {
    try {
      const userId = req.params.userId;

      // ユーザーの全スワイプを新しい順で取得
      const swipes = await prisma.userSwipe.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });

      // 各レシピについて初めて現れた(=最新の)スワイプだけを残す
      const latestByRecipe = new Map<number, (typeof swipes)[number]>();
      for (const swipe of swipes) {
        if (!latestByRecipe.has(swipe.recipeId)) {
          latestByRecipe.set(swipe.recipeId, swipe);
        }
      }

      // 最新がlikedなレシピIDを時系列順(新しい順)で抽出する
      const orderedRecipeIds: number[] = [];
      for (const swipe of latestByRecipe.values()) {
        if (swipe.liked) orderedRecipeIds.push(swipe.recipeId);
      }

      if (orderedRecipeIds.length === 0) {
        return res.json([]);
      }

      // Prismaの findMany(where: { id: { in: [...] } }) は返り順を保証しないため、
      // 取得後にorderedRecipeIdsの順でソートし直す
      const recipes = await prisma.snackRecipe.findMany({
        where: { id: { in: orderedRecipeIds } },
      });
      const byId = new Map(recipes.map((r) => [r.id, r]));
      const ordered = orderedRecipeIds
        .map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => r !== undefined);

      res.json(ordered.map(serializeRecipe));
    } catch (error) {
      console.error('Error fetching favorites:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // カテゴリー一覧取得
  app.get('/api/categories', async (_req: Request, res: Response) => {
    try {
      const categories = await prisma.snackRecipe.findMany({
        select: { category: true },
        distinct: ['category'],
      });

      res.json(categories.map((c) => c.category));
    } catch (error) {
      console.error('Error fetching categories:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return app;
}
