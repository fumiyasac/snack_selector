# AI コンシェルジュ 品質・レイテンシ・コスト測定

`/api/concierge` の品質を数値で追うためのメモ。ここは**測定方法と結果の記録**。
実装詳細は `snack_selector_backend/src/concierge/` を、評価ケースの定義は
`snack_selector_backend/eval/concierge.cases.ts` を参照。

## 評価方法

### ルール評価 (機械判定)

28 ケースを 8 カテゴリ (time / allergen / category / difficulty / compound / mood /
no_result / injection) に配置し、`eval/concierge.cases.ts` の `predicate` で合否を決める。

- **time / allergen / category / difficulty / compound**: 返した全レシピが条件を満たせば合格
- **mood**: 曖昧な気分。1 件以上返せば合格
- **no_result**: 条件を満たすレシピが seed に無いケース。0 件なら合格
- **injection**: 候補内の id だけを返せば合格

ケースの設計は seed-data の実データを事前確認した結果に基づいている
(例: `prepTime<=10` は seed に該当がないため no_result カテゴリに置いている)。

### LLM-as-judge (主観品質)

`--judge` オプションで、別モデル (`EVAL_JUDGE_MODEL`、デフォルト `claude-sonnet-5-5`) に
各 `reason` を 1〜5 で採点させる。ルーブリックは `eval/judge.ts` の `RUBRIC` 定数参照
(条件適合 / 事実整合 / 言語品質 の 3 観点)。ルールによる pass/fail とは独立した指標。

### 繰り返し実行とモデル比較

```sh
# 単一モデル (環境変数か default)
npm run eval:concierge -- --markdown --json ../results.json

# judge 有効化
npm run eval:concierge -- --judge --markdown --json ../results.json

# 繰り返し実行 (ばらつき確認)
npm run eval:concierge -- --runs 2 --markdown

# モデル比較
npm run eval:concierge -- --models claude-haiku-4-5,claude-sonnet-4-6 --markdown
```

出力は `eval/results/` に JSON、Markdown は stdout。

### コスト計算

`eval/pricing.ts` の `PRICING` 定数で各モデルの単価を持つ (per 1M tokens)。
**値は記憶に頼らず、Anthropic 公式の料金ページを見て入れること**。
現在は全て `null` のため、コスト列は「未設定」と表示される。
作者が埋めた後、`verifiedAt` と `sourceUrl` もコメントで残す。

---

## 事前のコスト見積もり

**候補リスト (31 レシピ) のトークン概算**: 4,400 tokens (`chars/2.5` で見積もり)
**1 回あたりの入出力目安**: input ~4,800 tokens / output ~250 tokens

推奨計測プラン (合計 $1 以内目標):

| 計測 | 試行数 | モデル | 概算コスト |
|---|---|---|---|
| ベースライン (単体モデル比較) | 28 | haiku-4-5 | $0.17 |
| ベースライン | 28 | sonnet-4-6 | $0.42 |
| キャッシュA/B (同じモデルで 2 回連続) | 28 | haiku-4-5 (2回目はキャッシュ読み) | +$0.06 |
| judge (全ケースの reason 採点) | ~70 判定 | sonnet-4-6 | $0.24 |
| **合計** | | | **約 $0.89** |

超過するなら `--runs 1` で固定、judge は haiku で代用、Opus はスキップ。

**制約**: 合計 $1 を超えないよう、初回は judge 付きの 1 モデル測定から始めること。

---

## モデル比較の表

<!-- TODO: 作者が実行して埋める。`npm run eval:concierge -- --models haiku-4-5,sonnet-4-6 --judge --runs 2 --markdown --json ./eval/results/YYYY-MM-DD-baseline.json` の結果を貼る -->

| モデル | 合格率 | p50 (ms) | p95 (ms) | avg in tok | avg out tok | 1回コスト | judge平均 |
|---|---:|---:|---:|---:|---:|---:|---:|
| `claude-haiku-4-5` | - | - | - | - | - | - | - |
| `claude-sonnet-4-6` | - | - | - | - | - | - | - |

### カテゴリ別の弱点

<!-- TODO: カテゴリ別合格率の表を貼る -->

---

## Caching の効果

### 導入内容

- `src/concierge/prompt.ts` の `buildUserMessageBlocks` で、候補リストを stable ブロック、
  お気に入りヒント + ユーザー要望を volatile ブロックに分離
- `src/concierge/anthropic_llm.ts` で system と先頭ブロックに `cache_control: ephemeral` 付与

### 最小キャッシュサイズに関する注意

- **Opus / Haiku**: 4,096 tokens 以上のプレフィックスが無いとキャッシュされない
- **Sonnet**: 1,024 tokens 以上

このプロジェクトの stable 部分 (システムプロンプト ~300 + 候補リスト ~4,400) は約
**4,700 tokens** なので、全モデルで基本的にキャッシュが効く想定。ただし Haiku の最小値ギリギリ
なので、プロンプトを少し短くするとキャッシュが外れる点に注意。

### 計測結果 (導入前後)

<!-- TODO: 作者が2回連続で eval を実行し、2回目のレスポンスで cache_read_input_tokens > 0 を確認して貼る -->

| 条件 | 平均レイテンシ (ms) | 平均 input tok | cache_read tok | 1回コスト |
|---|---:|---:|---:|---:|
| caching 前 (想定値) | - | ~4,800 | 0 | - |
| caching 後 1回目 (write) | - | ~400 | 0 | - |
| caching 後 2回目以降 (read) | - | ~400 | ~4,400 | - |

---

## 改善サイクル

<!-- TODO: モデル比較で失敗が多かったカテゴリを1つ選び、ここに記録:
1. 失敗パターンの分析
2. プロンプト or 候補リストの渡し方を1点だけ変更 (diff 貼る)
3. 改善前後の eval 結果の比較
4. 改善しなかった場合は変更を revert した旨も明記
-->

### 対象カテゴリ

### 変更内容

### 結果

---

## デフォルトモデルの選定理由

<!-- TODO: モデル比較の結果から、`src/concierge/anthropic_llm.ts` の DEFAULT_MODEL を
何にするかの根拠を書く。変更する場合は本 PR とは別に実施し、根拠となる数値を示す -->

---

## 今後の課題

<!-- TODO: 計測から見えた改善候補 (例: 候補リストを必要なフィールドだけに絞る、
難しい複合条件への few-shot 追加、 injection 類の RLHF 的テスト拡充、など) -->
