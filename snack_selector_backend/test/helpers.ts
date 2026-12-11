import type { PrismaClient } from '@prisma/client';
import { mockDeep, DeepMockProxy } from 'vitest-mock-extended';
import { createApp, CreateAppDeps } from '../src/app';

export type PrismaMock = DeepMockProxy<PrismaClient>;

export function setup(
  deps: CreateAppDeps = {}
): { prisma: PrismaMock; app: ReturnType<typeof createApp> } {
  const prisma = mockDeep<PrismaClient>();
  const app = createApp(prisma as unknown as PrismaClient, deps);
  return { prisma, app };
}

export function fixtureRecipeRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 1,
    name: 'クッキー',
    description: 'desc',
    imageUrl: 'https://example.com/a.png',
    category: 'sweet',
    difficulty: 'easy',
    prepTime: 10,
    ingredients: JSON.stringify(['a', 'b']),
    steps: JSON.stringify(['step1']),
    calories: 100,
    tags: 'tag1,tag2',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    ...overrides,
  };
}
