import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { setup, PrismaMock } from './helpers';

describe('POST /api/swipes', () => {
  let app: Express;
  let prisma: PrismaMock;

  beforeEach(() => {
    const ctx = setup();
    app = ctx.app;
    prisma = ctx.prisma;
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

  it('userIdが欠落している場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, liked: true });

    expect(res.status).toBe(400);
  });

  it('likedがbooleanでない場合400を返すこと', async () => {
    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'u1', liked: 'yes' });

    expect(res.status).toBe(400);
  });

  it('Prismaが例外を投げた場合500を返すこと', async () => {
    prisma.userSwipe.create.mockRejectedValue(new Error('db down'));

    const res = await request(app)
      .post('/api/swipes')
      .send({ recipeId: 10, userId: 'u1', liked: true });

    expect(res.status).toBe(500);
  });
});
