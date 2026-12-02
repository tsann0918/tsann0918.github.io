// ===== 首頁第一屏：玩青蛙就會掉下症狀小膠囊 =====
// 戳一下掉一顆；捏著、拉著的時候每 0.6 秒掉一顆。膠囊從手指的位置掉下來，
// 用 Matter.js（2D 物理）互相碰撞、歪歪地疊在畫面底部；畫面上最多 40 顆，再多就把最舊的淡出。
// 膠囊在青蛙後面（大字前面），不會擋到戳青蛙；沒點到青蛙、點在膠囊上時，才會進那個症狀的頁面。

// 首頁的 13 個症狀（跟第二屏對話框的膠囊一樣，連到同一個症狀頁）
const SYMPTOMS = [
  ['眼睛乾澀', 'eye-detail.html?symptom=0'], ['酸脹疲勞', 'eye-detail.html?symptom=1'], ['視力模糊', 'eye-detail.html?symptom=2'],
  ['頭痛', 'eye-detail.html?symptom=3'], ['畏光刺癢', 'eye-detail.html?symptom=4'],
  ['便祕', 'organ-detail.html?symptom=2'], ['心悸', 'organ-detail.html?symptom=3'], ['痔瘡', 'organ-detail.html?symptom=4'],
  ['手腕痠痛', 'arm-detail.html?symptom=0'], ['滑鼠手', 'arm-detail.html?symptom=1'], ['肌腱炎', 'arm-detail.html?symptom=2'],
  ['肩頸痠痛', 'arm-detail.html?symptom=3'], ['手臂痠痛', 'arm-detail.html?symptom=4'],
];
const MAX = 40;               // 畫面上最多幾顆
const HOLD_EVERY = 0.6;       // 捏、拉的時候每幾秒掉一顆

export function createCapsuleRain({ section, layer, canvas, frog }) {
  const M = window.Matter;
  if (!M) return { drop() {} };
  const { Engine, Bodies, Composite, Body } = M;
  const engine = Engine.create();
  engine.gravity.y = 1.1;
  // 多算幾次碰撞：膠囊比較不會陷進彼此、黏成一團
  engine.positionIterations = 10;
  engine.velocityIterations = 8;
  const caps = [];            // { el, body, w, h, dying }
  let walls = [];

  // 地板和左右牆：跟著第一屏的大小
  function buildWalls() {
    walls.forEach((b) => Composite.remove(engine.world, b));
    const W = section.clientWidth, H = section.clientHeight, T = 200;
    walls = [
      Bodies.rectangle(W / 2, H + T / 2, W * 3, T, { isStatic: true, friction: 0.8, restitution: 0.5 }),       // 地板（有彈性：掉下來會彈一兩下）
      Bodies.rectangle(-T / 2, H / 2 - H, T, H * 4, { isStatic: true }),                      // 左牆
      Bodies.rectangle(W + T / 2, H / 2 - H, T, H * 4, { isStatic: true }),                   // 右牆
    ];
    Composite.add(engine.world, walls);
  }
  buildWalls();
  new ResizeObserver(buildWalls).observe(section);

  // 掉一顆：在螢幕座標 (x, y) 附近，從手指的位置往下掉
  function drop(clientX, clientY) {
    const r = section.getBoundingClientRect();
    const [text, href] = SYMPTOMS[(Math.random() * SYMPTOMS.length) | 0];
    const el = document.createElement('a');
    el.className = 'home-squish-cap';
    el.textContent = text; el.href = href;
    el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');   // 只是裝飾；點擊由下面的判斷處理
    layer.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    const x = Math.min(r.width - w / 2 - 4, Math.max(w / 2 + 4, clientX - r.left + (Math.random() - 0.5) * 60));
    const y = Math.max(h, clientY - r.top);
    const body = Bodies.rectangle(x, y, w, h, {
      chamfer: { radius: h / 2 - 0.5 },        // 圓角＝膠囊形
      // 彈性大一點（掉到地上會彈兩三下）、摩擦小一點（碰到彼此會滑開，不會卡在一起）
      restitution: 0.55, friction: 0.12, frictionStatic: 0.25, frictionAir: 0.01, density: 0.002,
      slop: 0.01,                               // 允許互相陷進去的量（預設 0.05）：調小＝看起來不會黏在一起
    });
    Body.setVelocity(body, { x: (Math.random() - 0.5) * 4, y: -1 - Math.random() * 2 });
    Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.12);
    Composite.add(engine.world, body);
    caps.push({ el, body, w, h, dying: false });
    place(caps[caps.length - 1]);
    // 太多了：最舊的那顆淡出再拿掉
    const alive = caps.filter((c) => !c.dying);
    if (alive.length > MAX) kill(alive[0]);
  }
  function kill(c) {
    c.dying = true;
    c.el.style.transition = 'opacity .5s'; c.el.style.opacity = '0';
    setTimeout(() => {
      Composite.remove(engine.world, c.body); c.el.remove();
      caps.splice(caps.indexOf(c), 1);
    }, 520);
  }
  function place(c) {
    const { x, y } = c.body.position;
    c.el.style.transform = `translate(${x - c.w / 2}px, ${y - c.h / 2}px) rotate(${c.body.angle}rad)`;
  }

  // 一開始底部就先躺著幾顆，讓人好奇「這些是從哪來的」→ 去戳青蛙就知道了
  const PRESET = 3;
  setTimeout(() => {
    const r = section.getBoundingClientRect();
    for (let i = 0; i < PRESET; i++) {
      const fx = 0.18 + (i / Math.max(1, PRESET - 1)) * 0.64 + (Math.random() - 0.5) * 0.08;
      drop(r.left + r.width * fx, r.top + r.height - 60 - Math.random() * 80);
    }
  }, 400);

  // ---------- 點擊：沒點到青蛙、點在膠囊上 → 進症狀頁 ----------
  // 膠囊圖層不接收滑鼠（pointer-events: none），所以用物理的形狀來判斷點到哪一顆
  const capAt = (x, y) => {
    const r = section.getBoundingClientRect();
    const hit = M.Query.point(caps.filter((c) => !c.dying).map((c) => c.body), { x: x - r.left, y: y - r.top })[0];
    const c = hit && caps.find((k) => k.body === hit);
    return c ? c.el : null;
  };
  // 每根手指分開記（手機、平板可能好幾根手指同時在畫面上）
  const downs = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY, cap: capAt(e.clientX, e.clientY), onFrog: frog.hitTest(e.clientX, e.clientY) });
  });
  canvas.addEventListener('pointerup', (e) => {
    const down = downs.get(e.pointerId); downs.delete(e.pointerId);
    if (!down || down.onFrog) return;
    if (e.pointerType !== 'mouse') return;                                 // 手機、平板：點膠囊不跳頁（只有電腦滑鼠點了才進症狀頁）
    const tol = e.pointerType === 'mouse' ? 6 : 14;                        // 手指點擊容許晃一點
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > tol) return; // 拖曳轉青蛙的時候不算點擊
    const c = capAt(e.clientX, e.clientY) || down.cap;                    // 膠囊在手指下滾走了：用按下去時那一顆
    if (c) location.href = c.href;
  });
  canvas.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
  // 滑到膠囊上（而且沒在青蛙上）時：膠囊變色（hover 狀態）、游標變成手指
  let hovered = null;
  const setHover = (el) => {
    if (el === hovered) return;
    if (hovered) hovered.classList.remove('is-hover');
    hovered = el; if (el) el.classList.add('is-hover');
  };
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons) { setHover(null); return; }
    const c = !frog.hitTest(e.clientX, e.clientY) && capAt(e.clientX, e.clientY);
    setHover(c || null);
    if (c) canvas.style.cursor = 'pointer';
  });
  canvas.addEventListener('pointerleave', () => setHover(null));

  // ---------- 每一格：跑物理、更新膠囊位置；捏、拉的時候持續掉 ----------
  let last = performance.now(), holdT = 0, visible = true, lastPt = { x: 0, y: 0 };
  canvas.addEventListener('pointermove', (e) => { lastPt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerdown', (e) => { lastPt = { x: e.clientX, y: e.clientY }; holdT = 0; });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) return;
    const mode = frog.getMode();
    if (mode === 'squeeze' || mode === 'pull') {
      holdT += dt;
      if (holdT >= HOLD_EVERY) { holdT -= HOLD_EVERY; drop(lastPt.x, lastPt.y); }
    } else holdT = 0;
    if (!caps.length) return;
    // 物理每步最多 16.6 毫秒（Matter.js 建議），卡頓時切成好幾步算
    const steps = Math.max(1, Math.ceil((dt * 1000) / 16.6));
    for (let i = 0; i < steps; i++) Engine.update(engine, (dt * 1000) / steps);
    caps.forEach(place);
  })(last);

  // dropHere：在最後一次按下／移動的位置掉一顆（戳一下用）
  // snapshot：每顆膠囊現在的位置、角度、大小、字（相對於第一屏左上角），給青蛙的液態玻璃折射用
  const snapshot = () => caps.map((c) => ({
    x: c.body.position.x, y: c.body.position.y, a: c.body.angle, w: c.w, h: c.h, t: c.el.textContent, el: c.el,
    o: c.el.style.opacity === '' ? 1 : parseFloat(c.el.style.opacity), hov: c.el.classList.contains('is-hover'),
  }));
  return { drop, dropHere: () => drop(lastPt.x, lastPt.y), snapshot };
}
