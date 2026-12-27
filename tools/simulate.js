// 자동 검사: node tools/simulate.js [무작위 횟수] [확정대사.txt]
"use strict";
const fs = require("fs"), vm = require("vm");
const story = require("./compile.js")(fs.readFileSync(__dirname + "/../src/story.txt", "utf8"));
const { Game, PUZZLES, ENDING_BOOK } = require("../src/core.js");
const assert = (c, m) => { if (!c) { console.error("실패:", m); process.exitCode = 1; throw new Error(m); } };
const said = new Set(), seenEnd = {}, wrongSeen = new Set();
const rnd = (n) => Math.floor(Math.random() * n);
// 퍼즐 화면이 만들 수 있는 답을 아무거나 하나
function guess(n) {
  const d = PUZZLES[n], pick = (a) => a[rnd(a.length)];
  if (d.kind === "seq") return Array.from({ length: d.len }, () => pick(d.opts));
  if (d.kind === "dials") return [rnd(10), rnd(10), rnd(10)];
  if (d.kind === "switch") return ["가", "나"];
  if (d.kind === "turn") return [pick(["왼쪽", "오른쪽"]), 1 + rnd(9)];
  if (d.kind === "assign") return d.slots.map(() => pick(d.opts));
  if (d.kind === "pair") return [rnd(3), rnd(3)];
  if (d.kind === "mail") return [pick(d.names), pick(d.years), 11, 9];
  return [1 + rnd(6), 1 + rnd(5)];
}
function play(plan) { // plan: {report, thorough, to, att}
  let g = new Game(story), n = 0;
  for (;;) {
    assert(++n < 6000, "끝나지 않음 pc=" + g.s.pc);
    if (Math.random() < 0.03) g = new Game(story, JSON.parse(JSON.stringify(g.snapshot()))); // 저장하고 이어하기
    const e = g.step();
    if (e.k === "say") said.add(e.at);
    else if (e.k === "chend") said.add(e.at);
    else if (e.k === "choice") g.choose(e.imp ? (plan.report ? 0 : 1) : rnd(e.opts.length));
    else if (e.k === "hub") {
      const left = e.items.filter((t) => !t.seen && (plan.thorough || !t.opt || Math.random() < 0.2));
      const o = g.cur, u = o.uses.find((x) => g.s.bag.includes(x.item) && !g.s.f[g.key(o, "use " + x.item)] && (x.target === "*" || g.s.f[g.key(o, x.target)]));
      if (u) { assert(!g.use(u.item, "없는 곳") || u.target === "*", "아무 데나 써짐"); if (u.target !== "*") assert(g.use(u.item, u.target), "아이템 못 씀"); }
      else if (left.length) g.look(left[rnd(left.length)].label);
      else {
        assert(e.ready, "막힘 " + e.id + " " + JSON.stringify(e.items));
        if (e.puz) {
          const a = guess(e.puz);
          if (JSON.stringify(a) !== JSON.stringify(PUZZLES[e.puz].answer)) { const w = g.solve(a); assert(w && w.length, "오답 글 없음 " + e.puz); wrongSeen.add(e.puz); }
          else { g.solve(a); continue; }
          assert(g.solve(PUZZLES[e.puz].answer) === null, "정답이 안 맞음 " + e.puz);
        } else g.leave();
      }
    } else if (e.k === "final") {
      assert(g.s.bag.includes("달빛 봉인지"), "봉인지 없음");
      const have = story.final.att.filter((x) => g.s.clues.includes(x));
      assert(have.includes("도면 원본") && have.includes("읽지 않은 귓속말"), "꼭 있어야 할 단서 없음");
      const att = plan.att ? plan.att.filter((x) => have.includes(x)) : have.sort(() => Math.random() - 0.5).slice(0, rnd(4));
      g.send(plan.to ?? rnd(3), att);
    } else if (e.k === "fin") {
      seenEnd[g.s.end] = (seenEnd[g.s.end] || 0) + 1;
      assert(g.s.stack.length === 0, "조사 목록이 덜 닫힘");
      if (plan.thorough) assert(g.s.clues.length === 5, "단서 5개가 아님 " + g.s.clues);
      return g;
    }
  }
}
const [T, C, W, B, N] = ["도면 원본", "바뀐 도면", "읽지 않은 귓속말", "위작 장부", "벽의 글씨"];
// 엔딩 표: 받는 사람 × 단서 조합 × 신고 여부 전부
const all = [T, C, W, B, N]; let combos = 0;
for (const report of [true, false]) for (const to of [0, 1, 2]) for (let m = 0; m < 32; m++) {
  const att = all.filter((_, i) => m >> i & 1); if (att.length > 3) continue; combos++;
  const h = (...x) => x.every((y) => att.includes(y));
  const want = to === 1 && h(W, T, N) && report ? 1 : to === 2 && h(T, C, W) ? 2 : to === 2 ? 3 : to === 0 && h(T, C) ? 4 : to === 0 ? 5 : 6;
  const g = play({ report, thorough: true, to, att }); assert(g.s.end === want, `엔딩 ${want} 이어야 하는데 ${g.s.end}`);
}
const N0 = +process.argv[2] || 300;
for (let i = 0; i < N0; i++) play({ report: Math.random() < 0.5, thorough: Math.random() < 0.3 });
const all2 = story.ops.map((o, i) => [o, i]).filter(([o]) => o.k === "say" || o.k === "chend");
const miss = all2.filter(([, i]) => !said.has(i));
assert(!miss.length, "한 번도 나오지 않은 대사: " + miss.map(([o]) => o.x).join(" / "));
assert(Object.keys(seenEnd).length === 6 && Object.keys(ENDING_BOOK).length === 6, "엔딩 6개가 아님");
for (const [n, d] of Object.entries(PUZZLES)) { const p = story.puzzles[n]; assert(p && p.hints.length === 3 && p.wrong.length, "퍼즐 글 " + n); console.log(`퍼즐 ${n} ${p.name}: ${p.answer} = ${JSON.stringify(d.answer)}`); }
// 퍼즐의 특별 오답 글이 모두 나올 수 있는지
const sp = { 2: [[4, 7, 2]], 3: [["가", "나"], ["다"]], 4: [["등대"]], 7: [["오른쪽", 6], ["왼쪽", 2]], 8: [["종", "어항", "종"]], 11: [["31 배"]], 12: [["납땜왕", "작년", 11, 9]], 13: [[2, 4]] };
for (const n in story.puzzles) { const k = story.puzzles[n].special.length; assert(k === (sp[n] || []).length, "특별 오답 수 " + n); (sp[n] || []).forEach((a, i) => assert(PUZZLES[n].special(a) === i, "특별 오답 " + n)); }
console.log(`대사 ${all2.length}줄 모두 나옴, 엔딩 조합 ${combos}가지 확인, 무작위 ${N0}회, 엔딩별`, seenEnd);
// 확정 대사와 글자 비교
if (process.argv[3]) {
  const norm = (s) => s.replace(/\*\*/g, "").replace(/\s+/g, "");
  const doc = fs.readFileSync(process.argv[3], "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  const mine = new Set(fs.readFileSync(__dirname + "/../src/story.txt", "utf8").split("\n").map(norm));
  const a = doc.findIndex((l) => l.startsWith("## 1장")), b = doc.findIndex((l) => l.startsWith("## 엔딩 도감"));
  const lost = doc.slice(a, b).filter((l) => !mine.has(norm(l))); console.log("story.txt에 없는 확정 대사 줄:", lost);
  const text = norm(JSON.stringify(story).replace(/\\"/g, '"'));
  const parts = doc.slice(a, b).filter((l) => !/^#|^\||^\*\*\[(정답|선택|조건|힌트)/.test(l)).flatMap((l) => l.replace(/\*\*.+?\*\* ?/g, "\u0001").split("\u0001")).map((x) => norm(x)).filter(Boolean);
  console.log("게임 데이터에 없는 글:", parts.filter((p) => !text.includes(p)));
}
