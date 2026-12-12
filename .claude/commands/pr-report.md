---
description: 現在のブランチ差分と検証結果から PR テンプレートに沿った本文を作る
allowed-tools: [Bash, Read]
---

# /pr-report

いまのブランチで PR を立てる時の本文を、`.github/pull_request_template.md` の見出しに沿って埋めて出力する。

## 手順

1. 対象ブランチと差分範囲を特定する。
   ```
   CUR=$(git branch --show-current)
   # main との比較を基本とする
   BASE=main
   ```

2. 差分の規模をざっくり把握する:
   ```
   git log --oneline $BASE..HEAD | head -20
   git diff --stat $BASE..HEAD
   ```

3. 変更パッケージを判定し、対応する検証コマンドを実行する (`/verify` と同じロジック)。backend / mobile のそれぞれで実行結果の ✅/❌ と件数をメモする。

4. `docs/phases/phaseN.md` のうち今のブランチ名と対応しそうなものがあれば中身を読んで「人が判断した点」「AI に任せた範囲」のヒントにする。

5. 以下のテンプレートに沿って本文を組み立て、そのまま GitHub に貼れるよう **Markdown のコードブロックではなく生テキスト** で出力する:

   ```markdown
   ## 概要
   <1〜2行>

   ## 変更内容
   - <ファイル or モジュール単位で箇条書き、5項目以内が目安>

   ## 検証結果
   | パッケージ | コマンド | 結果 |
   |---|---|---|
   | backend | typecheck | ✅/❌ |
   | backend | lint | ✅/❌ |
   | backend | test | ✅ N passed |
   | mobile | analyze | ✅ (info X件) |
   | mobile | test | ✅ N passed |

   ## eval の結果
   (プロンプトやモデルを変えた場合のみ記入。それ以外は "変更なし" と書く)

   ## AI に任せた範囲 / 人が判断・修正した点
   - <AIにやらせた> ...
   - <人が決めた> ...

   ## レビューで見てほしい箇所
   - <ファイルや行番号を具体的に>
   ```

6. 出力の末尾に、PR 作成コマンドの雛形を添える:
   ```
   gh pr create --base main --title "<テーマ>" --body "$(cat <<'EOF'
   ...（上の本文）...
   EOF
   )"
   ```
