// 퍼즐 13개의 조작 화면. build(답을 보내는 함수) → 화면 조각
"use strict";
const h = (tag, at, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(at || {})) { if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v); }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
};
const PZ = {
  seq(d, send) {
    let a = []; const tray = h("p", { class: "tray" });
    const draw = () => { tray.replaceChildren(...(a.length ? a.map((x) => h("b", {}, x)) : ["아직 누르지 않았다"])); };
    const reset = () => { a = []; draw(); };
    draw();
    return [tray, h("div", { class: "row" }, d.opts.map((x, i) => h("button", { onclick() {
      if (d.once && a.includes(x)) return;
      if (d.bell) FX.bell(i); else FX.click();
      a.push(x); draw();
      if (x === d.trap || a.length === d.len) { const b = a; setTimeout(() => { reset(); send(b); }, d.bell ? 650 : 300); a = []; }
    } }, x))), h("button", { onclick: reset }, "처음부터")];
  },
  dials(d, send) {
    const v = [0, 0, 0];
    return [h("div", { class: "dials" }, v.map((_, i) => {
      const o = h("output", {}, "0"), t = (n) => () => { v[i] = (v[i] + n + 10) % 10; o.textContent = v[i]; FX.click(); };
      return h("div", { class: "dial" }, h("button", { onclick: t(1), "aria-label": `${i + 1}번째 숫자 올리기` }, "▲"), o, h("button", { onclick: t(-1), "aria-label": `${i + 1}번째 숫자 내리기` }, "▼"));
    })), h("button", { class: "main", onclick: () => send([...v]) }, "당겨 본다")];
  },
  switch(d, send) {
    let on = []; const val = Object.fromEntries(d.opts), bar = h("i"), num = h("p", {}), row = h("div", { class: "row" });
    const sum = () => on.reduce((s, x) => s + val[x], 0);
    const draw = () => {
      bar.style.width = Math.min(100, sum() * 10) + "%"; num.textContent = `바늘 ${sum()} · 빨간 줄 ${d.goal}`;
      row.replaceChildren(...d.opts.map(([x, n]) => h("button", { "aria-pressed": String(on.includes(x)), onclick() {
        FX.click();
        if (on.includes(x)) { on = on.filter((y) => y !== x); draw(); return; }
        if (x === "다" && !on.includes("라")) { send(["다"]); return; }
        on.push(x); draw();
        if (sum() >= d.goal) { const a = on; on = []; setTimeout(() => { draw(); send(a); }, 500); }
      } }, `${x} (${n}) ${on.includes(x) ? "켜짐" : "꺼짐"}`)));
    };
    draw();
    return [h("div", { class: "gauge" }, bar, h("u", { style: `left:${d.goal * 10}%` })), num, row];
  },
  turn(d, send) {
    let dir = null, n = 1; const o = h("output", {}, "1바퀴"), go = h("button", { class: "main", disabled: true, onclick: () => send([dir, n]) }, "돌린다");
    const ds = ["왼쪽", "오른쪽"].map((x) => h("button", { "aria-pressed": "false", onclick() { dir = x; go.disabled = false; ds.forEach((b) => b.setAttribute("aria-pressed", String(b === this))); FX.click(); } }, x));
    const t = (k) => () => { n = Math.max(1, Math.min(12, n + k)); o.textContent = n + "바퀴"; FX.click(); };
    return [h("div", { class: "row" }, ds), h("div", { class: "dials" }, h("div", { class: "dial" }, h("button", { onclick: t(1), "aria-label": "한 바퀴 더" }, "▲"), o, h("button", { onclick: t(-1), "aria-label": "한 바퀴 덜" }, "▼"))), go];
  },
  assign(d, send) {
    const a = d.slots.map(() => null), box = h("div", { class: "stack" }), go = h("button", { class: "main", onclick: () => send([...a]) }, "이대로 놓는다");
    const draw = () => {
      go.disabled = a.includes(null);
      box.replaceChildren(...d.slots.map((s, i) => h("div", { class: "slot" }, h("h3", {}, s), h("div", { class: "row" }, d.opts.map((x) => h("button", { "aria-pressed": String(a[i] === x), onclick() {
        const j = a.indexOf(x); if (j >= 0) a[j] = null; if (j !== i) a[i] = x; FX.click(); draw();
      } }, x))))));
    };
    draw(); return [box, go];
  },
  pair(d, send) {
    const v = [null, null], go = h("button", { class: "main", disabled: true, onclick: () => send([...v]) }, "기록을 내민다");
    const col = (list, k) => { const bs = list.map((x, i) => h("button", { class: "pick", "aria-pressed": "false", onclick() { v[k] = i; bs.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i))); go.disabled = v.includes(null); FX.click(); } }, x)); return h("div", { class: "stack" }, bs); };
    return [h("h3", {}, "납땜왕의 말"), col(d.left, 0), h("h3", {}, "내밀 기록"), col(d.right, 1), go];
  },
  mail(d, send) {
    const v = [null, null, 1, 1], go = h("button", { class: "main", disabled: true, onclick: () => send([...v]) }, "찾기");
    const row = (list, k) => { const bs = list.map((x) => h("button", { "aria-pressed": "false", onclick() { v[k] = x; bs.forEach((b) => b.setAttribute("aria-pressed", String(b === this))); go.disabled = v.includes(null); FX.click(); } }, x)); return h("div", { class: "row" }, bs); };
    const num = (k, max, unit) => { const o = h("output", {}, "1" + unit), t = (n) => () => { v[k] = (v[k] - 1 + n + max) % max + 1; o.textContent = v[k] + unit; FX.click(); }; return h("div", { class: "dial" }, h("button", { onclick: t(1), "aria-label": unit + " 올리기" }, "▲"), o, h("button", { onclick: t(-1), "aria-label": unit + " 내리기" }, "▼")); };
    return [h("h3", {}, "보낸 사람"), row(d.names, 0), h("h3", {}, "날짜"), row(d.years, 1), h("div", { class: "dials" }, num(2, 12, "월"), num(3, 31, "일")), go];
  },
  grid(d, send) {
    let v = null; const say = h("p", {}, "서하가 안쪽에서 본 문. 못을 하나 고른다."), go = h("button", { class: "main", disabled: true, onclick: () => send([...v]) }, "여기에 문진을 붙이라고 한다"), bs = [];
    for (let r = d.rows; r >= 1; r--) for (let c = 1; c <= d.cols; c++) bs.push(h("button", { "aria-pressed": "false", "aria-label": `왼쪽에서 ${c}번째, 아래에서 ${r}번째 못`, onclick() {
      v = [c, r]; bs.forEach((b) => b.setAttribute("aria-pressed", String(b === this))); say.textContent = `왼쪽에서 ${c}번째, 아래에서 ${r}번째`; go.disabled = false; FX.click();
    } }));
    return [say, h("div", { class: "nails" }, bs), go];
  },
};
