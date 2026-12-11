# snack_selector

スナック(おやつ)をスワイプで評価し、お気に入りを管理するモバイルアプリ。

## 構成

- `snack_selector_backend/` — Express + Prisma + MySQL の API サーバ
- `snack_selector_mobile/` — Flutter + Riverpod のモバイルアプリ
- `docker-compose.yml` — MySQL と backend をまとめて起動する開発環境

## 起動

初回:

```bash
./setup.sh
```

もしくは個別に:

```bash
docker compose up -d mysql
cd snack_selector_backend && npm install && npx prisma migrate dev && npx prisma db seed && npm run dev
# 別シェルで
cd snack_selector_mobile && flutter pub get && dart run build_runner build --delete-conflicting-outputs && flutter run
```

Android エミュレータからbackendへは `http://10.0.2.2:3000` に自動で接続される。

## AI 機能を有効にする

「AIに相談」タブ (`POST /api/concierge`) は Anthropic の Claude API を利用する。
API キーが未設定でもサーバー自体は通常起動し、`/api/concierge` は 503 を返す。

1. [Anthropic Console](https://console.anthropic.com/) で API キーを取得する。
2. `snack_selector_backend/.env` に書き込む (`.gitignore` 済):
   ```env
   ANTHROPIC_API_KEY=sk-ant-...
   # 任意: モデルの上書き
   # ANTHROPIC_MODEL=claude-haiku-4-5
   ```
3. backend を再起動する。docker-compose 経由なら
   `ANTHROPIC_API_KEY=sk-ant-... docker compose up` でも可。

プロンプトやモデルを変更したら `cd snack_selector_backend && npm run eval:concierge` を実行し、
10 ケースの合否と合格率を PR に貼ること。CI からは呼ばれない。

## 検証

変更後は各ディレクトリで以下を実行する:

- backend: `npm run typecheck && npm run lint && npm test`
- mobile: `flutter analyze && flutter test`

## AI エージェントへ

[CLAUDE.md](./CLAUDE.md) を先に読むこと (同内容を [AGENTS.md](./AGENTS.md) からも参照可)。
