import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { setup, fixtureRecipeRow, PrismaMock } from './helpers';

describe('GET /api/favorites/:userId', () => {
  let app: Express;
  let prisma: PrismaMock;

  beforeEach(() => {
    const ctx = setup();
    app = ctx.app;
    prisma = ctx.prisma;
  });

  it('likedなswipeがあればそのrecipeを配列で返すこと', async () => {
    prisma.userSwipe.findMany.mockResolvedValue([
      {
        id: 1,
        recipeId: 10,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.snackRecipe.findMany.mockResolvedValue([
      fixtureRecipeRow({ id: 10, name: 'お気に入り1' }),
    ]);

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(10);
    expect(res.body[0].tags).toEqual(['tag1', 'tag2']);
  });

  it('likedなswipeが無い場合、空配列を返すこと', async () => {
    prisma.userSwipe.findMany.mockResolvedValue([]);
    prisma.snackRecipe.findMany.mockResolvedValue([]);

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('同じrecipeに複数回likeしても1件にまとめること', async () => {
    prisma.userSwipe.findMany.mockResolvedValue([
      {
        id: 2,
        recipeId: 10,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-02-01T00:00:00Z'),
      },
      {
        id: 1,
        recipeId: 10,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.snackRecipe.findMany.mockResolvedValue([
      fixtureRecipeRow({ id: 10 }),
    ]);

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(10);
  });

  it('likeのあとにdislikeしたレシピは含めないこと', async () => {
    prisma.userSwipe.findMany.mockResolvedValue([
      // 最新 (dislike) が先頭
      {
        id: 2,
        recipeId: 10,
        userId: 'u1',
        liked: false,
        createdAt: new Date('2026-02-01T00:00:00Z'),
      },
      {
        id: 1,
        recipeId: 10,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.snackRecipe.findMany.mockResolvedValue([]);

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('最新のlike日時が新しい順に並べること', async () => {
    prisma.userSwipe.findMany.mockResolvedValue([
      // 最新順にPrismaが返している想定
      {
        id: 3,
        recipeId: 30,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-03-01T00:00:00Z'),
      },
      {
        id: 2,
        recipeId: 20,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-02-01T00:00:00Z'),
      },
      {
        id: 1,
        recipeId: 10,
        userId: 'u1',
        liked: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    // findManyはIN句順を保証しないので、わざと別の順で返す
    prisma.snackRecipe.findMany.mockResolvedValue([
      fixtureRecipeRow({ id: 10, name: 'r10' }),
      fixtureRecipeRow({ id: 30, name: 'r30' }),
      fixtureRecipeRow({ id: 20, name: 'r20' }),
    ]);

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(200);
    expect(res.body.map((r: { id: number }) => r.id)).toEqual([30, 20, 10]);
  });

  it('Prismaが例外を投げた場合500を返すこと', async () => {
    prisma.userSwipe.findMany.mockRejectedValue(new Error('boom'));

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(500);
  });
});
