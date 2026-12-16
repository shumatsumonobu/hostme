# 写真と動画の決まり

製品に載せる写真と動画の、形式・大きさ・読み込み方の決まり。使う人の通信量と表示の速さを優先する。写真か動画を画面に足す人と Claude のセッションが、足す前に読む

何を写すか、絵の様式をどうそろえるかは `.claude/skills/design-discipline/rules/assets.md` が持つ。この文書は、できた素材をどの形で載せるかだけを持つ

## 形式と大きさ

| 素材 | 形式 | 大きさ |
|---|---|---|
| 写真 | WebP（品質は 80 から始める）か AVIF | 出す幅の2倍まで |
| 動画 | 音なしの MP4（H.264）か WebM | 幅 1280px まで |

- 新しく足す写真は WebP、動画は MP4 にする。AVIF と WebM は、もう使っている製品でそのまま使ってよい形式（AVIF は Safari 16.1 より前と Edge 121 より前で出ない）
- 写真は、載せる前に変えた物を `public/` に置き、`<img>` で出す。`next/image` の最適化は使わない（理由は「確かめた資料」の OpenNext の行）
- 品質 80 は出発の値。変えた物を 400% に拡大して、圧縮の崩れ（四角い模様、ふちのにじみ）が無いかを見る。崩れていれば、その1枚だけ品質を上げて変え直す
- 作ったままの元ファイル（PNG、音つきの動画）は `public/` に置かない
- 1ファイルは 25 MiB まで（Cloudflare Workers の静的アセットの上限）

形式・大きさ・元ファイルの置き場は、`npm run lint` が流す `scripts/check-media.mjs` が `public/` を検査して、合わなければ止める。WebP にできないファイル（投稿先やブラウザが PNG・JPEG・ICO を求める物）は、そのスクリプトの `ALLOWED` に理由と一緒に足す。検査が見ない所（品質、出す幅、音の有無、読み込み方）は、この文書を読んで守る

## 読み込み方

| 対象 | 決まり |
|---|---|
| 最初の画面に見える写真 | 遅延読み込みにしない |
| 最初の画面の外の写真 | `loading="lazy"` を付ける |
| 全部の写真 | `width` と `height` を書く |
| 自動で流す動画 | `autoplay loop muted playsinline` を付ける。その画面か状態が出るまで、`<video>` の要素を置かない |
| 押してから流す動画 | `preload="none"` と `poster`（止まっている間に出す1コマ。WebP）を付ける |

自動で流す動画は、`preload` を付けても読み込みが始まる。読み込みを遅らせる方法は、要素を置く時を遅らせる事だけ

## 出どころの記録

写真と動画ごとに、横に `{名前}.json` を置く（作ったモデルと頼んだ文、または見つけた場所とライセンス）。`.claude/skills/design-discipline/rules/assets.md` の検査が、このファイルの有無を数える。`.claude/skills/design-discipline/images/fetch.mjs` で作った素材には、同じ名前のファイルが付く

`docs/spec/wireframes/assets/` に素材がある製品は、その直下の WebP・MP4 と `{名前}.json` を使う。`original/` の中（作ったままのファイル）は使わない

`public/` に置いたファイルは、だれでも URL で開ける。`{名前}.json` を `public/` に置くと、頼んだ文も公開される

## 確かめた資料

確かめた日はどれも 2026-12-16

| 決まり | 資料 | 書かれていた事 |
|---|---|---|
| 写真は WebP か AVIF | MDN の [Image file type and format guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types) | WebP の対応は Chrome、Edge、Firefox、Opera、Safari。AVIF は Chrome 85、Edge 121、Opera 71、Firefox 93、Safari 16.1 からで、WebP・JPEG・PNG の代わりを `<picture>` で添えるよう書かれている |
| `next/image` の最適化を使わない | [OpenNext](https://opennext.js.org/cloudflare/howtos/image) の Image Optimization のページ | "To enable image optimization, you must either define an image binding or use a custom loader." と "Image optimization can incur additional costs."。どちらも設定しないときの動きは書かれていない |
| 1ファイル 25 MiB まで | [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/) の Limits のページ | Static Assets の Individual file size が 25 MiB。Files per Worker version は無料 20,000、有料 100,000 |
| 最初の画面の写真を遅延読み込みにしない。幅と高さを書く | web.dev の [Browser-level image lazy loading for the web](https://web.dev/articles/browser-level-image-lazy-loading) | "Don't lazy-load images that are likely to be in-viewport when the page loads, especially LCP images." と "we recommend adding `width` and `height` attributes to all `<img>` tags." |
| 動画は MP4（H.264）か WebM | web.dev の [Video performance](https://web.dev/learn/performance/video-performance) と、MDN の [Media container formats](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Containers) | web.dev に "Since all modern browsers support the H.264 codec, MP4 can be used as the fallback for legacy browsers."。MDN の一覧は、MP4 と WebM のどちらも対応を "All browsers" としている（Safari の版の記載は無い） |
| 自動で流す動画は、要素を置くまで読み込まれない形にする | MDN の [video 要素](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video) と、web.dev の Video performance | "The `autoplay` attribute has precedence over `preload`." と "`<video>` elements with the autoplay attribute specified begin downloading immediately, even if they are located outside of the initial viewport." |
| 押してから流す動画に `preload="none"` と `poster` | web.dev の Video performance | "Using a poster attribute along with preload="none" or preload="metadata" can already avoid downloading the video by default" |

入れなかった物

- WebP と AVIF、MP4 と WebM の大きさの比べ: 測っていない。新しく足す素材を WebP と MP4 にしているのは、作る道具がその形で書き出すため
- 重さの上限の数字（1枚あたりの KB）: 根拠にできる数字が無い

WebP の品質 80 の実測: 生成した写真 32 枚（1024 × 1024、1376 × 768、768 × 1376 の PNG）で、合計 49.7 MB が 3.26 MB になった（1回）。動画は 1280 × 720・8 秒の1本で、3.1 MB が 0.85 MB になった（音を外し、H.264 の CRF 28。1回）
