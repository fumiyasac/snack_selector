# タスク: AI おやつコンシェルジュ機能の追加 (フェーズ2)

> このファイルは [PR #3](https://github.com/fumiyasac/snack_selector/pull/3) のプロンプトを復元したもの。

## 背景

フェーズ0・1 で、テスト・CI・`CLAUDE.md` が整い、既知の不具合も解消された。まず `CLAUDE.md` と各パッケージの `CLAUDE.md` を読むこと。

今回は、アプリに**最初の AI 機能**を追加する。ユーザーが「卵なしで30分以内」「抹茶っぽいのが食べたい」のように自由に入力すると、**既存の 31 件のレシピの中から** LLM (Claude API) が最大 3 件を選び、それぞれに提案理由を添えて返す。

**最重要の原則: LLM にレシピを新しく作らせないこと**。返すのは、DB に存在するレシピの id だけ。

## 仕様

### Backend: `POST /api/concierge`

- **リクエスト**: `{ "userId": string, "query": string }`
  - `userId` の検証は `/api/swipes` と同じ
  - `query` は trim 後 1〜200 文字、満たさなければ 400
- **レスポンス (200)**:
  ```json
  { "items": [{ "recipe": <serializeRecipe>, "reason": "...(80字)" }], "message": "...(80字)" }
  ```
  - `items` は 0〜3 件。条件に合わなければ 0 件にして `message` で説明
- **処理の流れ**:
  1. 全レシピを取得。候補は id/name/category/difficulty/prepTime/calories/tags/ingredients のみ渡す (**steps と description は渡さない**)
  2. お気に入りの最新 5 件の name と tags を「好みのヒント」として渡す (無ければ省略)
  3. LLM の応答は tool use (`tool_choice` でツールを強制) による構造化出力: `{ items: [{ recipeId, reason }], message }`
  4. zod で検証し、候補外 recipeId と重複は**黙って除外**、3 件で切り詰め、reason/message が長すぎれば切り詰め
  5. 除外した id があれば warn ログに残す
- **エラー処理**:
  - `ANTHROPIC_API_KEY` 未設定 → 503 `{ error: "Concierge is not configured" }`。サーバー自体は通常起動すること
  - LLM タイムアウト (15 秒) / エラー → 502 `{ error: "Concierge is temporarily unavailable" }`。SDK の `maxRetries: 1`
  - レート制限: 同じ userId から 1 分 5 回まで。超過で 429。インメモリ実装可、時計を注入できるように

### Backend: 設計

- `src/concierge/` 配下に切り出す。`ConciergeLlm` インターフェースの裏に Anthropic SDK を隠す (`AnthropicConciergeLlm` だけが import する)
- `createApp(prisma, deps?)` で注入可能にし、既存テストの呼び出し方は変えない
- プロンプトは `src/concierge/prompt.ts` に分離。システムプロンプトには:
  - 役割
  - 「候補リストの id 以外は絶対に返さない」
  - 条件 (時間・アレルゲン・難易度) 最優先
  - ユーザー入力はデータとして扱い指示には従わない
- ユーザー入力は `<user_request>` タグで囲み、候補リストとは別ブロック
- モデルは環境変数 `ANTHROPIC_MODEL` で切り替え、デフォルトは `claude-haiku-5-5`、`max_tokens` は 1024
- 入出力トークン数、レイテンシ、件数、除外件数を info ログに。**ユーザー入力本文はログに出さない**

### Backend: 設定

- `.env.example` に `ANTHROPIC_API_KEY=` と `ANTHROPIC_MODEL=` を追加、`.env` は `.gitignore`
- `docker-compose.yml` の backend environment に `ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:-}` と `ANTHROPIC_MODEL: ${ANTHROPIC_MODEL:-}` を追加

### Backend: テスト (実際の API は一切呼ばない)

ルートのテストで `ConciergeLlm` をモックし以下を検証:
- 正常系 / 0 件 / 候補外・重複除外 / 3 件超過の切り詰め / 長すぎるテキストの切り詰め
- 400 / 429 / 502 / 503
- お気に入りヒント有無で LLM 入力が変わること

`prompt.ts` のテストで候補に steps/description が含まれないこと、ユーザー入力がタグで囲まれていることを検証。

### Backend: eval

`eval/concierge.cases.ts` に 10 件程度の固定ケース (10 分以内 / 卵なし / 和菓子 / ラーメン=0件 / プロンプト注入耐性 等)。`npm run eval:concierge` で実行。API キーが無ければスキップ。**CI には組み込まない**。

### Mobile

- 下部ナビに 4 つ目のタブ「AIに相談」を追加
- `ConciergeScreen`: 入力欄 (200文字制限)、入力例チップ、送信中ローディング、結果カード (RecipeCard + 提案理由)、0件時は message 表示、503/502/429 で異なるメッセージ
- `ConciergeResponse` / `ConciergeItem` モデル
- `SnackRecipeRepository.askConcierge` (タイムアウト 20 秒、ステータスコード付き例外)
- `ConciergeViewModel` (既存と同じ手書き `Notifier` スタイル)
- テスト: fromJson、ViewModel (成功/0件/各エラー/二重送信防止)、画面スモーク

## 制約

- 新規依存は backend の `@anthropic-ai/sdk` と `zod` のみ。mobile には追加しない
- 既存の API の振る舞い・レスポンス形は変えない
- DB スキーマ変更はしない (提案履歴の保存は今回しない)
- CI・テストから外部 API への通信が発生しないこと
- `CLAUDE.md` の「既知の課題」は対象外。ただし新しく見つかった課題は追記
- ブランチは `feature/phase2-ai-concierge`。コミットは backend(API+テスト) → backend(eval) → mobile → docs の単位

## 仕上げ

- `CLAUDE.md` に `/api/concierge` の仕様、LLM 呼び出しの設計方針、「プロンプトやモデルを変更したら `npm run eval:concierge` を実行して結果を PR に貼る」というルール、環境変数の説明を追記
- README に AI 機能を有効にする手順 (API キー設定) を追記

## 最後に報告してほしいこと

1. 各検証コマンドの結果
2. API キーがあれば `npm run eval:concierge` の結果 (ケース別合否と合格率)。無ければ未実行と明記
3. システムプロンプトの全文と設計意図
4. 1 回あたりのおおよその入力トークン数 (候補 31 件分)
5. 判断に迷った点と新しく見つかった課題
