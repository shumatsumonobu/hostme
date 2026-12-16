# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**コミットに Co-Authored-By を入れない。**
**コミットメッセージは英語で書く。**

## Commands

```bash
npm run dev          # 開発サーバー（node_modules不足時は自動インストール）
npm run build        # プロダクションビルド（cf:deployが内部で使用）
npm run test         # vitest 全テスト実行
npm run test:watch   # vitest ウォッチモード
npm run lint         # ESLint
npm run cf:deploy    # Cloudflare Workers デプロイ（WSL自動経由、Windowsから実行OK）
npm run cf:preview   # Cloudflare Workers ローカルプレビュー（同上）
```

単一テスト: `npx vitest run src/lib/calc.test.ts`

## Architecture

ターミナル風UIのホスティング診断ツール。7問の質問 → 10サービスをスコアリング → TOP3を表示。

### ページフロー

`/` → `/diagnose` → `/result` → `/about`。`/ogp`, `/lp/ogp` で OGP画像生成（Edge Runtime）。URL設計の詳細は [docs/spec.md](docs/spec.md) を参照。

### データレイヤー（`src/data/`）

診断ロジックに関わるデータは4ファイルに集約:

- **`services.ts`** — 10サービスの情報（料金・仕様、`Record<Lang, ServiceText>` で日英対応）
- **`scoring.ts`** — `scoreMatrix`（Q×選択肢×サービス→0〜3）、`regionScoreMatrix`（リージョン補正）、`reasonTemplates`（推奨理由）
- **`questions.ts`** — 7問の質問と選択肢
- **`i18n.ts`** — UIテキスト（ja/en）

### スコア計算（`src/lib/calc.ts`）

`calculateDiagnosis(answers, lang, region)`:
1. 各Qの回答から `scoreMatrix` でサービスごとにスコア加算（0〜3）
2. `regionScoreMatrix` でリージョン補正を加算
3. スコア降順でランキング生成
4. スコア3の項目から `reasonTemplates` で推奨理由を収集

`getTop3`: 3位タイは全て含める（4件以上になることもある）

### コンポーネントパターン

- **Server Component**: `result/page.tsx`（OGPメタデータ生成）、`about/page.tsx`
- **Client Component**: `diagnose/page.tsx`（状態管理）、`ResultContent.tsx`、`AboutContent.tsx`
- **Terminal**: 全ページ共通のターミナル風コンテナ。`lang` propで `document.documentElement.lang` を動的設定
- **TypingText / TypingSequence**: タイピングアニメーション。`onComplete` は `useRef` で保持（useEffect依存配列に入れない）

## デザイン

When building, restyling, auditing, or reviewing a screen, follow the design-discipline skill, and speak to me in Japanese, in です・ます form.

- 見た目の決定は `.design/declaration.md`（色・書体・余白・角丸・テーマ数の宣言。置き場はスキルの既定）。まだ無いので、次に画面を触るとき `/design-discipline-init` を1回実行して作る（宣言は subject から導かれ、コードの既存値がある場所は宣言の definition sites に書かれる）。以後のセッションはそれを読んで作る
- `src/app/globals.css` の CSS 変数は宣言の写し。宣言ができた後は、見た目の変更は宣言 → globals.css の順で行う
- 画面ができたら `/design-discipline-inspect` で修理リストを出し、`/design-discipline-fix` で消化する
- スキル本体は `.claude/skills/design-discipline/`（エントリは init / review / inspect / fix の4つ）。隣の `frontend-design` は配色・書体の判断層で、無いと design-discipline が動かないので消さない

## Constraints

- **next.config.js は CJS 必須** — ESM(.ts)だと Turbopack がパニックする
- **Tailwind v4 の `@theme` に hex 直書き禁止** — `var()` 参照でランタイムテーマ切替を実現
- **vitest は `pool: "forks"`** — MSYS/Windows で `threads` だとフレイキー
- テーマCSS変数は `src/app/globals.css` の `:root` と `[data-theme="..."]` で定義
- パスエイリアス: `@/*` → `src/*`
- docs/standards.md の命名規則に従うこと。

## D1（データベース）

[Cloudflare D1](https://developers.cloudflare.com/d1/) を使う製品が、表の定義（`migrations/`）と SQL を書くときの決まり。D1 を使わない製品には該当しない

D1 の無料の枠と料金は、SQL を送った回数ではなく、データベースが調べたレコードの数で数える（公式の [Pricing](https://developers.cloudflare.com/d1/platform/pricing/) のページ）

- 読んだ数は、返したレコードの数ではなく、調べたレコードの数。索引の無い列で絞る SQL は、返すのが1件でも、表の全レコードを読んだ数になる（1000 件の表から1件を探すと、索引なしは 1000、索引ありは 1）
- 無料の枠は、読む数が1日 500 万レコード、書く数が1日 10 万レコード。届くと、その日（UTC の 0 時まで）は D1 に SQL を送れない
- 索引を付けた列を書くと、書いた数が1つ多く数えられる

決まり

- `WHERE`・`JOIN`・`ORDER BY` で使う列に、索引か主キーを付ける。2つの列で絞る SQL には、その2つの列の索引を付ける。表の全レコードを読む SQL を書かない
- 索引は、SQL が絞る・つなぐ・並べるのに使う列にだけ付ける（付けた数だけ、書く数が増える）
- 主キーが文字か、複数の列の表は、`WITHOUT ROWID` を付けて作る。付けないと、主キーの索引が表とは別に作られ（[SQLite の WITHOUT ROWID のページ](https://www.sqlite.org/withoutrowid.html)）、1件書くたびに書いた数が2になる
- `ORDER BY RANDOM()` と、先頭が `%` の `LIKE`（`LIKE '%語%'`）を使わない。どちらも全レコードを読む（公式の [Use indexes](https://developers.cloudflare.com/d1/best-practices/use-indexes/) のページの「Indexes and your bill」）
- SQL か表の定義を足す・変えるときは、その SQL の頭に `EXPLAIN QUERY PLAN` を付けて開発環境の D1 で実行し、結果を確かめる。`SCAN`（全レコードを読む）が出たら、索引か SQL を直す。`SEARCH` で始まる行（`USING INDEX`、`USING COVERING INDEX`、`USING PRIMARY KEY`、`USING INTEGER PRIMARY KEY` のどれかが続く）なら通す。開発環境はレコードが少なく、読んだ数の大きさでは索引の付け忘れに気づけないので、この確かめで見つける
- 開発のときは、D1 が SQL ごとに返す `meta.rows_read` と `meta.rows_written` を、サーバーのログに出す
- 全員に同じ内容を返す読み出しは、返事をキャッシュして、D1 を読む回数を減らす。キャッシュする時間は `docs/spec.md` で決める
- ページを開いただけでは、D1 に書かない
- 公開したあとに、読む数が多い SQL を見るコマンドは `npx wrangler d1 insights {データベース名}`（公式の [Metrics and analytics](https://developers.cloudflare.com/d1/observability/metrics-analytics/) のページに、実験中のコマンドとある）

## ドキュメント体制（SoT）

1つの情報は1か所だけに書く。ほかの場所からは、ファイル名で指す

| 情報 | 持つ場所 |
|---|---|
| 何を作るか（機能、画面、URL） | [docs/spec.md](docs/spec.md) |
| LP の設計 | [docs/spec/lp.md](docs/spec/lp.md) |
| スコア計算 | [docs/spec/scoring.md](docs/spec/scoring.md) |
| 実装計画 | [docs/plan.md](docs/plan.md) |
| デプロイ手順 | [docs/deploy.md](docs/deploy.md) |
| 命名規則、文書の文体 | [docs/standards.md](docs/standards.md) |
| セキュリティ対策 | [docs/security.md](docs/security.md) |
| 画面の文言の採点基準 | [docs/copy.md](docs/copy.md) |
| 写真と動画の形式・大きさ・読み込み方 | [docs/media.md](docs/media.md) |
| コマンド、構成、守る決まり | この CLAUDE.md |
| docs/ の文書の一覧 | [docs/README.md](docs/README.md) |

- 文書（docs/ の文書、CLAUDE.md、README.md、`.claude/` の文書）を書く・直すときは、docs/standards.md の「文書の文体」に従う。文書の書き方の決まりを足すときは、その節に足す
- 文書に書くファイルは、このリポの中のパスで指す（ほかのリポのパスは、このリポだけを開いた人と Claude には開けない）。このリポに無い文書に触れるときは、「このリポに置かない」とだけ書く

## 共通ルールの読み込み

次の4つは、下の行でこの CLAUDE.md に取り込まれ、会話のはじめに全文が読み込まれる。読み直さなくてよい。文書を足す・消すときは、この行と上の表を一緒に直す

@docs/standards.md
@docs/copy.md
@docs/media.md
@docs/security.md

## 仕様の扱い

- `docs/spec.md` が入口。詳細は、spec.md と [docs/README.md](docs/README.md) からリンクで進む
- 実装の前に、その機能に関わる docs/ のファイルを読む
- 画面に出す固定文は、仕様の文を一字一句そのまま使う。文言を新しく書く・直すときは、docs/copy.md で採点してから見せる
- 写真か動画を `public/` に足すときは、docs/media.md の決まりで載せる。足したら `node scripts/check-media.mjs` を実行する。この検査は `npm run lint` に入れていない（`public/` に前からある PNG・JPEG・GIF で止まるため）。前からあるファイルの指摘は、足したファイルの指摘と分けて読む
- コードが仕様と食い違っていたら、コードを仕様に合わせる
- 仕様を変えるときは、変える前に案をユーザーに見せる。同意を得たら、docs/ を先に直してからコードを直す
