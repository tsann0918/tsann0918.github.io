/* =========================================================
   第二關：康康舞曲節拍打擊（js/slapGame.js 在第一關結束後呼叫）
   - 三隻青蛙從舞台深處沿著一條軌道跳過來，跳到「打擊線」那一刻要打：
       鈸青蛙（金）＝雙手從兩側合拍；大鼓青蛙（綠）＝手往下敲；小鼓青蛙（粉）＝手腕快速點一下
     滑鼠模式：鍵盤 J／K／L，或點畫面下方三顆按鈕
   - 音樂：奧芬巴哈《地獄中的奧菲歐》〈地獄加洛普〉（康康舞曲，1858，公共領域），網頁即時合成
       開頭引子「燈、燈、燈、燈」→ 主旋律 8 小節 × 2 遍
   - 判定用音訊時鐘（AudioContext.currentTime），不會越打越不準；鏡頭模式另外補償偵測延遲
   用法：
     const lv = createCancanLevel({ root, getAudio, mode, handLandmarker, video, swapHand, onEnd, onExit });
     lv.start();      // 先出現說明卡，幾秒後開始
     lv.stop();       // 中途離開
   onEnd(stats)：{ score, perfect, good, miss, wrong, extra, maxCombo, total, byType, meanAbsMs, ... }
   ========================================================= */

export const CANCAN_CONFIG = {
  SPEED: { camera: 0.7, click: 0.85 },          // 速度（1＝原速；鏡頭模式慢一點比較跟得上）
  STEP: 0.11,                                   // 原速時一個八分音符幾秒
  APPROACH: 2.2,                                // 青蛙從最遠跳到打擊線要幾秒
  WINDOW: { camera: [0.13, 0.25], click: [0.07, 0.14] },   // [完美, 不錯] 的時間誤差（秒）
  CAMERA_LATENCY: 0.09,                         // 鏡頭偵測比真實動作晚多少秒（判定時補回來）
  POINTS: { perfect: 300, good: 150 },
  INTRO_CARD_SECONDS: 6,                        // 開始前的說明卡顯示幾秒
  KEYS: ["J", "K", "L"],
  // 鏡頭手勢門檻（座標：畫面寬高都當 0～1；速度＝每秒移動多少個畫面）
  GESTURE: {
    CLAP_DIST: 0.22,        // 兩手掌心距離小於這個＝合起來
    CLAP_CLOSE_SPEED: 1.1,  // 合起來的速度要大於這個（避免慢慢靠近也算）
    CLAP_REARM: 0.34,       // 兩手要再張開到這個距離，才能算下一次合拍
    DOWN_SPEED: 1.5,        // 往下敲：掌心往下的速度
    DOWN_RATIO: 1.3,        // 往下的速度要是橫向的幾倍
    FLICK_SPEED: 11,        // 手腕點：手掌方向每秒轉幾弧度
    FLICK_MAX_MOVE: 1.0,    // 手腕點時，掌心本身移動要慢於這個（不然算揮手）
    COOLDOWN: 0.24          // 同一種動作兩次之間至少隔幾秒
  }
};

const KINDS = {
  cym:   { name: "鈸",   col: "#f2b632", size: 1.25, word: "鏘——", act: "雙手從兩側合拍", dec: 1.4, tone: 5600, mul: 1.05 },
  kick:  { name: "大鼓", col: "#c8fa6e", size: 1.05, word: "咚",   act: "手往下敲" },
  snare: { name: "小鼓", col: "#ff5fa2", size: 0.82, word: "答",   act: "手腕快速點一下" }
};
const ORDER = ["cym", "kick", "snare"];

// ---------- 樂譜（每格＝八分音符） ----------
const N = n => { const m = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[n[0]]; return 440 * Math.pow(2, (m + 12 * (+n[1] + 1) - 69) / 12); };
const b1 = [["C5", 0, 4], ["D5", 4, 1], ["F5", 5, 1], ["E5", 6, 1], ["D5", 7, 1]];
const b2 = [["G5", 0, 2], ["G5", 2, 2], ["G5", 4, 1], ["A5", 5, 1], ["E5", 6, 1], ["F5", 7, 1]];
const b3 = [["D5", 0, 2], ["D5", 2, 2], ["D5", 4, 1], ["F5", 5, 1], ["E5", 6, 1], ["D5", 7, 1]];
const b4 = ["C5", "C6", "B5", "A5", "G5", "F5", "E5", "D5"].map((n, i) => [n, i, 1]);
const b8 = [["C5", 0, 1], ["G5", 1, 1], ["D5", 2, 1], ["E5", 3, 1], ["C5", 4, 3]];
const THEME = [b1, b2, b3, b4, b1, b2, b3, b8].flatMap((b, i) => b.map(([n, p, l]) => ({ f: N(n), s: i * 8 + p, l })));
const INTRO = 24;                                            // 引子 3 小節
const INTRO_HITS_ALL = [0, 2, 4, 6, 8, 10, 12, 14];          // 「燈、燈、燈、燈」×2
const TUTTI = ["G2", "G3", "B4", "D5", "F5"];
const RUN = ["G4", "A4", "B4", "C5", "D5", "E5", "F5", "G5"].map((n, i) => ({ f: N(n), s: 16 + i, l: 1 }));
const MEL = [...INTRO_HITS_ALL.map(s => ({ s, l: 1.6, tutti: true })), ...RUN, ...[0, 64].flatMap(o => THEME.map(m => ({ ...m, s: m.s + INTRO + o })))];
const CH = { C: ["C3", "E4", "G4", "C5"], G: ["G2", "F4", "G4", "B4"] };
const HARM = ["C", "G", "C", "C", "G", "G", "C", "G", "C", "G", "C", "C", "G", "G", "C", "C"];
const TOTAL = INTRO + 128;                                   // 整首幾格

// 譜面：鏡頭模式比較疏（每個動作至少隔半小節），滑鼠／鍵盤模式比較密
function buildChart(mode) {
  const bars = fn => Array.from({ length: 8 }, (_, b) => fn(b)).flat();
  const accents = [0, 32, 60];
  let intro, cym, kick, snare;
  if (mode === "camera") {
    intro = [0, 4, 8, 12];
    cym = accents;
    kick = bars(b => [b * 8]).filter(s => !accents.includes(s));
    snare = bars(b => (b === 3 ? [28, 30] : [b * 8 + 4])).filter(s => !accents.includes(s));
  } else {
    intro = INTRO_HITS_ALL;
    cym = accents;
    kick = bars(b => [b * 8, b * 8 + 4]).filter(s => !accents.includes(s));
    snare = bars(b => (b === 3 ? [28, 29, 30, 31] : b === 7 ? [58] : [b * 8 + 2, b * 8 + 6]));
  }
  const notes = intro.map(s => ({ s, kind: "cym" }));
  for (const o of [0, 64]) {
    cym.forEach(s => notes.push({ s: s + INTRO + o, kind: "cym" }));
    kick.forEach(s => notes.push({ s: s + INTRO + o, kind: "kick" }));
    snare.forEach(s => notes.push({ s: s + INTRO + o, kind: "snare" }));
  }
  return notes.sort((a, b) => a.s - b.s).map((n, i) => ({ ...n, id: i, res: null }));
}

export function createCancanLevel(opts) {
  const C = CANCAN_CONFIG;
  const root = opts.root;
  root.innerHTML = `
    <canvas class="cc-canvas"></canvas>
    <div class="cc-hud">
      <div class="cc-pills"><span class="hud-pill">第二關　康康舞曲</span><span class="hud-pill hud-pill-lime cc-score">0</span><span class="hud-pill cc-combo">連擊 0</span></div>
      <button class="g-btn hud-exit cc-exit" type="button">離開 ×</button>
    </div>
    <div class="cc-progress"><span></span></div>
    <div class="cc-pads"></div>
    <div class="cc-card" role="dialog" aria-label="第二關說明">
      <p class="cc-card-cap">第二關</p>
      <h2 class="cc-card-title">康康舞曲：你是樂團的鈸手</h2>
      <p class="cc-card-lead">青蛙沿著軌道跳過來，跳到打擊線那一刻，照牠的樂器做動作。</p>
      <div class="cc-legend"></div>
      <button class="g-btn g-btn-dark cc-go" type="button">準備好了</button>
      <p class="cc-card-count"></p>
    </div>`;
  const cv = root.querySelector(".cc-canvas"), cx = cv.getContext("2d");
  const $ = s => root.querySelector(s);
  const mode = () => opts.mode();
  let W = 0, H = 0;
  const resize = () => { const r = root.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
  new ResizeObserver(resize).observe(root);

  // ---------- 聲音 ----------
  let ac = null, master = null, noise = null;
  function audio() {
    ac = opts.getAudio();
    if (!master || master.context !== ac) {
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master = ac.createGain(); master.gain.value = 0.75; master.connect(comp); comp.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
  }
  const env = (t, a, peak, dec, node) => { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); g.connect(node || master); return g; };
  const osc = (type, f, t, dur, g) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(g); o.start(t); o.stop(t + dur + 0.05); return o; };
  const nz = (t, dur, g, type, freq, q) => { const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.8; s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + dur + 0.05); };
  function melody(f, t, dur, vol = 1) {
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(master);
    osc("sawtooth", f, t, dur, env(t, 0.008, 0.14 * vol, dur * 0.95, lp)); osc("square", f * 1.003, t, dur, env(t, 0.008, 0.09 * vol, dur * 0.95, lp));
  }
  const chordHit = (names, t, bass) => bass ? osc("triangle", N(names[0]), t, 0.2, env(t, 0.005, 0.26, 0.2)) : names.slice(1).forEach(n => osc("triangle", N(n), t, 0.1, env(t, 0.004, 0.055, 0.1)));
  function inst(kind, t) {
    if (kind === "cym") {                   // 鈸：六個不和諧的金屬方波＋高頻雜訊
      const k = KINDS.cym;
      const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = k.tone * 0.55; hp.connect(master);
      const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = k.tone; bp.Q.value = 0.6; bp.connect(hp);
      const g = env(t, 0.002, 0.22, k.dec, bp);
      [205.3, 304.4, 369.6, 522.7, 540, 800].forEach(f => osc("square", f * k.mul * 1.7, t, k.dec, g));
      nz(t, k.dec, env(t, 0.001, 0.5, k.dec * 0.8, hp), "highpass", k.tone * 0.7);
    } else if (kind === "kick") {
      const o = osc("sine", 130, t, 0.35, env(t, 0.003, 0.9, 0.32)); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    } else {
      nz(t, 0.14, env(t, 0.002, 0.45, 0.13), "bandpass", 2400, 0.9); osc("triangle", 190, t, 0.09, env(t, 0.002, 0.3, 0.08));
    }
  }
  function blip(t, ok) { osc("sine", ok ? 1320 : 220, t, 0.08, env(t, 0.002, ok ? 0.05 : 0.08, 0.07)); }

  // ---------- 狀態 ----------
  let phase = "idle", t0 = 0, schedPos = 0, notes = [], fx = [], timer = 0, cardTimer = 0, raf = 0, endAt = 0;
  let st = null;
  const speed = () => C.SPEED[mode()] || 0.85;
  const STEP = () => C.STEP / speed();
  const nowT = () => (ac ? ac.currentTime - t0 : 0);
  const stepT = s => s * STEP();

  function resetStats() {
    st = { score: 0, perfect: 0, good: 0, miss: 0, wrong: 0, extra: 0, combo: 0, maxCombo: 0, total: notes.length, dts: [],
      byType: Object.fromEntries(ORDER.map(k => [k, { hit: 0, total: notes.filter(n => n.kind === k).length }])) };
    hud();
  }
  function hud() {
    $(".cc-score").textContent = st.score.toLocaleString("en-US");
    $(".cc-combo").textContent = `連擊 ${st.combo}`;
  }
  function schedule() {
    if (phase !== "play") return;
    const horizon = nowT() + 0.2;
    while (schedPos < TOTAL && stepT(schedPos) < horizon) {
      const s = schedPos, base = t0 + stepT(s);
      MEL.forEach(m => {
        if (m.s !== s) return;
        if (m.tutti) { TUTTI.forEach(n => melody(N(n), base, m.l * STEP(), 0.9)); osc("sine", N("G2") / 2, base, 0.3, env(base, 0.003, 0.5, 0.3)); }
        else melody(m.f, base, m.l * STEP() * 0.92);
      });
      if (s >= INTRO) { const q = (s - INTRO) % 4, ch = CH[HARM[Math.floor((s - INTRO) / 4) % 16]]; if (q === 0) chordHit(ch, base, true); if (q === 2) chordHit(ch, base, false); }
      schedPos++;
    }
    if (schedPos >= TOTAL && !endAt) endAt = stepT(TOTAL) + 1.2;
    if (endAt && nowT() > endAt) finish();
  }

  // ---------- 判定 ----------
  function judge(kind, at) {
    if (phase !== "play") return;
    inst(kind, ac.currentTime);
    const t = at - (mode() === "camera" ? C.CAMERA_LATENCY : 0);
    const [wp, wg] = C.WINDOW[mode()] || C.WINDOW.click;
    let best = null, wrong = null;
    for (const n of notes) {
      if (n.res) continue;
      const dt = t - stepT(n.s);
      if (Math.abs(dt) > wg) continue;
      if (n.kind === kind) { if (!best || Math.abs(dt) < Math.abs(best.dt)) best = { n, dt }; }
      else if (!wrong || Math.abs(dt) < Math.abs(wrong.dt)) wrong = { n, dt };
    }
    if (best) {
      const g = Math.abs(best.dt) <= wp ? "perfect" : "good";
      best.n.res = g; st[g]++; st.combo++; st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.byType[kind].hit++; st.dts.push(best.dt);
      const mult = Math.min(3, 1 + Math.floor(st.combo / 10) * 0.5);
      st.score += Math.round((C.POINTS[g] + 3 + Math.random() * 44) * mult);
      addFx(kind, g === "perfect" ? "完美" : "不錯");
    } else if (wrong) { st.wrong++; st.combo = 0; addFx(kind, "打錯了"); }
    else { st.extra++; addFx(kind, ""); }
    hud();
  }
  function checkMisses() {
    const t = nowT(), wg = (C.WINDOW[mode()] || C.WINDOW.click)[1];
    for (const n of notes) if (!n.res && t - stepT(n.s) > wg + (mode() === "camera" ? C.CAMERA_LATENCY : 0)) { n.res = "miss"; st.miss++; st.combo = 0; hud(); }
  }
  function addFx(kind, label) { fx.push({ kind, label, t: nowT() }); }

  // ---------- 鍵盤、按鈕 ----------
  const pads = $(".cc-pads");
  pads.innerHTML = ORDER.map((k, i) => `<button class="cc-pad" type="button" data-k="${k}"><span class="cc-dot" style="background:${KINDS[k].col}"></span>${KINDS[k].name}<small>${C.KEYS[i]}</small></button>`).join("");
  pads.querySelectorAll(".cc-pad").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); if (phase === "play") judge(b.dataset.k, nowT()); flashPad(b.dataset.k); }));
  function flashPad(k) { const b = pads.querySelector(`[data-k="${k}"]`); if (!b) return; b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 110); }
  const onKey = e => {
    if (phase === "card" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); begin(); return; }
    const i = C.KEYS.indexOf((e.key || "").toUpperCase());
    if (i < 0 || phase !== "play" || e.repeat) return;
    e.preventDefault(); judge(ORDER[i], nowT()); flashPad(ORDER[i]);
  };
  $(".cc-exit").addEventListener("click", () => { stop(); opts.onExit && opts.onExit(); });
  $(".cc-go").addEventListener("click", () => begin());

  // ---------- 鏡頭手勢 ----------
  const G = C.GESTURE;
  const hands = { left: null, right: null };
  let clapPrev = null, clapArmed = true, lastAct = { cym: -9, kick: -9, snare: -9 }, lastVT = -1;
  const palm = lm => { const ids = [0, 5, 9, 13, 17]; let x = 0, y = 0; ids.forEach(i => { x += lm[i].x; y += lm[i].y; }); return { x: 1 - x / 5, y: y / 5 }; };
  function detect() {
    const hl = opts.handLandmarker && opts.handLandmarker(), v = opts.video;
    if (!hl || !v || v.readyState < 2 || v.currentTime === lastVT) return;
    lastVT = v.currentTime;
    const now = performance.now() / 1000, at = nowT();
    const res = hl.detectForVideo(v, performance.now());
    const hd = res.handedness || res.handednesses || [];
    const seen = {};
    (res.landmarks || []).forEach((lm, i) => {
      let side = (hd[i]?.[0]?.categoryName || "Right") === "Left" ? "left" : "right";
      if (opts.swapHand) side = side === "left" ? "right" : "left";
      seen[side] = true;
      const p = palm(lm), ang = Math.atan2(lm[9].y - lm[0].y, lm[9].x - lm[0].x);
      const prev = hands[side];
      const h = { x: p.x, y: p.y, ang, t: now, vx: 0, vy: 0, va: 0 };
      if (prev) {
        const dt = Math.max(now - prev.t, 0.001);
        let da = ang - prev.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        h.vx = prev.vx * 0.4 + ((p.x - prev.x) / dt) * 0.6; h.vy = prev.vy * 0.4 + ((p.y - prev.y) / dt) * 0.6; h.va = prev.va * 0.4 + (da / dt) * 0.6;
      }
      hands[side] = h;
    });
    ["left", "right"].forEach(s => { if (!seen[s]) hands[s] = null; });
    const fire = (kind) => { if (now - lastAct[kind] < G.COOLDOWN) return false; lastAct[kind] = now; judge(kind, at); return true; };
    // 1. 合拍（兩手）
    let clapped = false;
    if (hands.left && hands.right) {
      const d = Math.hypot((hands.left.x - hands.right.x) * 1.78, hands.left.y - hands.right.y);
      if (clapPrev) {
        const close = (clapPrev.d - d) / Math.max(now - clapPrev.t, 0.001);
        if (clapArmed && d < G.CLAP_DIST && close > G.CLAP_CLOSE_SPEED) { clapped = fire("cym"); clapArmed = false; }
      }
      if (d > G.CLAP_REARM) clapArmed = true;
      clapPrev = { d, t: now };
    } else clapPrev = null;
    if (clapped) return;
    // 2. 往下敲、3. 手腕點（單手）
    for (const s of ["left", "right"]) {
      const h = hands[s]; if (!h) continue;
      const sp = Math.hypot(h.vx * 1.78, h.vy);
      if (h.vy > G.DOWN_SPEED && h.vy > Math.abs(h.vx * 1.78) * G.DOWN_RATIO) { if (fire("kick")) return; }
      else if (Math.abs(h.va) > G.FLICK_SPEED && sp < G.FLICK_MAX_MOVE) { if (fire("snare")) return; }
    }
  }

  // ---------- 畫面 ----------
  function proj(d) { const sc = 1 / (1 + d * 3.2), hz = H * 0.2, jy = H * 0.76; return { sc, y: hz + (jy - hz) * sc }; }
  function frog(x, y, s, col, squash) {
    cx.save(); cx.translate(x, y); cx.scale(1 + squash * 0.25, 1 - squash * 0.3);
    cx.beginPath(); cx.ellipse(0, 0, 0.87 * s, 0.69 * s, 0, 0, Math.PI * 2);
    cx.moveTo(-0.08 * s, -0.51 * s); cx.arc(-0.4 * s, -0.51 * s, 0.32 * s, 0, Math.PI * 2);
    cx.moveTo(0.72 * s, -0.51 * s); cx.arc(0.4 * s, -0.51 * s, 0.32 * s, 0, Math.PI * 2);
    const g = cx.createLinearGradient(0, -s, 0, s * 0.7); g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, col); g.addColorStop(1, col);
    cx.fillStyle = g; cx.fill(); cx.lineWidth = Math.max(1, s * 0.03); cx.strokeStyle = "#111"; cx.stroke();
    for (const ex of [-0.4, 0.4]) { cx.beginPath(); cx.arc(ex * s, -0.55 * s, 0.13 * s, 0, Math.PI * 2); cx.fillStyle = "#fff"; cx.fill(); cx.stroke(); cx.beginPath(); cx.arc(ex * s, -0.55 * s, 0.05 * s, 0, Math.PI * 2); cx.fillStyle = "#111"; cx.fill(); }
    cx.beginPath(); cx.moveTo(-0.24 * s, -0.36 * s); cx.quadraticCurveTo(-0.08 * s, -0.34 * s, 0, -0.2 * s); cx.quadraticCurveTo(0.08 * s, -0.34 * s, 0.24 * s, -0.36 * s);
    cx.lineWidth = Math.max(1, s * 0.035); cx.lineCap = "round"; cx.stroke(); cx.restore();
  }
  function instrument(kind, x, y, s) {
    cx.save(); cx.translate(x, y); cx.lineWidth = Math.max(1, s * 0.025); cx.strokeStyle = "#111";
    if (kind === "cym") {
      const r = s * 0.78;
      for (const dx of [-1, 1]) { cx.save(); cx.translate(dx * s * 0.95, -s * 0.2); cx.rotate(dx * 0.35); cx.beginPath(); cx.ellipse(0, 0, r * 0.32, r, 0, 0, Math.PI * 2); const g = cx.createLinearGradient(-r * 0.3, -r, r * 0.3, r); g.addColorStop(0, "#fff6cf"); g.addColorStop(1, "#d7a11c"); cx.fillStyle = g; cx.fill(); cx.stroke(); cx.restore(); }
    } else if (kind === "kick") {
      cx.beginPath(); cx.arc(0, -s * 0.1, s * 0.95, 0, Math.PI * 2); cx.fillStyle = "#fff"; cx.fill(); cx.save(); cx.lineWidth = s * 0.12; cx.strokeStyle = "#8fd13a"; cx.stroke(); cx.restore(); cx.stroke();
    } else {
      cx.beginPath(); cx.rect(-s * 0.7, -s * 0.02, s * 1.4, s * 0.55); cx.fillStyle = "#fff"; cx.fill(); cx.stroke();
      cx.beginPath(); for (let i = -3; i <= 3; i++) { cx.moveTo(i * s * 0.2, -s * 0.02); cx.lineTo(i * s * 0.2 + s * 0.1, s * 0.53); } cx.strokeStyle = "#ff5fa2"; cx.stroke();
    }
    cx.restore();
  }
  function draw() {
    raf = requestAnimationFrame(draw);
    if (!W) return;
    if (phase === "play") { if (mode() === "camera") detect(); checkMisses(); }
    cx.clearRect(0, 0, W, H);
    // 背景：鏡頭模式畫鏡像的鏡頭畫面（暗一點），滑鼠模式是深色底
    cx.fillStyle = "#141414"; cx.fillRect(0, 0, W, H);
    const v = opts.video;
    if (mode() === "camera" && v && v.readyState >= 2) {
      const vr = v.videoWidth / v.videoHeight || 16 / 9, rr = W / H; let dw = W, dh = H;
      if (vr > rr) dw = H * vr; else dh = W / vr;
      cx.save(); cx.globalAlpha = 0.35; cx.translate(W / 2, H / 2); cx.scale(-1, 1); cx.drawImage(v, -dw / 2, -dh / 2, dw, dh); cx.restore();
    }
    const cxm = W / 2, hz = H * 0.2, jy = H * 0.76, nearW = Math.min(W * 0.62, 640), farW = nearW * 0.18;
    cx.beginPath(); cx.moveTo(cxm - farW / 2, hz); cx.lineTo(cxm + farW / 2, hz); cx.lineTo(cxm + nearW / 2 * 1.3, H); cx.lineTo(cxm - nearW / 2 * 1.3, H); cx.closePath();
    const fl = cx.createLinearGradient(0, hz, 0, H); fl.addColorStop(0, "rgba(200,250,110,.06)"); fl.addColorStop(1, "rgba(200,250,110,.4)"); cx.fillStyle = fl; cx.fill();
    cx.strokeStyle = "rgba(200,250,110,.8)"; cx.lineWidth = 1; cx.stroke();
    const t = nowT(), stp = STEP();
    if (phase === "play") for (let k = 0; k < 14; k++) {             // 拍子線
      const tb = (Math.floor(t / (stp * 2)) + k) * stp * 2, d = (tb - t) / C.APPROACH; if (d < 0 || d > 1) continue;
      const p = proj(d), w = farW + (nearW - farW) * ((p.y - hz) / (jy - hz));
      cx.beginPath(); cx.moveTo(cxm - w / 2, p.y); cx.lineTo(cxm + w / 2, p.y); cx.strokeStyle = "rgba(255,255,255,.12)"; cx.stroke();
    }
    cx.beginPath(); cx.moveTo(cxm - nearW / 2, jy); cx.lineTo(cxm + nearW / 2, jy); cx.lineWidth = 4; cx.strokeStyle = "#c8fa6e"; cx.stroke(); cx.lineWidth = 1;
    cx.font = "700 14px 'ZevHeiTC-N Web','Noto Sans TC',sans-serif"; cx.fillStyle = "#c8fa6e"; cx.textAlign = "left"; cx.fillText("打擊線", cxm + nearW / 2 + 10, jy + 5);
    const list = [];
    if (phase === "play") for (const n of notes) { const d = (stepT(n.s) - t) / C.APPROACH; if (d > 1 || d < -0.35) continue; if (n.res && n.res !== "miss") continue; list.push({ n, d }); }
    list.sort((a, b) => b.d - a.d);
    const base = Math.min(W, H) * 0.1;
    for (const it of list) {
      const k = KINDS[it.n.kind], dd = Math.max(0, it.d), p = proj(dd), s = base * k.size * p.sc;
      const hop = dd > 0 ? Math.abs(Math.sin(dd * Math.PI * 6)) * s * 0.5 : 0;
      const y = p.y - hop + (it.d < 0 ? -it.d * H * 0.4 : 0);
      cx.globalAlpha = it.d < 0 ? Math.max(0, 1 + it.d * 3) : 1;
      instrument(it.n.kind, cxm, y - s * 0.15, s); frog(cxm, y, s, k.col, 0); cx.globalAlpha = 1;
    }
    fx = fx.filter(f => t - f.t < 0.8);
    for (const f of fx) {
      const a = (t - f.t) / 0.8, k = KINDS[f.kind], s = base * k.size;
      cx.globalAlpha = 1 - a;
      cx.beginPath(); cx.arc(cxm, jy - s * 0.2, s * (1.1 + a * 2.2), 0, Math.PI * 2); cx.strokeStyle = k.col; cx.lineWidth = 4; cx.stroke(); cx.lineWidth = 1;
      if (f.label === "完美" || f.label === "不錯") frog(cxm, jy, s, k.col, Math.max(0, 1 - a * 4));
      cx.font = `900 ${Math.round(30 + s * 0.3)}px 'ZevHeiTC-N Web','Noto Sans TC',sans-serif`; cx.textAlign = "center"; cx.fillStyle = "#fff";
      cx.fillText(k.word, cxm, jy - s * 1.6 - a * 40);
      if (f.label) { cx.font = "700 20px 'ZevHeiTC-N Web','Noto Sans TC',sans-serif"; cx.fillStyle = f.label === "打錯了" ? "#ff5fa2" : "#c8fa6e"; cx.fillText(f.label, cxm, jy + s + 26); }
      cx.globalAlpha = 1;
    }
    // 鏡頭模式：畫出偵測到的手
    if (mode() === "camera" && phase === "play") for (const s of ["left", "right"]) {
      const h = hands[s]; if (!h) continue;
      cx.beginPath(); cx.arc(h.x * W, h.y * H, 20, 0, Math.PI * 2); cx.fillStyle = s === "left" ? "#ff539188" : "#c8fa6e88"; cx.fill(); cx.strokeStyle = "#000"; cx.lineWidth = 1.5; cx.stroke(); cx.lineWidth = 1;
    }
    const pr = phase === "play" ? Math.min(1, Math.max(0, t / stepT(TOTAL))) : 0;
    $(".cc-progress span").style.width = `${pr * 100}%`;
  }

  // ---------- 流程 ----------
  function showCard() {
    phase = "card";
    root.classList.toggle("is-camera", mode() === "camera");
    $(".cc-legend").innerHTML = ORDER.map((k, i) => `<div class="cc-leg"><span class="cc-dot" style="background:${KINDS[k].col}"></span><b>${KINDS[k].name}青蛙</b><span>${mode() === "camera" ? KINDS[k].act : `按 <kbd>${C.KEYS[i]}</kbd>`}</span></div>`).join("");
    $(".cc-card").hidden = false;
    let left = C.INTRO_CARD_SECONDS;
    const tick = () => { $(".cc-card-count").textContent = `${left} 秒後開始（按空白鍵可以直接開始）`; };
    tick();
    clearInterval(cardTimer);
    cardTimer = setInterval(() => { left--; if (left <= 0) begin(); else tick(); }, 1000);
  }
  function begin() {
    if (phase !== "card") return;
    clearInterval(cardTimer);
    $(".cc-card").hidden = true;
    audio(); if (ac.state === "suspended") ac.resume();
    notes = buildChart(mode()); resetStats(); fx = []; endAt = 0;
    t0 = ac.currentTime + C.APPROACH;           // 先讓第一隻青蛙從遠處跳過來
    schedPos = 0; phase = "play";
    clearInterval(timer); timer = setInterval(schedule, 25);
  }
  function finish() {
    if (phase !== "play") return;
    phase = "done"; clearInterval(timer);
    const mean = st.dts.length ? st.dts.reduce((a, b) => a + Math.abs(b), 0) / st.dts.length : null;
    const out = { ...st, meanAbsMs: mean == null ? null : Math.round(mean * 1000), mode: mode(), dts: undefined };
    removeEventListener("keydown", onKey);
    opts.onEnd && opts.onEnd(out);
  }
  function start() {
    resize(); addEventListener("keydown", onKey);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(draw);
    showCard();
  }
  function stop() {
    phase = "idle"; clearInterval(timer); clearInterval(cardTimer);
    removeEventListener("keydown", onKey); cancelAnimationFrame(raf);
  }
  return { start, stop, get phase() { return phase; } };
}
