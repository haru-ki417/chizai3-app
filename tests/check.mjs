// 問題データのテスト
// 使い方: node tests/check.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.error("  NG: " + msg); } };
const section = name => console.log("■ " + name);

// index.html に書いた順にデータを読み込む（app.js は画面を使うので、問題の一覧を作る部分だけ動かす）
const scripts = [...read("index.html").matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
ok(scripts.at(-1) === "js/app.js", "app.js が最後に読み込まれていない");
const app = read("js/app.js");
const head = app.slice(0, app.indexOf("// ---------- 保存 ----------"));
const ctx = vm.createContext({ console });
vm.runInContext(scripts.slice(0, -1).map(read).join("\n") + "\n" + head +
  "\n;globalThis.__ = {EXAM, FIELDS, TOPICS, TOPIC, Q, CASES, NUMS, SUMMARY, ITEMS, IT, KQ, JQ};", ctx);
const { EXAM, FIELDS, TOPICS, TOPIC, Q, CASES, NUMS, SUMMARY, ITEMS, IT, KQ, JQ } = ctx.__;
new vm.Script(app); // 画面のコードは文法だけ確かめる

section("試験");
ok(EXAM.base === "2026年9月1日", "法令基準日が 2026年9月1日 になっていない");

section("分野");
const ids = FIELDS.map(f => f.id);
ok(new Set(ids).size === ids.length, "分野の id が重複している");
ok(FIELDS.reduce((s, f) => s + f.m, 0) === 30, "学科の模擬試験の配分の合計が 30 問でない");
ok(FIELDS.reduce((s, f) => s + f.mj, 0) === 30, "実技の模擬試験の配分の合計が 30 問でない");
for (const f of FIELDS) {
  const k = KQ.filter(q => q.f === f.id && !q.n).length, j = JQ.filter(q => q.f === f.id).length;
  const cj = CASES.filter(c => c.f === f.id).reduce((s, c) => s + c.ids.length, 0);
  ok(k >= f.m * 2, `${f.id}: 学科の問題（${k}問）が模擬試験の配分 ${f.m} 問の2倍に足りない`);
  ok(cj >= f.mj * 2, `${f.id}: 実技の事例の設問（${cj}問）が模擬試験の配分 ${f.mj} 問の2倍に足りない`);
  console.log(`  ${f.name}：学科 ${k}問・実技 ${j}問`);
}

section(`出題範囲の項目 ${TOPICS.length} 個`);
const tids = TOPICS.map(t => t.id);
ok(new Set(tids).size === tids.length, "項目の id が重複している");
for (const t of TOPICS) {
  ok(ids.includes(t.f), `${t.id}: 分野 ${t.f} がない`);
  ok(Array.isArray(t.n) && t.n.length >= 3, `${t.id}: 要点が少ない`);
  const n = ITEMS.filter(q => q.t === t.id).length;
  ok(n >= 4, `${t.id}（${t.name}）: 問題が ${n} 問しかない`);
}

const bad = s => /undefined|NaN|null|\[object/.test(s);
section(`学科 ${KQ.length} 問（うち期間・数字ドリル ${NUMS.length} 問）`);
Q.forEach((q, i) => {
  const at = `学科 ${i + 1}（${q.q.slice(0, 24)}…）`;
  ok(TOPIC[q.t] !== undefined, `${at}: 項目 ${q.t} がない`);
  ok(Array.isArray(q.c) && q.c.length === 3, `${at}: 選択肢が3つでない（本番は3肢択一）`);
  ok(new Set(q.c).size === q.c.length, `${at}: 選択肢が重複している`);
  ok(q.a === undefined || (Number.isInteger(q.a) && q.a >= 0 && q.a < q.c.length), `${at}: 正解の番号が範囲外`);
  ok(q.q.trim() && q.e && q.e.trim().length >= 10, `${at}: 問題文か解説が空・短すぎる`);
  ok(!bad(q.q + q.c.join("") + q.e), `${at}: undefined などが混じっている`);
});

section(`実技 ${CASES.length} 事例・${JQ.length} 問`);
CASES.forEach((c, i) => {
  const at = `事例 ${i + 1}（${c.s.slice(0, 20)}…）`;
  ok(TOPIC[c.t] !== undefined, `${at}: 項目 ${c.t} がない`);
  ok(c.s.trim().length >= 20, `${at}: 事例文が短い`);
  ok(c.qs.length >= 2, `${at}: 設問が1つしかない`);
  c.qs.forEach((s, j) => {
    const sat = `${at} 設問${j + 1}`;
    ok(["ox", "c", "g"].includes(s.k), `${sat}: 種類 ${s.k} が不明`);
    ok(!s.t || TOPIC[s.t], `${sat}: 項目 ${s.t} がない`);
    if (s.k === "ox") ok(typeof s.o === "boolean" && !s.c, `${sat}: ○× の正解（o）がない`);
    if (s.k === "c") ok(Array.isArray(s.c) && s.c.length === 3 && new Set(s.c).size === 3, `${sat}: 3択の選択肢が3つでないか重複`);
    if (s.k === "g") ok(Array.isArray(s.c) && s.c.length >= 3 && new Set(s.c).size === s.c.length && s.q.includes("【　】"), `${sat}: 語群か空欄【　】がない`);
    ok(s.e && s.e.trim().length >= 10, `${sat}: 解説が空・短すぎる`);
    ok(!bad(s.q + (s.c || []).join("") + s.e), `${sat}: undefined などが混じっている`);
  });
  const oxs = c.qs.filter(s => s.k === "ox");
});
const ox = CASES.flatMap(c => c.qs).filter(s => s.k === "ox"), o = ox.filter(s => s.o).length;
console.log(`  ○× ${ox.length}問（○ ${o}・× ${ox.length - o}）`);
ok(o / ox.length > 0.35 && o / ox.length < 0.75, "○× の正解が片方に偏りすぎている");

section("成績のための id");
ok(new Set(ITEMS.map(q => q.id)).size === ITEMS.length, "問題の id が重複している（同じ問題文がある）");
ok(ITEMS.length === KQ.length + JQ.length && KQ.length === Q.length, "問題の一覧の数が合わない");
for (const q of JQ) ok(q.c[q.a] !== undefined, `${q.id}: 正解の選択肢がない`);

section("まとめ");
for (const k of ["term", "cmp", "law"]) ok(typeof SUMMARY[k] === "string" && SUMMARY[k].length > 200, `まとめ ${k} が空`);
ok(SUMMARY.law.includes(EXAM.base), "法改正のページに法令基準日が書かれていない");

section("オフライン用のファイル");
const sw = read("sw.js");
const files = [...sw.matchAll(/"\.\/([^"]*)"/g)].map(m => m[1]).filter(Boolean);
for (const p of files) ok(existsSync(join(root, p)), `sw.js の ${p} がない`);
for (const s of scripts) ok(files.includes(s), `sw.js に ${s} が入っていない（オフラインで開けない）`);
const manifest = JSON.parse(read("manifest.webmanifest"));
for (const ic of manifest.icons) ok(existsSync(join(root, ic.src)), `manifest の ${ic.src} がない`);
for (const m of read("index.html").matchAll(/(?:href|src)="([^"]+)"/g)) ok(existsSync(join(root, m[1])), `index.html の ${m[1]} がない`);

// 新しい版に切り替わるとき、自分の古い保存分だけを消し、ほかのアプリの保存分には触らない
{
  const on = {}, now = sw.match(/const CACHE = "([^"]+)"/)[1], old = now.replace(/v\d+$/, "v0"), store = new Set([now, old, "other-app-v1"]);
  new Function("self", "caches", sw)({ addEventListener: (k, f) => { on[k] = f; }, clients: { claim() {} } }, { keys: async () => [...store], delete: async k => store.delete(k) });
  let done; on.activate({ waitUntil: p => { done = p; } }); await done;
  ok(store.has(now) && store.has("other-app-v1") && !store.has(old), "sw.js：ほかのアプリの保存分を消しているか、自分の古い保存分が残っている");
}

console.log(failed ? `\n失敗 ${failed} 件` : "\nすべて OK");
process.exit(failed ? 1 : 0);
