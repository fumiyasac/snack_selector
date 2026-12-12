---
description: CLAUDE.md の検証コマンドをすべて実行し、結果を表にする
allowed-tools: [Bash, Read]
---

# /verify

変更のあったパッケージで検証コマンドをすべて実行し、結果を1つの表にまとめて報告してください。

## 手順

1. `git diff --name-only HEAD` で変更されたファイルの prefix を確認する。
   - `snack_selector_backend/` が含まれていれば backend 対象
   - `snack_selector_mobile/` が含まれていれば mobile 対象
2. 対象が **backend** の場合、`snack_selector_backend` で以下をこの順で実行する。
   - `npm run typecheck`
   - `npm run lint`
   - `npm test`
   - `npm audit --audit-level=high --omit=dev`  ← Node.js 脆弱性のチェック (high以上のみ)
3. 対象が **mobile** の場合、`snack_selector_mobile` で以下をこの順で実行する。
   - `flutter analyze --no-fatal-infos`
   - `flutter test`
4. 結果を次の表にまとめる。`npm audit` は件数と最高深刻度をまとめる。

   | パッケージ | コマンド | 結果 | 備考 |
   |---|---|---|---|
   | backend | typecheck | ✅/❌ | (失敗時はエラー要約) |
   | backend | lint | ✅/❌ | |
   | backend | test | ✅/❌ | 件数 (N passed) |
   | backend | audit (high以上) | ✅/❌ | high=X, critical=Y |
   | mobile | analyze | ✅/❌ | info 件数 |
   | mobile | test | ✅/❌ | 件数 |

5. 失敗が1つでもあれば、最後に **「要対応」セクション** を追加し、具体的な修正手順を箇条書きで提案する。
6. 変更が無いパッケージについては、表に行を出さず「(変更なし)」と記す。

## 補足

- Stop hook と重複するが、`/verify` は手動実行用でテストと audit も含むフル検証。
- `npm audit` が high/critical を検出しても、依存によって `npm audit fix` で自動対応できないケースがある。その場合は表の備考に「要アップグレード」と書くこと。
