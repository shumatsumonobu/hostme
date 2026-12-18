// Claude Code の Stop フックから呼ぶ。Claude が作業を終える前に npm run check を実行し、
// 失敗したら 2 で終わって、結果を標準エラーに出す（Claude に差し戻され、Claude が直してから終わる）。
// コードに変更が無い時と、前に通った時から変更が無い時は、何もしない（会話のたびに待たせないため）。
// 差し戻したあと、ファイルが変わらないまま Claude がまた終わろうとした時は、止めない
// （頼まれた変更そのものが原因で、Claude が直さないと決めた時に、上限まで差し戻しを繰り返さないため）。
// 使い方: .claude/settings.json の hooks.Stop に、command が node、args が ["${CLAUDE_PROJECT_DIR}/scripts/check-stop.mjs"] のフックを書く
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
// 検査するのは、コードと設定の変更。文書（md）と .claude/ の変更では実行しない
const CODE = /^(src|scripts|public|migrations)\/|^[^/]+\.(ts|tsx|js|mjs|cjs|json|jsonc)$/;
const CACHE = join(ROOT, "node_modules", ".cache", "check-stop.json");
const TAIL_LINES = 60;

// 依存を入れていないリポでは検査できないので、何もしない
if (!existsSync(join(ROOT, "node_modules"))) process.exit(0);

const git = spawnSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: ROOT, encoding: "utf8" });
if (git.status !== 0) process.exit(0); // git のリポでない

const changed = git.stdout
  .split("\n")
  .filter(Boolean)
  .map((line) => line.slice(3).split(" -> ").pop().replace(/^"|"$/g, ""))
  .filter((file) => CODE.test(file));
if (changed.length === 0) process.exit(0);

// 変更したファイルの名前・大きさ・更新時刻から、今の状態の印を作る。前に通った時と同じなら実行しない
const stamp = createHash("sha256");
for (const file of changed.sort()) {
  const abs = join(ROOT, file);
  const st = existsSync(abs) ? statSync(abs) : null;
  stamp.update(`${file}:${st ? `${st.size}:${st.mtimeMs}` : "deleted"}\n`);
}
const digest = stamp.digest("hex");
let last = {};
try {
  last = JSON.parse(readFileSync(CACHE, "utf8"));
} catch {
  // 記録が無い・読めない時は、実行する
}
if (last.passed === digest) process.exit(0);
// 前に差し戻した時と同じ状態。もう1回は止めずに、人に知らせる文だけを出す
if (last.failed === digest) {
  process.stdout.write(
    JSON.stringify({ systemMessage: "npm run check is still failing and the files have not changed since the last stop. Stopping anyway." }),
  );
  process.exit(0);
}
const remember = (record) => {
  mkdirSync(join(ROOT, "node_modules", ".cache"), { recursive: true });
  writeFileSync(CACHE, JSON.stringify(record));
};

const run = spawnSync("npm", ["run", "-s", "check"], { cwd: ROOT, encoding: "utf8", shell: true });
if (run.status === 0) {
  remember({ passed: digest });
  process.exit(0);
}
remember({ failed: digest });

const output = `${run.stdout ?? ""}${run.stderr ?? ""}`.trimEnd().split("\n");
const tail = output.slice(-TAIL_LINES).join("\n");
process.stderr.write(
  `npm run check failed. Fix the errors below, then finish. (changed: ${changed.slice(0, 10).join(", ")})\n${tail}\n`,
);
process.exit(2);
