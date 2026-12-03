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
import { createBubblePanel } from './bubblePanel.js';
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
    { minScore: 0,    name: "哎。要好好運動呀",   desc: "不累不累丸吃下去，能臥推200kg", url: "store.html" },
    { minScore: 2888, name: "哎。要好好運動呀", desc: "不累不累丸吃下去，能臥推200kg", url: "store.html" },
    { minScore: 7777, name: "很棒!!!!!!!",       desc: "青蛙貼布買回家囤一下吧", url: "store.html" },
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
const playerNameEl = $("playerName"), againBtn = $("againBtn"), exitBtn = $("exitBtn");
let shareData = null;                           // 這一局要分享的資料（成績圖用）

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOUSE_TEST = new URLSearchParams(location.search).has("mouse");   // 網址加 ?mouse：不開鏡頭，用滑鼠拖曳測試
const STAGE4_TEST = new URLSearchParams(location.search).has("stage4");
const SHORT_TEST = new URLSearchParams(location.search).has("short");   // 網址加 ?short：一局只有 5 秒（測試結算頁用）
// 網址加 ?stage4：開始後直接跳到階段 4（測試用）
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
// 初始頁的大青蛙：背景是「青蛙後面那塊網頁」（白底＋大標題），玻璃會折射出後面的字
const heroBg = document.createElement("canvas");
// 自發光調低、玻璃加厚：後面的字比較看得出來、折射比較明顯（液態玻璃）
// 大青蛙透出後面的字：玻璃後面放一張「青蛙底下那塊網頁」的圖（大標題＋右邊那一欄）
// HERO_THICK＝玻璃厚度：0＝字原地透出來、不扭曲（現在）；0.15 左右＝液態玻璃折射（字會被推開、邊緣有彩虹）
const HERO_REFRACT = true, HERO_THICK = 0;
const heroFrog = createFrogSlap($("heroFrog"), HERO_REFRACT
  ? { ...decoFrogOpts, cameraDist: 3.5, background: "page", bgCanvas: heroBg, glow: 0.08, thickness: HERO_THICK }
  : { ...decoFrogOpts, cameraDist: 3.5 });   // 鏡頭拉到最近（3.5 是 frogSlap 允許的最近距離）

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
// 把青蛙畫布底下那塊網頁畫進 heroBg：白底＋大標題每一行（位置、寬度照網頁上量到的，一比一對齊）
function drawHeroBg() {
  if (!HERO_REFRACT) return;
  const cv = heroFrog.canvas;
  if (!cv || !cv.isConnected) return;
  const r = cv.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  heroBg.width = Math.round(r.width * dpr); heroBg.height = Math.round(r.height * dpr);
  const x = heroBg.getContext("2d");
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.fillStyle = getComputedStyle(document.body).backgroundColor || "#fff";
  if (/rgba\(0, 0, 0, 0\)|transparent/.test(x.fillStyle)) x.fillStyle = "#fff";
  x.fillRect(0, 0, r.width, r.height);
  drawSideInto(x, r);                            // 右邊那一欄（教學／排行榜／開始）也畫進去：青蛙疊在它上面時折射得到
  for (const span of document.querySelectorAll(".g-title-en, .g-title-zh")) {
    const cs = getComputedStyle(span);
    x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    x.fillStyle = cs.color; x.textBaseline = "middle";
    // 每一行是 <br> 隔開的一個文字節點：用 Range 量出它在網頁上的位置
    [...span.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).forEach(n => {
      const t = n.textContent.trim(), rg = document.createRange(); rg.selectNodeContents(n);
      const lr = rg.getBoundingClientRect(); if (!lr.width) return;
      const mw = x.measureText(t).width || 1;
      x.save();
      x.translate(lr.left - r.left, lr.top - r.top + lr.height / 2);
      x.scale(lr.width / mw, 1);                    // 寬度跟網頁上的字一樣（字寬設定不同也對得上）
      x.fillText(t, 0, 0);
      x.restore();
    });
  }
  heroFrog.refreshBg();
}
// 把右邊那一欄畫成圖：底色、框線、底線、文字、輸入框的字（簡化版，只給折射用）
function drawSideInto(x, r) {
  const side = document.querySelector(".g-lobby .g-side");
  if (!side) return;
  const rr = (k) => [k.left - r.left, k.top - r.top, k.width, k.height];
  const clear = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  for (const el of [side, ...side.querySelectorAll("*")]) {
    if (!el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue;
    const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue;
    // 在會捲動的名單裡：只畫露出來的那一段（被捲走、藏起來的列不畫）
    const box = el.closest(".g-list");
    x.save();
    if (box && box !== el) { const k = box.getBoundingClientRect(); x.beginPath(); x.rect(k.left - r.left, k.top - r.top, k.width, k.height); x.clip(); }
    drawOne(el, cs, b);
    x.restore();
  }
  function drawOne(el, cs, b) {
    const [bx, by, bw, bh] = rr(b), rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, bh / 2, bw / 2);
    if (!clear(cs.backgroundColor)) { x.fillStyle = cs.backgroundColor; x.beginPath(); x.roundRect(bx, by, bw, bh, rad); x.fill(); }
    const bt = parseFloat(cs.borderTopWidth), bb = parseFloat(cs.borderBottomWidth), bl = parseFloat(cs.borderLeftWidth), br = parseFloat(cs.borderRightWidth);
    if (bt && bb && bl && br && cs.borderTopStyle !== "none") {
      x.strokeStyle = cs.borderTopColor; x.lineWidth = bt; x.beginPath(); x.roundRect(bx + bt / 2, by + bt / 2, bw - bt, bh - bt, Math.max(0, rad - bt / 2)); x.stroke();
    } else {
      x.fillStyle = cs.borderBottomColor;
      if (bb && cs.borderBottomStyle !== "none") x.fillRect(bx, by + bh - bb, bw, bb);
      if (bt && cs.borderTopStyle !== "none") { x.fillStyle = cs.borderTopColor; x.fillRect(bx, by, bw, bt); }
    }
    if (el.tagName === "INPUT") {
      const t = el.value || el.placeholder; if (!t) return;
      x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; x.letterSpacing = cs.letterSpacing;
      x.fillStyle = el.value ? cs.color : "#5f5f5f"; x.textBaseline = "middle";
      x.fillText(t, bx + parseFloat(cs.paddingLeft), by + bh / 2);
      return;
    }
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const lr = rg.getBoundingClientRect(); if (!lr.width) continue;
      x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; x.letterSpacing = cs.letterSpacing;
      x.fillStyle = cs.color; x.textBaseline = "middle";
      const t = n.textContent.trim(), mw = x.measureText(t).width || 1;
      x.save(); x.translate(lr.left - r.left, lr.top - r.top + lr.height / 2); x.scale(lr.width / mw, 1); x.fillText(t, 0, 0); x.restore();
    }
  }
  x.letterSpacing = "0px";
}
// 右邊那一欄有變（打開／收起、排行榜更新、打字、切換模式）：下一格重畫折射用的圖
{
  let queued = false;
  const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; drawHeroBg(); }); };
  const side = document.querySelector(".g-lobby .g-side");
  if (side) {
    new MutationObserver(redraw).observe(side, { subtree: true, childList: true, characterData: true, attributes: true });
    side.addEventListener("input", redraw); side.addEventListener("change", redraw);
    side.addEventListener("transitionend", redraw); side.addEventListener("animationend", redraw, true);
  }
}
// 大青蛙疊在所有東西上面，但不擋住下面的按鈕：點下去時看有沒有點到青蛙本身，有才打青蛙
{
  const lobby = $("lobby");
  let ate = false;
  lobby.addEventListener("pointerdown", (e) => {
    ate = false;
    if (document.body.dataset.view !== "lobby" || e.button !== 0) return;
    if (!heroFrog.hitTest(e.clientX, e.clientY)) return;
    ate = true; e.preventDefault(); e.stopPropagation();
    heroFrog.slapAt(e.clientX, e.clientY);
  }, true);
  lobby.addEventListener("click", (e) => { if (ate) { e.preventDefault(); e.stopPropagation(); ate = false; } }, true);
  lobby.addEventListener("pointermove", (e) => { lobby.style.cursor = heroFrog.hitTest(e.clientX, e.clientY) ? "pointer" : ""; });
}
if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(drawHeroBg));
const HERO_ASPECT = 1.18;  // 青蛙本身的寬高比
const HERO_SCALE = 1.2;    // 框比青蛙大多少
const HERO_DY = 0.019;     // 青蛙在框裡稍微偏上，框往下挪一點補回來
// 初始頁的大青蛙：放在畫面正中間、疊在所有東西前面，大小跟首頁捏捏青蛙一樣；
// 手機、直拿的平板改成排在標題下面，大小交給 CSS
const LOBBY_STACK = "(max-width: 760px), (orientation: portrait) and (max-width: 1100px)";
function layoutHeroFrog() {
  const el = $("heroFrog"), box = $("lobby");
  if (!el || !box || !box.offsetParent) return;
  if (matchMedia(LOBBY_STACK).matches) {
    for (const k of ["top", "left", "width", "height"]) el.style[k] = "";
    requestAnimationFrame(drawHeroBg);
    return;
  }
  const bw = box.clientWidth, bh = box.clientHeight;
  // 跟首頁捏捏青蛙一樣大：青蛙寬＝畫面寬的 60%，但不超過高度的 1.048 倍（矮螢幕時照高度縮小）
  // 0.952：青蛙在 3D 框裡實際畫出來比算的小一點，先放大補回來
  const A = Math.min(bw * 0.6, bh * 1.048);
  let h = A / 0.952 / HERO_ASPECT;
  const w = h * HERO_ASPECT;
  const cx = bw * 0.5, cy = bh * 0.5;   // 正中間
  const H = h * HERO_SCALE, W = w * HERO_SCALE;
  Object.assign(el.style, { top: `${cy - H / 2 + H * HERO_DY}px`, left: `${cx - W / 2}px`, width: `${W}px`, height: `${H}px` });
  requestAnimationFrame(drawHeroBg);   // 等畫布跟著新大小排好再畫
}
const layoutFrogs = layoutHeroFrog;
// 一進到遊戲頁：大青蛙先被呼一巴掌＋巴掌聲（開場；減少動態時不打）
// 瀏覽器規定：使用者還沒點過頁面時不能自動出聲，這時就只打不出聲
if (!reduceMotion) setTimeout(() => {
  if (document.body.dataset.view !== "lobby") return;
  heroFrog.slapHand("right", 0.85, 0.5);          // 巴掌聲由下面的 slapSoundOn 負責
}, 900);
layoutFrogs();
// 初始頁一屏的高度＝螢幕高度扣掉導覽列（手機導覽列會換行變高）
{
  const nav = document.querySelector(".nav");
  const setNavH = () => document.documentElement.style.setProperty("--nav-h", `${nav ? nav.offsetHeight : 64}px`);
  setNavH(); if (nav) new ResizeObserver(setNavH).observe(nav);
}
new ResizeObserver(layoutHeroFrog).observe($("lobby"));
window.addEventListener("resize", layoutFrogs);
if (document.fonts) document.fonts.ready.then(layoutFrogs);
const resFrog = createFrogSlap($("resFrog"), { ...decoFrogOpts, cameraDist: 3.6, overscan: 1.4 });   // 結算頁左邊的大青蛙：畫布放大 1.4 倍，打擊光環、星星不會被切掉
// 裝飾用的青蛙（大廳大青蛙、結算頁小青蛙、頒獎台青蛙）被打：巴掌聲＋呱一聲，越大力聲音越高
// （瀏覽器規定使用者點過頁面之後才能出聲；還不能出聲時就只打不出聲）
function slapSoundOn(f) {
  f.onSlap(ev => {
    try { unlockAudio(); } catch (e) { return; }
    if (!ac || ac.state !== "running") return;
    const tier = Math.min(2, Math.round((ev.strength || 0.5) * 2));
    playSound("hit", tier);
    setTimeout(() => playSound("croak", tier), 70);
  });
}
slapSoundOn(heroFrog);
slapSoundOn(resFrog);
// 結算頁的 3D 推薦名稱：跟原本 3D 分數同一套彩虹玻璃字（跟著青蛙階段變），置中、點一下彈一下
const RECO_FONT = { fontUrl: "img/3d/reco-text.json", chars: "", align: "center", cap: 0.88 };
const recoName3d = createScore3D($("recoName3d"), RECO_FONT);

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
  if (ol.id === "podium" || ol.id === "resPodium") return;   // 黑白排行榜不冒愛心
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
    slapSoundOn(frog);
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
    const lobbyPodium = ol.id === "podium" || ol.id === "resPodium";   // 大廳、結算頁：黑白極簡，不放青蛙
    const frogEl = lobbyPodium ? null : podiumFrog(ol.id, rank, compact);
    if (frogEl) { frogEl.style.opacity = ""; li.prepend(frogEl); }
    // 名字用 textContent 放，名字裡的符號不會被當成程式
    li.querySelector(".pd-name").textContent = r ? r.name + (r.id === meId ? "（你）" : "") : "等你上榜";
    if (r) li.querySelector(".pd-name").appendChild(modeTag(r));
    li.querySelector(".pd-combo").textContent = r ? `最高連擊 ${r.maxCombo}` : " ";
    li.querySelector(".pd-rank").textContent = RANK_LABEL[rank] + (r && r.id === meId ? "　・　你" : "");
    li.querySelector(".pd-score").textContent = r ? fmt(r.score) : "-";
    if (!r) { if (frogEl) frogEl.style.opacity = "0.25"; li.dataset.empty = "1"; }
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
  renderPodium($("podium"), sorted, null, true);
  renderList($("boardList"), sorted, null, 10);
  $("boardInfo").textContent = boardSummary(list);
  lobbyTop3 = sorted.slice(0, 3).map(r => r.score).concat([null, null, null]).slice(0, 3);
  if (!$("accBoardBody").hidden) { animatePodium($("podium"), lobbyTop3); animateList($("boardList")); }   // 排行榜收著的時候，等打開再播
}
let lobbyTop3 = [null, null, null], resTop3 = [null, null, null];

/* ---------- 初始頁右上：遊戲教學／排行榜，一次只開一個 ---------- */
function openAcc(id) {
  const group = $(id).closest(".g-acc");
  group.querySelectorAll(".g-acc-item").forEach(item => {
    const on = item.id === id && !item.classList.contains("is-open");
    item.classList.toggle("is-open", on);
    item.querySelector(".g-acc-head").setAttribute("aria-expanded", on);
    const body = item.querySelector(".g-acc-body");
    body.hidden = !on;
    if (on && !reduceMotion) body.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "ease-out" });
  });
  if (id === "accBoard" && !$("accBoardBody").hidden) { animatePodium($("podium"), lobbyTop3); animateList($("boardList")); }
  if (id === "resBoard" && !$("resBoardBody").hidden) { animatePodium($("resPodium"), resTop3); animateList($("resList")); }
}
document.querySelectorAll("button.g-acc-head").forEach(btn => btn.addEventListener("click", () => openAcc(btn.closest(".g-acc-item").id)));

function renderResultBoard(list, meId, animate) {
  const sorted = sortScores(list);
  renderPodium($("resPodium"), sorted, meId, true);
  renderList($("resList"), sorted, meId, 5);
  if (animate && !$("resBoardBody").hidden) {
    animatePodium($("resPodium"), sorted.slice(0, 3).map(r => r.score).concat([null, null, null]).slice(0, 3));
    animateList($("resList"), 900);
  } else {
    stopHearts($("resPodium"));
    startHearts($("resPodium"));
  }
  $("resBoardInfo").textContent = boardSummary(list);
  const rank = sorted.findIndex(r => r.id === meId) + 1;
  $("resRank").textContent = rank ? `第 ${rank} 名` : "-";
  if (shareData) shareData.r = rank;
  resTop3 = sorted.slice(0, 3).map(r => r.score).concat([null, null, null]).slice(0, 3);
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
  $("againCount").textContent = "";
}

function startAutoReturn() {
  stopAutoReturn();
  let left = CONFIG.AUTO_RETURN_SECONDS;
  if (!left) return;
  $("againCount").textContent = `（${left}）`;
  returnTimer = setInterval(() => {
    left--;
    if (left <= 0) goToLobby(true);
    else $("againCount").textContent = `（${left}）`;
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
// 再玩一次：回大廳、名字清空（展場輪流玩，下一位直接輸入自己的名字）
againBtn.addEventListener("click", () => goToLobby(true));

/* =========================================================
   分享：QR code → 手機打開這一局的成績圖（成績寫在網址裡，不用資料庫）
   ========================================================= */
// 網址：在 GitHub Pages 上就用目前的網址；在電腦本機測試時改用線上網址，手機才打得開
const SHARE_BASE = "https://tsann0918.github.io/game.html";
const b64u = {
  enc: (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (str) => new TextDecoder().decode(Uint8Array.from(atob(str.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))),
};
function shareUrl() {
  const base = /github\.io$/.test(location.hostname) ? location.origin + location.pathname : SHARE_BASE;
  return `${base}#card=${b64u.enc(JSON.stringify(shareData))}`;
}
let qrLib = null;
function loadQr() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!qrLib) qrLib = new Promise((ok, no) => {
    const sc = document.createElement("script");
    sc.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
    sc.onload = () => ok(window.qrcode); sc.onerror = no;
    document.head.appendChild(sc);
  });
  return qrLib;
}
async function drawQr(url) {
  const cv = $("shareQr"), x = cv.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height);
  try {
    const qrcode = await loadQr();
    const q = qrcode(0, "M"); q.addData(url, "Byte"); q.make();
    const n = q.getModuleCount(), quiet = 4, cell = Math.floor(cv.width / (n + quiet * 2)), off = Math.floor((cv.width - cell * n) / 2);
    x.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(off + c * cell, off + r * cell, cell, cell);
    $("shareMsg").textContent = "";
  } catch (e) {
    $("shareMsg").textContent = "QR code 載入失敗，可以改用「複製連結」。";
  }
}
let shareReturnFocus = null;
function openShare() {
  if (!shareData) return;
  stopAutoReturn();
  shareReturnFocus = document.activeElement;
  $("shareDlg").hidden = false;
  drawQr(shareUrl());
  $("shareClose").focus();
}
function closeShare() {
  $("shareDlg").hidden = true;
  if (shareReturnFocus) shareReturnFocus.focus();
}
$("shareBtn").addEventListener("click", openShare);
$("shareClose").addEventListener("click", closeShare);
$("shareDlg").addEventListener("click", (e) => { if (e.target === $("shareDlg")) closeShare(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("shareDlg").hidden) closeShare(); });
$("shareCopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(shareUrl()); $("shareMsg").textContent = "連結已複製"; }
  catch (e) { $("shareMsg").textContent = shareUrl(); }
});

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
  timeLeft = SHORT_TEST ? 5 : CONFIG.GAME_SECONDS;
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
let resultScore = 0;                            // 結算頁顯示的分數
function playResultIntro() {
  const scoreSpan = $("resScore");
  countUp(scoreSpan, resultScore, 300, 1400);
  countUp($("resHits"), l1.hits, 900, 700, " 次");
  countUp($("resCombo"), l1.maxCombo, 1000, 700);
  if (reduceMotion) return;
  [...$("resStats").children].forEach((cell, i) => cell.animate(
    [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
    { duration: 450, delay: 700 + i * 120, easing: "ease-out", fill: "backwards" }));
}

// 結算頁的 3D 青蛙：變成這一局最後的階段，左右各留一個掌痕（停一下再慢慢彈回）
function setResultFrog(n) {
  resFrog.resetGame();
  recoName3d.setStage(n);                       // 3D 推薦名稱的玻璃跟著青蛙的階段變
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

// 遊戲結束 → 結算
let l1 = null;                                  // 這一局的成績
function endGame() {
  running = false;
  timeEl.parentElement.classList.remove("urgent");
  clearInterval(countdownTimer);
  breakCombo(false);
  // 分數到了但還沒來得及變身（時間剛好到）：結算照分數算階段，青蛙、推薦、色塊才會一致
  const scoreStage = score >= CONFIG.STAGE4_AT ? 4 : score >= CONFIG.STAGE3_AT ? 3 : score >= CONFIG.STAGE2_AT ? 2 : 1;
  l1 = { score, hits, maxCombo, stage: Math.max(frogStage, scoreStage) };
  showResult();
}

// 記錄成績、顯示結算頁
let bubblePanel = null;                          // 階段 4 的 3D 泡泡色塊（用到才建立）
function showResult() {
  const total = l1.score;
  resultScore = total;
  // 記錄這一場的成績（先存本機，有設定線上資料庫的話再補傳）
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: playerName, score: total, hits: l1.hits, maxCombo: l1.maxCombo, stage: l1.stage, mode: gameMode, t: Date.now()
  };
  const local = addScore(record);
  currentResult = record.id;

  // 結算頁
  $("resName").textContent = playerName;
  $("resStage").textContent = STAGE_TEXT[l1.stage];
  $("result").dataset.stage = String(l1.stage);   // 右邊色塊跟著這一局的階段換色
  if (l1.stage >= 4) { bubblePanel = bubblePanel || createBubblePanel(document.querySelector("#result .r-side")); bubblePanel.setActive(true); }
  else if (bubblePanel) bubblePanel.setActive(false);   // 階段 4：右邊色塊換成 3D 泡泡膜（顏色跟 3D 字一起流動）
  const p = recommend(total);
  $("recoName").textContent = p.name;
  try { recoName3d.show(p.name); } catch (e) { console.warn("3D 推薦名稱建模失敗", e); }   // 字出錯也不能卡住結算
  shareData = { n: playerName, s: total, h: l1.hits, c: l1.maxCombo, g: l1.stage, p: CONFIG.PRODUCTS.indexOf(p), r: 0 };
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

/* =========================================================
   成績圖：手機掃分享的 QR code 打開 game.html#card=…
   照結算畫面的版面，在手機上重畫成一張圖（3D 青蛙＋3D 推薦名稱＋分數和數據），可以長按儲存
   ========================================================= */
if (location.hash.startsWith("#card=")) {
  let d = null;
  try { d = JSON.parse(b64u.dec(location.hash.slice(6))); } catch (e) { d = null; }
  setView("card");
  if (!d || !Number.isFinite(+d.s)) $("cardStatus").textContent = "這個成績連結好像壞掉了，去玩一局吧！";
  else renderCard(d).catch((e) => { console.error(e); $("cardStatus").textContent = "成績圖做不出來，換個瀏覽器試試看。"; });
}

async function renderCard(d) {
  const stageN = Math.min(4, Math.max(1, d.g | 0));
  const prod = CONFIG.PRODUCTS[d.p] || recommend(+d.s);
  const name = String(d.n || "無名氏").slice(0, 12);
  // 3D：在畫面後面先畫出青蛙和推薦名稱（截圖要打開 preserve）
  const cf = createFrogSlap($("cardFrog"), { ...decoFrogOpts, lookAtPointer: false, fx: false, cameraDist: 3.5, overscan: 1, preserve: true });
  if (stageN >= 2) cf.setStage(stageN, true);
  const cn = createScore3D($("cardName"), { ...RECO_FONT, preserve: true, floatAmp: 0 });
  cn.setStage(stageN); cn.show(prod.name);

  const FF = '"ZevHeiTC-N Web", "Noto Sans TC", sans-serif';
  const stats = [["打中", `${fmt(+d.h || 0)} 次`], ["最高連擊", fmt(+d.c || 0)], ["青蛙最後", STAGE_TEXT[stageN]], ["名次", d.r ? `第 ${d.r} 名` : "-"]];
  const texts = [`${name}，這回合得分`, fmt(+d.s), prod.desc, "FROGet", "tsann0918.github.io", ...stats.flat()].join("");
  if (document.fonts) await Promise.all([400, 700, 900].map((w) => document.fonts.load(`${w} 40px ${FF}`, texts))).catch(() => {});
  const t0 = performance.now();
  while (!cn.isReady() && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 1500));   // 等青蛙、字的材質和光影穩定

  // 合成：1600×900（畫 2 倍大，存起來比較清楚）
  const W = 1600, H = 900, K = 2, cv = document.createElement("canvas");
  cv.width = W * K; cv.height = H * K;
  const x = cv.getContext("2d"); x.scale(K, K);
  const PW = 536, PX = W - PW, PAD = 64, IN = 32;   // 右邊萊姆綠資訊欄
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  {   // 右邊色塊跟結算頁一樣：1–2 萊姆綠、3 粉紅、4 泡泡彩虹
    const g = +d.g || 1;
    if (g >= 4) {
      x.fillStyle = "#f4f7ff"; x.fillRect(PX, 0, PW, H);
      for (const [cx, cy, r, col] of [[0, 0, 1.1, "rgba(200,250,110,0.95)"], [1, 0.45, 0.9, "rgba(0,218,255,0.42)"], [0.3, 1, 1.1, "rgba(255,186,209,0.95)"]]) {
        const gr = x.createRadialGradient(PX + cx * PW, cy * H, 0, PX + cx * PW, cy * H, r * H * 0.75);
        gr.addColorStop(0, col); gr.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = gr; x.fillRect(PX, 0, PW, H);
      }
    } else { x.fillStyle = g === 3 ? "#ffbad1" : "#c8fa6e"; x.fillRect(PX, 0, PW, H); }
  }
  // 左：FROGet、青蛙、3D 推薦名稱、說明
  x.fillStyle = "#000"; x.textBaseline = "top";
  x.font = `500 30px ${FF}`; x.letterSpacing = "4px"; x.fillText("FROGet", PAD, 40); x.letterSpacing = "0px";
  const LW = PX - PAD * 2;
  const fc = cf.canvas, fr = fc.width / fc.height, fh = 500, fw = fh * fr;
  x.drawImage(fc, PAD + (LW - fw) / 2, 100, fw, fh);
  const nc = cn.canvas, nh = LW * nc.height / nc.width;
  x.drawImage(nc, PAD, 620, LW, nh);
  x.fillStyle = "#5f5f5f"; x.font = `400 24px ${FF}`;
  let line = "", y = 620 + nh + 18;
  for (const ch of prod.desc) {
    if (x.measureText(line + ch).width > LW && line) { x.fillText(line, PAD, y); line = ""; y += 36; }
    line += ch;
  }
  if (line) x.fillText(line, PAD, y);
  // 右：標題、分數、數據
  const RX = PX + IN, RW = PW - IN - PAD;
  x.fillStyle = "#000"; x.font = `400 24px ${FF}`; x.fillText(`${name}，這回合得分`, RX, 40);
  const sc = fmt(+d.s);
  let fs = 150; x.font = `900 ${fs}px ${FF}`;
  while (x.measureText(sc).width > RW && fs > 40) { fs -= 4; x.font = `900 ${fs}px ${FF}`; }
  x.fillText(sc, RX, 96);
  let ry = 96 + fs + 28;
  x.fillRect(RX, ry, RW, 1.5);
  x.font = `400 24px ${FF}`; x.textBaseline = "middle";
  for (const [k, v] of stats) {
    x.textAlign = "left"; x.fillText(k, RX, ry + 30);
    x.textAlign = "right"; x.fillText(v, RX + RW, ry + 30);
    ry += 60; x.fillRect(RX, ry, RW, 1.5);
  }
  x.textAlign = "left"; x.textBaseline = "alphabetic"; x.font = `400 20px ${FF}`;
  x.fillText("呼青蛙巴掌　tsann0918.github.io", RX, H - PAD);

  const url = cv.toDataURL("image/png");
  const img = $("cardImg");
  img.src = url; img.alt = `${name} 的成績：${sc} 分，${prod.name}`;
  img.hidden = false; $("cardTip").hidden = false;
  const dl = $("cardDownload"); dl.href = url; dl.hidden = false;
  $("cardStatus").hidden = true;
  $("cardStage").style.display = "none";            // 3D 不用再畫了
  cn.destroy();
}
