# snack_selector 開発ガイド (AIエージェント向け)

このファイルは、AIエージェントがこのリポジトリで変更を行うときに最初に読むべきガイドです。
人間向けの概要は `README.md` を参照してください。

## プロジェクト概要

スナック(おやつ)を右スワイプ/左スワイプで評価し、お気に入りを管理するモバイルアプリ。

モノレポ構成:

- `snack_selector_backend/` — Express 4 + Prisma 6 + MySQL 8 (TypeScript)
- `snack_selector_mobile/` — Flutter + Riverpod 3 (MVVM)
- `docker-compose.yml` — MySQL と backend を起動する開発環境
- `setup.sh` — 初期セットアップスクリプト

## ディレクトリ構成

```
snack_selector_backend/
  src/
    app.ts         # createApp(prisma) でExpressアプリを組み立てる
    index.ts       # PrismaClient生成とlistenのみ
  prisma/
    schema.prisma
    migrations/    # 既存migrationの編集は禁止 (下記「やってはいけないこと」参照)
    seed.ts
  test/            # Vitest + supertest + vitest-mock-extended
snack_selector_mobile/
  lib/
    models/         # JSONとの相互変換のみを持つプレーンデータクラス
    repositories/   # HTTPクライアント (http package)
    providers/      # Riverpod Provider定義 (snackRecipeRepositoryProvider, userIdProvider)
    viewmodels/     # NotifierProvider: 画面状態とビジネスロジック
    views/          # ConsumerWidget/ConsumerStatefulWidget: 画面
    widgets/        # 再利用可能ウィジェット
  test/
    models/
    viewmodels/     # mockitoでRepositoryをモック、ProviderContainerでoverride
    views/          # スモークテスト
```

## 起動方法

初回:

```bash
./setup.sh
```

もしくは手動で:

```bash
docker compose up -d mysql
cd snack_selector_backend
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Flutter:

```bash
cd snack_selector_mobile
flutter pub get
dart run build_runner build --delete-conflicting-outputs
flutter run
```

### Android エミュレータの注意

Android エミュレータからホストPCのbackendへは `http://10.0.2.2:3000` でアクセスする。
`SnackRecipeRepository` のコンストラクタで `Platform.isAndroid` によって自動分岐しているので、
通常は意識しなくてよいが、調整時には `lib/repositories/snack_recipe_repository.dart` を参照。

## 検証コマンド (変更後は必ずすべて実行すること)

### Backend

```bash
cd snack_selector_backend
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest run
```

### Mobile

```bash
cd snack_selector_mobile
flutter analyze     # 警告ゼロが前提 (deprecated_member_use の info は許容)
flutter test        # 全テスト成功が前提
```

mockitoの `@GenerateMocks` を書き足した場合は、事前に以下を実行する:

```bash
dart run build_runner build --delete-conflicting-outputs
```

## 規約

- **コメントとコミットメッセージは日本語で書く** (コード中の識別子は英語)。
- **MVVMの責務分担**:
  - View は `ref.watch(viewModelProvider)` で状態を購読するだけに留める。ロジックはViewModelへ。
  - ViewModel はRepository経由でI/Oを行い、状態を `copyWith` で更新する。
  - Repository はHTTP(現状はhttpパッケージ)で `/api/*` を呼び、モデルクラスへ変換する。
- **Riverpod**: `Notifier<State>` を継承したクラスを `NotifierProvider` で公開する手書きスタイル
  (`@riverpod` アノテーションは使わない)。既存コードに合わせること。
- **API JSONが変わる時は Dart モデルも同時に更新する**。片側だけの変更は禁止。
  - DBに保存されている `ingredients` / `steps` は JSON文字列、`tags` はカンマ区切り文字列。
  - APIレスポンスでは配列に変換される (`src/app.ts` の `serializeRecipe`)。

## やってはいけないこと

- `snack_selector_backend/prisma/migrations/` の既存ファイルを編集する
  (必要なら新しいmigrationを追加する)。
- `docker-compose.yml` の認証情報 (`MYSQL_USER` / `MYSQL_PASSWORD` など) を変更する。
- テストを通すためだけにテストを削除したり `.skip` を付けたりする。
  テストが落ちたら原因を調査すること。
- 挙動を変える修正を勝手に入れること。挙動変更が必要な場合は手を止めて相談する。

## 既知の課題 (フェーズ1で対応予定)

いずれも「TODO(phase1)」コメントでテストに固定されているため、本体コードを修正したら
対応するテストも合わせて更新する必要がある。

### Mobile

- `userIdProvider` がアプリ起動のたびに新しいUUIDを生成する (`lib/providers/providers.dart`)。
  永続化してユーザーを一意に識別できるようにする。
- スワイプ保存が失敗すると `currentIndex` が進まず、画面全体がエラー表示に切り替わる
  (`lib/viewmodels/swipe_viewmodel.dart`)。保存失敗時の方針を再設計する。
- `RecipeListViewModel.loadMore` で初期ロード時の `category` / `difficulty` が引き継がれない
  (`lib/viewmodels/recipe_list_viewmodel.dart`)。フィルタ状態を保持する。

### Backend

- 数値でない `id` を `/api/recipes/:id` に渡すとPrismaで例外→500になる。400を返すべき。
- `/api/recipes` の `limit` に上限がなく、巨大な値を渡せる。
- `/api/favorites/:userId` で同じrecipeに複数回likedすると重複し、
  また `snackRecipe.findMany` の `id: { in: [...] }` はswipeの時系列順を保たない。

### その他

- `pubspec.yaml` の `riverpod_annotation` は現在未使用。
  現行コードは手書きの `NotifierProvider` スタイルで統一されているため、
  使うか削るかを別途判断する。
- `flutter analyze` で `package:flutter/material.dart` の `deprecated_member_use` (info) が
  複数件出る。Flutter 3.47で `material_ui` に置き換えが推奨されているが、
  全importの書き換えが必要かつ挙動変更を伴うため未着手。
