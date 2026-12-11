import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { setup, PrismaMock } from './helpers';

describe('GET /api/categories', () => {
  let app: Express;
  let prisma: PrismaMock;

  beforeEach(() => {
    const ctx = setup();
    app = ctx.app;
    prisma = ctx.prisma;
  });

  it('distinctなcategoryの文字列配列を返すこと', async () => {
    prisma.snackRecipe.findMany.mockResolvedValue([
      { category: 'sweet' },
      { category: 'savory' },
    ] as never);

    const res = await request(app).get('/api/categories');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(['sweet', 'savory']);
    expect(prisma.snackRecipe.findMany).toHaveBeenCalledWith({
      select: { category: true },
      distinct: ['category'],
    });
  });

  it('Prismaが例外を投げた場合500を返すこと', async () => {
    prisma.snackRecipe.findMany.mockRejectedValue(new Error('boom'));

    const res = await request(app).get('/api/categories');

    expect(res.status).toBe(500);
  });
});
