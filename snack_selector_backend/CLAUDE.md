# snack_selector_backend — AIエージェント向けメモ

ルート [CLAUDE.md](../CLAUDE.md) を先に読むこと。ここにはbackend固有の補足のみ記す。

## 主なコマンド

```bash
npm run dev         # ts-nodeで起動 (http://localhost:3000)
npm run build       # tsconfig.build.jsonでsrc/のみを dist/ に出力
npm start           # dist/index.js を起動
npm run typecheck   # tsc --noEmit (src/ と test/ 両方を対象)
npm run lint        # ESLint
npm run format      # Prettier (書き込み)
npm test            # Vitest (test/**/*.test.ts)
npm run eval:concierge  # AIコンシェルジュの手動eval (ANTHROPIC_API_KEY が無ければスキップ)
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

## テストの書き方

- `test/helpers.ts` の `setup()` が `mockDeep<PrismaClient>()` で生成したモックを
  `createApp(prisma)` に差し込み、`supertest(app)` でHTTPリクエストを投げる。
- 「DBに繋がる」テストは今回のフェーズでは書かない。常にPrismaをモックする。
- ルートを増やしたら、対応するテストファイルを `test/<resource>.test.ts` に追加する。

## 注意

- `src/app.ts` のルート定義は原則 `prisma` に触れるだけに留め、
  共通化できる変換は `serializeRecipe` に寄せる。
- ルートハンドラの `catch` では500を返して `console.error` でログを吐く既存パターンを守る。
- Prismaスキーマを変える場合は、`prisma/migrations/` に新しいmigrationを追加する。
  既存migrationの編集は絶対にしない。
- コンシェルジュ関連の設計は `src/concierge/` を参照 (LLM をインターフェースで隠す、
  候補外の id を除外する、テストで実 API を呼ばない)。詳細はルート CLAUDE.md の
  「AI コンシェルジュの設計方針」セクションを読むこと。
