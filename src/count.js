// 마지막 귓속말을 보낸 사람 수 (Firebase, 다른 모음집 게임과 같은 프로젝트). 배포 주소에서만 켜지고, 안 되면 숫자만 안 보인다.
"use strict";
const COUNT = (() => {
  const P = "seryn-onboarding", KEY = "AIzaSyA8-MGweBNch69FOFpxgpK2CxsLuvaIfl4"; // 웹 API 키 (공개용)
  const on = location.hostname === "moumzipgame1.github.io";
  const doc = `projects/${P}/databases/(default)/documents`, base = "https://firestore.googleapis.com/v1/";
  return {
    async get() {
      if (!on) return null;
      try { const r = await fetch(`${base}${doc}/stats/whisper?key=${KEY}`); if (!r.ok) return null; const j = await r.json(); return Number(j.fields.n.integerValue) || null; } catch (e) { return null; }
    },
    async add() {
      if (!on) return;
      try { await fetch(`${base}${doc}:commit?key=${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ writes: [{ transform: { document: `${doc}/stats/whisper`, fieldTransforms: [{ fieldPath: "n", increment: { integerValue: "1" } }] } }] }) }); } catch (e) { /* 숫자만 안 오른다 */ }
    },
  };
})();
