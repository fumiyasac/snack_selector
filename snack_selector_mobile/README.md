# snack_selector_mobile

Snack Selector の Flutter クライアント。Riverpod 3 ベースの MVVM 構成。

> プロジェクト全体の概要・スクリーンショット・AI機能の設計・開発フェーズの記録は、**ルート README** を参照してください → [../README.md](../README.md)

## セットアップ

```bash
flutter pub get
dart run build_runner build --delete-conflicting-outputs
flutter run
```

バックエンドは別途 `snack_selector_backend` を起動しておく必要がある
(ルート `README.md` を参照)。Android エミュレータの場合は自動で `10.0.2.2:3000` に接続される。

## 構成

- `lib/models/` — API/JSON と相互変換するプレーンなデータクラス
- `lib/repositories/` — `http` パッケージで `/api/*` を呼び出す
- `lib/providers/` — Riverpod の Provider 定義
- `lib/viewmodels/` — `Notifier` ベースの状態管理 + ビジネスロジック
- `lib/views/` — 画面
- `lib/widgets/` — 再利用ウィジェット

詳しい開発ルールは [CLAUDE.md](./CLAUDE.md) を参照。

## テスト

```bash
flutter analyze
flutter test
```
