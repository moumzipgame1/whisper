// src/story.txt(대사 + 진행 표시)를 게임이 읽는 명령 목록으로 바꾼다.
// 표시: @bg 그림번호 / @place 장소 / @time 시각 / @photo 그림번호 / @hub opt=안 봐도 되는 조사 go=나가는 단추
//       @endhub / @all(꼭 볼 것을 다 보면 나오는 글) / @after 아이템(그 아이템을 쓴 뒤에 나타나는 조사) / @end(갈래 끝) / @final
"use strict";
const NAME = "모래시계|늦은밤|서리|납땜왕|새벽라면|고양이발|112|유진|경찰|차문석|\\[시스템\\]";
const USE = {
  "구둣주걱을 장화에 쓰면": ["긴 구둣주걱", "장화"],
  "달빛 랜턴을 켜면": ["달빛 랜턴", "*"],
  "현관 깔개를 배치도에 놓으면": ["현관 깔개", "저택의 배치도"],
  "자외선 펜으로 7번 도면을 비추면": ["검수용 자외선 펜", "7번 도면 원본"],
};
const LOOKC = { "책장 안쪽을 조사하면": "책장 안쪽", "작업대를 조사하면": "작업대", "벽을 조사하면": "벽" };
const COND = {
  "6장에서 신고했으면": "report", "6장에서 신고하지 않았으면": "!report",
  "4장에서 모래시계의 사진을 조사했으면": "photo", "조사하지 않았으면": "!photo",
  "바뀐 도면이 있으면": "clue:바뀐 도면", "바뀐 도면이 없으면": "!clue:바뀐 도면",
  "위작 장부를 붙였으면": "att:위작 장부", "위작 장부도 붙였으면": "att:위작 장부", "읽지 않은 귓속말을 붙였으면": "att:읽지 않은 귓속말",
};
const strip = (s) => s.replace(/\s*\((유진 쪽|1장|7장|사진)\)/, "");
function speech(line) {
  const out = []; const re = new RegExp(`\\*\\*(${NAME}):?\\*\\* ?`, "g");
  let last = 0, who = null, m;
  const push = (t) => { t = t.trim(); if (t) out.push({ w: who, x: t }); };
  while ((m = re.exec(line))) { push(line.slice(last, m.index)); who = m[1].replace(/[[\]]/g, ""); last = re.lastIndex; }
  push(line.slice(last));
  return out;
}
module.exports = function compile(src) {
  const L = src.split("\n").filter(Boolean); let i = 0;
  const ops = [], puzzles = {}, chapters = [], endings = {}, items = {}, final = { rec: [], att: [], desc: {} };
  const fail = (m) => { throw new Error(`story.txt ${i + 1}번째 줄: ${m}\n${L[i]}`); };
  const emit = (o) => ops.push(o) - 1;
  const say = (line) => speech(line).forEach((p) => emit({ k: "say", ...p }));
  const isBlockCond = (l) => /^\*\*\[조건\]\*\* .+:$/.test(l);
  const inlineCond = (l) => l.match(/^\*\*\[조건\] (.+?):\*\* (.+)$/);
  const HEAD = /^#{2,3} /;
  const itemStart = (l) => /^\*\*\[조사\]/.test(l) || /^@(endhub|all|after|hub)/.test(l) || /^\*\*\[퍼즐\]/.test(l) ||
    (isBlockCond(l) && (USE[l.slice(9, -1)] || LOOKC[l.slice(9, -1)]));
  let puzzleNo = 0, lastPuzzle = null;

  function puzzle() {
    const m = L[i++].match(/^\*\*\[퍼즐\] (\d+)\. (.+?):\*\* (.+)$/); if (!m) fail("퍼즐");
    const p = { n: +m[1], name: m[2], ask: m[3], wrong: [], special: [], hints: [] };
    while (i < L.length) {
      let q;
      if ((q = L[i].match(/^\*\*\[정답\]\*\* (.+)$/))) p.answer = q[1];
      else if ((q = L[i].match(/^\*\*\[오답\]\*\* (.+)$/))) p.wrong = speech(q[1]);
      else if ((q = inlineCond(L[i]))) p.special.push({ when: q[1], lines: speech(q[2]) });
      else if ((q = L[i].match(/^\*\*\[힌트\]\*\* (.+)$/))) { p.hints = q[1].split(/[①②③]/).map((s) => s.trim()).filter(Boolean); i++; break; }
      else fail("퍼즐 안의 줄");
      i++;
    }
    puzzles[p.n] = p; puzzleNo = p.n; return p.n;
  }
  function choice() {
    const line = L[i++].replace("**[선택]** ", ""); const imp = line.startsWith("[중요]");
    const opts = line.replace("[중요] ", "").split(" / ");
    const op = { k: "choice", id: "c" + ops.length, opts, imp, to: [] }; const at = emit(op); const jumps = [];
    if (/어느 쪽을 골라도/.test(L[i])) { i++; op.to = opts.map(() => at + 1); return; }
    if (isBlockCond(L[i])) {
      while (isBlockCond(L[i])) { i++; op.to.push(ops.length); body((l) => isBlockCond(l) || l === "@end"); jumps.push(emit({ k: "jmp" })); }
      if (L[i] !== "@end") fail("@end 없음"); i++;
    } else {
      let q; while ((q = inlineCond(L[i])) && /고르면$/.test(q[1])) { op.to.push(ops.length); say(q[2]); jumps.push(emit({ k: "jmp" })); i++; }
    }
    if (op.to.length !== opts.length) fail("갈래 수가 다름");
    jumps.forEach((j) => (ops[j].to = ops.length));
  }
  function hub() {
    const a = L[i++]; const opt = (a.match(/opt=(.*?)(?= go=|$)/) || [, ""])[1].split(",").filter(Boolean);
    const go = (a.match(/go=(.+)$/) || [, "계속"])[1];
    const op = { k: "hub", id: "h" + ops.length, items: [], uses: [], all: null, puz: null, go }; emit(op);
    let after = null;
    while (true) {
      const l = L[i]; let q;
      if (l === "@endhub") { i++; break; }
      if (/^\*\*\[퍼즐\]/.test(l)) { op.puz = puzzle(); break; }
      if (l === "@all") { i++; op.all = ops.length; body(itemStart); emit({ k: "ret" }); continue; }
      if ((q = l.match(/^@after (.+)$/))) { after = q[1]; i++; continue; }
      if ((q = l.match(/^\*\*\[조사\] (.+?):\*\* ?(.*)$/))) {
        i++; const label = strip(q[1]); const pc = ops.length;
        if (q[2] !== "채팅으로 물으면 모래시계가 적어 준다.") say(q[2]);
        body(itemStart); emit({ k: "ret" }); op.items.push({ label, pc, end: ops.length - 1, opt: opt.includes(label), after });
        continue;
      }
      if (isBlockCond(l)) {
        const c = l.slice(9, -1); i++; const pc = ops.length; body(itemStart); emit({ k: "ret" });
        if (USE[c]) op.uses.push({ item: USE[c][0], target: USE[c][1], pc });
        else if (LOOKC[c]) op.items.push({ label: LOOKC[c], pc, end: ops.length - 1, opt: true, after });
        else fail("조건 " + c);
        continue;
      }
      if (HEAD.test(l) && !/독백/.test(l)) { i++; continue; }
      fail("조사 목록 안의 줄");
    }
    for (const o of opt) if (!op.items.some((t) => t.label === o)) fail("opt 이름 없음: " + o);
    for (const u of op.uses) if (u.target !== "*" && !op.items.some((t) => t.label === u.target)) fail("쓸 곳 없음: " + u.target);
    op.end = ops.length;
  }
  function body(stop) {
    while (i < L.length && !stop(L[i])) {
      const l = L[i]; let q;
      if (HEAD.test(l)) {
        if ((q = l.match(/^## (\d+)장\. (.+)$/))) { chapters.push({ n: +q[1], title: q[2], pc: emit({ k: "ch", n: +q[1], title: q[2] }) }); i++; }
        else if (/끝 독백/.test(l)) { i++; const lines = []; while (i < L.length && !HEAD.test(L[i])) lines.push(L[i++]); emit({ k: "chend", lines }); if (/^## 엔딩/.test(L[i] || "")) emit({ k: "goend" }); }
        else if ((q = l.match(/^### 엔딩 (\d)\. (.+?)( \(숨김\))?$/))) { if (Object.keys(endings).length) emit({ k: "fin" }); endings[q[1]] = { n: +q[1], title: q[2], hidden: !!q[3], pc: emit({ k: "ending", n: +q[1], title: q[2] }) }; emit({ k: "bg", v: String(15 + +q[1]) }); i++; }
        else i++;
        continue;
      }
      if (l === "@hub" || l.startsWith("@hub ")) { hub(); continue; }
      if (l === "@final") { finalBlock(); continue; }
      if ((q = l.match(/^@(bg|place|time|photo) (.+)$/))) { emit({ k: q[1], v: q[2] }); i++; continue; }
      if (l.startsWith("@")) fail("모르는 표시");
      if (l.startsWith("**[선택]**")) { choice(); continue; }
      if (isBlockCond(l)) {
        const c = COND[l.slice(9, -1)]; if (!c) fail("모르는 조건"); i++;
        const j = emit({ k: "if", c }); body((x) => x === "@end" || isBlockCond(x)); ops[j].to = ops.length; if (L[i] === "@end") i++; continue;
      }
      if ((q = inlineCond(l))) { const c = COND[q[1]]; if (!c) fail("모르는 조건"); const j = emit({ k: "if", c }); say(q[2]); ops[j].to = ops.length; i++; continue; }
      if ((q = l.match(/^\*\*\[아이템\] (.+?):\*\* (.+)$/))) { const n = strip(q[1]); items[n] = q[2]; emit({ k: "item", n, x: q[2] }); i++; continue; }
      if ((q = l.match(/^\*\*\[엔딩 단서\]\*\* (.+)$/))) { emit({ k: "clue", n: q[1] }); i++; continue; }
      if ((q = l.match(/^\*\*\[회수됨\]\*\* (.+)$/))) { emit({ k: "got", n: q[1] }); i++; continue; }
      if (/^\*\*\[퍼즐\]/.test(l)) fail("조사 목록 밖의 퍼즐");
      if (l === "똑.") { emit({ k: "drop" }); i++; continue; }
      say(l); i++;
    }
  }
  function finalBlock() {
    i++; let q;
    final.rec = L[i++].replace("**[선택]** [받는 사람] ", "").split(" / ");
    final.att = L[i++].split("얻은 것만 나온다: ")[1].split(", ");
    while ((q = L[i].match(/^\*\*\[조사\] (.+?):\*\* (.+)$/))) { final.desc[q[1]] = q[2]; i++; }
    final.ask = speech(L[i++])[0].x; emit({ k: "final" });
  }
  body(() => false); emit({ k: "fin" });
  return { ops, puzzles, chapters, endings, items, final };
};
if (require.main === module) {
  const s = module.exports(require("fs").readFileSync(__dirname + "/../src/story.txt", "utf8"));
  console.log(s.ops.length, "명령", Object.keys(s.puzzles).length, "퍼즐", s.chapters.length, "장", Object.keys(s.endings).length, "엔딩");
  for (const o of s.ops) if (o.k === "hub") console.log(o.id, "P" + o.puz, o.go, o.items.map((t) => (t.opt ? "~" : "") + t.label + (t.after ? "*" : "")).join(" | "), "//", o.uses.map((u) => u.item + "→" + u.target).join(), o.all ? "ALL" : "");
  const bad = s.ops.filter((o) => /\*\*|\[조|@/.test(JSON.stringify(o))); console.log("이상한 글", bad);
}
