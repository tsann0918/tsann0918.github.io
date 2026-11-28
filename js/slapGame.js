/* =========================================================
   解壓遊戲：呼青蛙巴掌（3D 玻璃青蛙版・B 版介面）

   計分、動作捕捉、倒數、音效：沿用 whack-slap 的 game.js
   主角：3D 玻璃青蛙（js/frogSlap.js），被打會凹出掌痕、像解壓球一樣彈回
   成績資料：js/slapScores.js（遊玩資料頁 game-data.html 也用同一份）
   畫面（body 的 data-view）：lobby 初始頁 → play 遊戲中 → result 結算
   青蛙的三個階段（依分數累積，不會消）：
     1 正常 → 2 臉腫起來了 → 3 被打到好開心（變粉紅、愛心眼、上下伸縮顫抖）
   ========================================================= */
import { createFrogSlap } from './frogSlap.js';
import { createScore3D } from './score3d.js';
import { createCancanLevel } from './cancanLevel.js';   // 第二關：康康舞曲節拍打擊
import { fmt, STAGE_TEXT, MODE_TEXT, loadScores, addScore, sortScores, syncAndLoad, statusText } from './slapScores.js';

/* ---------- 可以自己調的參數 ---------- */
const CONFIG = {
  // MediaPipe 的左右手標籤以鏡像畫面為準；我們餵的是原始畫面，所以預設要交換。
  // 如果舉左手卻顯示右手，改成 false。
  SWAP_HANDEDNESS: true,

  SWING_SPEED: 1400,       // 揮動速度門檻（舞台像素/秒），越小越敏感
  HORIZONTAL_RATIO: 1.6,   // 橫向速度必須是縱向的幾倍以上，才算「橫著揮」
  SWING_COOLDOWN: 380,     // 同一隻手兩次揮動的最短間隔（毫秒）
  HIT_PADDING: 40,         // 青蛙判定範圍外擴（像素），越大越好打
  MISS_ZONE_PADDING: 160,  // 在青蛙附近揮空才算揮空（會斷連擊）；設 0 就不判揮空

  // 揮動速度 → 巴掌力道（決定掌痕多深、青蛙晃多大）
  POWER_MIN_SPEED: 1400,   // 這個速度＝最小力道
  POWER_MAX_SPEED: 4200,   // 這個速度以上＝最大力道

  START_COUNTDOWN: 5,
  FINAL_COUNTDOWN: 10,
  GAME_SECONDS: 30,
  AUTO_RETURN_SECONDS: 15, // 結算後幾秒，自動回到初始頁給下一位玩家（0 = 不自動回去）

  // 青蛙的三個階段：分數到這裡就升級（分數不會倒退）
  STAGE2_AT: 2888,         // 階段 2：臉腫起來了
  STAGE3_AT: 7777,         // 階段 3：被打到好開心
  STAGE4_AT: 19999,        // 階段 4：完全不會累（透明泡泡＋不累不累丸＋星星眼）

  COMBO_WINDOW_MS: 2200,   // 打中後多久內沒再打中，連擊就歸零
  // 每一巴掌的分數 =（基本分 × 力道加成 ＋ 隨機零頭）× 連擊倍數
  // 隨機零頭讓分數不會是整數（像 1,387 而不是 1,300），看起來比較爽
  BASE_POINTS: 120,        // 基本分
  POWER_BONUS: 0.6,        // 力道加成：最大力道時多 60%
  RANDOM_EXTRA: [3, 47],   // 每下隨機多加幾分（最小, 最大）

  EFFECTS: { shake: true, flash: true, popText: true, sound: true },

  // 音效檔：有檔案就用，沒有就用合成音效（網站已經有青蛙叫聲）
  SOUND_FILES: { hit: "", miss: "", croak: "audio/frog-sound-effect.mp3" },

  // 結算時依分數推薦商品（⚠ 範例資料，請換成商店的真實商品）
  PRODUCTS: [
    { minScore: 0,    name: "【範例】F-TRANSFER 體驗單片",   desc: "力道還很溫柔，先從一片開始，把痠痛轉給青蛙吧。", url: "store.html" },
    { minScore: 2888, name: "【範例】F-TRANSFER 6 片入夾鏈袋", desc: "青蛙的臉都腫了，你的肩頸應該也差不多。", url: "store.html" },
    { minScore: 7777, name: "【範例】F-TRANSFER 家庭號",       desc: "青蛙已經被你打到愛上你了，痠痛太多請直接囤貨。", url: "store.html" },
    { minScore: 19999, name: "頭好壯壯，讀設計的好肉體",          desc: "有夠蛙賽，建議就讀國立台灣藝術大學視覺傳達設計學系。",
      url: "https://vcd.ntua.edu.tw", newTab: true, label: "去系上看看 ↗" }   // 外部網站：另開分頁
  ],

  // 頒獎台上的 3D 青蛙（會轉頭看滑鼠、點了會彈）：第 1 名＝階段 4 泡泡、第 2 名＝階段 3 粉紅愛心、第 3 名＝階段 2 腫臉
  PODIUM_STAGE: { 1: 4, 2: 3, 3: 2 },


  // 升階段的變身：頭往上拉長＋像陀螺一樣高速旋轉（這段時間倒數暫停、揮手不算）
  MORPH: { time: 1.6, turns: 10, stretch: 1.6, lines: 0, bounce: 0.45 },   // 秒數、轉幾圈、拉長幾倍、速度線條數（0＝不要線）、停下來壓扁回彈幅度
  MORPH_BANNER: { 2: "臉腫起來了！", 3: "被打到好開心 💗", 4: "呱。你完全不會累！" },  // 停下來後跳出的大字

  // 3D 青蛙的外觀與手感（參數面板調好的定案值；沒寫的就用 frogSlap.js 的預設）
  FROG: { cameraDist: 4.6, cameraLift: 0.2 },

  // 滑鼠點擊模式：點青蛙任何地方＝打一巴掌，自動左一下、右一下輪流（計分方式跟鏡頭模式一樣）
  CLICK: {
    POWER: 0.6,            // 每一下固定的力道（0.25 最輕～1 最重；0.6＝中等）
    FIRST_SIDE: "left"     // 第一下用哪隻手（left＝左手，打在青蛙右臉）
  }
};

/* ---------- 遊玩模式：camera＝鏡頭揮手、click＝滑鼠點擊（記住上次選的） ---------- */
const MODE_KEY = "frogSlap3d.mode";
const MODE_COPY = {
  camera: {
    desc: "對著鏡頭把手橫著揮過青蛙，把痠痛轉給牠。打越多，青蛙的臉會腫起來，最後……被打到好開心。",
    step2: ["手橫著揮過青蛙", "揮越快，巴掌越大力"]
  },
  click: {
    desc: "用滑鼠點青蛙就是一巴掌，左一下、右一下自動輪流，把痠痛轉給牠。打越多，青蛙的臉會腫起來，最後……被打到好開心。",
    step2: ["用滑鼠點青蛙", "左一下、右一下自動輪流，點越快分數越高"]
  }
};
let gameMode = (() => { try { return localStorage.getItem(MODE_KEY) === "click" ? "click" : "camera"; } catch (e) { return "camera"; } })();

/* ---------- 連擊階段：數字越高特效越誇張 ---------- */
const TIERS = [
  { min: 0,  k: 0.6, texts: ["啪！"] },
  { min: 3,  k: 1.0, texts: ["連擊！", "漂亮！"] },
  { min: 5,  k: 1.6, texts: ["太猛了！", "啪啪啪！"] },
  { min: 10, k: 2.4, texts: ["瘋狂！！", "停不下來！"] },
  { min: 20, k: 3.2, texts: ["神之巴掌！！！"] }
];
const MILESTONES = [3, 5, 10, 15, 20, 30, 40, 50];

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const page = document.body;
const stage = $("stage"), video = $("video"), canvas = $("overlay");
const ctx = canvas.getContext("2d");
const fx = $("fx"), flash = $("flash"), banner = $("banner"), countdownEl = $("countdown");
const scoreEl = $("score"), timeEl = $("time"), stageNumEl = $("stageNum"), stageBar = $("stageBar"), stagePill = $("stagePill");
const comboBox = $("comboBox"), comboNum = $("comboNum"), comboMult = $("comboMult"), comboBar = $("comboBar").firstElementChild;
const startForm = $("startForm"), startBtn = $("startBtn"), nameInput = $("nameInput"), nameHint = $("nameHint");
const playerNameEl = $("playerName"), nextBtn = $("nextBtn"), againBtn = $("againBtn"), exitBtn = $("exitBtn");

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOUSE_TEST = new URLSearchParams(location.search).has("mouse");   // 網址加 ?mouse：不開鏡頭，用滑鼠拖曳測試
const STAGE4_TEST = new URLSearchParams(location.search).has("stage4");
const L2_TEST = new URLSearchParams(location.search).has("l2");          // 網址加 ?l2：倒數完直接進第二關（測試用）
const SKIP_L2 = new URLSearchParams(location.search).has("nol2");        // 網址加 ?nol2：只玩第一關（測試用）  // 網址加 ?stage4：開始後直接跳到階段 4（測試用）
// 階段 4 的星星眼：綠 → 藍 → 粉三色漸層星（定案；另一款 'lime' 是螢光綠立體星）
const STAR_STYLE = "gradient";
// 階段 4 泡泡邊光的四色比例 [綠, 桃紅, 淡粉, 藍]：定案用粉色比例高的版本
// （其他比較過的：藍色比例高 [0.35, 0.3, 0.4, 1.6]、綠色比例高 [1.8, 0.4, 0.3, 0.35]）
const BUBBLE_PALETTE = [0.4, 1.0, 1.0, 0.35];

/* ---------- 3D 青蛙 ---------- */
// 鏡頭畫面放進 3D 場景當背景，玻璃青蛙才折射得到玩家；<video> 本身不顯示
const frog = createFrogSlap($("frog3d"), {
  ...CONFIG.FROG, external: true, background: "video", video, fx: !reduceMotion, starStyle: STAR_STYLE, bubblePalette: BUBBLE_PALETTE,
  morphTime: CONFIG.MORPH.time, morphTurns: CONFIG.MORPH.turns, morphStretch: CONFIG.MORPH.stretch, morphLines: CONFIG.MORPH.lines, morphBounce: CONFIG.MORPH.bounce
});
window.__frog = frog;                           // 方便在主控台調整

// 初始頁的大青蛙、結算頁「這一局的青蛙」：透明背景，轉頭看滑鼠，點牠會被打一下（只是好玩，不計分）
const decoFrogOpts = { background: "none", lookAtPointer: true, roundTime: 0, stage2At: Infinity, stage3At: Infinity, stage4At: Infinity, starStyle: STAR_STYLE, bubblePalette: BUBBLE_PALETTE, bubbleSolid: true, overscan: 1.8,
                       fx: !reduceMotion, cameraDist: 4.3, cameraLift: -0.05, knock: 14, shake: 0 };
const heroFrog = createFrogSlap($("heroFrog"), { ...decoFrogOpts, cameraDist: 3.5 });   // 鏡頭拉到最近（3.5 是 frogSlap 允許的最近距離）

/* 大青蛙墊在字後面（初始頁、結算頁共用）：
   上緣離導覽列 24px、下緣離下面那條線 24px、水平置中對齊那一排 */
function layoutFrogBehind(el, box, lineEl) {
  const nav = document.querySelector(".nav");
  if (!el || !box || !nav || !lineEl || !box.offsetParent) return;
  const GAP = 24;
  const ir = box.getBoundingClientRect(), nr = nav.getBoundingClientRect(), sr = lineEl.getBoundingClientRect();
  const top = nr.bottom + GAP - ir.top;
  let h = Math.max(120, sr.top - GAP - (nr.bottom + GAP));
  h = Math.min(h, sr.width / HERO_ASPECT);                 // 太窄時：寬度不超過下面那一排
  const w = h * HERO_ASPECT;
  const y = top + (sr.top - GAP - ir.top - top - h) / 2;   // 高度被寬度限制時：上下置中
  // 青蛙在 3D 框裡只佔大約 1/HERO_SCALE，所以框放大 HERO_SCALE 倍、中心不變 → 青蛙本身剛好落在上面算的範圍
  const H = h * HERO_SCALE, W = w * HERO_SCALE;
  Object.assign(el.style, {
    top: `${y + h / 2 - H / 2 + H * HERO_DY}px`,
    left: `${sr.left - ir.left + sr.width / 2 - W / 2}px`,
    width: `${W}px`, height: `${H}px`,
  });
}
const HERO_ASPECT = 1.18;  // 青蛙本身的寬高比
const HERO_SCALE = 1.2;    // 框比青蛙大多少
const HERO_DY = 0.019;     // 青蛙在框裡稍微偏上，框往下挪一點補回來
const layoutHeroFrog = () => layoutFrogBehind($("heroFrog"), document.querySelector(".g-intro"), document.querySelector(".g-intro .g-steps"));
const layoutFrogs = layoutHeroFrog;
layoutFrogs();
new ResizeObserver(layoutHeroFrog).observe(document.querySelector(".g-intro"));
window.addEventListener("resize", layoutFrogs);
if (document.fonts) document.fonts.ready.then(layoutFrogs);
const resFrog = createFrogSlap($("resFrog"), { ...decoFrogOpts, cameraDist: 3.5, overscan: 3.2 });   // 推薦項目左邊的小青蛙：畫布放大 3.2 倍，打擊光環、星星不會被切掉
const resScore3d = createScore3D($("resScore3d"));   // 結算頁的 3D 立體分數
// 第二關：康康舞曲（第一關結束後接著玩）
const cancan = createCancanLevel({
  root: $("cancan"),
  getAudio: () => { unlockAudio(); return ac; },
  mode: () => gameMode,
  handLandmarker: () => (MOUSE_TEST ? null : handLandmarker),
  video,
  swapHand: CONFIG.SWAP_HANDEDNESS,
  onEnd: stats => showResult(stats),
  onExit: () => { roundId++; resetFrog(); goToLobby(false); }   // 中途離開：不記成績
});

/* ---------- 遊戲狀態 ---------- */
let handLandmarker = null;
let running = false;
let score = 0, hits = 0;
let combo = 0, maxCombo = 0;
let frogStage = 1;                              // 青蛙目前第幾階段
let busyUntil = 0;                              // 升階段演出中，這段時間內的揮動不算
let morphing = false;                           // 正在變身：倒數暫停
let timeLeft = CONFIG.GAME_SECONDS;
let countdownTimer = null, comboTimer = null;
let lastVideoTime = -1;
let roundId = 0;                                // 每一局的編號（中途離開時，讓倒數停下來）

const history = { left: [], right: [] };
const smooth  = { left: { vx: 0, vy: 0 }, right: { vx: 0, vy: 0 } };
const lastSwing = { left: 0, right: 0 };
const HAND_COLOR = { left: "#ff5391", right: "#c8fa6e" };   // 左手粉紅、右手萊姆綠
let trails = [];
let lastHitPos = null;                          // 最近一次打中的位置（給跳字定位）
let nextClickSide = CONFIG.CLICK.FIRST_SIDE;    // 滑鼠模式：下一下用哪隻手

const tierOf = c => TIERS.reduce((t, x, i) => (c >= x.min ? i : t), 0);
const multOf = c => (c >= 20 ? 4 : c >= 10 ? 3 : c >= 5 ? 2 : 1);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 分數像計數器一樣往上滾，不是直接跳到新數字
let shownScore = 0, rollRAF = 0;
function rollScore() {
  if (rollRAF) return;
  const step = () => {
    const diff = score - shownScore;
    shownScore = Math.abs(diff) < 1 ? score : shownScore + diff * 0.22;
    scoreEl.textContent = fmt(shownScore);
    rollRAF = shownScore === score ? 0 : requestAnimationFrame(step);
  };
  rollRAF = requestAnimationFrame(step);
}
function setScoreNow(n) { cancelAnimationFrame(rollRAF); rollRAF = 0; shownScore = n; scoreEl.textContent = fmt(n); }

// 切換畫面：lobby／play／result
function setView(v) {
  page.dataset.view = v;
  window.scrollTo(0, 0);
  if (v === "lobby") reveal($("lobby"));
  if (v === "result") reveal($("result"));
}

/* =========================================================
   初始頁、結算頁的動態
   - 文字和細線照首頁（base.css 的 data-reveal、line-draw）：細線由左畫出、內容往上浮現
   - 頒獎台：第 3 → 2 → 1 名依序從底線升起、分數往上滾、第一名頭上冒愛心
   ========================================================= */
// 每次進到這個畫面都重播一次（base.js 只會播第一次）
function reveal(viewEl) {
  const els = [...viewEl.querySelectorAll("[data-reveal], .line-draw")];
  if (reduceMotion) { els.forEach(e => e.classList.add("is-in")); return; }
  els.forEach(e => e.classList.remove("is-in"));
  void viewEl.offsetWidth;                      // 讓瀏覽器先套用「還沒出現」的樣子
  requestAnimationFrame(() => els.forEach(e => e.classList.add("is-in")));
}

// 數字從 0 往上滾到 to
function countUp(el, to, delay = 0, dur = 1100, suffix = "") {
  if (reduceMotion) { el.textContent = fmt(to) + suffix; return; }
  const t0 = performance.now() + delay;
  el.textContent = "0" + suffix;
  const step = now => {
    const k = clamp((now - t0) / dur, 0, 1);
    el.textContent = fmt(to * (1 - Math.pow(1 - k, 3))) + suffix;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 頒獎台進場；scores：[第1名, 第2名, 第3名] 的分數（沒人就 null）
function animatePodium(ol, scores) {
  stopHearts(ol);
  if (reduceMotion) { startHearts(ol); return; }
  const delays = { 3: 150, 2: 400, 1: 650 };   // 第 3 名先升起，第 1 名最後
  [1, 2, 3].forEach(rank => {
    const li = ol.querySelector(`.p${rank}`);
    if (!li) return;
    const d = delays[rank];
    li.querySelector(".pd-block").animate(
      [{ transform: "scaleY(0)" }, { transform: "scaleY(1.06)", offset: 0.75 }, { transform: "scaleY(1)" }],
      { duration: 700, delay: d, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" });
    li.querySelectorAll(".pd-frog, .pd-name, .pd-combo").forEach((el, i) => el.animate(
      [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }],
      { duration: 500, delay: d + 450 + i * 60, easing: "ease-out", fill: "backwards" }));
    if (scores[rank - 1] != null) countUp(li.querySelector(".pd-score"), scores[rank - 1], d + 250, 1000);
  });
  ol._heartStart = setTimeout(() => startHearts(ol), 1300);
}

// 第一名頭上不時冒出小愛心（畫面切走就停）
const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.6.7-1.4 2.2-2.6 4.3-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>';
function startHearts(ol) {
  const li = ol.querySelector(".p1");
  if (!li || li.dataset.empty === "1" || reduceMotion) return;
  ol._hearts = setInterval(() => {
    if (!ol.offsetParent) return;                // 畫面沒顯示時不冒
    const frogImg = li.querySelector(".pd-frog");
    const h = document.createElement("span");
    h.className = "pd-heart";
    h.innerHTML = HEART_SVG;
    h.style.left = `${li.clientWidth / 2 + rand(-frogImg.clientWidth * 0.35, frogImg.clientWidth * 0.35) - 9}px`;
    h.style.top = `${frogImg.offsetTop + frogImg.clientHeight * 0.2}px`;
    h.style.color = pick(["#ff5391", "#ffbad1", "#00daff", "#c8fa6e"]);   // 第一名是泡泡青蛙：用標準色
    li.appendChild(h);
    const s = rand(0.7, 1.3), dx = rand(-24, 24);
    h.animate([
      { opacity: 0, transform: `translate(0,0) scale(${s * 0.4})` },
      { opacity: 1, transform: `translate(${dx * 0.3}px,-20px) scale(${s})`, offset: 0.2 },
      { opacity: 0, transform: `translate(${dx}px,-90px) scale(${s * 0.8})` }
    ], { duration: rand(1400, 2000), easing: "ease-out" }).onfinish = () => h.remove();
  }, 650);
}
function stopHearts(ol) {
  clearTimeout(ol._heartStart);
  clearInterval(ol._hearts);
  ol.querySelectorAll(".pd-heart").forEach(h => h.remove());
}

// 列表一列一列浮現
function animateList(ol, delay = 800) {
  if (reduceMotion) return;
  [...ol.children].forEach((li, i) => li.animate(
    [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
    { duration: 450, delay: delay + i * 70, easing: "ease-out", fill: "backwards" }));
}

/* =========================================================
   聲音：優先用音效檔，沒有就用 Web Audio 合成
   ========================================================= */
let ac = null, noiseBuf = null;
const custom = {};
Object.entries(CONFIG.SOUND_FILES).forEach(([name, src]) => {
  if (!src) return;
  const a = new Audio();
  a.addEventListener("canplaythrough", () => { custom[name] = a; }, { once: true });
  a.addEventListener("error", () => { custom[name] = null; });
  a.src = src;
});

function unlockAudio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === "suspended") ac.resume();
}

function synthNoise(t, dur, freqFrom, freqTo, vol, q = 0.9) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = q;
  bp.frequency.setValueAtTime(freqFrom, t);
  bp.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(bp).connect(g).connect(ac.destination);
  src.start(t);
  src.stop(t + dur + 0.05);
}

function synthTone(t, freq, dur, vol, type = "triangle", freqEnd = null) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// 合成的蛙鳴：低頻鋸齒波 + 快速開關的音量 = 「呱呱」的顫音
function synthCroak(t, pitch = 1, vol = 0.35, syllables = 2) {
  for (let n = 0; n < syllables; n++) {
    const st = t + n * 0.2, dur = 0.17;
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime((230 - n * 25) * pitch, st);
    o.frequency.exponentialRampToValueAtTime((120 - n * 10) * pitch, st + dur);
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(700, st);
    bp.frequency.exponentialRampToValueAtTime(1300, st + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, st);
    const pulses = 6, pd = dur / pulses;
    for (let i = 0; i < pulses; i++) {
      const pt = st + i * pd;
      g.gain.setValueAtTime(0.0001, pt);
      g.gain.linearRampToValueAtTime(vol, pt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, pt + pd * 0.95);
    }
    o.connect(bp).connect(g).connect(ac.destination);
    o.start(st);
    o.stop(st + dur + 0.05);
  }
}

function playSound(name, tier = 0) {
  if (!CONFIG.EFFECTS.sound) return;

  // 有放自己的音效檔就優先用
  const key = name === "croakBig" ? "croak" : name;
  if (["hit", "miss", "croak", "croakBig"].includes(name) && custom[key]) {
    const a = custom[key].cloneNode();
    a.playbackRate = name === "hit" ? 1 + tier * 0.06
                   : name === "croakBig" ? 0.75
                   : name === "croak" ? 0.95 + Math.random() * 0.25 + tier * 0.03
                   : 1;
    a.play().catch(() => {});
    return;
  }
  if (!ac) return;
  const t = ac.currentTime;

  if (name === "hit") {
    synthNoise(t, 0.16, 2200 + tier * 500, 900, 0.9, 0.8);
    synthTone(t, 190 + tier * 35, 0.15, 0.8, "sine", 60);
  } else if (name === "miss") {
    synthNoise(t, 0.26, 3200, 500, 0.22, 1.4);
  } else if (name === "milestone") {
    const base = 523 * Math.pow(1.06, tier);
    [1, 1.26, 1.5, 2].forEach((m, i) => synthTone(t + i * 0.07, base * m, 0.18, 0.28, "triangle"));
  } else if (name === "croak") {
    synthCroak(t, (0.9 + Math.random() * 0.3) * Math.pow(1.03, tier), 0.32, 2);     // 被打到的叫聲
  } else if (name === "croakBig") {
    synthCroak(t, 0.7, 0.4, 3);                                                     // 升階段的大叫
  } else if (name === "boom") {
    synthTone(t, 110, 0.55, 0.9, "sine", 28);                                       // 轟！
    synthNoise(t, 0.5, 1800, 120, 0.7, 0.6);
  } else if (name === "spinup") {
    // 變身旋轉：鋸齒波由低到高＋風聲，tier 這裡不用，第三個參數是秒數
    const dur = arguments[2] || 1.9;
    const o = ac.createOscillator(), g = ac.createGain(), bp = ac.createBiquadFilter();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + dur);
    bp.type = "bandpass"; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.25);
    g.gain.setValueAtTime(0.28, t + dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(bp).connect(g).connect(ac.destination);
    o.start(t); o.stop(t + dur + 0.05);
    synthNoise(t, dur, 400, 6000, 0.18, 1.1);
  } else if (name === "stageup") {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => synthTone(t + 0.1 + i * 0.07, f, 0.22, 0.28, "square"));
    synthTone(t, 120, 0.5, 0.3, "sawtooth", 900);                 // 升級
  } else if (name === "tick") {
    synthTone(t, 660 * Math.pow(1.06, tier), 0.09, 0.3, "square");
  } else if (name === "go") {
    synthTone(t, 880, 0.35, 0.3, "square");
    synthTone(t + 0.08, 1320, 0.3, 0.25, "triangle");
  } else if (name === "break") {
    synthTone(t, 330, 0.3, 0.25, "sawtooth", 110);
  }
}


/* =========================================================
   特效
   ========================================================= */
function stageSize() { return { w: stage.clientWidth, h: stage.clientHeight }; }

// 特效的出現位置：剛打中的地方，否則在青蛙中間
function fxOrigin() {
  if (lastHitPos) return lastHitPos;
  const r = frog.screenRect();
  return { x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 };
}

function shake(k) {
  if (!CONFIG.EFFECTS.shake || reduceMotion) return;
  const amp = 5 * k;
  const frames = [{ transform: "translate(0,0)" }];
  for (let i = 0; i < 6; i++) {
    const f = 1 - i / 6;
    frames.push({ transform: `translate(${rand(-amp, amp) * f}px, ${rand(-amp, amp) * f}px)` });
  }
  frames.push({ transform: "translate(0,0)" });
  stage.animate(frames, { duration: 140 + 40 * k, easing: "linear" });
}

function doFlash(k, tier) {
  if (!CONFIG.EFFECTS.flash || reduceMotion) return;
  flash.style.background = tier >= 3 ? "#ffbdd1" : "#ecffca";
  flash.animate([{ opacity: Math.min(0.15 + 0.15 * k, 0.8) }, { opacity: 0 }], { duration: 220 });
}

function megaFlash() {
  if (!CONFIG.EFFECTS.flash || reduceMotion) return;
  flash.style.background = "#ffffff";
  flash.animate([{ opacity: 1 }, { opacity: 0.25, offset: 0.25 }, { opacity: 0.85, offset: 0.4 }, { opacity: 0 }],
                { duration: 800, easing: "ease-out" });
}

function megaShake() {
  if (!CONFIG.EFFECTS.shake || reduceMotion) return;
  const amp = 14, frames = [{ transform: "translate(0,0) scale(1)" }];
  for (let i = 0; i < 12; i++) {
    const f = 1 - i / 12;
    frames.push({ transform: `translate(${rand(-amp, amp) * f}px, ${rand(-amp, amp) * f}px) scale(${1 + 0.07 * f})` });
  }
  frames.push({ transform: "translate(0,0) scale(1)" });
  stage.animate(frames, { duration: 700, easing: "linear" });
}

// 打中時跳出「啪！」，下面一行小字顯示這一下拿幾分
function popText(k, tier, dir, points) {
  if (!CONFIG.EFFECTS.popText) return;
  const { x, y } = fxOrigin();
  const u = stageSize().w / 100;
  const el = document.createElement("div");
  el.className = "pop-text";
  el.textContent = pick(TIERS[tier].texts);
  if (points) {
    const sm = document.createElement("small");
    sm.textContent = `+${fmt(points)}`;
    el.appendChild(sm);
  }
  el.style.fontSize = `${(3 + k * 1.2) * u}px`;
  fx.appendChild(el);

  const w = el.offsetWidth;
  const tx = clamp(x - w / 2 + dir * 8 * u, u, stageSize().w - w - u);
  const ty = Math.max(y - 12 * u, 2 * u);
  const tilt = rand(-10, 10);

  el.animate(
    [
      { transform: `translate(${tx}px, ${ty}px) scale(0.2) rotate(${tilt}deg)`, opacity: 0 },
      { transform: `translate(${tx}px, ${ty - 2 * u}px) scale(1.2) rotate(${tilt}deg)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${tx}px, ${ty - 5 * u}px) scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${tx}px, ${ty - 9 * u}px) scale(1) rotate(${tilt}deg)`, opacity: 0 }
    ],
    { duration: 800, easing: "ease-out" }
  ).onfinish = () => el.remove();
}

function showBanner(text) {
  banner.textContent = text;
  if (reduceMotion) { banner.style.opacity = 1; setTimeout(() => (banner.style.opacity = 0), 800); return; }
  banner.animate(
    [
      { opacity: 0, transform: "translate(-50%, -50%) scale(2.2) rotate(-6deg)" },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1) rotate(0deg)", offset: 0.2 },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1.05) rotate(0deg)", offset: 0.75 },
      { opacity: 0, transform: "translate(-50%, -60%) scale(1) rotate(0deg)" }
    ],
    { duration: 1000, easing: "ease-out" }
  );
}

/* =========================================================
   青蛙升階段：變身（頭往上拉長＋陀螺高速旋轉，轉最快時換成新樣子，停下來砰一聲壓扁彈回）
   ========================================================= */
// 鏡頭畫面的色罩：階段 1 稍暗、階段 2 偏粉、階段 3 更粉
const STAGE_TINT = { 1: ["#000000", 0.25], 2: ["#ff5391", 0.22], 3: ["#ffbdd1", 0.32], 4: ["#00daff", 0.16] };
function applyStageTint() { const [c, a] = STAGE_TINT[frogStage]; frog.setBgTint(c, a); }

// 上排的階段標籤＋最底下的進度條
function updateStageHud() {
  stagePill.textContent = `( 0${frogStage} ) ${STAGE_TEXT[frogStage]}`;
  const AT = [0, 0, CONFIG.STAGE2_AT, CONFIG.STAGE3_AT, CONFIG.STAGE4_AT];   // 每個階段的起點分數
  const lo = AT[frogStage], next = AT[frogStage + 1] ?? null;
  if (next) {
    stageBar.style.width = `${clamp((score - lo) / (next - lo), 0, 1) * 100}%`;
    stageNumEl.textContent = `${fmt(Math.min(score, next))} / ${fmt(next)} → 下一階段`;
  } else {
    stageBar.style.width = "100%";
    stageNumEl.textContent = "最高階段！";
  }
}

function setFrogStage(n) {
  if (n <= frogStage || !running) return;
  frogStage = n;
  updateStageHud();
  breakCombo(false);                            // 變身中不能打，連擊先結束

  // 開了「減少動態」：不轉，直接換樣子
  if (reduceMotion) {
    frog.setStage(n);
    stage.dataset.stage = String(n);
    applyStageTint();
    showBanner(CONFIG.MORPH_BANNER[n]);
    playSound("stageup");
    busyUntil = performance.now() + 300;
    return;
  }

  morphing = true;                              // 倒數暫停
  busyUntil = Infinity;                         // 變身中揮手不算
  const dur = CONFIG.MORPH.time;
  playSound("spinup", 0, dur * 0.76);           // 轉越快音越高
  frog.morphTo(n, {
    // 轉最快、看不清楚的那一刻換樣子：背景色罩、階段標籤一起換
    onSwitch: () => { stage.dataset.stage = String(n); applyStageTint(); },
    // 停下來：白光一閃＋轟一聲，跳出大字
    onLand: () => {
      megaFlash();
      shake(2.2);
      playSound("boom");
      playSound("croakBig");
      setTimeout(() => { if (running) { showBanner(CONFIG.MORPH_BANNER[n]); playSound("stageup"); } }, 120);
    }
  }).then(() => {
    morphing = false;
    busyUntil = performance.now() + 150;
  });
}

/* =========================================================
   連擊系統（照 whack-slap）
   ========================================================= */
function updateComboUI(bump) {
  const tier = tierOf(combo);
  stage.dataset.tier = combo >= 2 ? tier : 0;
  comboNum.textContent = combo;
  comboMult.textContent = `x${multOf(combo)}`;
  comboBox.classList.toggle("hidden", combo < 2);

  if (bump && combo >= 2) {
    comboBox.classList.remove("bump");
    void comboBox.offsetWidth;
    comboBox.classList.add("bump");
  }
}

function restartComboTimer() {
  clearTimeout(comboTimer);
  comboBar.getAnimations().forEach(a => a.cancel());
  comboBar.animate(
    [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
    { duration: CONFIG.COMBO_WINDOW_MS, easing: "linear", fill: "forwards" }
  );
  comboTimer = setTimeout(() => breakCombo(false), CONFIG.COMBO_WINDOW_MS);
}

function breakCombo(byMiss) {
  clearTimeout(comboTimer);
  if (combo >= 3 && byMiss) playSound("break");
  combo = 0;
  updateComboUI(false);
}

// 打中：side＝哪隻手、power＝力道 0~1、yNorm＝打在青蛙的高度（0 上 1 下）
function registerHit(side, power, yNorm) {
  combo++;
  hits++;
  maxCombo = Math.max(maxCombo, combo);
  const [ex0, ex1] = CONFIG.RANDOM_EXTRA;
  const points = Math.round((CONFIG.BASE_POINTS * (1 + CONFIG.POWER_BONUS * power) + rand(ex0, ex1)) * multOf(combo));
  score += points;
  rollScore();

  const tier = tierOf(combo);
  const k = TIERS[tier].k;
  const dir = side === "right" ? -1 : 1;           // 右手往左揮、左手往右揮

  // 3D 青蛙：右手打青蛙左臉（畫面右邊）留下右手掌痕；左手相反
  const ev = frog.slapHand(side, power, yNorm);
  lastHitPos = ev ? { x: ev.x, y: ev.y } : null;

  updateComboUI(true);
  restartComboTimer();

  playSound("hit", tier);
  setTimeout(() => playSound("croak", tier), 70);  // 被打到的叫聲
  shake(k);
  doFlash(k, tier);
  popText(k, tier, dir, points);

  if (MILESTONES.includes(combo)) {
    showBanner(`${combo} 連擊！`);
    setTimeout(() => playSound("milestone", tier), 120);
  }

  updateStageHud();
  if (frogStage < 4 && score >= CONFIG.STAGE4_AT) setTimeout(() => setFrogStage(4), 350);
  else if (frogStage < 3 && score >= CONFIG.STAGE3_AT) setTimeout(() => setFrogStage(3), 350);
  else if (frogStage < 2 && score >= CONFIG.STAGE2_AT) setTimeout(() => setFrogStage(2), 350);
}

function registerMiss() {
  breakCombo(true);
  playSound("miss");
}

/* =========================================================
   揮動與打擊判定（照 whack-slap：揮動路徑穿過青蛙的範圍才算）
   ========================================================= */
function frogRect(p = CONFIG.HIT_PADDING) {
  const r = frog.screenRect();
  return { x1: r.x1 - p, x2: r.x2 + p, y1: r.y1 - p, y2: r.y2 + p, raw: r };
}

// 回傳路徑第一個進入範圍的點（沒有就回傳 null）
function pathHitsFrog(start, end, pad = CONFIG.HIT_PADDING) {
  const r = frogRect(pad);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = start.x + (end.x - start.x) * t;
    const y = start.y + (end.y - start.y) * t;
    if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return { x, y, rect: r.raw };
  }
  return null;
}

function onSwing(side, start, end, vx) {
  if (performance.now() < busyUntil) return false;          // 升階段演出中

  const hitAt = pathHitsFrog(start, end);
  const near = hitAt || (CONFIG.MISS_ZONE_PADDING > 0 && pathHitsFrog(start, end, CONFIG.MISS_ZONE_PADDING));

  trails.push({ x1: start.x, y1: start.y, x2: end.x, y2: end.y, t0: performance.now(), color: HAND_COLOR[side], hit: !!hitAt });
  if (!near) return false;

  if (hitAt) {
    const power = clamp((Math.abs(vx) - CONFIG.POWER_MIN_SPEED) / (CONFIG.POWER_MAX_SPEED - CONFIG.POWER_MIN_SPEED), 0, 1) * 0.75 + 0.25;
    const r = hitAt.rect;
    const yNorm = clamp((hitAt.y - r.y1) / Math.max(1, r.y2 - r.y1), 0, 1);
    registerHit(side, power, yNorm);
  } else {
    registerMiss();
  }
  return true;
}

/* =========================================================
   偵測迴圈（照 whack-slap）
   ========================================================= */
function palmCenter(lm) {
  const ids = [0, 5, 9, 13, 17];
  let x = 0, y = 0;
  ids.forEach(i => { x += lm[i].x; y += lm[i].y; });
  return { x: x / ids.length, y: y / ids.length };
}

function drawTrails(now) {
  trails = trails.filter(t => now - t.t0 < 350);
  trails.forEach(t => {
    const a = 1 - (now - t.t0) / 350;
    ctx.save();
    ctx.globalAlpha = a * (t.hit ? 0.9 : 0.5);
    ctx.strokeStyle = t.hit ? t.color : "#edebeb";
    ctx.lineWidth = (t.hit ? 26 : 14) * a;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    ctx.restore();
  });
}

function loop() {
  requestAnimationFrame(loop);
  if (!handLandmarker || video.readyState < 2 || page.dataset.view !== "play") return;
  if (gameMode === "click") return;             // 滑鼠模式：不偵測手
  if (video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;

  const { w: W, h: H } = stageSize();
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  ctx.clearRect(0, 0, W, H);

  const now = performance.now();
  drawTrails(now);

  const result = handLandmarker.detectForVideo(video, now);
  const handedness = result.handedness || result.handednesses || [];
  const seen = { left: false, right: false };

  result.landmarks.forEach((lm, i) => {
    const label = handedness[i]?.[0]?.categoryName || "Right";
    let side = label === "Left" ? "left" : "right";
    if (CONFIG.SWAP_HANDEDNESS) side = side === "left" ? "right" : "left";
    seen[side] = true;

    const c = palmCenter(lm);
    const cur = { x: (1 - c.x) * W, y: c.y * H, t: now };
    const hist = history[side];
    const prev = hist[hist.length - 1];

    let swinging = false;
    if (prev) {
      const dt = Math.max((now - prev.t) / 1000, 0.001);
      const vx = (cur.x - prev.x) / dt, vy = (cur.y - prev.y) / dt;
      const s = smooth[side];
      s.vx = s.vx * 0.4 + vx * 0.6;
      s.vy = s.vy * 0.4 + vy * 0.6;

      swinging = Math.abs(s.vx) > CONFIG.SWING_SPEED &&
                 Math.abs(s.vx) > Math.abs(s.vy) * CONFIG.HORIZONTAL_RATIO;

      if (running && swinging && now - lastSwing[side] > CONFIG.SWING_COOLDOWN) {
        if (onSwing(side, hist[0], cur, s.vx)) lastSwing[side] = now;
      }
    }
    hist.push(cur);
    if (hist.length > 5) hist.shift();

    // 手的位置：細黑框圓點，揮動時變大
    ctx.beginPath();
    ctx.arc(cur.x, cur.y, swinging ? 40 : 24, 0, Math.PI * 2);
    ctx.fillStyle = HAND_COLOR[side] + (swinging ? "cc" : "88");
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#000";
    ctx.stroke();
    ctx.fillStyle = "#000";
    ctx.font = "500 18px 'ZevHeiTC-N Web', 'Noto Sans TC', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(side === "left" ? "左" : "右", cur.x, cur.y + 6);
  });

  ["left", "right"].forEach(s => {
    if (!seen[s]) { history[s] = []; smooth[s] = { vx: 0, vy: 0 }; }
  });
}

/* ---------- 沒有鏡頭時用滑鼠測試：按住快速橫向拖過青蛙＝揮一巴掌 ---------- */
// 往左拖＝右手、往右拖＝左手（跟真的揮手方向一樣）
let mouseHist = [];
stage.addEventListener("pointermove", e => {
  if (!running || e.buttons !== 1 || gameMode === "click") { mouseHist = []; return; }
  const sr = stage.getBoundingClientRect();
  const cur = { x: e.clientX - sr.left, y: e.clientY - sr.top, t: performance.now() };
  const prev = mouseHist[mouseHist.length - 1];
  mouseHist.push(cur);
  if (mouseHist.length > 5) mouseHist.shift();
  if (!prev) return;
  const dt = Math.max((cur.t - prev.t) / 1000, 0.001);
  const vx = (cur.x - prev.x) / dt, vy = (cur.y - prev.y) / dt;
  const side = vx < 0 ? "right" : "left";
  if (Math.abs(vx) > CONFIG.SWING_SPEED && Math.abs(vx) > Math.abs(vy) * CONFIG.HORIZONTAL_RATIO &&
      cur.t - lastSwing[side] > CONFIG.SWING_COOLDOWN) {
    if (onSwing(side, mouseHist[0], cur, vx)) lastSwing[side] = cur.t;
  }
});

/* ---------- 滑鼠點擊模式：點青蛙＝一巴掌，左右自動輪流 ---------- */
stage.addEventListener("pointerdown", e => {
  if (!running || gameMode !== "click" || e.button !== 0) return;
  if (e.target.closest("button, a")) return;               // 點到「離開」等按鈕不算
  if (performance.now() < busyUntil) return;               // 升階段演出中
  const sr = stage.getBoundingClientRect();
  const x = e.clientX - sr.left, y = e.clientY - sr.top;
  const inRect = (r) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;

  const r = frogRect();
  if (inRect(r)) {
    const side = nextClickSide;
    nextClickSide = side === "left" ? "right" : "left";
    const yNorm = clamp((y - r.raw.y1) / Math.max(1, r.raw.y2 - r.raw.y1), 0, 1);
    registerHit(side, CONFIG.CLICK.POWER, yNorm);
  } else if (CONFIG.MISS_ZONE_PADDING > 0 && inRect(frogRect(CONFIG.MISS_ZONE_PADDING))) {
    registerMiss();                                        // 青蛙附近點空：斷連擊
  }
});

/* =========================================================
   倒數
   ========================================================= */
const sleep = ms => new Promise(r => setTimeout(r, ms));

function showCount(text, mode) {
  countdownEl.dataset.mode = mode;
  countdownEl.textContent = text;
  if (reduceMotion) {
    countdownEl.style.opacity = 1;
    setTimeout(() => (countdownEl.style.opacity = 0), 700);
    return;
  }
  countdownEl.animate(
    [
      { opacity: 0, transform: "translate(-50%, -50%) scale(1.8)" },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.25 },
      { opacity: mode === "final" ? 0.85 : 1, transform: "translate(-50%, -50%) scale(0.95)", offset: 0.75 },
      { opacity: 0, transform: "translate(-50%, -50%) scale(0.7)" }
    ],
    { duration: 950, easing: "ease-out" }
  );
}

// 回傳 false＝倒數途中被中斷（玩家按了離開）
async function runStartCountdown(id) {
  for (let n = CONFIG.START_COUNTDOWN; n >= 1; n--) {
    if (id !== roundId) return false;
    showCount(n, "start");
    playSound("tick", 0);
    await sleep(1000);
  }
  if (id !== roundId) return false;
  showCount("開始！", "start");
  playSound("go");
  return true;
}

/* =========================================================
   排行榜：前 3 名立體頒獎台＋第 4 名以後細線列表
   ========================================================= */
const RANK_LABEL = { 1: "1st", 2: "2nd", 3: "3rd" };
const PODIUM_H = { normal: { 1: 220, 2: 160, 3: 120 }, compact: { 1: 170, 2: 125, 3: 95 } };
const DEPTH = 16;

// 一個台子：SVG 畫正面、頂面、側面（viewBox 寬 100，高度依台子高度換算，立體深度固定 16px；三根同寬、尖角方形）
// 顏色在 css/game.css：第 1 名淡藍、第 2 名淡粉、第 3 名淡綠
function podiumBlock(h, rank) {
  const H = h + DEPTH, d = DEPTH, dx = 16;   // dx：寬度方向的深度（viewBox 單位，會跟著寬度縮放）
  return `<div class="pd-block"><svg aria-hidden="true" viewBox="0 0 100 ${H}" preserveAspectRatio="none">
<polygon class="pd-front" points="0,${d} ${100 - dx},${d} ${100 - dx},${H} 0,${H}"></polygon>
<polygon class="pd-top" points="0,${d} ${dx},0 100,0 ${100 - dx},${d}"></polygon>
<polygon class="pd-side" points="${100 - dx},${d} 100,0 100,${h} ${100 - dx},${H}"></polygon>
</svg><div class="pd-text"><p class="pd-rank"></p><p class="pd-score"></p></div></div>`;
}

// 頒獎台上的 3D 青蛙：每個頒獎台、每個名次建一次就留著（重畫名單時搬回去，不重建）
const podiumFrogs = {};
function podiumFrog(olId, rank, compact) {
  const key = `${olId}-${rank}`;
  if (!podiumFrogs[key]) {
    const el = document.createElement("div");
    el.className = "pd-frog pd-frog3d";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", ["", "第一名：透明泡泡青蛙", "第二名：粉紅愛心青蛙", "第三名：腫臉青蛙"][rank]);
    const frog = createFrogSlap(el, { ...decoFrogOpts, overscan: 1.6, cameraDist: 4.3 });
    frog.setStage(CONFIG.PODIUM_STAGE[rank], true);
    podiumFrogs[key] = { el, frog };
  }
  return podiumFrogs[key].el;
}


// 名字旁的小標籤：鏡頭／滑鼠
function modeTag(r) {
  const tag = document.createElement("span");
  tag.className = `mode-tag mode-${r.mode}`;
  tag.textContent = MODE_TEXT[r.mode];
  return tag;
}

function renderPodium(ol, sorted, meId, compact) {
  ol.textContent = "";
  const hs = PODIUM_H[compact ? "compact" : "normal"];
  [1, 2, 3].forEach(rank => {
    const r = sorted[rank - 1];
    const li = document.createElement("li");
    li.className = `p${rank}` + (r && r.id === meId ? " is-me" : "");
    li.innerHTML = `<p class="pd-name"></p><p class="pd-combo"></p>${podiumBlock(hs[rank], rank)}`;
    const frogEl = podiumFrog(ol.id, rank, compact);
    frogEl.style.opacity = "";
    li.prepend(frogEl);
    // 名字用 textContent 放，名字裡的符號不會被當成程式
    li.querySelector(".pd-name").textContent = r ? r.name + (r.id === meId ? "（你）" : "") : "等你上榜";
    if (r) li.querySelector(".pd-name").appendChild(modeTag(r));
    li.querySelector(".pd-combo").textContent = r ? `最高連擊 ${r.maxCombo}` : " ";
    li.querySelector(".pd-rank").textContent = RANK_LABEL[rank] + (r && r.id === meId ? "　・　你" : "");
    li.querySelector(".pd-score").textContent = r ? fmt(r.score) : "-";
    if (!r) { li.querySelector(".pd-frog").style.opacity = "0.25"; li.dataset.empty = "1"; }
    ol.appendChild(li);
  });
}

// 第 4 名以後；這一場不在名單裡時，在最下面多加一列
function renderList(ol, sorted, meId, last) {
  ol.textContent = "";
  const addRow = (rank, r) => {
    const li = document.createElement("li");
    if (r.id === meId) li.className = "is-me";
    li.innerHTML = '<span class="r"></span><span class="n"></span><span class="c"></span><span class="s"></span>';
    li.querySelector(".r").textContent = String(rank).padStart(2, "0");
    li.querySelector(".n").textContent = r.name + (r.id === meId ? "（你）" : "");
    li.querySelector(".n").appendChild(modeTag(r));
    li.querySelector(".c").textContent = `連擊 ${r.maxCombo}`;
    li.querySelector(".s").textContent = fmt(r.score);
    ol.appendChild(li);
  };
  sorted.slice(3, last).forEach((r, i) => addRow(i + 4, r));
  const myIndex = meId ? sorted.findIndex(r => r.id === meId) : -1;
  if (myIndex >= last) {
    const gap = document.createElement("li");
    gap.className = "gap";
    gap.textContent = "⋮";
    ol.appendChild(gap);
    addRow(myIndex + 1, sorted[myIndex]);
  }
}

function boardSummary(list) {
  const players = new Set(list.map(r => r.name)).size;
  return list.length ? `共 ${fmt(list.length)} 場・${fmt(players)} 位玩家` : "還沒有人上榜，快來當第一名！";
}

let lobbySig = "";
function renderLobbyBoard(list, animate) {
  const sorted = sortScores(list);
  const sig = sorted.slice(0, 10).map(r => r.id + r.score).join("|") + list.length;
  $("boardStatus").textContent = statusText();
  if (sig === lobbySig && !animate) return;     // 名單沒變就不重畫（避免動畫重播）
  lobbySig = sig;
  renderPodium($("podium"), sorted, null, false);
  renderList($("boardList"), sorted, null, 10);
  $("boardInfo").textContent = boardSummary(list);
  animatePodium($("podium"), sorted.slice(0, 3).map(r => r.score).concat([null, null, null]).slice(0, 3));
  animateList($("boardList"));
}

function renderResultBoard(list, meId, animate) {
  const sorted = sortScores(list);
  renderPodium($("resPodium"), sorted, meId, true);
  renderList($("resList"), sorted, meId, 5);
  if (animate) {
    animatePodium($("resPodium"), sorted.slice(0, 3).map(r => r.score).concat([null, null, null]).slice(0, 3));
    animateList($("resList"), 900);
  } else {
    stopHearts($("resPodium"));
    startHearts($("resPodium"));
  }
  $("resBoardInfo").textContent = boardSummary(list);
  const rank = sorted.findIndex(r => r.id === meId) + 1;
  $("resRank").textContent = rank ? `第 ${rank} 名` : "-";
}

async function refreshLobbyBoard() {
  renderLobbyBoard(loadScores(), true);         // 先馬上顯示本機的（播進場動畫）
  renderLobbyBoard(await syncAndLoad(), false); // 再去線上抓最新的（有變才重畫）
}

/* =========================================================
   結算後回到初始頁
   ========================================================= */
let returnTimer = null;
let currentResult = null;                       // 目前結算頁顯示的是哪一場

function stopAutoReturn() {
  clearInterval(returnTimer);
  returnTimer = null;
  nextBtn.textContent = "換下一位玩家";
}

function startAutoReturn() {
  stopAutoReturn();
  let left = CONFIG.AUTO_RETURN_SECONDS;
  if (!left) return;
  nextBtn.textContent = `換下一位玩家（${left}）`;
  returnTimer = setInterval(() => {
    left--;
    if (left <= 0) goToLobby(true);
    else nextBtn.textContent = `換下一位玩家（${left}）`;
  }, 1000);
}

function resetFrog() {
  frogStage = 1;
  stage.dataset.stage = "1";
  frog.resetGame();
  applyStageTint();
}

// 回到初始頁；clearName＝換下一位玩家（清掉名字）
function goToLobby(clearName) {
  stopAutoReturn();
  currentResult = null;
  if (clearName) nameInput.value = "";
  nameHint.textContent = "";
  startBtn.disabled = false;
  startBtn.textContent = "進入遊戲 →";
  setView("lobby");
  refreshLobbyBoard();                          // 順便更新別人剛玩完的成績
  nameInput.focus();
}

// 結算頁上動了滑鼠或鍵盤，就不要自動跳走
["pointerdown", "keydown"].forEach(ev => $("result").addEventListener(ev, stopAutoReturn));
nextBtn.addEventListener("click", () => goToLobby(true));
againBtn.addEventListener("click", () => { stopAutoReturn(); startGame(); });

/* =========================================================
   初始化、開始與結束
   ========================================================= */
async function initTracking() {
  const { HandLandmarker, FilesetResolver } = await import(VISION_URL);
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  handLandmarker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
    runningMode: "VIDEO",
    numHands: 2
  });

  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30 }, facingMode: "user" },
    audio: false
  });
  video.srcObject = stream;
  await new Promise(res => (video.onloadeddata = res));
  loop();
}

let playerName = "";
let cameraFailed = false;

async function startGame() {
  const name = nameInput.value.trim();
  if (!name) {
    setView("lobby");
    nameHint.textContent = "請先輸入你的名字";
    nameInput.focus();
    return;
  }
  nameHint.textContent = "";
  stopAutoReturn();
  currentResult = null;
  playerName = name;
  playerNameEl.textContent = name;

  unlockAudio();
  startBtn.disabled = true;
  startBtn.textContent = "載入中…";

  if (gameMode === "camera" && !handLandmarker && !MOUSE_TEST && !cameraFailed) {
    try {
      await initTracking();
    } catch (err) {
      console.error(err);
      cameraFailed = true;                      // 再按一次就直接用滑鼠玩
      setView("lobby");
      nameHint.textContent = "鏡頭開不了：請允許鏡頭權限，並用 localhost 或 https 開啟；或改選上面的「滑鼠點擊」模式。";
      startBtn.disabled = false;
      startBtn.textContent = "進入遊戲 →";
      return;
    }
  }

  const id = ++roundId;
  // 這一局的模式：滑鼠模式不放鏡頭畫面當背景，改用 #stage 的底色
  stage.dataset.mode = gameMode;
  frog.params.background = gameMode === "click" ? "none" : "video";
  frog.applyParams();
  nextClickSide = CONFIG.CLICK.FIRST_SIDE;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  score = 0; hits = 0; combo = 0; maxCombo = 0;
  busyUntil = 0;
  morphing = false;
  lastHitPos = null;
  resetFrog();
  timeLeft = CONFIG.GAME_SECONDS;
  setScoreNow(0);
  timeEl.textContent = timeLeft;
  timeEl.parentElement.classList.remove("urgent");
  updateComboUI(false);
  updateStageHud();
  startBtn.disabled = false;
  startBtn.textContent = "進入遊戲 →";
  stopHearts($("podium"));
  stopHearts($("resPodium"));
  setView("play");

  if (!(await runStartCountdown(id))) return;
  running = true;
  if (L2_TEST) { endGame(); return; }                                                 // 測試用：直接進第二關
  if (STAGE4_TEST) { score = CONFIG.STAGE4_AT; setScoreNow(score); setFrogStage(4); }   // 測試用

  clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    if (morphing) return;                       // 變身中倒數暫停
    timeLeft--;
    timeEl.textContent = timeLeft;

    if (timeLeft > 0 && timeLeft <= CONFIG.FINAL_COUNTDOWN) {
      timeEl.parentElement.classList.add("urgent");
      showCount(timeLeft, "final");
      playSound("tick", CONFIG.FINAL_COUNTDOWN - timeLeft);
    }
    if (timeLeft <= 0) endGame();
  }, 1000);
}

// 中途按「離開」：這一局不記成績，回到初始頁
function quitGame() {
  roundId++;
  running = false;
  morphing = false;
  clearInterval(countdownTimer);
  breakCombo(false);
  resetFrog();
  goToLobby(false);
}
exitBtn.addEventListener("click", quitGame);

// 結算頁進場：3D 大分數往上滾，四格數據依序跳出
let resultScore = 0;                            // 結算頁顯示的總分（第一關＋第二關）
function playResultIntro() {
  const scoreSpan = $("resScore");
  countUp(scoreSpan, resultScore, 300, 1400);
  countUp($("resHits"), l1.hits, 900, 700, " 次");
  countUp($("resCombo"), l1.maxCombo, 1000, 700);
  resScore3d.play(resultScore, 300, 1400);            // 3D 數字一起跳動累加
  if (reduceMotion) return;
  [...$("resStats").children].forEach((cell, i) => cell.animate(
    [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
    { duration: 450, delay: 700 + i * 120, easing: "ease-out", fill: "backwards" }));
}

// 結算頁的 3D 青蛙：變成這一局最後的階段，左右各留一個掌痕（停一下再慢慢彈回）
function setResultFrog(n) {
  resFrog.resetGame();
  resScore3d.setStage(n);                       // 3D 分數的玻璃跟著青蛙的階段變
  if (n >= 2) resFrog.setStage(n);
  const hold = resFrog.params.holdTime;
  resFrog.params.holdTime = 1.6;
  setTimeout(() => resFrog.slapHand("right", 0.8, 0.5), 500);
  setTimeout(() => resFrog.slapHand("left", 0.7, 0.45), 850);
  setTimeout(() => { resFrog.params.holdTime = hold; }, 2600);   // 掌痕停 1.6 秒後再彈回
}

// 依分數挑推薦商品：從高往低找第一個符合的
function recommend(s) {
  return [...CONFIG.PRODUCTS].sort((a, b) => b.minScore - a.minScore).find(p => s >= p.minScore) || CONFIG.PRODUCTS[0];
}

// 第一關結束 → 進第二關（康康舞曲）；第二關打完才出結算
let l1 = null;                                  // 第一關的成績
function endGame() {
  running = false;
  timeEl.parentElement.classList.remove("urgent");
  clearInterval(countdownTimer);
  breakCombo(false);
  l1 = { score, hits, maxCombo, stage: frogStage };
  if (SKIP_L2) { showResult(null); return; }
  setView("cancan");
  cancan.start();
}

// 兩關都打完：記錄成績、顯示結算頁（l2＝第二關的成績；null＝沒玩第二關）
function showResult(l2) {
  const total = l1.score + (l2 ? l2.score : 0);
  resultScore = total;
  // 記錄這一場的成績（先存本機，有設定線上資料庫的話再補傳）
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: playerName, score: total, hits: l1.hits, maxCombo: l1.maxCombo, stage: l1.stage, mode: gameMode, t: Date.now(),
    l1Score: l1.score,
    l2: l2 ? { score: l2.score, perfect: l2.perfect, good: l2.good, miss: l2.miss, wrong: l2.wrong, extra: l2.extra,
               maxCombo: l2.maxCombo, total: l2.total, meanAbsMs: l2.meanAbsMs,
               byType: Object.fromEntries(Object.entries(l2.byType).map(([k, v]) => [k, [v.hit, v.total]])) } : null
  };
  const local = addScore(record);
  currentResult = record.id;

  // 結算頁
  $("resName").textContent = playerName;
  $("resStage").textContent = STAGE_TEXT[l1.stage];
  const p = recommend(total);
  $("recoName").textContent = p.name;
  $("recoDesc").textContent = p.desc;
  const reco = $("recoLink");
  reco.href = p.url;
  {
    const label = p.label || "去商店看看 ↗";
    const m = label.match(/^(.*?)\s*([↗→←↓])$/);   // 結尾有箭頭：包成 span，滑鼠移入時箭頭滑入
    reco.textContent = m ? m[1] + " " : label;
    if (m) {
      const a = document.createElement("span");
      a.className = "hover-arrow " + ({ "↗": "ha-up-right", "→": "ha-right", "←": "ha-left", "↓": "ha-down" })[m[2]];
      a.setAttribute("aria-hidden", "true");
      a.textContent = m[2];
      reco.append(a);
    }
  }
  if (p.newTab) { reco.target = "_blank"; reco.rel = "noopener noreferrer"; }   // 外部網站另開分頁
  else { reco.removeAttribute("target"); reco.removeAttribute("rel"); }
  renderResultBoard(local, record.id, true);

  setView("result");
  playResultIntro();
  setResultFrog(l1.stage);
  startAutoReturn();

  // 在背景同步線上榜單；回來時如果還停在這一場的結算頁，就更新名次
  syncAndLoad().then(list => {
    if (currentResult !== record.id) return;
    renderResultBoard(list, record.id, false);
  });
}

/* ---------- 大廳：選遊玩模式（說明文字跟著換） ---------- */
function applyModeCopy() {
  const c = MODE_COPY[gameMode];
  $("gameDesc").textContent = c.desc;
  $("step2Title").textContent = c.step2[0];
  $("step2Sub").textContent = c.step2[1];
  document.querySelectorAll('input[name="playMode"]').forEach(r => { r.checked = r.value === gameMode; });
}
document.querySelectorAll('input[name="playMode"]').forEach(r => r.addEventListener("change", () => {
  if (!r.checked) return;
  gameMode = r.value === "click" ? "click" : "camera";
  try { localStorage.setItem(MODE_KEY, gameMode); } catch (e) { /* 存不了就只記在這次 */ }
  nameHint.textContent = "";
  applyModeCopy();
}));
applyModeCopy();

/* ---------- 啟動 ---------- */
applyStageTint();
updateStageHud();
startForm.addEventListener("submit", e => { e.preventDefault(); startGame(); });
nameInput.addEventListener("input", () => { nameHint.textContent = ""; });
refreshLobbyBoard();
