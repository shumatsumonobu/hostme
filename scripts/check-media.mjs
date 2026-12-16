// public/ の写真と動画が docs/media.md の決まりに合っているかを検査する（npm run lint が流す）
//   node scripts/check-media.mjs
// 見るのは、形式（写真は WebP か SVG）、1ファイルの大きさ（25 MiB まで）、作ったままの元ファイルの置き場（original/）。
// 読み込み方（遅延読み込み、動画の要素を置く時）は機械で見きれないので、docs/media.md を読んで守る
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const MAX_BYTES = 25 * 1024 * 1024;
const RASTER_EXTS = [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".tif", ".tiff"];
// WebP にできないファイル（投稿先やブラウザが PNG・JPEG・ICO を求める物）は、public/ からの相対パスを、理由と一緒にここへ足す
// 例: "og.png", // SNS のカード。投稿先が PNG か JPEG を求める
const ALLOWED = [
  "favicon.ico",
];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}

const errors = [];
for (const file of walk(PUBLIC_DIR)) {
  const rel = path.relative(PUBLIC_DIR, file).split(path.sep).join("/");
  if (rel.split("/").includes("original")) errors.push(`${rel}: an original file is in public/. Keep only the exported WebP or MP4 here`);
  if (fs.statSync(file).size > MAX_BYTES) errors.push(`${rel}: larger than 25 MiB (the limit for one static asset on Cloudflare Workers)`);
  if (RASTER_EXTS.includes(path.extname(file).toLowerCase()) && !ALLOWED.includes(rel)) {
    errors.push(`${rel}: convert it to WebP, or add it to ALLOWED in scripts/check-media.mjs with the reason`);
  }
}

if (errors.length > 0) {
  for (const line of errors) console.error(`[ERROR] ${line}`);
  console.error(`[ERROR] ${errors.length} media file(s) break docs/media.md`);
  process.exit(1);
}
console.log("[INFO] public/ media files follow docs/media.md");
