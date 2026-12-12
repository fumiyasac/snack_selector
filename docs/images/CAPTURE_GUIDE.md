# 撮影ガイド

README ショーケース用のスクリーンショット・GIF を撮り直すときはここの手順に従う。

## 推奨端末

- **iPhone 15 Pro (iOS 17+)** / 画面 **393 × 852 pt**
- 画像の統一感のため、同一端末・同一システム表示設定 (ダークモードOFF、日本語ロケール) で撮ること。
- ダイナミックアイランド部分が入るので、画像幅は 1179px 前後になる。GitHub上で縦に3枚並べることを想定し、CSSで揃うよう**全ての画像を同じ幅**で書き出すこと。

## 事前準備

1. MySQL と backend を起動し、シード済みの状態にする:
   ```sh
   docker compose up -d mysql
   cd snack_selector_backend
   npm install && npx prisma migrate dev && npx prisma db seed
   # AI コンシェルジュを撮る回だけ ANTHROPIC_API_KEY が必要
   ANTHROPIC_API_KEY=sk-ant-... npm run dev
   ```
2. アプリをシミュレータで起動:
   ```sh
   cd snack_selector_mobile
   flutter run -d "iPhone 15 Pro"
   ```
3. アプリの状態を調整:
   - **お気に入り**は 3 件以上作ってから撮る (スワイプタブで右スワイプを3回以上)
   - **一覧**は最初の1画面に 3〜4 枚のカードが見える位置までスクロールしない

## 各画像の内容

| ファイル | 画面 | 状態 |
|---|---|---|
| `swipe.png` | スワイプタブ | 1枚目のカードが中央にあり、下のアクションボタン (左: パス, 中央: ハート, 右: 情報) が写っている |
| `list.png` | 一覧タブ | 一番上に 2〜3枚のレシピカードが並んでいる状態 |
| `detail.png` | 詳細画面 | 一覧の 1 件目をタップして遷移。画面上部のヘッダー画像とスタッツカード、材料セクションの冒頭が写るようスクロール位置を調整 |
| `favorites.png` | お気に入りタブ | 事前準備で like した 3 件以上が並んだ状態 |
| `concierge-input.png` | AIに相談タブ (未送信) | テキスト欄に「卵なしで30分以内」と入力し、入力例チップが見える状態 |
| `concierge-result.png` | AIに相談タブ (応答表示) | 同クエリで送信して結果カードが 1〜3枚表示された状態。各カードに「提案理由:」のブロックが写るようにする |

## 各 GIF の内容

| ファイル | 内容 |
|---|---|
| `swipe.gif` | 左スワイプ → 右スワイプ → 左スワイプ の3連続操作 (約 5〜7 秒) |
| `concierge-flow.gif` | テキスト入力 → 相談するボタン押下 → ローディング → 結果カード表示 → カードタップ → 詳細画面へHero遷移 (約 10〜12 秒) |

## 撮影コマンド

### 静止画

```sh
xcrun simctl io booted screenshot docs/images/<name>.png
```

複数の画面を手早く撮る場合は、`xcrun simctl status_bar booted override --time "9:41" --batteryState charged --batteryLevel 100` でステータスバーを統一しておくと見栄えが良い。終了時は `xcrun simctl status_bar booted clear`。

### 動画→GIF 変換

1. 動画撮影:
   ```sh
   xcrun simctl io booted recordVideo --codec h264 docs/images/_tmp.mov
   # 撮影が終わったら Ctrl-C で停止
   ```
2. GIF 変換 (幅 320px、15fps、ループ無限):
   ```sh
   # ffmpeg が必要: brew install ffmpeg
   ffmpeg -i docs/images/_tmp.mov \
     -vf "fps=15,scale=320:-1:flags=lanczos" \
     -loop 0 \
     docs/images/<name>.gif
   rm docs/images/_tmp.mov
   ```
3. ファイルサイズ確認 (**1 本あたり 10MB 未満**に収めること):
   ```sh
   du -h docs/images/*.gif
   ```
   超えた場合は `fps=12` または `scale=280:-1` に落とす。

## コミット時の注意

- 画像は直接 `main` に push せず、`docs/showcase-readme` 系ブランチ経由で PR にする。
- 元データ (`_tmp.mov` など) は commit に含めない (`.gitignore` 対象)。
