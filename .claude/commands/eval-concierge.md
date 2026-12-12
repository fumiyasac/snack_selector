---
description: concierge eval を実行し、前回結果との差分を要約する
allowed-tools: [Bash, Read]
argument-hint: "[--model <id>]"
---

# /eval-concierge

AI コンシェルジュの手動 eval を実行し、前回結果と比較して要約する。

## 手順

1. `ANTHROPIC_API_KEY` が設定されているか確認する (`echo ${ANTHROPIC_API_KEY+set}`)。未設定ならその旨を報告して停止する。

2. 保存先パスを決める。
   ```
   STAMP=$(date -u +%Y%m%dT%H%M%SZ)
   OUT=snack_selector_backend/eval/results/${STAMP}.json
   ```

3. 直前の結果 (比較対象) を特定する。
   ```
   PREV=$(ls -1t snack_selector_backend/eval/results/*.json 2>/dev/null | head -n 1)
   ```

4. eval を実行する (`$ARGUMENTS` でモデル切り替えを受け付ける)。
   ```
   cd snack_selector_backend
   npm run eval:concierge -- --markdown --json ../${OUT} $ARGUMENTS
   ```

5. 標準出力の Markdown を回答にそのまま貼る。

6. `$PREV` が存在すれば、今回と前回で以下を比較し、差分を2〜4行で要約する。
   - 合格率の増減 (前回 X/10 → 今回 Y/10)
   - 新しく失敗するようになったケース
   - 新しく通るようになったケース
   - 平均レイテンシ / 平均 input tokens の増減 (概算)

7. `$PREV` が無ければ「前回結果なし。この結果を初回ベースラインとする」と記す。

## 注意

- プロンプトやモデルを変更した時はこの結果を PR 本文に貼ること。
- JSON (`eval/results/` 配下) は `.gitignore` 済みなので commit されない。アーティファクトとして PR に添付するか、要約だけ貼る運用。
