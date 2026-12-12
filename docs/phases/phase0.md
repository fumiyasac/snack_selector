# タスク: snack_selector リポジトリのAI開発ハーネス整備 (フェーズ0)

> このファイルは [PR #1](https://github.com/fumiyasac/snack_selector/pull/1) のプロンプトを復元したもの。
> 当時のオリジナル指示から主要項目を抜粋して再構成している (細部は要約)。

## 背景

このリポジトリ (`snack_selector`) は以下のモノレポ:

- `snack_selector_backend/` — Express + Prisma 6 + MySQL (TypeScript、API は `src/index.ts` の1ファイル)
- `snack_selector_mobile/` — Flutter + Riverpod 3 (MVVM 構成: models / repositories / providers / viewmodels / views / widgets)
- ルート: `docker-compose.yml`, `setup.sh`

今後 AI エージェントに機能改善を任せていくため、まず「AI が変更し、機械的に検証でき、人がレビューできる」土台を作る。**今回はアプリの振る舞いを変えないことが大前提**。

## ゴール (完了条件)

ローカルと CI の両方で以下が成功する:
- mobile: `flutter analyze` (警告ゼロ) / `flutter test`
- backend: `npm run typecheck` / `npm run lint` / `npm test`

## 作業内容 (この順に、作業ごとに 1 コミット)

1. **Flutter の依存関係を修正する**
   - `pubspec.yaml` の `dependency_overrides` に紛れていた `flutter_lints` / `build_runner` / `riverpod_generator` / `mockito` を `dev_dependencies` へ移動
   - `test_api: 0.7.9` の override が本当に必要か確認して不要なら削除
   - 挙動が変わる修正が必要になったら手をつけず一覧で報告する

2. **Flutter のテストを整える**
   - `test/widget_test.dart` (雛形) を削除
   - models / viewmodels / views のテストを追加 (`ProviderContainer(overrides: ...)` + mockito)
   - **既知の不具合はテストで「修正」せず、現状の挙動をテストに固定し `TODO(phase1)` コメントを付ける**
     - userIdProvider が起動ごとに UUID 再生成
     - スワイプの保存失敗で currentIndex が進まない
     - RecipeListViewModel.loadMore で category/difficulty 引き継がれない

3. **バックエンドをテスト可能にし、テストを追加する** (振る舞いを変えない範囲)
   - `src/app.ts` に `createApp(prisma: PrismaClient)` を切り出す。`src/index.ts` は listen のみ
   - 繰り返されている ingredients/steps/tags の変換を1関数に集約
   - Vitest / supertest / ESLint flat config / Prettier を導入
   - `package.json` に `typecheck` / `lint` / `format` / `test` スクリプトを追加
   - 全エンドポイントに Prisma をモックしたテストを追加
   - 既知の不具合 (`:id` が数値でないと 500、`limit` 上限なし、favorites の重複/順序) は `TODO(phase1)` で現状挙動を固定する

4. **CI (GitHub Actions) を追加する**
   - `.github/workflows/backend.yml`: `npm ci` → `prisma generate` → typecheck → lint → test
   - `.github/workflows/mobile.yml`: `flutter-action` → pub get → build_runner → analyze → test
   - push to main と pull_request 両方で起動、キャッシュ有効化

5. **AI 向けコンテキストを作る**
   - ルートに `CLAUDE.md` と `AGENTS.md`、各サブディレクトリに固有メモを配置
   - MVVM の責務分担、Riverpod の手書き `Notifier` スタイル、「`prisma/migrations/` を編集しない」等の禁則、既知の課題一覧を記す
   - `snack_selector_mobile/README.md` を雛形からプロジェクト説明に置き換える

## 制約

- アプリの機能・UI・API レスポンスの形は一切変えない (ステップ3の振る舞いを変えないリファクタは除く)
- 新規追加してよい依存: Vitest / supertest / ESLint / Prettier / vitest-mock-extended / mockito 等、上で挙げたものに限る
- 作業は新しいブランチ `chore/phase0-harness` or `feature/add_ai_harness` で行う (当時は後者を採用)

## 最後に報告してほしいこと

1. 各検証コマンドの実行結果 (成功/失敗と要約)
2. 追加したテストの件数と対象の一覧
3. 発見したが今回は修正しなかった問題の一覧 (フェーズ1の候補)
4. レビュー時に特に見てほしい箇所
