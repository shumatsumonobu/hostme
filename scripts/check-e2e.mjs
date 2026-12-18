#!/usr/bin/env node
// 画面を実際に開いて確かめる（npm run check:e2e）
// 開発サーバーを起動し、PAGES の各ページを Chrome で開いて、次を確かめる
//   - 応答が 200
//   - <title> が空でない
//   - 読み込みに失敗したファイル（400 以上の応答）が無い
//   - コンソールのエラーと、捕まえていない例外が無い
// 画面を足したら PAGES に足す。ブラウザは手元の Chrome を使う（ダウンロードしない）
// 開発サーバーが起動中なら、そのサーバーを使う（Next.js は、同じフォルダで2つ目の開発サーバーを起動させない）
// ほかのサーバー（プレビューなど）を見る時と、起動中のサーバーの URL を Next.js が出さない版では、CHECK_E2E_URL に URL を渡す
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const PAGES = ["/","/diagnose","/about","/lp"];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// 起動中の開発サーバーがあると、next dev は「already running」の文と、そのサーバーの URL を出して終わる。
// URL の出し方は Next.js の版で違う（「existing server at {URL}」か、「- Local: {URL}」）
// 古い版は URL を出さず、「Unable to acquire lock」とだけ出す。その時は CHECK_E2E_URL で渡してもらう
const ALREADY_RUNNING = /Another next dev server is already running|Unable to acquire lock/;
const EXISTING_URL = /(?:existing server at|- Local:)\s+(http:\/\/localhost:\d+)/;
const START_TIMEOUT_MS = 120_000;
// 検査の対象から外す読み込み先。手元の開発サーバーでは、必ず失敗する物
//   - favicon.ico: ブラウザが自動で取りに行く。アイコンを置く前の段階で失敗しないようにする
//   - cloudflareinsights.com: Cloudflare Web Analytics の送信。localhost からの送信は CORS で拒否される
const IGNORED = ["/favicon.ico", "cloudflareinsights.com"];
const ignored = (text) => IGNORED.some((x) => text.includes(x));

function stopServer(child) {
  if (child.exitCode !== null) return;
  if (process.platform === "win32") {
    // next dev は子プロセスを持つ。木ごと終わらせる
    try {
      execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // もう終わっている
    }
  } else {
    child.kill("SIGTERM");
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// 開発サーバーを起動して、応答するまで待つ。返すのは、見る先の URL
async function startServer() {
  const port = await freePort();
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "-p", String(port)], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));

  const url = `http://localhost:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      const at = serverLog.search(ALREADY_RUNNING);
      const existing = at < 0 ? null : serverLog.slice(at).match(EXISTING_URL);
      if (existing) {
        console.log(`[check:e2e] using the dev server already running at ${existing[1]}`);
        return existing[1];
      }
      if (at >= 0) {
        throw new Error("a dev server is already running in this folder. Run again with CHECK_E2E_URL set to its URL (for example CHECK_E2E_URL=http://localhost:3000)");
      }
      throw new Error(`dev server exited with code ${server.exitCode}`);
    }
    try {
      const res = await fetch(url, { redirect: "manual" });
      if (res.status < 500) return url;
    } catch {
      // まだ起動していない
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`dev server did not start within ${START_TIMEOUT_MS / 1000}s`);
}

let server = null;
let serverLog = "";

const problems = [];
let browser;
try {
  const base = process.env.CHECK_E2E_URL?.replace(/\/$/, "") || (await startServer());
  try {
    browser = await chromium.launch({ channel: "chrome" });
  } catch (e) {
    throw new Error(`could not launch Chrome (install Google Chrome): ${e.message.split("\n")[0]}`);
  }
  for (const p of PAGES) {
    const page = await browser.newPage();
    const errors = [];
    page.on("console", (m) => {
      // 読み込みの失敗は、下の response で URL と一緒に記録する
      if (m.type() === "error" && !m.text().startsWith("Failed to load resource") && !ignored(m.text())) errors.push(`console: ${m.text()}`);
    });
    page.on("response", (r) => {
      if (r.status() >= 400 && !ignored(r.url())) errors.push(`failed to load: ${r.status()} ${r.url()}`);
    });
    page.on("pageerror", (e) => errors.push(`exception: ${e.message}`));
    const res = await page.goto(base + p, { waitUntil: "load", timeout: 60_000 });
    await page.waitForTimeout(1500);
    const status = res ? res.status() : 0;
    if (status !== 200) problems.push(`${p}: status ${status}`);
    const title = await page.title();
    if (!title.trim()) problems.push(`${p}: <title> is empty`);
    for (const e of errors) problems.push(`${p}: ${e}`);
    await page.close();
    console.log(`[check:e2e] ${p} status=${status} title="${title}" errors=${errors.length}`);
  }
} catch (e) {
  problems.push(e.message);
  if (serverLog) console.error(serverLog.split("\n").slice(-20).join("\n"));
} finally {
  if (browser) await browser.close();
  if (server) stopServer(server);
}

if (problems.length) {
  console.error(`[check:e2e] failed (${problems.length})`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log("[check:e2e] ok");
