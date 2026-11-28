/* =========================================================
   關於我們頁：泡泡青蛙頭＋青蛙博士醜照（three.js r170，ES module）
   - 外殼：商店頁同一顆青蛙頭（js/frogHeadGlass.js），透明泡泡；拿掉嘴巴；白眼珠只在箭頭時出現
   - 一開始頭裡是一支弧形泡泡箭頭（像青蛙貼布上那支）：從左上往下彎、再往右上指向兩個人
   - 點旁邊的青蛙博士（左、右各自分開）：頭轉一圈，轉到背面時換成「那一位」的下一張醜照；他的看完從他的第一張重新輪
     滑鼠移到哪一位身上，那一位微微放大（只算人身上，透明的地方不算）
   - 點青蛙頭：果凍 Q 彈晃一下（不換照片）
   - 醜照：img/about/ugly/left/、img/about/ugly/right/ 各自 01.png（或 .jpg）、02…依序編號，同一號 .png 優先
           程式從 01 往下找，找不到就停（丟一張新的、號碼接下去，就自動多一張；中間不要跳號）
   - 前後兩面都有照片（後面從背後看是正的）；轉圈時背面先換成下一張
   - 照片從正前方投影在玻璃內側，所以從正面看就是「裁成青蛙頭形狀」
   - 平常頭跟著滑鼠微微轉；開「減少動態」時不轉、換照片不轉圈
   參數都在 P，可以直接改
   ========================================================= */
import * as THREE from 'three';
import { createFrogHeadGlass } from './frogHeadGlass.js';

const P = {
  // 青蛙頭在主視覺裡的位置（照 Figma 截圖量的）
  headVW: 0.52,      // 頭寬＝畫面寬的 52%
  headX: 0.315,      // 頭中心在畫面寬的 31.5%
  headY: 0.48,       // 頭中心在主視覺高度的 48%
  maxH: 0.86,        // 畫面太矮時，頭最多佔主視覺高度的 86%
  // 互動
  tilt: [0.28, 0.14],  // 跟滑鼠轉的最大角度（左右、上下，弧度）
  ease: 0.08,          // 跟滑鼠的跟隨速度（越小越慢）
  spinSec: 0.9,        // 轉一圈幾秒
  jelly: { amp: 0.09, freq: 11, decay: 4.2, sec: 1.1 },   // 點青蛙頭的果凍晃動：幅度、快慢、多快停下、總長（秒）
  // 玻璃：跟商店頁同一套「透明泡泡＋網站色反光」（js/storeHero.js 的 P.glass），醜照在裡面是原色
  glass: { tint: '#ffffff', bodyA: 0.05, edgeA: 0.5, glow: 0, backDark: 0.95, diffuse: 0.2, env: 0.6,
           rimCol: '#ffffff', rimPow: 2.6, rimStr: 1.1, irid: 1, spec: 1.4, sway: 0,
           refl: 0.8, swirl: 0.9, swirlSpeed: 0.18,
           palette: ['#c8fa6e', '#ff5391', '#ffbad1', '#00daff'], paletteW: [1.2, 1.0, 0.35, 0.3] },
  photoInset: 0.965,   // 照片貼在玻璃內側的深度（1＝貼著玻璃）
  photoDim: 1.0,       // 照片亮度
  // 照片上的「半透明網站色＋網格」透明層：每張照片依序輪流用一組顏色（粉 → 萊姆綠 → 藍 → 粉…）
  overlay: {
    tintA: 0.25,       // 色層濃度（0＝原照片、1＝整片色塊）
    lineA: 0.75,       // 網格線濃度
    cells: 16,         // 一排幾格
    lineW: 0.0016,     // 線寬（照片寬的比例，0.0016 ≈ 2048 寬照片上 3px）
    colors: [          // [色層, 網格線]
      ['#ffbdd1', '#fb6291'],
      ['#c8fa6e', '#78be28'],
      ['#a6ecfa', '#00a0d2'],
    ],
  },
  arrowFrom: '#c8fa6e',  // 箭頭尾巴顏色（跟青蛙貼布上的箭頭一樣：萊姆綠 → 桃紅）
  arrowTo: '#ff5391',    // 箭頭頭部顏色
  photoDirs: { left: 'img/about/ugly/left/', right: 'img/about/ugly/right/' },   // 兩位青蛙博士各自的醜照
  maxPhotos: 99,
};

const hero = document.getElementById('aboutHero');
const canvas = document.getElementById('aboutCanvas');
const headBtn = document.getElementById('aboutSwap');   // 青蛙頭的點擊區
const docs = [...document.querySelectorAll('.about-doc')];   // 兩位青蛙博士（button，裡面是去背圖）
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 場景 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const FOV = 24;
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 20000);

// 青蛙頭寬 1（場景單位），之後整組放大成像素大小
const frog = createFrogHeadGlass(THREE, { ...P.glass, width: 1 });
const head = frog.group;            // 外層：位置、跟滑鼠轉、轉圈
const inner = head.children[0];     // 內層：青蛙本體（頭、眼珠、嘴巴）
const baseOrder = frog.params.renderOrder;
const innerScale = inner.scale.x;   // 果凍晃動以這個為基準
let headGeo = null;
inner.children.forEach((m) => {
  if (m.renderOrder === baseOrder + 1.5) m.visible = false;   // 拿掉嘴巴
  if (m.renderOrder === baseOrder) headGeo = m.geometry;      // 後半顆的造型，照片和點擊區用
});
// 白色眼珠：一開始（箭頭）顯示，換成醜照時藏起來，才不會擋到照片
const pearls = inner.children.filter((m) => m.isMesh && m.renderOrder === 0);
scene.add(head);

// ---------- 照片：從正前方投影在玻璃內側（只畫前半顆）----------
headGeo.computeBoundingBox();
const bb = headGeo.boundingBox;
const box = new THREE.Vector2(bb.max.x - bb.min.x, bb.max.y - bb.min.y);   // 青蛙頭正面的寬高；照片照比例「填滿」它（直的、橫的、正方形都可以）
const center = new THREE.Vector2((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2);
// 兩面都有照片：前半顆（F）＝現在這張；後半顆（B）平常跟前面同一張，轉圈時換成「下一張」，
// 所以轉到背面時看到的就是要換上的那張，轉回來前面也換好了，不會突然跳圖
const sideUniforms = (k) => ({
  [`uMap${k}`]: { value: null },
  [`uHas${k}`]: { value: 0 },                 // 0＝這面沒照片（箭頭狀態）
  [`uAspect${k}`]: { value: 1 },              // 照片寬／高
  [`uTint${k}`]: { value: new THREE.Color() },
  [`uLine${k}`]: { value: new THREE.Color() },
});
const photoMat = new THREE.ShaderMaterial({
  uniforms: {
    ...sideUniforms('F'), ...sideUniforms('B'),
    uCenter: { value: center },
    uBox: { value: box },
    uDim: { value: P.photoDim },
    uTintA: { value: P.overlay.tintA },
    uLineA: { value: P.overlay.lineA },
    uCells: { value: P.overlay.cells },
    uLineW: { value: P.overlay.lineW },
  },
  vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D uMapF, uMapB; uniform float uHasF, uHasB, uAspectF, uAspectB;
    uniform vec3 uTintF, uTintB, uLineF, uLineB;
    uniform vec2 uCenter, uBox; uniform float uDim, uTintA, uLineA, uCells, uLineW;
    varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){
      bool front = vP.z >= 0.0;                                  // 前半顆／後半顆
      if ((front ? uHasF : uHasB) < 0.5) discard;
      float aspect = front ? uAspectF : uAspectB;
      vec2 rel = (vP.xy - uCenter) / uBox;                       // 頭的框內 -0.5～0.5
      if (!front) rel.x = -rel.x;                                // 從背面看，左右要翻回來才是正的
      float boxA = uBox.x / uBox.y;
      vec2 uv = (aspect > boxA ? vec2(rel.x * boxA / aspect, rel.y) : vec2(rel.x, rel.y * aspect / boxA)) + 0.5;   // 等比例填滿，多的置中裁掉
      vec3 c = front ? texture2D(uMapF, uv).rgb : texture2D(uMapB, uv).rgb;
      c = mix(c, front ? uTintF : uTintB, uTintA);               // 半透明網站色
      vec2 cells = vec2(uCells, uCells / aspect);                // 正方形格子
      vec2 gd = abs(fract(uv * cells + 0.5) - 0.5) / cells;
      gd.y /= aspect;                                            // 換成「照片寬的比例」，橫豎線一樣粗
      float aa = max(fwidth(uv.x), 1e-5);
      float line = 1.0 - smoothstep(uLineW * 0.5, uLineW * 0.5 + aa, min(gd.x, gd.y));
      c = mix(c, front ? uLineF : uLineB, line * uLineA);        // 網格線
      float ndv = max(dot(normalize(vN), normalize(vV)), 0.0);
      c *= mix(0.72, 1.0, smoothstep(0.0, 0.55, ndv));          // 越靠邊越暗，看起來貼在曲面上
      gl_FragColor = vec4(c * uDim, 1.0);
    }`,
});
const photo = new THREE.Mesh(headGeo, photoMat);
photo.scale.setScalar(P.photoInset);
photo.renderOrder = baseOrder + 0.5;
inner.add(photo);

// ---------- 弧形泡泡箭頭：從左上往下彎，再往右上指向兩個人（尾巴細、頭粗）----------
// 造型單位跟青蛙頭一樣（頭寬 1.74，中心在原點附近）
const ARROW = {
  path: [[-0.62, 0.42], [-0.52, -0.46], [0.12, -0.52], [0.4, 0.02]],   // 中心線（三次貝茲：起點、兩個控制點、終點）
  tail: 0.012,   // 尾巴寬
  body: 0.15,    // 接近箭頭處的寬
  headW: 0.4,    // 箭頭最寬
  headL: 0.26,   // 箭頭長
  notch: 0.05,   // 箭頭後緣往回凹（像貼布那支的倒鉤）
  depth: 0.09,   // 厚度
  pos: [0.02, 0.06, 0.04],
};
function makeArrow() {
  const [p0, p1, p2, p3] = ARROW.path.map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.CubicBezierCurve(p0, p1, p2, p3);
  const N = 60, L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = curve.getPoint(t), d = curve.getTangent(t);
    const nrm = new THREE.Vector2(-d.y, d.x);
    const w = (ARROW.tail + (ARROW.body - ARROW.tail) * Math.pow(t, 1.4)) / 2;   // 越往前越粗
    L.push(p.clone().addScaledVector(nrm, w)); R.push(p.clone().addScaledVector(nrm, -w));
  }
  const end = curve.getPoint(1), dir = curve.getTangent(1), nrm = new THREE.Vector2(-dir.y, dir.x);
  const tip = end.clone().addScaledVector(dir, ARROW.headL);
  const barbL = end.clone().addScaledVector(nrm, ARROW.headW / 2).addScaledVector(dir, -ARROW.notch);
  const barbR = end.clone().addScaledVector(nrm, -ARROW.headW / 2).addScaledVector(dir, -ARROW.notch);
  const s = new THREE.Shape();
  s.moveTo(L[0].x, L[0].y);
  L.forEach((v) => s.lineTo(v.x, v.y));
  s.lineTo(barbL.x, barbL.y); s.lineTo(tip.x, tip.y); s.lineTo(barbR.x, barbR.y);
  for (let i = R.length - 1; i >= 0; i--) s.lineTo(R[i].x, R[i].y);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: ARROW.depth, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.012, bevelSegments: 8, curveSegments: 4 });
  geo.translate(0, 0, -ARROW.depth / 2);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const bbA = geo.boundingBox;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uFrom: { value: new THREE.Color(P.arrowFrom) }, uTo: { value: new THREE.Color(P.arrowTo) },
      uX: { value: new THREE.Vector2(bbA.min.x, bbA.max.x) }, uL: frog.uniforms.light, uTime: frog.uniforms.glass.uTime,
      uP0: frog.uniforms.glass.uP0, uP1: frog.uniforms.glass.uP1, uP2: frog.uniforms.glass.uP2, uP3: frog.uniforms.glass.uP3,
    },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    // 泡泡箭頭：半透明的萊姆→桃紅漸層，邊緣有網站色虹彩、白色高光
    fragmentShader: `uniform vec3 uFrom, uTo, uL, uP0, uP1, uP2, uP3; uniform vec2 uX; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      vec3 pal(float x){ x = fract(x) * 4.0;
        if (x < 1.0) return mix(uP0, uP1, x); if (x < 2.0) return mix(uP1, uP2, x - 1.0);
        if (x < 3.0) return mix(uP2, uP3, x - 2.0); return mix(uP3, uP0, x - 3.0); }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV), L = normalize(uL);
        float ndv = max(dot(n, v), 0.0), F = pow(1.0 - ndv, 2.2);
        float g = smoothstep(uX.x, uX.y, vP.x);
        vec3 c = mix(uFrom, uTo, smoothstep(0.15, 0.95, g));
        c *= mix(0.86, 1.06, clamp((dot(n, L) + 0.6) / 1.6, 0.0, 1.0));
        c = mix(c, pal(F * 1.3 + vP.x * 0.6 + uTime * 0.18) * 1.1, F * 0.75);    // 邊緣虹彩
        c += vec3(pow(max(dot(n, normalize(L + v)), 0.0), 120.0) * 1.3);           // 高光
        float a = mix(0.62, 0.95, F);
        gl_FragColor = vec4(min(c, vec3(1.0)), a);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...ARROW.pos);
  m.renderOrder = baseOrder + 0.5;   // 畫在泡泡後半顆和前層之間
  m.userData.dir = dir;               // 往箭頭方向戳
  return m;
}
const arrow = makeArrow();
inner.add(arrow);

// ---------- 內容：一開始箭頭；兩位青蛙博士各自一疊醜照 ----------
const people = { left: { items: [], idx: -1 }, right: { items: [], idx: -1 } };
const loader = new THREE.TextureLoader();
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function loadNext(who, i) {
  if (i > P.maxPhotos) return;
  const name = `${P.photoDirs[who]}${String(i).padStart(2, '0')}`;
  const exts = ['png', 'jpg'];                // 同一號先找 .png，沒有再找 .jpg
  const tryExt = (k) => {
    if (k >= exts.length) return;             // 這一號都找不到就停
    loader.load(`${name}.${exts[k]}`, (tex) => {
      tex.anisotropy = Math.min(8, maxAniso); // 色彩空間維持原樣（自訂材質直接輸出照片原色）
      people[who].items.push(tex);
      loadNext(who, i + 1);
    }, undefined, () => tryExt(k + 1));
  };
  tryExt(0);
}
loadNext('left', 1);
loadNext('right', 1);

// 把某一面（'F' 前、'B' 後）設成那一位的第 i 張；who 是 null 就是那面不放照片
function setSide(k, who, i) {
  const U = photoMat.uniforms;
  if (!who) { U[`uHas${k}`].value = 0; return; }
  const tex = people[who].items[i];
  U[`uMap${k}`].value = tex;
  U[`uHas${k}`].value = 1;
  U[`uAspect${k}`].value = tex.image.width / tex.image.height;
  const [tint, line] = P.overlay.colors[i % P.overlay.colors.length];   // 每個人的第 1 張粉、第 2 張綠、第 3 張藍…
  U[`uTint${k}`].value.set(tint);
  U[`uLine${k}`].value.set(line);
}
// show(null)＝箭頭；show(who, i)＝那一位的第 i 張（0 起算），前後兩面都是這張
function show(who, i) {
  const isArrow = !who;
  arrow.visible = isArrow;
  pearls.forEach((m) => { m.visible = isArrow; });
  setSide('F', who, i);
  setSide('B', who, i);
}
show(null);

// ---------- 版面：頭放在主視覺左半邊 ----------
let W = 1, H = 1, headPx = 1, cx = 0, cy = 0;
const HEAD_H = (bb.max.y - bb.min.y) / (bb.max.x - bb.min.x);   // 頭的高寬比
function resize() {
  W = hero.clientWidth; H = hero.clientHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.position.set(0, 0, H / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));   // z=0 平面上 1 單位＝1px
  camera.updateProjectionMatrix();
  const narrow = W < 900;
  headPx = Math.min(W * (narrow ? 0.8 : P.headVW), (H * P.maxH) / HEAD_H);
  cx = W * (narrow ? 0.42 : P.headX); cy = H * (narrow ? 0.4 : P.headY);
  head.position.set(cx - W / 2, H / 2 - cy, 0);
  head.scale.setScalar(headPx);
  // 點擊區對齊頭（含眼睛凸起）
  const hpx = headPx * HEAD_H;
  Object.assign(headBtn.style, { left: `${cx - headPx / 2}px`, top: `${cy - hpx / 2}px`, width: `${headPx}px`, height: `${hpx}px` });
}
new ResizeObserver(resize).observe(hero);
resize();

// ---------- 跟滑鼠轉 ----------
const look = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => {
  if (reduceMotion) return;
  const r = hero.getBoundingClientRect();
  const nx = (e.clientX - r.left - cx) / (W / 2);
  const ny = (e.clientY - r.top - cy) / (H / 2);
  look.tx = THREE.MathUtils.clamp(nx, -1, 1) * P.tilt[0];
  look.ty = THREE.MathUtils.clamp(ny, -1, 1) * P.tilt[1];
});

// ---------- 判斷滑鼠在哪一位青蛙博士身上（看去背圖的透明度，透明處不算）----------
const alphaMaps = new Map();
docs.forEach((btn) => {
  const img = btn.querySelector('img');
  const build = () => {
    const c = document.createElement('canvas');
    c.width = 240; c.height = Math.round(240 * img.naturalHeight / img.naturalWidth);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    alphaMaps.set(btn, { w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data });
  };
  if (img.complete && img.naturalWidth) build(); else img.addEventListener('load', build, { once: true });
});
function docAt(x, y) {
  for (const btn of docs) {
    const m = alphaMaps.get(btn); if (!m) continue;
    const r = btn.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const px = Math.floor((x - r.left) / r.width * m.w), py = Math.floor((y - r.top) / r.height * m.h);
    if (m.data[(py * m.w + px) * 4 + 3] > 60) return btn;
  }
  return null;
}
let hoverDoc = null;
hero.addEventListener('pointermove', (e) => {
  const d = docAt(e.clientX, e.clientY);
  if (d === hoverDoc) return;
  hoverDoc?.classList.remove('is-hover');
  d?.classList.add('is-hover');
  hoverDoc = d;
  hero.style.cursor = d ? 'pointer' : '';
});
hero.addEventListener('pointerleave', () => { hoverDoc?.classList.remove('is-hover'); hoverDoc = null; hero.style.cursor = ''; });

// ---------- 點青蛙博士：轉一圈換成他的下一張；點青蛙頭：果凍晃 ----------
let spinStart = -1, swapped = false, pending = null;
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
function nextOf(who) {
  const pp = people[who];
  if (!pp.items.length) { jelly(); return; }          // 這位還沒有醜照：頭晃一下就好
  if (spinStart >= 0) return;                          // 轉圈中不重複觸發
  pp.idx = (pp.idx + 1) % pp.items.length;             // 看完從他的第一張重新輪
  if (reduceMotion) { show(who, pp.idx); return; }
  pending = [who, pp.idx];
  setSide('B', who, pp.idx);                           // 背面先換成下一張，轉過去時就看得到
  spinStart = performance.now(); swapped = false;
}
let jellyStart = -1;
function jelly() { if (!reduceMotion) jellyStart = performance.now(); }
hero.addEventListener('click', (e) => {
  // 鍵盤（Enter／空白鍵）按到青蛙博士的按鈕；滑鼠則看點到哪一位身上
  const d = (e.detail === 0 && e.target.closest('.about-doc')) || docAt(e.clientX, e.clientY);
  if (d) { nextOf(d.dataset.who); return; }
  if (e.target === headBtn) jelly();
});

// ---------- 每一格 ----------
let spin = 0;
function frame(now) {
  const t = now / 1000;
  frog.update(t);
  if (spinStart >= 0) {
    const p = Math.min((now - spinStart) / (P.spinSec * 1000), 1);
    spin = ease(p) * Math.PI * 2;
    if (!swapped && p >= 0.5) { show(...pending); swapped = true; }   // 背面朝前時偷換
    if (p >= 1) { spinStart = -1; spin = 0; }
  }
  look.x += (look.tx - look.x) * P.ease;
  look.y += (look.ty - look.y) * P.ease;
  // 果凍 Q 彈：壓扁再彈回、左右晃幾下慢慢停
  let jx = 1, jy = 1, jz = 0;
  if (jellyStart >= 0) {
    const u = (now - jellyStart) / 1000, J = P.jelly;
    if (u >= J.sec) jellyStart = -1;
    else {
      const k = J.amp * Math.exp(-J.decay * u);
      jx = 1 + k * Math.sin(J.freq * u + Math.PI / 2);   // 一點下去先壓扁（變寬變矮）
      jy = 1 - k * Math.sin(J.freq * u + Math.PI / 2);
      jz = k * 0.9 * Math.sin(J.freq * 0.5 * u);
    }
  }
  inner.scale.set(innerScale * jx, innerScale * jy, innerScale * jx);
  head.rotation.set(look.y, look.x + spin, jz);
  if (arrow.visible && !reduceMotion) {   // 箭頭往右上（指向兩人）戳
    const k = Math.max(0, Math.sin(t * 3.2)) * 0.045, d = arrow.userData.dir;
    arrow.position.set(ARROW.pos[0] + d.x * k, ARROW.pos[1] + d.y * k, ARROW.pos[2]);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
