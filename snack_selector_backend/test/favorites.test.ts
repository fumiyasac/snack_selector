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
    expect(prisma.userSwipe.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1', liked: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('likedなswipeが無い場合、空配列を返すこと', async () => {
    prisma.userSwipe.findMany.mockResolvedValue([]);
    prisma.snackRecipe.findMany.mockResolvedValue([]);

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // TODO(phase1): 同じrecipeIdに対する複数回のlikeで重複表示される可能性と、
  // snackRecipe.findManyがIN句の順序を保たないためswipe時刻順が失われる点。
  it('同じrecipeへの複数likedでもfindManyにrecipeIdが重複して渡ること（既知の挙動）',
    async () => {
      prisma.userSwipe.findMany.mockResolvedValue([
        {
          id: 1,
          recipeId: 10,
          userId: 'u1',
          liked: true,
          createdAt: new Date(),
        },
        {
          id: 2,
          recipeId: 10,
          userId: 'u1',
          liked: true,
          createdAt: new Date(),
        },
      ]);
      prisma.snackRecipe.findMany.mockResolvedValue([]);

      await request(app).get('/api/favorites/u1');

      expect(prisma.snackRecipe.findMany).toHaveBeenCalledWith({
        where: { id: { in: [10, 10] } },
      });
    });

  it('Prismaが例外を投げた場合500を返すこと', async () => {
    prisma.userSwipe.findMany.mockRejectedValue(new Error('boom'));

    const res = await request(app).get('/api/favorites/u1');

    expect(res.status).toBe(500);
  });
});
