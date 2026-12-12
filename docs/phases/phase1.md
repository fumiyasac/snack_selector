# タスク: snack_selector の既知不具合の修正 (フェーズ1)

> このファイルは [PR #2](https://github.com/fumiyasac/snack_selector/pull/2) のプロンプトを復元したもの。

## 背景

フェーズ0 (PR #1) で、テスト・Lint・CI と `CLAUDE.md` が整備された。まず `CLAUDE.md` と各パッケージの `CLAUDE.md` を読むこと。

今回は、`CLAUDE.md` の「既知の課題」に挙がっている不具合を修正する。`CLAUDE.md` には「挙動を変える修正を勝手に入れない」とあるが、**このタスクで挙げる項目に限って挙動の変更を許可する**。それ以外の挙動変更は引き続き禁止。

## 進め方 (すべての項目共通)

1. 該当する `TODO(phase1)` のテストを、下記「あるべき挙動」に書き換える
2. テストを実行し**失敗すること**を確認
3. 本体コードを修正しテストを通す
4. 検証コマンドをすべて実行する
5. 1 項目につき 1 コミット、コミットメッセージは日本語

## 作業内容

### Backend

- **B1. `GET /api/recipes/:id` の id を厳密に検証する**
  - `/^[1-9]\d*$/` で判定。不正なら 400 と `{ error: "Invalid recipe id" }`
  - レシピが存在しない場合は従来どおり 404

- **B2. `GET /api/recipes` の page / limit を正規化する**
  - `limit`: 1〜50 の範囲 (`MAX_LIMIT = 50`)、不正値はデフォルト 10
  - `page`: 1 未満や非数値は 1
  - `pagination.limit` / `pagination.page` に補正後の値を返す

- **B3. `POST /api/swipes` の入力検証**
  - `recipeId`: 正の整数 (数値リテラル。`"1"` のような文字列は弾く)
  - `userId`: 1〜64 文字
  - `liked`: boolean (false も有効)
  - レシピが存在しなければ 404

- **B4. `GET /api/favorites/:userId` の重複と順序を直す**
  - お気に入りの定義を「レシピごとの**最新のスワイプ**が `liked:true`」に
  - like のあと dislike したレシピは除外
  - 並び順は最新 like 日時降順
  - Prisma の `id: { in: [...] }` は順序を保証しないので取得後にアプリ側で並べ直す
  - スキーマ変更とマイグレーションは行わない

### Mobile

- **M1. userId を永続化する**
  - `shared_preferences` を導入し、初回起動時 UUID を保存、2 回目以降は読み込み
  - `userIdProvider` は同期 `Provider<String>` のまま保つ
  - `main()` で `SharedPreferences.getInstance()` を `await` し、`sharedPreferencesProvider` を `ProviderScope(overrides: ...)` で注入

- **M2. スワイプ保存が失敗したときの扱いを見直す**
  - 保存の成否にかかわらず `currentIndex` を進める
  - 失敗は画面全体のエラーではなく、1 度だけ表示する通知 (`swipeSaveError` + SnackBar + `ref.listen` で clear)
  - 右スワイプ保存失敗時は `likedRecipeIds` に追加しない / favorites invalidate もしない

- **M3. 一覧画面のフィルタ条件を状態に保持する**
  - `RecipeListState` に `category` / `difficulty` を持たせる
  - `loadRecipes` で保存、`loadMore` / `refresh` では保存値を使う
  - `copyWith` で null を明示できない問題は、`loadRecipes` で `RecipeListState` を直接組み立てる

## 制約

- API レスポンスの JSON 形式 (フィールド名・型) は変えない
- 新規依存は `shared_preferences` のみ
- 以下は対象外 (見つけても修正せず報告のみ):
  - `Platform.isAndroid` による Web 非対応
  - `riverpod_annotation` の扱い
  - `material_ui` への移行
  - DB スキーマ変更
- ブランチは `fix/phase1-known-issues`

## 仕上げ

- `CLAUDE.md` の「既知の課題」から対応済み項目を削除
- `grep` で `TODO(phase1)` が 0 件になったことを確認
- 新しく見つかった課題は「既知の課題」に追記
- お気に入りの定義と `limit` の上限 50 を `CLAUDE.md` の API 仕様として追記

## 最後に報告してほしいこと

1. 各検証コマンドの結果
2. 項目ごとの「書き換え前に失敗したテスト」と「修正内容」の対応表
3. 判断に迷った点
4. 新しく見つかった課題 (フェーズ2 候補)
