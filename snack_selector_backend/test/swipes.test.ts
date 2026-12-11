import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { setup, fixtureRecipeRow, PrismaMock } from './helpers';

describe('POST /api/swipes', () => {
  let app: Express;
  let prisma: PrismaMock;

  beforeEach(() => {
    const ctx = setup();
    app = ctx.app;
    prisma = ctx.prisma;
    // レシピ存在チェックで使うため、デフォルトでは存在する想定にしておく
    prisma.snackRecipe.findUnique.mockResolvedValue(fixtureRecipeRow({ id: 10 }));
  });

  it('正常系: 200で作成したswipeを返すこと', async () => {
    const row = {
      id: 1,
      recipeId: 10,
      userId: 'u1',
      liked: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    prisma.userSwipe.create.mockResolvedValue(row);

    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'u1', liked: true });

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(1);
    expect(prisma.userSwipe.create).toHaveBeenCalledWith({
      data: { recipeId: 10, userId: 'u1', liked: true },
    });
  });

  it('liked=falseも有効として受理すること', async () => {
    prisma.userSwipe.create.mockResolvedValue({
      id: 2,
      recipeId: 10,
      userId: 'u1',
      liked: false,
      createdAt: new Date(),
    });

    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'u1', liked: false });

    expect(res.status).toBe(200);
    expect(prisma.userSwipe.create).toHaveBeenCalledWith({
      data: { recipeId: 10, userId: 'u1', liked: false },
    });
  });

  it('recipeIdが欠落している場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ userId: 'u1', liked: true });

    expect(res.status).toBe(400);
    expect(prisma.userSwipe.create).not.toHaveBeenCalled();
  });

  it.each([
    { recipeId: '10', label: '文字列' },
    { recipeId: 1.5, label: '小数' },
    { recipeId: 0, label: '0' },
    { recipeId: -1, label: '負の数' },
  ])('recipeIdが正の整数でない ($label) 場合400を返すこと', async ({ recipeId }) => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId, userId: 'u1', liked: true });

    expect(res.status).toBe(400);
    expect(prisma.userSwipe.create).not.toHaveBeenCalled();
  });

  it('userIdが欠落している場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, liked: true });

    expect(res.status).toBe(400);
  });

  it('userIdが空文字の場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: '', liked: true });

    expect(res.status).toBe(400);
  });

  it('userIdが64文字を超える場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'a'.repeat(65), liked: true });

    expect(res.status).toBe(400);
  });

  it('likedがbooleanでない場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'u1', liked: 'yes' });

    expect(res.status).toBe(400);
  });

  it('対象のrecipeが存在しない場合404を返すこと', async () => {
    prisma.snackRecipe.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 999, userId: 'u1', liked: true });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Recipe not found' });
    expect(prisma.userSwipe.create).not.toHaveBeenCalled();
  });

  it('Prismaが例外を投げた場合500を返すこと', async () => {
    prisma.userSwipe.create.mockRejectedValue(new Error('db down'));

    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'u1', liked: true });

    expect(res.status).toBe(500);
  });
});
