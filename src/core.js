// 진행기. 화면을 전혀 모르며, step()이 다음 사건 하나를 돌려준다. (tools/simulate.js 도 이것을 그대로 쓴다)
"use strict";
class Game {
  constructor(story, save) {
    this.S = story;
    this.s = save ? JSON.parse(JSON.stringify(save)) : { pc: 0, stack: [], ch: 0, f: {}, bag: [], clues: [], log: [], att: [], to: null, hint: {}, bg: "02", place: "", time: "", end: 0 };
  }
  snapshot() { return this.mark || JSON.parse(JSON.stringify(this.s)); }
  cond(c) {
    if (c[0] === "!") return !this.cond(c.slice(1));
    if (c.startsWith("clue:")) return this.s.clues.includes(c.slice(5));
    if (c.startsWith("att:")) return this.s.att.includes(c.slice(4));
    return !!this.s.f[c];
  }
  step() {
    const s = this.s;
    for (;;) {
      const at = s.pc, o = this.S.ops[at];
      if (!["if", "jmp", "ret", "goend"].includes(o.k)) this.mark = JSON.parse(JSON.stringify(s));
      switch (o.k) {
        case "if": s.pc = this.cond(o.c) ? at + 1 : o.to; continue;
        case "jmp": s.pc = o.to; continue;
        case "ret": s.pc = s.stack.pop(); continue;
        case "goend": s.end = this.ending(); s.pc = this.S.endings[s.end].pc; continue;
        case "say": { const again = s.log.includes(at); if (!again) s.log.push(at); s.pc++; return { ...o, at, again }; }
        case "bg": case "place": case "time": s[o.k] = o.v; s.pc++; return { ...o };
        case "ch": s.ch = o.n; s.pc++; return { ...o };
        case "item": s.pc++; if (s.f["had:" + o.n]) continue; s.f["had:" + o.n] = 1; s.bag.push(o.n); return { ...o };
        case "clue": s.pc++; if (s.clues.includes(o.n)) continue; s.clues.push(o.n); return { ...o };
        case "got": s.pc++; if (!s.bag.includes(o.n)) continue; s.bag = s.bag.filter((n) => n !== o.n); return { ...o };
        case "hub": {
          const v = this.hub(o);
          if (o.all != null && !s.f[o.id + "all"] && v.items.length && this.looked(o)) { s.f[o.id + "all"] = 1; s.stack.push(at); s.pc = o.all; continue; }
          return { k: "hub", ...v };
        }
        case "ending": s.place = s.time = ""; s.pc++; return { ...o };
        case "choice": case "final": case "fin": return { ...o, at };
        default: s.pc++; return { ...o, at };
      }
    }
  }
  // ---- 조사 ----
  get cur() { return this.S.ops[this.s.pc]; }
  key(o, label) { return o.id + ":" + label; }
  looked(o) { return o.items.every((t) => t.opt || this.s.f[this.key(o, t.label)]); }
  used(o) { return o.uses.every((u) => this.s.f[this.key(o, "use " + u.item)]); }
  hub(o) {
    const f = this.s.f;
    const items = o.items.filter((t) => !t.after || f[this.key(o, "use " + t.after)]).map((t) => ({ label: t.label, seen: !!f[this.key(o, t.label)], opt: t.opt }));
    const ready = this.looked(o) && this.used(o);
    return { id: o.id, items, ready, puz: o.puz, go: o.go, waitUse: !this.used(o) && items.every((t) => t.seen || t.opt) };
  }
  look(label) {
    const o = this.cur, t = o.items.find((x) => x.label === label);
    this.s.f[this.key(o, label)] = 1;
    if (label === "모래시계의 사진") this.s.f.photo = 1;
    this.s.stack.push(this.s.pc); this.s.pc = t.pc;
  }
  // 이 조사 목록에서 이미 본 글 (퍼즐 화면의 '알아낸 것')
  notes() {
    const o = this.cur, out = [];
    for (const t of o.items) if (this.s.f[this.key(o, t.label)]) out.push({ label: t.label, lines: this.lines(t) });
    return out;
  }
  lines(t) { return this.S.ops.slice(t.pc, t.end).filter((x) => x.k === "say").map((x) => ({ w: x.w, x: x.x })); }
  use(item, target) { // 맞으면 true
    const o = this.cur; if (o.k !== "hub") return false;
    const u = o.uses.find((x) => x.item === item && (x.target === "*" || x.target === target));
    if (!u || this.s.f[this.key(o, "use " + item)]) return false;
    if (u.target !== "*" && !this.s.f[this.key(o, u.target)]) return false;
    this.s.f[this.key(o, "use " + item)] = 1;
    this.s.stack.push(this.s.pc); this.s.pc = u.pc; return true;
  }
  leave() { this.s.pc = this.cur.end; }
  // ---- 퍼즐 ---- 맞으면 null, 틀리면 보여 줄 글
  solve(ans) {
    const o = this.cur, p = this.S.puzzles[o.puz], d = PUZZLES[o.puz];
    if (JSON.stringify(ans) === JSON.stringify(d.answer)) { this.s.pc = o.end; return null; }
    const k = d.special ? d.special(ans) : -1;
    return k >= 0 ? p.special[k].lines : p.wrong;
  }
  hint(open) { const n = this.cur.puz; if (open) this.s.hint[n] = Math.min(3, (this.s.hint[n] || 0) + 1); return this.S.puzzles[n].hints.slice(0, this.s.hint[n] || 0); }
  choose(i) { const o = this.cur; if (o.imp) this.s.f.report = i === 0 ? 1 : 0; this.s.f[o.id] = i + 1; this.s.pc = o.to[i]; }
  // ---- 마지막 귓속말 ----
  send(to, att) { this.s.to = to; this.s.att = att.slice(0, 3); this.s.pc++; }
  ending() {
    const { to, att } = this.s, has = (...n) => n.every((x) => att.includes(x));
    if (to === 1) return has("읽지 않은 귓속말", "도면 원본", "벽의 글씨") && this.s.f.report ? 1 : 6;
    if (to === 2) return has("도면 원본", "바뀐 도면", "읽지 않은 귓속말") ? 2 : 3;
    return has("도면 원본", "바뀐 도면") ? 4 : 5;
  }
}

// 퍼즐 13개의 모양과 정답. 글(문제, 오답 글, 힌트)은 story.txt 에 있다.
// special(답) = story.txt 의 [조건] 몇 번째 글을 보여 줄지 (-1 이면 보통 오답 글)
const PUZZLES = {
  1: { kind: "seq", opts: ["상현", "하현", "보름", "그믐"], len: 4, answer: ["보름", "하현", "그믐", "상현"] },
  2: { kind: "dials", answer: [2, 7, 4], special: (a) => (a.join("") === "472" ? 0 : -1) },
  3: { kind: "switch", opts: [["가", 3], ["나", 4], ["다", 5], ["라", 2]], goal: 7, answer: ["라", "다"],
    special: (a) => (a.length === 2 && a.includes("가") && a.includes("나") ? 0 : a.includes("다") && (!a.includes("라") || a.indexOf("다") < a.indexOf("라")) ? 1 : -1) },
  4: { kind: "seq", opts: ["새", "등대", "배", "나무"], len: 3, trap: "등대", answer: ["새", "배", "나무"], special: (a) => (a.includes("등대") ? 0 : -1) },
  5: { kind: "seq", opts: ["빨강", "파랑", "노랑"], len: 4, bell: true, answer: ["빨강", "노랑", "파랑", "노랑"] },
  6: { kind: "dials", answer: [8, 5, 1] },
  7: { kind: "turn", answer: ["왼쪽", 6], special: (a) => (a[0] === "오른쪽" && a[1] === 6 ? 0 : a[0] === "왼쪽" && a[1] === 2 ? 1 : -1) },
  8: { kind: "assign", slots: ["별 방", "파도 방", "잎 방"], opts: ["침대", "커다란 그림", "어항", "멈춘 시계", "종"], answer: ["멈춘 시계", "커다란 그림", "종"], special: (a) => (a[1] === "어항" ? 0 : -1) },
  9: { kind: "pair", left: ["나는 그 집의 장치를 단 시공 기사입니다.", "모래시계라는 사람은 모르는 사람입니다.", "문이 열리면 신호가 옵니다."],
    right: ["벨 신호", "게시판 1쪽의 글, 2년 전 10월", "게시판 2쪽의 글, 2년 전 8월"], answer: [1, 2] },
  10: { kind: "seq", len: 5, once: true,
    opts: ["4번 종", "2번 계기판", "5번 톱니", "1번 숫자 자물쇠", "3번 눌리는 액자"], answer: ["1번 숫자 자물쇠", "2번 계기판", "3번 눌리는 액자", "4번 종", "5번 톱니"], log: true },
  11: { kind: "seq", opts: ["08 말", "12 새", "27 등대", "31 배", "33 항아리", "45 나무"], len: 3, answer: ["33 항아리", "27 등대", "08 말"], special: (a) => (a.includes("31 배") ? 0 : -1) },
  12: { kind: "mail", names: ["납땜대왕", "땜장이", "납땜왕2", "은빛납땜", "납땜왕"], years: ["올해", "작년", "2년 전"], answer: ["납땜왕", "2년 전", 11, 9],
    special: (a) => (a[0] === "납땜왕" && a[1] !== "2년 전" && a[2] === 11 && a[3] === 9 ? 0 : -1) },
  13: { kind: "grid", cols: 6, rows: 5, answer: [5, 4], special: (a) => (a[0] === 2 && a[1] === 4 ? 0 : -1) },
};
PUZZLES[8].log = true;
const ENDING_BOOK = { // 엔딩 도감: [잠겼을 때, 열렸을 때] (확정 대사의 표)
  1: ["물음에는 답해야 한다", "이경수 기사님께."],
  2: ["빈틈이 없으면 모두가 믿는다", "쉰두 명의 귓속말"],
  3: ["하나가 빠진 이야기", "게임에서 귀신을 만난 사람 이야기"],
  4: ["두 장을 나란히 놓으면", "우산 두 개"],
  5: ["믿으라고만 말하면", "비어 있는 맨 윗자리"],
  6: ["모자란 채로 말을 걸면", "손잡이는 필요 없습니다"],
};
if (typeof module !== "undefined") module.exports = { Game, PUZZLES, ENDING_BOOK };
