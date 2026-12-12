import { PrismaClient } from '@prisma/client';
import { snackRecipes } from './seed-data';

// PrismaClientのインスタンスを生成してDB接続を確立する
// このインスタンスを通じて全てのDB操作（CRUD）を行う
const prisma = new PrismaClient();

async function main() {
  console.log('Start seeding...');

  for (const recipe of snackRecipes) {
    // 重複登録を防止するため、nameで既存レコードを検索する
    // findFirstはユニーク制約のないカラムでも検索できるため、nameにユニーク制約がなくても使用可能
    // 同名レシピが既に存在する場合はスキップし、存在しない場合のみ新規作成する
    const existing = await prisma.snackRecipe.findFirst({
      where: { name: recipe.name },
    });
    if (existing) {
      await prisma.snackRecipe.update({
        where: { id: existing.id },
        data: { imageUrl: recipe.imageUrl },
      });
      console.log(`Updated imageUrl: ${existing.name}`);
      continue;
    }
    const created = await prisma.snackRecipe.create({
      data: recipe,
    });
    console.log(`Created recipe with id: ${created.id} - ${created.name}`);
  }

  console.log('Seeding finished.');
}

// main関数を実行し、エラー発生時はプロセスを異常終了させる（exit code: 1）
// finallyでPrismaのDB接続を確実に切断し、コネクションリークを防止する
// この切断処理はseed成功・失敗に関わらず必ず実行される
main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
