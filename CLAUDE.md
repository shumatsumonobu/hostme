# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**コミットに Co-Authored-By を入れない。**
**コミットメッセージは英語で書く。**
**コミットは、ファイルを個別に指定せず `git add -A` を使う。**

## Commands

```bash
npm run dev          # 開発サーバー（node_modules不足時は自動インストール）
npm run build        # プロダクションビルド（cf:deployが内部で使用）
npm run test         # vitest 全テスト実行
npm run test:watch   # vitest ウォッチモード
npm run lint         # ESLint
npm run check        # 型の検査（tsc --noEmit）+ テスト（vitest）。コードを変えたら、終える前に実行する
npm run check:e2e    # 開発サーバーを起動し、画面を Chrome で開いて確かめる（scripts/check-e2e.mjs）。画面を変えたあとと、デプロイの前に実行する
npm run cf:deploy    # Cloudflare Workers デプロイ（WSL自動経由、Windowsから実行OK）
npm run cf:preview   # Cloudflare Workers ローカルプレビュー（同上）
```

- コードに変更があるまま Claude が作業を終えようとすると、Stop フック（`.claude/settings.json` → `scripts/check-stop.mjs`）が `npm run check` を実行し、失敗したら結果を差し戻す。差し戻されたら直してから終える。直さないと決めた時は、理由を報告する
- テストは、テストするファイルの隣に `{名前}.test.ts` で置く。画面を足したら、`scripts/check-e2e.mjs` の `PAGES` にパスを足す
- `npm run check` に lint は入れていない。`npm run lint` は、前からあるエラー（`scripts/record-demo.js` の `require`、`src/components/TypingText.tsx` の ref の書き換え）で失敗するため。直したら `check` に `npm run -s lint` を足す

単一テスト: `npx vitest run src/lib/calc.test.ts`

## 環境

動かす場所は、次の3つの語で呼ぶ。会話、文書、コードのコメントで、同じ語を使う（指す先を取り違えると、本番のデータを書き換える事故になる）

| 呼び方 | 指す物 |
|---|---|
| 開発環境 | 自分の PC で動かす時（`npm run dev`、`npm run cf:preview`） |
| 検証環境 | Cloudflare の上で、公開の前に試す場所（作った製品だけ） |
| 本番環境 | Cloudflare の上で、利用者が使う場所（`npm run cf:deploy` の先） |

- 検証環境と本番環境を対象にする操作（デプロイ、データベースの作成、表の定義の適用）は、その場でユーザーに確かめてから行う
- 「本番ビルド」は作り方の名前（`next build` で作った物）で、環境の名前ではない。自分の PC で動かす本番ビルドは、開発環境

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

When building, restyling, auditing, or reviewing a screen, follow the design-discipline skill, and speak to me in Japanese, in the casual form (タメ口), not the polite form (です・ます). This applies to every kind of work in this repository, including the skill's fixed questions.

- 見た目の決定は `.design/declaration.md`（色・書体・余白・角丸・テーマ数の宣言。置き場はスキルの既定）。まだ無いので、次に画面を触るとき `/design-discipline-init` を1回実行して作る（宣言は subject から導かれ、コードの既存値がある場所は宣言の definition sites に書かれる）。以後のセッションはそれを読んで作る
- `src/app/globals.css` の CSS 変数は宣言の写し。宣言ができた後は、見た目の変更は宣言 → globals.css の順で行う
- 画面ができたら `/design-discipline-inspect` で修正箇所の一覧（repair list）を出し、`/design-discipline-fix` で修正する
- init・inspect・fix は、effort を medium にして実行する（xhigh でも、画面全体の直しは同じ物が挙がった）
- スキルの定義は `.claude/skills/design-discipline/`（コマンドは init / review / inspect / fix の4つ）。同じフォルダの `frontend-design` は配色・書体の判断層で、無いと design-discipline が動かないので消さない
- ボタンと入力の欄は、最初の画面から `src/components/` の共通の部品にして使う。画面に、ボタンの様式と `<input>` を直接書かない。字のリンク、閉じる印、ヘッダー、ロゴも同じ（画面ごとに書くと、あとで全部の画面を直す事になる）

## Constraints

- **next.config.js は CJS 必須** — ESM(.ts)だと Turbopack がパニックする
- **Tailwind v4 の `@theme` に hex 直書き禁止** — `var()` 参照でランタイムテーマ切替を実現
- **vitest は `pool: "forks"`** — MSYS/Windows で `threads` だとフレイキー
- テーマCSS変数は `src/app/globals.css` の `:root` と `[data-theme="..."]` で定義
- パスエイリアス: `@/*` → `src/*`
- docs/standards.md の命名規則に従うこと。
- ユーザーとのやり取り、ファイル内容: **日本語**
- ファイル名: **英語**
- console.log・エラーメッセージ: **英語**
- **絵文字禁止**（ソースコード・ドキュメント・シェルスクリプト）。ログ表示は `[INFO]` / `[WARN]` / `[ERROR]` 等のテキストラベルで代替
- **判定記号も禁止**（`◎ ○ ● △ ▲ × ✕ ✖ ✗ ✔ ✓ ★ ☆ ⭐`）
  - 表で優劣・可否を示すときは語で書く（`あり / なし`）。列に並ぶ語は全文字が違うものを選ぶ（`対応 / 非対応` は共通文字が多く見分けにくい）
  - 段階評価は `N/5` のように分母を書く
  - 対象外: 掛け算の `×`、矢印、em dash、注釈の `※`、罫線

## 仮の物

仮の物（仮の絵、仮の値、まだ無い機能の代わりに置いた物）は、置いた時に、この節に1行で書く（何が仮か、どのファイルか）。本物に替えたら、行を消す

- 仮の物そのものを、画面のレビューと採点の対象にしない。仮の物が原因の欠点は、そう書いて採点から外す（仮の物を直しても、本物に替えた時に決め直しになる）
- 仮の物から決まる値と部品を、作り込まない

## ドキュメント体制（SoT）

1つの情報は1か所だけに書く。ほかの場所からは、ファイル名で指す

| 情報 | 持つ場所 |
|---|---|
| 何を作るか（機能、画面、URL） | [docs/spec.md](docs/spec.md) |
| LP の設計 | [docs/spec/lp.md](docs/spec/lp.md) |
| スコア計算 | [docs/spec/scoring.md](docs/spec/scoring.md) |
| 実装計画 | [docs/plan.md](docs/plan.md) |
| デプロイ手順 | [docs/deploy.md](docs/deploy.md) |
| 命名規則、決まりの書き方、文書の文体 | [docs/standards.md](docs/standards.md) |
| セキュリティ対策 | [docs/security.md](docs/security.md) |
| 画面の文言の採点基準 | [docs/copy.md](docs/copy.md) |
| 写真と動画の形式・大きさ・読み込み方 | [docs/media.md](docs/media.md) |
| D1 の索引と SQL の決まり（D1 を使う製品だけが読む） | [docs/d1.md](docs/d1.md) |
| Google のサインインの設定の決まり（Google のサインインを使う製品だけが読む） | [docs/google-signin.md](docs/google-signin.md) |
| 見た目の決定（色、書体、余白、角丸、テーマ数） | `.design/declaration.md`（`/design-discipline-init` が作る。テンプレートには無い） |
| コマンド、構成、守る決まり | この CLAUDE.md |
| docs/ の文書の一覧 | [docs/README.md](docs/README.md) |

- 文書（docs/ の文書、CLAUDE.md、README.md、`.claude/` の文書）を書く・直すときは、docs/standards.md の「文書の文体」に従う。文書の書き方の決まりを足すときは、その節に足す
- 文書に書くファイルは、このリポの中のパスで指す（ほかのリポのパスは、このリポだけを開いた人と Claude には開けない）。このリポに無い文書に触れるときは、「このリポに置かない」とだけ書く

## 共通ルールを読む場面

次の文書は、セッションの開始時には読み込まれない。表の場面になったら、作業の前に読む。共通ルールの文書を足す・消すときは、この表と「ドキュメント体制（SoT）」の表を一緒に直す

| 場面 | 読む文書 |
|---|---|
| 文書（md）を書く・直す。守る決まりを足す。ファイルかフォルダに名前を付ける | docs/standards.md |
| 画面に出す文言を書く・直す | docs/copy.md |
| 写真か動画を画面に足す | docs/media.md |
| 外部のリソース（スクリプト、API、CDN、フォント、画像）を足す。デプロイの前 | docs/security.md |
| D1 の表の定義（`migrations/`）か SQL を足す・変える | docs/d1.md（足したあとの確かめ方も、この文書にある） |
| Google のサインインを足す。Google の側の設定（プロジェクト、同意画面、クライアント）を作る・変える | docs/google-signin.md |

次の2つは docs/security.md の決まりで、コードを書くたびに関係するので、ここにも書く

- 外部リンクには `rel="noopener noreferrer"` を付ける。`window.open` は第3引数に `noopener,noreferrer` を渡す
- 認証トークンなどの機密データを localStorage に保存しない

## 仕様の扱い

- 最初に `docs/spec.md` を読む。詳細は、spec.md と [docs/README.md](docs/README.md) からリンクで進む
- 実装の前に、その機能に関わる docs/ のファイルを読む
- 画面に出す固定文は、仕様の文を一字一句そのまま使う。文言を新しく書く・直すときは、docs/copy.md で採点してから見せる
- 写真か動画を `public/` に足すときは、docs/media.md の決まりで載せる。足したら `node scripts/check-media.mjs` を実行する。この検査は `npm run lint` に入れていない（`public/` に前からある PNG・JPEG・GIF で止まるため）。前からあるファイルの指摘は、足したファイルの指摘と分けて読む
- コードが仕様と食い違っていたら、コードを仕様に合わせる
- 仕様を変えるときは、変える前に案をユーザーに見せる。同意を得たら、docs/ を先に直してからコードを直す
