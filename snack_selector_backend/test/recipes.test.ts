import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { setup, fixtureRecipeRow, PrismaMock } from './helpers';
import type { Express } from 'express';

describe('GET /api/recipes', () => {
  let app: Express;
  let prisma: PrismaMock;

  beforeEach(() => {
    const ctx = setup();
    app = ctx.app;
    prisma = ctx.prisma;
  });

  it('デフォルト値(page=1, limit=10)で一覧を返すこと', async () => {
    prisma.snackRecipe.findMany.mockResolvedValue([fixtureRecipeRow()]);
    prisma.snackRecipe.count.mockResolvedValue(1);

    const res = await request(app).get('/api/recipes');

    expect(res.status).toBe(200);
    expect(res.body.recipes).toHaveLength(1);
    expect(res.body.recipes[0].ingredients).toEqual(['a', 'b']);
    expect(res.body.recipes[0].steps).toEqual(['step1']);
    expect(res.body.recipes[0].tags).toEqual(['tag1', 'tag2']);
    expect(res.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
      hasMore: false,
    });
    expect(prisma.snackRecipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 10, where: {} })
    );
  });

  it('hasMoreが総件数とpage/limitから正しく計算されること', async () => {
    prisma.snackRecipe.findMany.mockResolvedValue([fixtureRecipeRow()]);
    prisma.snackRecipe.count.mockResolvedValue(25);

    const res = await request(app).get('/api/recipes').query({ page: 2, limit: 10 });

    expect(res.status).toBe(200);
    expect(res.body.pagination).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
      hasMore: true,
    });
    expect(prisma.snackRecipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 10, take: 10 })
    );
  });

  it('categoryとdifficultyがwhere句に反映されること', async () => {
    prisma.snackRecipe.findMany.mockResolvedValue([]);
    prisma.snackRecipe.count.mockResolvedValue(0);

    await request(app)
      .get('/api/recipes')
      .query({ category: 'sweet', difficulty: 'easy' });

    expect(prisma.snackRecipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { category: 'sweet', difficulty: 'easy' },
      })
    );
  });

  it('Prismaが例外を投げた場合500を返すこと', async () => {
    prisma.snackRecipe.findMany.mockRejectedValue(new Error('boom'));
    prisma.snackRecipe.count.mockResolvedValue(0);

    const res = await request(app).get('/api/recipes');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
  });

  // TODO(phase1): limitに上限が無く、巨大な値を渡すとDBに大量取得リクエストが飛ぶ。
  // 現状の挙動はlimitをそのまま透過する。
  it('巨大なlimitもそのまま透過すること（既知の課題）', async () => {
    prisma.snackRecipe.findMany.mockResolvedValue([]);
    prisma.snackRecipe.count.mockResolvedValue(0);

    await request(app).get('/api/recipes').query({ limit: 100000 });

    expect(prisma.snackRecipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100000 })
    );
  });
});

describe('GET /api/recipes/:id', () => {
  let app: Express;
  let prisma: PrismaMock;

  beforeEach(() => {
    const ctx = setup();
    app = ctx.app;
    prisma = ctx.prisma;
  });

  it('存在する場合200で返すこと', async () => {
    prisma.snackRecipe.findUnique.mockResolvedValue(fixtureRecipeRow());

    const res = await request(app).get('/api/recipes/1');

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(1);
    expect(res.body.tags).toEqual(['tag1', 'tag2']);
  });

  it('存在しない場合404を返すこと', async () => {
    prisma.snackRecipe.findUnique.mockResolvedValue(null);

    const res = await request(app).get('/api/recipes/999');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Recipe not found' });
  });

  // TODO(phase1): 数値でないidを渡すとparseIntがNaNになり、
  // Prismaが引数型エラーで例外→500になる。400を返すべき。
  it('数値でないidで500になること（既知の不具合）', async () => {
    prisma.snackRecipe.findUnique.mockImplementation(() => {
      throw new Error('invalid id');
    });

    const res = await request(app).get('/api/recipes/abc');

    expect(res.status).toBe(500);
  });
});
