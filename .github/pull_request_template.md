<!--
このテンプレートは `/pr-report` コマンドで自動生成することもできます。
各欄は任意ですが、できれば全て埋めてください。
-->

## 概要

<!-- 1〜2 行で変更の目的を述べる -->

## 変更内容

<!-- 箇条書き (5項目以内が目安)。ファイル/モジュール単位で粒度を揃える -->

-
-

## 検証結果

<!-- 変更があったパッケージだけ埋める。無い場合は "(変更なし)" -->

| パッケージ | コマンド | 結果 |
|---|---|---|
| backend | `npm run typecheck` | |
| backend | `npm run lint` | |
| backend | `npm test` | |
| backend | `npm audit --audit-level=high` | high=?, critical=? |
| mobile  | `flutter analyze --no-fatal-infos` | |
| mobile  | `flutter test` | |

## eval の結果

<!--
プロンプトやモデルを変更した場合のみ必須。
`npm run eval:concierge -- --markdown` の出力を貼るか、
.github/workflows/eval.yml の手動実行結果にリンクする。
-->

(変更なし / 下記参照)

## AI に任せた範囲 / 人が判断・修正した点

<!-- CLAUDE.md の運用の一環としてここを分けて書く -->

- **AI に任せた**:
- **人が判断した**:

## レビューで見てほしい箇所

<!-- 具体的なファイル名・行番号・観点があると助かる -->

-
