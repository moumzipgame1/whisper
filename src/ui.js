// 화면: 진행기(Game)의 사건을 받아 그리고, 누른 것을 돌려준다.
"use strict";
(() => {
  const $ = (id) => document.getElementById(id), S = STORY;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // ---------- 저장 ----------
  const KEY = "whisper.v1";
  let D = {};
  try { D = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* 저장 불가 */ }
  D = Object.assign({ save: null, ch: {}, last: null, ends: {}, read: [], opt: {} }, D);
  D.opt = Object.assign({ sound: true, skip: false }, D.opt);
  if (D.ver !== STORY_VER) { // 글이 바뀌면 위치 번호가 달라지므로 이어하기는 지우고 엔딩 기록만 남긴다
    D.save = D.last = null; D.ch = {}; D.read = []; D.ver = STORY_VER;
  }
  const read = new Set(D.read);
  const write = () => { D.read = [...read]; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* 저장 불가 */ } };
  FX.on = D.opt.sound;

  // ---------- 그림 ---------- img/01.webp(또는 png, jpg)가 있으면 쓰고, 없으면 단색
  const TONE = { "01": "#1d3238", "02": "#2f3b3a", "03": "#25404a", "04": "#3a3b33", "05": "#1c2c33", "06": "#2a2e2b", "07": "#38352c", "08": "#43402f", "09": "#234043", "10": "#1f3a45", "11": "#45402f", "12": "#18262b", "13": "#262a28", "14": "#141c1f", "15": "#28404a", "16": "#5b6a55", "17": "#4a4d3c", "18": "#2c3f44", "19": "#4a4638", "20": "#222b2e", "21": "#2c363a", "22": "#22363d" };
  const pics = {};
  const probe = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(u); i.onerror = no; i.src = u; });
  const pic = (n) => pics[n] || (pics[n] = ["webp", "png", "jpg"].reduce((p, x) => p.catch(() => probe(`img/${n}.${x}`)), Promise.reject()).catch(() => null));
  function paint(el, n) { el.dataset.n = n; el.style.backgroundColor = TONE[n]; pic(n).then((u) => { if (el.dataset.n === n) el.style.backgroundImage = u ? `url("${u}")` : "none"; }); }
  const ITEMS = ["달빛 랜턴", "달빛 봉인지", "긴 구둣주걱", "자석 문진", "태엽 손잡이", "도면 원본", "검수용 자외선 펜", "현관 깔개", "경수의 수첩"];
  function itemPic(n) {
    const el = h("span", { class: "pic" }), i = ITEMS.indexOf(n);
    if (i >= 0) { paint(el, "22"); el.style.backgroundPosition = `${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%`; }
    return el;
  }
  const map = () => h("div", { class: "map", role: "img", "aria-label": "여덟 칸이 이어진 배치도. 첫 칸 별, 셋째 칸 파도, 넷째 칸 잎, 마지막 칸은 까맣다" }, ["별", "", "파도", "잎", "", "", "", ""].map((x) => h("i", {}, x)));

  // ---------- 화면 조각 ----------
  const feed = $("feed"), acts = $("acts");
  let G = null, run = 0, tap = null, hub = null, aim = null, back = null;
  const VOICE = ["112", "유진", "경찰", "차문석"];
  let lastWho = null;
  function add(el) { feed.append(el); while (feed.children.length > 140) feed.firstChild.remove(); feed.scrollTop = feed.scrollHeight; return el; }
  function line(w, x) {
    let el;
    if (!w) el = h("p", { class: "nar" }, x);
    else if (w === "시스템") el = h("p", { class: "sys" }, x);
    else if (VOICE.includes(w)) el = h("p", { class: "voice" }, h("b", {}, w), x);
    else el = h("div", { class: `msg${w === "늦은밤" ? " me" : ""}${w === "납땜왕" ? " wang" : ""}${w === lastWho ? " run" : ""}` }, h("b", {}, w), h("span", {}, x));
    lastWho = w; return el;
  }
  function photo(n) {
    const el = h("div", { class: "photo", role: "img", "aria-label": "모래시계가 보낸 사진" }); paint(el, n);
    if (n === "06") el.append(h("small", {}, h("span", {}, "한울텔레콤"), h("span", { class: "sig" }, h("i"), h("i"), h("i"), h("i")), h("span", {}, "61%"), h("span", {}, "23:05")));
    return el;
  }
  function toast(t) { const p = h("p", {}, t); $("toasts").append(p); while ($("toasts").children.length > 3) $("toasts").firstChild.remove(); setTimeout(() => p.remove(), 2600); }
  function ring() { FX.drop(); const r = $("ring"); r.classList.remove("on"); void r.offsetWidth; r.classList.add("on"); }
  function setScene() {
    const s = G.s; paint($("art"), s.bg);
    const [day, t] = (s.time || " ").split(" ");
    $("clock").replaceChildren(h("small", {}, day), t || ""); $("place").textContent = s.place;
    FX.rain(["05", "12"].includes(s.bg) ? 1 : s.bg === "07" || s.bg === "08" ? 0.6 : 0);
  }
  const press = () => new Promise((r) => { tap = r; });
  const poke = () => { if (tap && $("sheet").hidden && $("card").hidden) { const t = tap; tap = null; t(); } };
  feed.addEventListener("click", poke);
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("sheet").hidden) closeSheet();
    else if ((e.key === " " || e.key === "Enter") && !e.target.closest("button,summary") && !e.repeat) { e.preventDefault(); poke(); }
  });

  // ---------- 진행 ----------
  async function pause(known) {
    if (["hub", "choice", "final"].includes(new Game(S, G.s).step().k)) return; // 다음이 고르는 화면이면 바로 보여 준다
    if (known && D.opt.skip) { await wait(12); return; }
    const m = add(h("p", { id: "more" }, "눌러서 계속"));
    await press(); m.remove();
  }
  function start(save) {
    const me = ++run; G = new Game(S, save); back = null;
    $("title").hidden = true; $("card").hidden = true; $("game").hidden = false; closeSheet();
    feed.replaceChildren(); acts.replaceChildren(); lastWho = null;
    if (save) for (const at of G.s.log.slice(-14)) add(line(S.ops[at].w, S.ops[at].x));
    setScene(); loop(me);
  }
  async function loop(me) {
    while (me === run) {
      const e = G.step(); D.save = G.snapshot();
      if (["choice", "hub", "ch", "chend", "final"].includes(e.k)) write();
      await show(e, me);
    }
  }
  async function show(e, me) {
    const live = () => me === run;
    if (e.k === "say") {
      const known = read.has(e.at), fast = known && D.opt.skip;
      if (!fast && ["모래시계", "납땜왕", "서리"].includes(e.w)) { const d = add(h("p", { class: "dots", "aria-hidden": "true" }, "···")); await wait(e.w === "납땜왕" ? 650 : 360); d.remove(); if (!live()) return; }
      add(line(e.w, e.x)); read.add(e.at); write(); await pause(known);
    } else if (e.k === "drop") { add(h("p", { class: "nar" }, "똑.")); lastWho = null; ring(); await pause(); }
    else if (e.k === "photo") { add(photo(e.v)); lastWho = null; }
    else if (["bg", "place", "time"].includes(e.k)) setScene();
    else if (e.k === "item") { toast(`${e.n} 얻음`); FX.click(); add(h("p", { class: "sys" }, `${e.n}. ${e.x}`)); lastWho = null; await pause(); }
    else if (e.k === "clue") { toast(`단서: ${e.n}`); }
    else if (e.k === "got") toast(`${e.n} 회수됨`);
    else if (e.k === "choice") {
      const i = await new Promise((r) => acts.replaceChildren(...e.opts.map((x, i) => h("button", { class: e.imp ? "say heavy" : "say", onclick: () => r(i) }, x)), (feed.scrollTop = 1e9, "")));
      if (!live()) return; acts.replaceChildren(); G.choose(i); lastWho = null;
    } else if (e.k === "hub") await doHub(e, live);
    else if (e.k === "ch") {
      D.ch[e.n] = D.save; write(); feed.replaceChildren(); lastWho = null;
      await card(false, h("p", { class: "warn", style: "text-align:start" }, `${e.n}장`), h("h2", {}, e.title), h("button", { class: "main" }, "시작"));
    } else if (e.k === "chend") {
      await card(false, ...e.lines.map((x, i) => h("p", { class: "nar", style: `animation-delay:${i * 0.7}s` }, x)), h("button", { class: "main" }, G.s.ch < 8 ? "다음 장으로" : "계속"));
    } else if (e.k === "final") await doFinal(live);
    else if (e.k === "ending") { D.save = null; COUNT.add(); feed.replaceChildren(); $("clock").textContent = ""; $("place").textContent = ""; }
    else if (e.k === "fin") {
      const n = G.s.end; D.ends[n] = D.ends[n] || Date.now(); D.save = null; write(); run++;
      const c = $("card"); $("game").hidden = true; FX.rain(0); c.className = "art"; c.hidden = false; const seen = Object.keys(D.ends).length;
      c.replaceChildren(h("h2", {}, S.endings[n].title), h("p", { class: "nar" }, ENDING_BOOK[n][1]), h("p", { class: "warn", style: "text-align:start" }, `엔딩 ${seen} / 6`),
        h("button", { class: "main", onclick: () => start(D.last) }, "마지막 귓속말을 다시 쓴다"), h("button", { onclick: openBook }, "엔딩 도감"), h("button", { onclick: toTitle }, "시작 화면으로"));
    }
    // 끊긴 흐름은 loop 가 스스로 멈춘다
  }
  function card(art, ...kids) {
    const c = $("card"); c.className = art ? "art" : ""; c.replaceChildren(...kids); c.hidden = false; c.scrollTop = 0;
    return new Promise((r) => { const b = c.querySelector("button"); b.onclick = () => { c.hidden = true; r(); }; b.focus({ preventScroll: true }); });
  }

  // ---------- 조사 ----------
  function doHub(v, live) {
    hub = v; aim = null;
    return new Promise((done) => {
      const end = () => { hub = null; acts.classList.remove("aim"); acts.replaceChildren(); if (live()) done(); };
      const draw = () => {
        acts.classList.toggle("aim", !!aim);
        const bs = v.items.map((t) => h("button", { class: t.seen ? "seen" : "new", onclick() {
          if (aim) { const it = aim; aim = null; if (G.use(it, t.label)) return end(); toast("여기에는 쓸 수 없다"); draw(); return; }
          G.look(t.label); lastWho = null; add(h("p", { class: "look" }, t.label)); end();
        } }, t.label));
        const head = aim ? h("p", {}, `${aim}, 어디에 쓸까?`) : v.waitUse ? h("p", {}, "가방에 여기서 쓸 만한 물건이 있다.") : null;
        const last = aim ? h("button", { class: "wide", onclick() { aim = null; draw(); } }, "그만둔다")
          : v.ready ? h("button", { class: "main wide", onclick() { if (v.puz) puzzle(v.puz, end); else { G.leave(); end(); } } }, v.puz ? S.puzzles[v.puz].name + " 풀기" : v.go) : null;
        acts.replaceChildren(...[head, ...bs, last].filter(Boolean)); feed.scrollTop = feed.scrollHeight;
      };
      hub.aim = (it) => { closeSheet(); if (G.use(it, "*")) return end(); aim = it; draw(); };
      draw();
    });
  }
  const para = (l) => h("p", {}, l.w ? h("b", {}, l.w + " ") : null, l.x);
  function puzzle(n, end) {
    const p = S.puzzles[n], d = PUZZLES[n], bad = h("div", { class: "bad", role: "status" }), hints = h("div", { class: "stack" });
    const send = (a) => {
      const w = G.solve(a);
      if (!w) { FX.open(); closeSheet(); lastWho = null; end(); return; }
      FX.bad(); bad.replaceChildren(...w.map(para)); bad.scrollIntoView({ block: "nearest" });
    };
    const drawHints = (open) => { const l = G.hint(open); if (open) { D.save = G.snapshot(); D.save.hint = { ...G.s.hint }; write(); } hints.replaceChildren(...l.map((x) => h("p", { class: "bad" }, x)), l.length < 3 ? h("button", { onclick: () => drawHints(true) }, l.length ? "다음 힌트" : "힌트 보기") : ""); };
    drawHints(false);
    const notes = h("details", {}, h("summary", {}, "알아낸 것 다시 보기"), G.notes().map((t) => h("p", {}, h("b", {}, t.label + " "), t.lines.map((l) => (l.x + " ")).join(""))));
    const log = d.log ? h("button", { onclick: () => openLog(() => puzzle(n, end)) }, "대화 기록 펼치기") : null;
    const note = n === 11 && G.s.bag.includes("경수의 수첩") ? h("details", {}, h("summary", {}, "경수의 수첩"), pages()) : null;
    sheet(p.name, h("p", {}, p.ask), PZ[d.kind](d, send), bad, notes, note, log, hints);
  }

  // ---------- 아래에서 올라오는 창 ----------
  function sheet(t, ...kids) { $("sheetT").textContent = t; $("sheetB").replaceChildren(...kids.flat().filter(Boolean)); $("sheet").hidden = $("veil").hidden = false; $("sheetB").scrollTop = 0; $("sheetX").focus({ preventScroll: true }); }
  function closeSheet() { $("sheet").hidden = $("veil").hidden = true; const b = back; back = null; if (b) b(); }
  $("sheetX").onclick = $("veil").onclick = closeSheet;
  const pages = () => S.ops.filter((o) => o.k === "hub").flatMap((o) => o.items.filter((t) => t.label.startsWith("수첩,") && G.s.f[G.key(o, t.label)]).map((t) => h("p", {}, h("b", {}, t.label.replace("수첩, ", "") + " "), G.lines(t).map((l) => l.x).join(" "))));
  function openBag() {
    const s = G.s, body = [];
    if (!s.bag.length) body.push(h("p", {}, "가방이 비어 있다."));
    for (const n of s.bag) body.push(h("button", { class: "item", onclick: () => openItem(n) }, itemPic(n), h("span", {}, n)));
    if (s.clues.length) body.push(h("h3", {}, "단서"), ...s.clues.map((n) => h("p", {}, h("b", {}, n), h("br"), S.final.desc[n])));
    sheet("가방", body);
  }
  function openItem(n) {
    sheet(n, h("div", { class: "item" }, itemPic(n), h("p", {}, S.items[n])), n === "저택의 배치도" ? map() : null, n === "경수의 수첩" ? h("div", { class: "stack" }, pages()) : null,
      hub ? h("button", { class: "main", onclick: () => hub.aim(n) }, "사용한다") : null, h("button", { onclick: openBag }, "가방으로"));
  }
  function openLog(then) {
    const rows = []; let ch = 0;
    const chOf = (at) => S.chapters.filter((c) => c.pc < at).pop().n;
    for (const at of G.s.log) {
      const o = S.ops[at]; if (!["모래시계", "늦은밤"].includes(o.w)) continue; const c = chOf(at);
      if (c < 2) continue; if (c !== ch) { ch = c; rows.push(h("h3", {}, `${c}장. ${S.chapters[c - 1].title}`)); }
      rows.push(h("p", { class: "logl" + (o.w === "늦은밤" ? " me" : "") }, h("b", {}, o.w), o.x));
    }
    sheet("대화 기록", rows.length ? rows : h("p", {}, "아직 남은 기록이 없다."));
    back = then || null; if (!then) $("sheetB").scrollTop = 1e9;
  }
  function openHint() {
    if (!hub || !hub.puz) return sheet("힌트", h("p", {}, hub ? "색이 밝은 곳을 하나씩 살펴보자." : "지금은 풀 것이 없다. 이야기를 계속 읽자."));
    if (!hub.ready) return sheet("힌트", h("p", {}, hub.waitUse ? "다 살펴보았다. 가방에서 물건을 골라 '사용한다'를 누르자." : "아직 살펴보지 않은 곳이 있다. 모두 보면 퍼즐과 힌트가 열린다."));
    const l = G.hint(false);
    const draw = (x) => sheet("힌트", x.map((t) => h("p", { class: "bad" }, t)), x.length < 3 ? h("button", { class: "main", onclick: () => draw(G.hint(true)) }, x.length ? "다음 힌트" : "첫 힌트 보기") : null);
    draw(l);
  }
  $("bar").onclick = (e) => { const m = e.target.dataset.m; if (m === "bag") openBag(); if (m === "log") openLog(); if (m === "hint") openHint(); };
  $("btnMenu").onclick = openMenu;
  function openMenu() {
    const tg = (k, name) => h("button", { "aria-pressed": String(D.opt[k]), class: "pick", onclick() { D.opt[k] = !D.opt[k]; if (k === "sound") { FX.on = D.opt.sound; setScene(); } write(); openMenu(); if (k === "skip") poke2(); } }, `${name}: ${D.opt[k] ? "켜짐" : "꺼짐"}`);
    sheet("설정", tg("sound", "소리"), tg("skip", "읽은 글 빨리 넘기기"), h("button", { onclick: toTitle }, "저장하고 시작 화면으로"));
  }
  const poke2 = () => { if (D.opt.skip && tap) { closeSheet(); poke(); } };

  // ---------- 마지막 귓속말 ----------
  function doFinal(live) {
    D.last = D.save; write();
    return new Promise((done) => {
      let to = null, att = []; const have = S.final.att.filter((n) => G.s.clues.includes(n));
      const names = ["모래시계", "납땜왕", "길드 전체"];
      const go = h("button", { class: "main" }, "봉인한다");
      const draw = () => {
        const who = S.final.rec.map((x, i) => h("button", { class: "pick", "aria-pressed": String(to === i), onclick() { to = i; FX.click(); draw(); } }, x, h("small", {}, S.final.desc[names[i]])));
        const rec = have.map((n) => h("button", { class: "pick", "aria-pressed": String(att.includes(n)), disabled: !att.includes(n) && att.length >= 3, onclick() { att = att.includes(n) ? att.filter((x) => x !== n) : [...att, n]; FX.click(); draw(); } }, n, h("small", {}, S.final.desc[n])));
        go.disabled = to === null;
        go.onclick = () => sheet("봉인 귓속말", h("div", { class: "paper" }, h("p", {}, `받는 사람: ${S.final.rec[to]}`), h("p", {}, `붙인 기록: ${att.join(", ") || "없음"}`)), h("p", {}, S.final.ask),
          h("button", { class: "main", onclick() { closeSheet(); ring(); acts.replaceChildren(); if (!live()) return; G.send(to, att); done(); } }, "보낸다"), h("button", { onclick: draw }, "다시 고른다"));
        const top = $("sheetB").scrollTop; sheet("봉인 귓속말", h("h3", {}, "받는 사람"), h("div", { class: "stack" }, who), h("h3", {}, `붙일 기록 (${att.length}/3)`), h("div", { class: "stack" }, rec), go); $("sheetB").scrollTop = top;
      };
      acts.replaceChildren(h("button", { class: "main wide", onclick: draw }, "봉인지를 펼친다"));
    });
  }

  // ---------- 시작 화면, 도감 ----------
  function toTitle() {
    run++; tap = null; hub = null; back = null; write(); closeSheet(); FX.rain(0);
    $("card").hidden = true; $("game").hidden = true; $("title").hidden = false; paint($("art"), "01"); $("btnCont").hidden = !D.save;
  }
  function openBook() {
    const seen = Object.keys(D.ends).length;
    const rows = Object.values(S.endings).map((e) => { const on = D.ends[e.n], p = h("span", { class: "pic" }); if (on) { paint(p, String(15 + e.n)); p.style.backgroundSize = "cover"; } return h("div", { class: "item" }, p, h("p", {}, on ? e.title : e.hidden ? "숨은 엔딩" : "아직 보지 못한 엔딩", h("small", {}, ENDING_BOOK[e.n][on ? 1 : 0]))); });
    const chs = S.chapters.filter((c) => D.ch[c.n]).map((c) => h("button", { onclick: () => start(D.ch[c.n]) }, `${c.n}장. ${c.title}`));
    sheet(`엔딩 도감 ${seen} / 6`, rows, chs.length ? h("h3", {}, "장 다시 하기") : null, chs, D.last && seen ? h("button", { onclick: () => start(D.last) }, "마지막 귓속말 다시 쓰기") : null);
  }
  $("btnGo").onclick = () => {
    if (!D.save) return start(null);
    sheet("처음부터 시작할까요?", h("p", {}, "이어하던 자리가 지워집니다. 엔딩 도감은 남습니다."), h("button", { class: "main", onclick: () => start(null) }, "처음부터 시작"), h("button", { onclick: closeSheet }, "취소"));
  };
  $("btnCont").onclick = () => start(D.save);
  $("btnBook").onclick = openBook;
  toTitle(); setTimeout(() => { if (!$("title").hidden) $("ring").classList.add("on"); }, 900);
  COUNT.get().then((n) => { if (n) $("count").textContent = `마지막 귓속말을 보낸 사람 ${n.toLocaleString()}명`; });
})();
