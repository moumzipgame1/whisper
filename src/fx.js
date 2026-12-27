// 소리. 파일 없이 만든다: 물방울(귓속말), 종, 딸깍, 빗소리.
"use strict";
const FX = (() => {
  let ac = null, rain = null, on = true;
  const ctx = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { ac = null; } return ac; };
  function tone(f0, f1, dur, vol, type = "sine", when = 0) {
    if (!on || !ctx()) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  function setRain(v) { // 0~1
    if (!on) v = 0;
    if (!v && !rain) return;
    if (!ctx()) return;
    if (!rain) {
      const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 1100; g.gain.value = 0; s.connect(f).connect(g).connect(ac.destination); s.start(); rain = g;
    }
    rain.gain.setTargetAtTime(v * 0.035, ac.currentTime, 0.8);
  }
  return {
    set on(v) { on = v; if (!v && rain) rain.gain.value = 0; }, get on() { return on; },
    drop() { tone(520, 1250, 0.17, 0.2); tone(700, 1500, 0.1, 0.07, "sine", 0.12); },
    bell(n) { const f = [262, 392, 588][n]; tone(f, f, 1.6, 0.17); tone(f * 2.76, f * 2.76, 0.7, 0.04); },
    click() { tone(210, 120, 0.06, 0.09, "triangle"); },
    open() { tone(150, 90, 0.22, 0.18, "triangle"); tone(330, 330, 0.5, 0.05, "sine", 0.15); },
    bad() { tone(120, 70, 0.2, 0.16, "triangle"); },
    rain: setRain,
  };
})();
