// ===== 慢回彈舒壓青蛙頭（閃粉果凍） =====
// 晶透萊姆綠液態玻璃頭，裡面包著：品牌四色細閃粉、青蛙頭剪影大亮片（鐳射幻彩）、
// 鋸齒小段／愛心／透明漩渦糖（中小部件）、少量迷你青蛙頭（驚喜點綴）
// 互動：點一下＝戳（凹一個小坑）、按住不動＝捏（越久越扁）、按住拖曳＝拉（那塊被拉長）
//       在青蛙外面拖曳＝轉動青蛙（放開後有一點慣性）
//       放開後慢慢鼓回來（記憶泡棉那種，不會抖）
// 表情：戳＝驚訝圓眼、捏＝> <、拉＝@@ 暈眩眼
// 所有東西（頭、臉、裡面的填充物）都在 GPU 用同一個變形函數，所以亮片會跟著果凍一起被擠、被拉
//
// 用法（three.js r170）：
//   import { createSquishFrog } from './squishFrog.js';
//   const sq = createSquishFrog(THREE, canvas, { ...參數 });
//   sq.params.xxx = 1; sq.rebuild();   // 改了數量／大小要 rebuild；其他參數即時生效

export const SQUISH_PARAMS = {
  // 果凍
  tint: "#c8fa6e",
  faceColor: "#ffffff", // 臉（眼珠、嘴巴、表情）的顏色；原本是白色 #ffffff
  bodyA: 0.5, // 果凍正面的不透明度（越小越晶透）
  edgeA: 0.8, // 邊緣的不透明度
  backDark: 1.2, // 背面的深度感
  refl: 1.5, // 柔光箱反射
  swirl: 0.5, // 邊緣品牌色旋光
  deepTint: 1, // 越深處的填充物越被染綠、變暗（晶透時保留一點層次）
  // 填充物數量
  glitterCount: 6700, // 細閃粉
  flakeCount: 58, // 青蛙頭剪影大亮片
  midCount: 87, // 中小部件（鋸齒＋愛心＋漩渦糖平均分）
  miniCount: 8, // 迷你青蛙頭
  // 填充物大小
  glitterSize: 2.4, // 細閃粉（像素）
  flakeSize: 0.1, // 大亮片寬度（頭寬約 1.74）
  midSize: 0.22, // 中小部件大小
  miniSize: 0.24, // 迷你青蛙頭寬
  sparkle: 1, // 閃的強度
  twinkle: 0.6, // 細閃粉自己閃爍的速度
  // 手感
  rebound: 0.6, // 放開後回復的秒數（慢回彈）
  dentRebound: 1.4, // 戳的凹坑鼓回來的秒數（比捏、拉慢，痕跡留久一點）
  // 泛紅：被戳、捏、拉的地方變淡粉（越玩越紅，停手 blushHold 秒後花 blushFade 秒退掉）
  blush: 1, // 泛紅強度（0＝關掉）
  blushColor: "#ff5fa2", // 桃紅（跟巴掌遊戲的掌印同色）
  blushRadius: 0.2, // 紅一塊的大小（頭寬約 1.74）
  blushPoke: 0.35, // 戳一下紅多少（最多 1）
  blushRate: 0.6, // 捏、拉的時候每秒紅多少
  blushSqueeze: 0.35, // 被壓扁時整顆頭每秒紅多少（約 3 秒全紅）
  blushHold: 3, // 停手後幾秒開始退
  blushFade: 3, // 花幾秒退完
  dentShade: 0, // 凹坑裡變深、變暗的程度（0＝不加陰影；目前關掉）
  jiggle: 1, // 快回到原狀時的小抖動（0＝不抖）
  lookAt: 1,
  idlePoke: 3.5, // 還沒人玩的時候，每幾秒自己被戳一下（0＝關）
  breathe: 0.012, // 平常慢慢呼吸（鼓起、縮回）的幅度（0＝不動）
  pokeHop: 0.6, // 戳一下整顆微微跳一下的力道（0＝不跳）
  hoverDepth: 0.035, // 滑鼠移到青蛙上時，游標下面微微凹下去的深度（0＝關）
 // 青蛙頭跟著滑鼠轉的幅度（0＝不轉）
  pokeDepth: 0.6, // 戳的深度
  squeezeDent: 0.27, // 捏的時候手指那一點凹下去的深度
  pokeRadius: 0.12, // 戳的坑大小
  // 分層深度：身體中央最深、外圈次之，眼睛凸起和邊緣維持原本（坑大小不變，所以中央的坑壁比較陡）
  coreDeep: 1.5, // 身體中央：深度和上限 ×1.5（0.6 → 0.9）
  midDeep: 1.25, // 身體外圈：×1.25（0.6 → 0.75）
  squeezeMax: 0.42, // 捏到最扁的程度
  stretchMax: 0.3, // 兩指張開時拉長的程度（手機、平板）
  squeezeTime: 1.4, // 按多久捏到最扁（秒）
  pullRadius: 0.34, // 拉的時候被帶動的範圍
  pullMax: 0.75, // 最多拉多長
  seed: 7,
};

const BRAND = ["#c8fa6e", "#ff5391", "#ffbad1", "#00daff"];
const MAX_DENTS = 8;
const MAX_BLUSH = 8; // 最多同時幾塊紅

// ---------- 青蛙頭造型（跟網站 frogHeadGeo.js 一樣的加厚版；單位＝原 icon 像素） ----------
const G = {
  base: { c: [0, 0, 0], r: [87, 69, 75] },
  bumps: [
    { c: [-40, 51, 6], r: 32 },
    { c: [40, 51, 6], r: 32 },
  ],
  smooth: 12,
  pearls: [
    { c: [-40, 61, 28], r: 12 },
    { c: [40, 61, 28], r: 12 },
  ],
  mouth: [
    [-23, 38.5],
    [-14, 37],
    [-7, 33.5],
    [-2, 29],
    [0, 25],
    [2, 29],
    [7, 33.5],
    [14, 37],
    [23, 38.5],
  ],
};
const sdEll = (x, y, z, c, r) => {
  const qx = (x - c[0]) / r[0],
    qy = (y - c[1]) / r[1],
    qz = (z - c[2]) / r[2];
  const k0 = Math.hypot(qx, qy, qz),
    k1 = Math.hypot(
      (x - c[0]) / (r[0] * r[0]),
      (y - c[1]) / (r[1] * r[1]),
      (z - c[2]) / (r[2] * r[2]),
    );
  return (k0 * (k0 - 1)) / Math.max(k1, 1e-9);
};
const smin = (a, b, k) => {
  const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (b - a)) / k));
  return b * (1 - h) + a * h - k * h * (1 - h);
};
const sdHead = (x, y, z) => {
  let d = sdEll(x, y, z, G.base.c, G.base.r);
  for (const b of G.bumps)
    d = smin(d, Math.hypot(x - b.c[0], y - b.c[1], z - b.c[2]) - b.r, G.smooth);
  return d;
};
const surfaceZ = (x, y) => {
  for (let z = 100; z > -100; z -= 0.25) if (sdHead(x, y, z) < 0) return z;
  return 0;
};

function buildHeadGeometry(THREE, ws, hs) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const p = g.attributes.position,
    O = [0, 18, 0];
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i),
      dy = p.getY(i),
      dz = p.getZ(i);
    let a = 0,
      b = 170;
    for (let k = 0; k < 30; k++) {
      const m = (a + b) / 2;
      if (sdHead(O[0] + dx * m, O[1] + dy * m, O[2] + dz * m) < 0) a = m;
      else b = m;
    }
    const t = (a + b) / 2;
    p.setXYZ(
      i,
      (O[0] + dx * t) / 100,
      (O[1] + dy * t) / 100,
      (O[2] + dz * t) / 100,
    );
  }
  const n = g.attributes.normal,
    e = 0.05;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 100,
      y = p.getY(i) * 100,
      z = p.getZ(i) * 100;
    const nx = sdHead(x + e, y, z) - sdHead(x - e, y, z),
      ny = sdHead(x, y + e, z) - sdHead(x, y - e, z),
      nz = sdHead(x, y, z + e) - sdHead(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1;
    n.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return g;
}

// 小工具：亂數（固定種子，每次重整長一樣）
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const hexRGB = (h) => {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};


// 兩端是圓頭（半球）的細管：嘴巴、表情線條用。截面 24 邊才夠圓；兩端封起來，從旁邊看不會是空心的
function capTubeGeo(THREE, curve, seg, r, radial = 24) {
  const parts = [new THREE.TubeGeometry(curve, seg, r, radial, false)];
  const half = Math.max(6, radial >> 2);
  for (const [t, sgn] of [[0, -1], [1, 1]]) {
    const cap = new THREE.SphereGeometry(r, radial, half, 0, Math.PI * 2, 0, Math.PI / 2);   // 上半球（朝 +y）
    const dir = curve.getTangentAt(t).multiplyScalar(sgn).normalize();                         // 轉成朝管子外面
    cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const p = curve.getPointAt(t);
    cap.translate(p.x, p.y, p.z);
    parts.push(cap);
  }
  // 合成一個幾何（自己合，不用另外載入 BufferGeometryUtils）
  let nv = 0, ni = 0;
  for (const g of parts) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3); uv.set(g.attributes.uv.array, ov * 2);
    const a = g.index.array; for (let k = 0; k < a.length; k++) idx[oi + k] = a[k] + ov;
    ov += g.attributes.position.count; oi += a.length; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

export function createSquishFrog(THREE, canvas, opts = {}) {
  const P = { ...SQUISH_PARAMS, ...opts };
  THREE.ColorManagement.enabled = false; // 色票原樣進著色器（跟網站商店頁一樣）
  const raw = (h) => new THREE.Color().setRGB(...hexRGB(h));

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  camera.position.set(0, 0.05, 4.6);
  const root = new THREE.Group();
  scene.add(root);

  // ---------- 變形（所有材質共用） ----------
  const U = {
    uDent: {
      value: Array.from(
        { length: MAX_DENTS },
        () => new THREE.Vector4(0, 0, 0, 0),
      ),
    }, // xyz＝位置、w＝深度
    uDentN: {
      value: Array.from(
        { length: MAX_DENTS },
        () => new THREE.Vector3(0, 0, 1),
      ),
    }, // 往外的法線
    uDentR: { value: Array.from({ length: MAX_DENTS }, () => 0.16) },
    uHov: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHovN: { value: new THREE.Vector3(0, 0, 1) },
    uHovR: { value: 0.15 },
    uDentK: { value: 0.2 },
    uDentMax: { value: 0.24 },
    uSq: { value: 0 },
    uSqC: { value: new THREE.Vector3(0, 0.05, 0) },
    uSqAxis: { value: new THREE.Vector3(0, 1, 0) },
    uPullG2: { value: new THREE.Vector3() },
    uPullO2: { value: new THREE.Vector3() },
    uPullG: { value: new THREE.Vector3() },
    uPullO: { value: new THREE.Vector3() },
    uPullR: { value: P.pullRadius },
    uTime: { value: 0 },
    uL: { value: new THREE.Vector3(-0.45, 0.6, 0.7).normalize() },
    uP0: { value: raw(BRAND[0]) },
    uP1: { value: raw(BRAND[1]) },
    uP2: { value: raw(BRAND[2]) },
    uP3: { value: raw(BRAND[3]) },
    uTint: { value: raw(P.tint) },
    uDeep: { value: P.deepTint },
    uSpark: { value: P.sparkle },
  };
  const DEFORM = `
    uniform vec4 uDent[${MAX_DENTS}]; uniform vec3 uDentN[${MAX_DENTS}]; uniform float uDentR[${MAX_DENTS}];
    uniform vec4 uHov; uniform vec3 uHovN; uniform float uHovR;
    uniform float uSq, uDentK, uDentMax; uniform vec3 uSqC, uSqAxis; uniform vec3 uPullG, uPullO, uPullG2, uPullO2; uniform float uPullR;
    vec3 deform(vec3 p){
      // 捏：上下壓扁、往旁邊鼓出去（體積差不多不變）
      vec3 d = p - uSqC;
      // 捏：沿著 uSqAxis 方向壓扁（uSq＞0）或拉長（uSq＜0），其他方向反過來鼓出／變瘦（體積差不多不變）
      vec3 ax = normalize(uSqAxis); float al = dot(d, ax);
      vec3 q = uSqC + ax * al * (1. - uSq) + (d - ax * al) * (1. + 0.5 * uSq);
      // 戳／按：表面凹一個坑，坑附近裡面的東西也被推進去
      vec3 dv = vec3(0.);
      // 戳／按：表面凹一個坑，坑附近裡面的東西也被推進去
      for (int i = 0; i < ${MAX_DENTS}; i++) {
        vec3 c = uDent[i].xyz; float r = uDentR[i];
        float w = exp(-dot(p - c, p - c) / (2. * r * r));
        dv += uDentN[i] * uDent[i].w * w;
      }
      // 滑鼠靠近：游標下面微微凹下去（像手指快碰到果凍）
      dv += uHovN * uHov.w * exp(-dot(p - uHov.xyz, p - uHov.xyz) / (2. * uHovR * uHovR));
      // 保險：好幾個坑疊在同一點時，總深度軟性封頂（超過 uDentK 之後越壓越難壓，最多 uDentMax），不會凹穿反折
      float m = length(dv);
      if (m > uDentK) dv *= (uDentK + (uDentMax - uDentK) * tanh((m - uDentK) / (uDentMax - uDentK))) / m;
      q -= dv;
      // 拉：抓住的那一點附近被帶著走，越近走越多
      float wp = exp(-dot(p - uPullG, p - uPullG) / (2. * uPullR * uPullR));
      q += uPullO * wp;
      float wp2 = exp(-dot(p - uPullG2, p - uPullG2) / (2. * uPullR * uPullR));   // 第二個拉的點（兩指拉）
      q += uPullO2 * wp2;
      return q;
    }
    // 變形後的法線：在切線方向各取一點，看變形後怎麼歪
    // 這一點被戳凹的程度（0＝沒凹；坑越深、越靠坑中央越大），給凹坑上陰影用
    float dentAmt(vec3 p){
      float s = 0.;
      for (int i = 0; i < ${MAX_DENTS}; i++) {
        float r = uDentR[i];
        float w = exp(-dot(p - uDent[i].xyz, p - uDent[i].xyz) / (1.2 * r * r));   // 比坑本身窄一點：中央最暗
        s += w * uDent[i].w / max(r, 1e-3);
      }
      return 1. - exp(-s * 1.8);
    }
    vec3 deformN(vec3 p, vec3 n, vec3 q){
      vec3 a = abs(n.y) < 0.9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.);
      vec3 t1 = normalize(cross(n, a)), t2 = cross(n, t1);
      float e = 0.008;
      vec3 nn = normalize(cross(deform(p + t1 * e) - q, deform(p + t2 * e) - q));
      return dot(nn, n) < 0. ? -nn : nn;
    }`;
  const PAL = `
    uniform vec3 uP0, uP1, uP2, uP3;
    vec3 pal(float x){ x = fract(x) * 4.;
      if (x < 1.) return mix(uP0, uP1, smoothstep(0., 1., x));
      if (x < 2.) return mix(uP1, uP2, smoothstep(0., 1., x - 1.));
      if (x < 3.) return mix(uP2, uP3, smoothstep(0., 1., x - 2.));
      return mix(uP3, uP0, smoothstep(0., 1., x - 3.)); }`;

  // ---------- 果凍本體：液態玻璃（後層較深＋前層晶透） ----------
  const glassU = {
    uRimCol: { value: raw("#e6ffb0") },
    uBodyA: { value: P.bodyA },
    uEdgeA: { value: P.edgeA },
    uBackDark: { value: P.backDark },
    uRefl: { value: P.refl },
    uSwirl: { value: P.swirl },
    uDentShade: { value: P.dentShade },
    uBlush: { value: Array.from({ length: MAX_BLUSH }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uBlushR: { value: P.blushRadius },
    uBlushCol: { value: raw(P.blushColor) },
    uBlushK: { value: P.blush },
    uBlushAll: { value: 0 },
    // 折射後面的字（液態玻璃）：uPage＝青蛙後面那塊網頁的圖（setPageCanvas 給），uRes＝畫布實際像素大小
    uPage: { value: null },
    uPageOn: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uRefr: { value: P.refract ?? 0.06 },
    uDisp: { value: P.dispersion ?? 0.12 },
  };
  const headVS = `${DEFORM}
    varying vec3 vN; varying vec3 vV; varying float vDent; varying float vBlush;
    uniform vec4 uBlush[${MAX_BLUSH}]; uniform float uBlushR, uBlushAll;
    void main(){ vec3 q = deform(position); vec3 n = deformN(position, normal, q); vDent = dentAmt(position);
      float bl = 0.;   // 泛紅：每一塊紅以碰到的那一點為中心，邊緣慢慢淡掉（用沒變形的位置算，紅斑跟著表面走）
      for (int i = 0; i < ${MAX_BLUSH}; i++) bl += uBlush[i].w * exp(-dot(position - uBlush[i].xyz, position - uBlush[i].xyz) / (2. * uBlushR * uBlushR));
      vBlush = clamp(bl + uBlushAll, 0., 1.);   // uBlushAll：被壓扁時整顆一起紅
      vec4 mv = modelViewMatrix * vec4(q, 1.); vN = normalize(normalMatrix * n); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
  const headFS = `${PAL}
    uniform vec3 uTint, uRimCol, uL, uBlushCol; uniform float uBodyA, uEdgeA, uBackDark, uRefl, uSwirl, uTime, uDentShade, uBlushK;
    uniform sampler2D uPage; uniform float uPageOn, uRefr, uDisp; uniform vec2 uRes;
    varying vec3 vN; varying vec3 vV; varying float vDent; varying float vBlush;
    vec3 envCol(vec3 r){
      vec3 e = mix(vec3(0.86, 0.89, 0.93), vec3(1.0), smoothstep(-0.2, 0.6, r.y));
      e += vec3(1.0) * smoothstep(0.88, 0.97, dot(r, normalize(vec3(-0.5, 0.55, 0.65))));
      return e;
    }
    void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 v = normalize(vV), L = normalize(uL); float ndv = max(dot(n, v), 0.);
      float wd = clamp((dot(n, L) + 0.5) / 1.5, 0., 1.);
    #ifdef BACK
      float dk = vDent * uDentShade;
      // 泛紅：把果凍本身的顏色換成桃紅（不是蓋一層色）：明暗照舊算
      float bk = clamp(vBlush * uBlushK, 0., 1.);
      vec3 T = mix(uTint, uBlushCol, bk * 0.85);
      vec3 bc = T * uBackDark * mix(0.8, 1., wd) * (1. - 0.35 * dk);
      float ba = 0.3 + uBodyA * 0.6 + 0.2 * dk + 0.1 * bk;   // 凹坑那裡暗一點
      if (uPageOn > 0.5) {
        // 液態玻璃：把後面的網頁（字）用法線推開再畫進來＝折射；紅綠藍偏移量不同＝邊緣的彩虹色散
        // 這一層變成不透明，蓋掉後面真的字，才不會看到兩份字
        vec2 uv = gl_FragCoord.xy / uRes;
        vec2 off = -n.xy * uRefr * (0.35 + 0.65 * (1. - ndv)) * vec2(uRes.y / uRes.x, 1.);
        vec3 pg = vec3(texture2D(uPage, uv + off * (1. + uDisp)).r, texture2D(uPage, uv + off).g, texture2D(uPage, uv + off * (1. - uDisp)).b);
        gl_FragColor = vec4(bc * ba + pg * (1. - ba), 1.);
      } else gl_FragColor = vec4(bc, ba);
    #else
      float F = pow(1. - ndv, 3.);
      // 泛紅：果凍本身的顏色換成桃紅，後面的環境反光、虹彩、高光照常疊上去（像玻璃被染色，不是蓋一層色）
      float bk = clamp(vBlush * uBlushK, 0., 1.);
      vec3 T = mix(uTint, uBlushCol, bk * 0.85);
      vec3 sat = clamp(T + (T - vec3(dot(T, vec3(0.333)))) * 0.6, 0., 1.);
      vec3 col = mix(T, sat, 0.25) * mix(0.8, 1., wd);
      col = mix(col, envCol(reflect(-v, n)), clamp(0.6 * (0.05 + 0.95 * F), 0., 1.) * 0.7);
      col = mix(col, col * pal(F * 1.4 + 0.1) * 1.7, F);                               // 薄膜虹彩
      col += mix(uRimCol, pal(atan(n.y, n.x) / 6.2831 * 2. + F * 1.3 + uTime * 0.15), 0.6) * F * 1.1;
      float sp = pow(max(dot(n, normalize(L + v)), 0.), 300.) * 1.2; col += vec3(sp);
      vec3 r = reflect(-v, n);
      float box1 = smoothstep(0.36, 0.16, abs(r.x + 0.42)) * smoothstep(0.30, 0.12, abs(r.y - 0.42)) * smoothstep(-0.1, 0.2, r.z);
      float box2 = smoothstep(0.16, 0.04, abs(r.x - 0.55)) * smoothstep(0.5, 0.3, abs(r.y - 0.05)) * smoothstep(-0.1, 0.2, r.z);
      float refl = uRefl * (box1 * 0.9 + box2 * 0.55);
      col = mix(col, vec3(1.), clamp(refl, 0., 1.));
      float ang = atan(n.y, n.x) / 6.2831;
      float sw = uSwirl * (0.1 + 0.9 * pow(1. - ndv, 1.6));
      col = mix(col, pal(ang * 2. + F * 1.3 + uTime * 0.15), clamp(sw, 0., 1.) * 0.8);
      float a = mix(uBodyA, uEdgeA, pow(1. - ndv, 2.)) + refl * 0.5 + sw * 0.3 + sp;
      // 凹坑陰影：被壓下去的地方變成比較深的綠、比較不透，看得出凹痕
      float dk = vDent * uDentShade;
      col = mix(col, uTint * vec3(0.42, 0.55, 0.22), clamp(dk * 0.75, 0., 1.));
      a += dk * 0.35;
      a += bk * 0.15;                        // 紅的地方稍微濃一點，看得出顏色
      gl_FragColor = vec4(col, clamp(a, 0., 1.));
    #endif
    }`;
  const allU = (extra = {}) => ({ ...U, ...glassU, ...extra });
  const headBackMat = new THREE.ShaderMaterial({
    uniforms: allU(),
    vertexShader: headVS,
    fragmentShader: headFS,
    defines: { BACK: "" },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  const headFrontMat = new THREE.ShaderMaterial({
    uniforms: allU(),
    vertexShader: headVS,
    fragmentShader: headFS,
    transparent: true,
    depthWrite: false,
  });
  // 頭要切得夠細：坑小又深（坑寬 0.12、深 0.6）時，坑壁很陡，格子太粗會看起來像撕破
  const headGeo = buildHeadGeometry(THREE, 300, 210);
  const hitGeo = buildHeadGeometry(THREE, 120, 84); // 滑鼠點擊判斷用比較粗的版本就好（比較快）
  const headBack = new THREE.Mesh(headGeo, headBackMat);
  headBack.renderOrder = 1;
  const headFront = new THREE.Mesh(headGeo, headFrontMat);
  headFront.renderOrder = 10;
  root.add(headBack, headFront);
  const hitMesh = new THREE.Mesh(
    hitGeo,
    new THREE.MeshBasicMaterial({ visible: false }),
  ); // 滑鼠點擊用（沒變形的頭）
  root.add(hitMesh);

  // ---------- 臉：白色霧面（也跟著變形） ----------
  // aAnchorN：這個點所在的「頭表面」往外的方向。轉到這一面背對鏡頭時（臉跑到果凍後面）就隱藏
  const frostVS = `${DEFORM}
    attribute vec3 aAnchorN; attribute vec4 aCenter; varying vec3 vN; varying vec3 vV; varying vec3 vAN;
    void main(){
      // 眼珠（aCenter.w＝1）整顆一起移動、不變形：被戳到時整顆被推進去，不會被拉成怪形狀；嘴巴、表情的線照常跟著變形
      vec3 q, n;
      if (aCenter.w > 0.5) { q = deform(aCenter.xyz) + (position - aCenter.xyz); n = normal; }
      else { q = deform(position); n = deformN(position, normal, q); }
      vec4 mv = modelViewMatrix * vec4(q, 1.); vN = normalize(normalMatrix * n); vV = -mv.xyz;
      vAN = normalize(normalMatrix * aAnchorN); gl_Position = projectionMatrix * mv; }`;
  const frostFS = `uniform vec3 uL, uTint, uFace; uniform float uThru; varying vec3 vN; varying vec3 vV; varying vec3 vAN;
    void main(){ vec3 n = normalize(vN), v = normalize(vV), L = normalize(uL);
      float wd = clamp((dot(n, L) + 0.6) / 1.6, 0., 1.);
      float lum = dot(uFace, vec3(0.333));                                 // 臉的顏色有多亮（白＝1、黑＝0）
      vec3 col = uFace * mix(0.8, 1., wd) * 1.05;
      col = mix(col, vec3(1.), pow(1. - max(dot(n, v), 0.), 2.5) * mix(0.18, 0.5, lum));   // 邊緣的霧白光（黑色時淡一點，才不會變灰）
      // 背光那一側被綠色果凍反光染到（就算在正面也有一點）
      col = mix(col, col * mix(vec3(1.), uTint, 0.7), (1. - wd) * 0.55);
      col += vec3(pow(max(dot(n, normalize(L + v)), 0.), 60.) * mix(0.9, 0.6, lum));   // 亮點（黑色時亮一點，像亮面黑珠子）
      // 轉到側面、背面：臉一繞到果凍後面就淡出隱藏（快到邊緣時先稍微染綠）
      float face = dot(normalize(vAN), v);
      float vis = smoothstep(-0.02, 0.22, face);
      if (vis < 0.01) discard;
      col = mix(col, col * mix(vec3(1.), uTint, 0.6), (1. - smoothstep(0.22, 0.5, face)) * 0.5);
      gl_FragColor = vec4(min(col, vec3(1.)), vis); }`;
  const frostMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uThru: { value: 1 }, uFace: { value: raw(P.faceColor) } },
    vertexShader: frostVS,
    fragmentShader: frostFS,
    transparent: true,
    side: THREE.DoubleSide, // 眼睛的圓點是一片，兩面都要畫,
  }); // 透明排序才會畫在玻璃上面（臉不被染色）
  // 臉上的東西：先在沒變形的座標裡做好（貼著表面），位置都會在著色器裡變形
  const surfTube = (pts, r, lift = 0.4) => {
    const v = pts.map(
      ([x, y]) =>
        new THREE.Vector3(x / 100, y / 100, (surfaceZ(x, y) + r * lift) / 100),
    );
    return capTubeGeo(THREE, new THREE.CatmullRomCurve3(v, false, "catmullrom", 0.3), Math.max(24, pts.length * 12), r / 100);   // 圓管＋兩端圓頭
  };
  const face = {};
  const pearlGeo = new THREE.SphereGeometry(1, 64, 48); // 眼珠被戳到時也要夠細，凹下去才平滑
  // 珍珠眼要把縮放直接烤進幾何，變形函數才吃得到真正的位置
  const pearlMesh = (pr, scale) => {
    const g = pearlGeo.clone();
    g.scale((pr.r * scale) / 100, (pr.r * scale) / 100, (pr.r * scale) / 100);
    g.translate(
      pr.c[0] / 100,
      pr.c[1] / 100,
      (pr.c[2] + 2 + pr.r * (scale - 1)) / 100,
    );
    const m = new THREE.Mesh(g, frostMat);
    m.renderOrder = 11;
    return m;
  };
  // 眼睛：用線畫的中空圓圈＋中間一片實心圓點（貼在臉上）。
  // 線跟嘴巴一樣粗（半徑 1.8）；圓點跟圓圈內緣之間的空隙＝線的粗度（3.6）
  const EYE_LINE = 1.8;
  const ringTube = (cx, cy, R) => {
    const pts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      pts.push(new THREE.Vector3(x / 100, y / 100, (surfaceZ(x, y) + EYE_LINE * 0.4) / 100));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.5), 128, EYE_LINE / 100, 10, true);
  };
  // 一片貼著臉的圓點：從中心往外一圈一圈的格子，每個點都放在臉的表面上
  const surfDisc = (cx, cy, R) => {
    const RINGS = 8, SEG = 48, pos = [], nor = [], idx = [];
    const put = (x, y) => {
      pos.push(x / 100, y / 100, (surfaceZ(x, y) + EYE_LINE * 0.4) / 100);
      const e = 0.5, z = surfaceZ(x, y);
      const gx = sdHead(x + e, y, z) - sdHead(x - e, y, z), gy = sdHead(x, y + e, z) - sdHead(x, y - e, z), gz = sdHead(x, y, z + e) - sdHead(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      nor.push(gx / l, gy / l, gz / l);
    };
    put(cx, cy);
    for (let r = 1; r <= RINGS; r++)
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * Math.PI * 2;
        put(cx + Math.cos(a) * R * (r / RINGS), cy + Math.sin(a) * R * (r / RINGS));
      }
    for (let j = 0; j < SEG; j++) idx.push(0, 1 + j, 1 + ((j + 1) % SEG));
    for (let r = 1; r < RINGS; r++)
      for (let j = 0; j < SEG; j++) {
        const a = 1 + (r - 1) * SEG + j, b = 1 + (r - 1) * SEG + ((j + 1) % SEG), c = a + SEG, d = b + SEG;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  };
  // 中間的圓點：跟外圈的線一樣厚的小圓餅（邊緣是圓的），貼著臉的弧度
  // 側面輪廓：上面平的、邊緣是半徑＝線半徑的半圓、下面平的，再繞一圈
  const surfPuck = (cx, cy, R) => {
    const r = EYE_LINE, top = r * 1.4, bot = -r * 0.6, mid = r * 0.4, inner = Math.max(0.01, R - r);
    const prof = [new THREE.Vector2(0.001, top)];
    for (let i = 0; i <= 8; i++) prof.push(new THREE.Vector2((inner * i) / 8, top));
    for (let i = 1; i < 16; i++) {
      const a = Math.PI / 2 - (i / 16) * Math.PI; // 從上往下繞半圈
      prof.push(new THREE.Vector2(inner + Math.cos(a) * r, mid + Math.sin(a) * r));
    }
    for (let i = 8; i >= 0; i--) prof.push(new THREE.Vector2((inner * i) / 8, bot));
    prof.push(new THREE.Vector2(0.001, bot));
    const g = new THREE.LatheGeometry(prof, 48);
    // 轉軸從 y 改成臉的法線方向：(X, Y, Z) → (cx + X, cy − Z, 臉的表面 + Y)，再除以 100
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      const x = cx + X, y = cy - Z;
      p.setXYZ(i, x / 100, y / 100, (surfaceZ(x, y) + Y) / 100);
    }
    g.computeVertexNormals();
    // 轉軸換過之後法線朝內，翻回朝外，光影才對（上面亮、邊緣有反光）
    const nn = g.attributes.normal;
    for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
    return g;
  };
  const lineEye = (pr, scale) => {
    const R = pr.r * scale; // 圓圈（線的中心）半徑
    const dot = R - EYE_LINE - EYE_LINE * 2; // 圓點半徑：圓圈內緣再往內空一個線的粗度
    return [new THREE.Mesh(ringTube(pr.c[0], pr.c[1], R), frostMat), new THREE.Mesh(surfPuck(pr.c[0], pr.c[1], dot), frostMat)];
  };
  face.eyes = G.pearls.flatMap((p) => lineEye(p, 1));
  face.bigEyes = G.pearls.flatMap((p) => lineEye(p, 1.3)); // 戳：圓圈變大
  face.mouth = new THREE.Mesh(surfTube(G.mouth, 1.8), frostMat);
  const ring = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    ring.push([Math.cos(a) * 6.5, 30 + Math.sin(a) * 6]);
  }
  face.oMouth = new THREE.Mesh(surfTube(ring, 2), frostMat); // 戳：o 型嘴
  face.xEyes = [
    new THREE.Mesh(
      surfTube(
        [
          [-50, 70],
          [-33, 61],
          [-50, 52],
        ],
        2.6,
        0.6,
      ),
      frostMat,
    ),
    new THREE.Mesh(
      surfTube(
        [
          [50, 70],
          [33, 61],
          [50, 52],
        ],
        2.6,
        0.6,
      ),
      frostMat,
    ),
  ]; // 捏：> <
  face.wave = new THREE.Mesh(
    surfTube(
      [
        [-20, 33],
        [-13, 28],
        [-6.5, 34],
        [0, 28],
        [6.5, 34],
        [13, 28],
        [20, 33],
      ],
      2,
      0.5,
    ),
    frostMat,
  );
  const spiral = (cx, cy, dir) => {
    const pts = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44,
        a = dir * t * Math.PI * 2 * 2.1,
        r = 2 + 11 * t;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };
  face.dizzy = [
    new THREE.Mesh(surfTube(spiral(-40, 61, 1), 1.9, 0.6), frostMat),
    new THREE.Mesh(surfTube(spiral(40, 61, -1), 1.9, 0.6), frostMat),
  ];
  const faceAll = [
    ...face.eyes,
    ...face.bigEyes,
    face.mouth,
    face.oMouth,
    ...face.xEyes,
    face.wave,
    ...face.dizzy,
  ];
  // 每個頂點記下最近的頭表面方向（用距離函數的梯度）；眼珠整顆用中心點的方向
  const grad = (x, y, z) => {
    const e = 0.5,
      gx = sdHead(x + e, y, z) - sdHead(x - e, y, z),
      gy = sdHead(x, y + e, z) - sdHead(x, y - e, z),
      gz = sdHead(x, y, z + e) - sdHead(x, y, z - e),
      l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  };
  faceAll.forEach((m) => {
    const pos = m.geometry.attributes.position,
      a = new Float32Array(pos.count * 3);
    const isPearl = false; // 眼睛改成貼在臉上的線之後，就沒有整顆移動的白珠了（保留這段給以後用）
    let fixed = null;
    if (isPearl) {
      m.geometry.computeBoundingSphere();
      const c = m.geometry.boundingSphere.center;
      fixed = grad(c.x * 100, c.y * 100, c.z * 100);
    }
    for (let i = 0; i < pos.count; i++)
      a.set(
        fixed || grad(pos.getX(i) * 100, pos.getY(i) * 100, pos.getZ(i) * 100),
        i * 3,
      );
    m.geometry.setAttribute("aAnchorN", new THREE.BufferAttribute(a, 3));
    // 眼珠：記下中心點（整顆一起動）；其他：w＝0（每個頂點自己變形）
    const ctr = new Float32Array(pos.count * 4);
    if (isPearl) {
      const c = m.geometry.boundingSphere.center;
      for (let i = 0; i < pos.count; i++) ctr.set([c.x, c.y, c.z, 1], i * 4);
    }
    m.geometry.setAttribute("aCenter", new THREE.BufferAttribute(ctr, 4));
    m.renderOrder = 11;
    root.add(m);
  });
  function setFace(mode) {
    const show = {
      rest: [...face.eyes, face.mouth],
      poke: [...face.bigEyes, face.oMouth],
      squeeze: [...face.xEyes, face.wave],
      pull: [...face.dizzy, face.wave],
    }[mode];
    faceAll.forEach((m) => (m.visible = show.includes(m)));
  }
  setFace("rest");

  // ---------- 填充物共用：深處染色 ----------
  const DEEP = `uniform vec3 uTint; uniform float uDeep;
    vec3 deepen(vec3 col, float z){ float f = smoothstep(0.55, -0.7, z) * uDeep; return mix(col, mix(col, uTint, 0.55) * 0.92, f); }   // 越深越偏果凍的綠，但不會變髒`;
  const fill = new THREE.Group();
  root.add(fill);

  // 隨機找頭裡面的點（離表面至少 margin）
  function insidePoint(rand, margin) {
    for (let k = 0; k < 200; k++) {
      const x = (rand() * 2 - 1) * 0.87,
        y = -0.69 + rand() * 1.52,
        z = (rand() * 2 - 1) * 0.75;
      if (sdHead(x * 100, y * 100, z * 100) < -margin * 100)
        return new THREE.Vector3(x, y, z);
    }
    return new THREE.Vector3();
  }
  const randQuat = (rand) =>
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rand() * 6.283, rand() * 6.283, rand() * 6.283),
    );

  // ① 細閃粉：品牌四色小點，每顆有自己的「朝向」，轉到對著光時會閃
  const glitterMat = new THREE.ShaderMaterial({
    uniforms: allU({
      uSize: { value: P.glitterSize },
      uPR: { value: renderer.getPixelRatio() },
      uTw: { value: P.twinkle },
    }),
    transparent: true,
    depthWrite: false,
    vertexShader: `${DEFORM} ${DEEP}
      attribute vec3 aCol; attribute vec3 aDir; attribute float aPh;
      uniform float uSize, uPR, uTime, uTw, uSpark; uniform vec3 uL;
      varying vec3 vCol; varying float vA;
      void main(){
        vec3 q = deform(position); vec4 mv = modelViewMatrix * vec4(q, 1.);
        vec3 v = normalize(-mv.xyz);
        // 小點的朝向慢慢轉，對到光就閃一下
        float a = uTime * uTw * (0.6 + aPh) + aPh * 6.283;
        vec3 d = normalize(aDir + vec3(sin(a), cos(a * 1.3), sin(a * 0.7)) * 0.35);
        vec3 n = normalize(normalMatrix * d);
        float s = pow(max(dot(reflect(-normalize(uL), n), v), 0.), 24.) * uSpark;
        vCol = deepen(aCol, position.z) * (0.85 + s * 2.2);
        vA = 0.75 + s;
        gl_PointSize = uSize * uPR * (1. + s * 0.8) * (4.6 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vCol; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c); if (r > 0.5) discard;
        gl_FragColor = vec4(vCol, vA * smoothstep(0.5, 0.25, r)); }`,
  });

  // ② 大亮片：扁平的青蛙頭剪影，鐳射幻彩（角度一變顏色就跳）
  function frogShape() {
    const pts = [];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2,
        dx = Math.cos(a),
        dy = Math.sin(a);
      let lo = 0,
        hi = 140;
      for (let k = 0; k < 24; k++) {
        const m = (lo + hi) / 2;
        if (sdHead(dx * m, 18 + dy * m, 0) < 0) lo = m;
        else hi = m;
      }
      pts.push(new THREE.Vector2((dx * lo) / 174, (18 + dy * lo - 7) / 174)); // 寬度 1 的剪影
    }
    return new THREE.Shape(pts);
  }
  const flakeGeo = new THREE.ShapeGeometry(frogShape(), 1);
  const flakeMat = new THREE.ShaderMaterial({
    uniforms: allU(),
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `${DEFORM} ${DEEP}
      attribute float aId; varying vec3 vN; varying vec3 vV; varying float vId; varying float vZ;
      void main(){
        vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
        vec3 n0 = normalize(mat3(instanceMatrix) * vec3(0., 0., 1.));
        vec3 q = deform(p); vec3 n = deformN(p, n0, q);
        vec4 mv = modelViewMatrix * vec4(q, 1.);
        vN = normalize(normalMatrix * n); vV = -mv.xyz; vId = aId; vZ = (instanceMatrix * vec4(0., 0., 0., 1.)).z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `${PAL} ${DEEP}
      uniform vec3 uL; uniform float uSpark, uTime; varying vec3 vN; varying vec3 vV; varying float vId; varying float vZ;
      void main(){
        vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.) n = -n;
        vec3 L = normalize(uL);
        float ndv = max(dot(n, v), 0.);
        float spec = pow(max(dot(reflect(-L, n), v), 0.), 6.);              // 對到光：爆亮
        vec3 holo = pal(dot(n, L) * 1.6 + ndv * 0.8 + vId);                   // 鐳射幻彩：角度決定顏色
        vec3 col = holo * (0.9 + 0.5 * ndv) + vec3(1.) * spec * 1.3 * uSpark;
        col = mix(col, holo * 1.6, spec * 0.6);
        col = deepen(col, vZ);
        gl_FragColor = vec4(col, 0.92);
      }`,
  });

  // ③ 中小部件：鋸齒小段、愛心、透明漩渦糖
  function miniZig() {
    const pts = [
      [-0.5, 0.18],
      [-0.2, -0.18],
      [0.05, 0.18],
      [0.3, -0.18],
      [0.5, 0.12],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0));
    // 圓管＋兩端半球圓頭（原本兩端沒封口，看得到裡面中空）
    return capTubeGeo(THREE, new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1), 60, 0.085, 12);
  }
  function miniHeart() {
    const s = new THREE.Shape();
    s.moveTo(0, -0.42);
    s.bezierCurveTo(-0.18, -0.25, -0.5, -0.05, -0.5, 0.18);
    s.bezierCurveTo(-0.5, 0.42, -0.18, 0.48, 0, 0.3);
    s.bezierCurveTo(0.18, 0.48, 0.5, 0.42, 0.5, 0.18);
    s.bezierCurveTo(0.5, -0.05, 0.18, -0.25, 0, -0.42);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.08,
      bevelSegments: 4,
      curveSegments: 16,
    });
    g.translate(0, 0, -0.06);
    g.computeVertexNormals();
    return g;
  }
  const candyGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.26, 40).rotateX(
    Math.PI / 2,
  );
  function candySpiral() {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80,
        a = t * Math.PI * 2 * 2.4,
        r = 0.05 + 0.36 * t;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    return new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts),
      160,
      0.045,
      8,
    );
  }
  // 中小部件共用的材質：有光澤的實心糖（顏色來自每個實例），透明糖殼另外一種
  const solidVS = `${DEFORM} ${DEEP}
    attribute vec3 aCol; varying vec3 vN; varying vec3 vV; varying vec3 vCol; varying float vZ;
    void main(){
      vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
      vec3 n0 = normalize(mat3(instanceMatrix) * normal);
      vec3 q = deform(p); vec3 n = deformN(p, n0, q);
      vec4 mv = modelViewMatrix * vec4(q, 1.);
      vN = normalize(normalMatrix * n); vV = -mv.xyz; vCol = aCol; vZ = (instanceMatrix * vec4(0., 0., 0., 1.)).z;
      gl_Position = projectionMatrix * mv;
    }`;
  const solidFS = `${DEEP}
    uniform vec3 uL; uniform float uAlpha; varying vec3 vN; varying vec3 vV; varying vec3 vCol; varying float vZ;
    void main(){
      vec3 n = normalize(vN), v = normalize(vV), L = normalize(uL); if (!gl_FrontFacing) n = -n;
      float wd = clamp((dot(n, L) + 0.5) / 1.5, 0., 1.);
      float ndv = max(dot(n, v), 0.);
      vec3 col = vCol * mix(0.7, 1.05, wd);
      col += vec3(pow(max(dot(n, normalize(L + v)), 0.), 80.) * 0.8);
      col = mix(col, vec3(1.), pow(1. - ndv, 3.) * 0.35);
      col = deepen(col, vZ);
      gl_FragColor = vec4(col, uAlpha * mix(1., 0.8, pow(1. - ndv, 2.)) + pow(1. - ndv, 3.) * 0.4);
    }`;
  const solidMat = new THREE.ShaderMaterial({
    uniforms: allU({ uAlpha: { value: 0.95 } }),
    vertexShader: solidVS,
    fragmentShader: solidFS,
    transparent: true,
    depthWrite: false,
  });
  const clearMat = new THREE.ShaderMaterial({
    uniforms: allU({ uAlpha: { value: 0.18 } }),
    vertexShader: solidVS,
    fragmentShader: solidFS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // ④ 迷你青蛙頭：小小一顆玻璃頭＋兩顆白眼珠（合成一個幾何，用 aW 分白色部分）
  function miniFrogGeo() {
    const h = buildHeadGeometry(THREE, 40, 28).toNonIndexed();
    const parts = [h];
    for (const pr of G.pearls) {
      const s = new THREE.SphereGeometry(pr.r / 100, 12, 8).toNonIndexed();
      s.translate(pr.c[0] / 100, pr.c[1] / 100, (pr.c[2] + 2) / 100);
      parts.push(s);
    }
    let n = 0;
    parts.forEach((g) => (n += g.attributes.position.count));
    const pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      w = new Float32Array(n);
    let o = 0;
    parts.forEach((g, i) => {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      w.fill(i ? 1 : 0, o, o + g.attributes.position.count);
      o += g.attributes.position.count;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aW", new THREE.BufferAttribute(w, 1));
    g.scale(1 / 1.74, 1 / 1.74, 1 / 1.74); // 寬度 1
    return g;
  }
  const miniMat = new THREE.ShaderMaterial({
    uniforms: allU(),
    transparent: true,
    depthWrite: false,
    vertexShader: solidVS
      .replace(
        "attribute vec3 aCol;",
        "attribute vec3 aCol; attribute float aW; varying float vW;",
      )
      .replace("vCol = aCol;", "vCol = aCol; vW = aW;"),
    fragmentShader: `${PAL} ${DEEP}
      uniform vec3 uL; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vCol; varying float vZ; varying float vW;
      void main(){
        vec3 n = normalize(vN), v = normalize(vV), L = normalize(uL);
        float ndv = max(dot(n, v), 0.), F = pow(1. - ndv, 2.5);
        float wd = clamp((dot(n, L) + 0.5) / 1.5, 0., 1.);
        vec3 col = mix(vCol * mix(0.75, 1.05, wd), vec3(1.) * mix(0.85, 1., wd), vW);
        col += pal(atan(n.y, n.x) / 6.2831 * 2. + uTime * 0.2) * F * 0.9 * (1. - vW);
        col += vec3(pow(max(dot(n, normalize(L + v)), 0.), 120.) * 1.2);
        col = deepen(col, vZ);
        gl_FragColor = vec4(col, mix(0.82 + F * 0.18, 1., vW));
      }`,
  });

  // ---------- 依參數建立（或重建）所有填充物 ----------
  const zigGeo = miniZig(),
    heartGeo = miniHeart(),
    spiralGeo = candySpiral(),
    miniGeo = miniFrogGeo();
  function buildFill() {
    fill.children.slice().forEach((c) => {
      fill.remove(c);
      if (c.isPoints) c.geometry.dispose();
      else if (c.isInstancedMesh) c.dispose();
    });
    const rand = rng(P.seed);
    // ① 細閃粉
    {
      const n = Math.round(P.glitterCount),
        pos = new Float32Array(n * 3),
        col = new Float32Array(n * 3),
        dir = new Float32Array(n * 3),
        ph = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const p = insidePoint(rand, 0.02);
        pos.set([p.x, p.y, p.z], i * 3);
        col.set(hexRGB(BRAND[Math.floor(rand() * 4)]), i * 3);
        const d = new THREE.Vector3(
          rand() * 2 - 1,
          rand() * 2 - 1,
          rand() * 2 - 1,
        ).normalize();
        dir.set([d.x, d.y, d.z], i * 3);
        ph[i] = rand();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
      g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
      g.setAttribute("aPh", new THREE.BufferAttribute(ph, 1));
      const pts = new THREE.Points(g, glitterMat);
      pts.renderOrder = 4;
      pts.frustumCulled = false;
      fill.add(pts);
    }
    const inst = (geo, mat, n, size, margin, colors, order) => {
      if (n <= 0) return null;
      const m = new THREE.InstancedMesh(geo, mat, n),
        M = new THREE.Matrix4(),
        col = new Float32Array(n * 3),
        id = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const s = size * (0.8 + rand() * 0.4);
        M.compose(
          insidePoint(rand, margin + s * 0.4),
          randQuat(rand),
          new THREE.Vector3(s, s, s),
        );
        m.setMatrixAt(i, M);
        col.set(hexRGB(colors[Math.floor(rand() * colors.length)]), i * 3);
        id[i] = rand();
      }
      geo.setAttribute("aCol", new THREE.InstancedBufferAttribute(col, 3));
      geo.setAttribute("aId", new THREE.InstancedBufferAttribute(id, 1));
      m.renderOrder = order;
      m.frustumCulled = false;
      fill.add(m);
      return m;
    };
    // ② 大亮片
    inst(
      flakeGeo,
      flakeMat,
      Math.round(P.flakeCount),
      P.flakeSize,
      0.03,
      BRAND,
      6,
    );
    // ③ 中小部件：三種平均分
    const k = Math.round(P.midCount),
      nz = Math.ceil(k / 3),
      nh = Math.ceil((k - nz) / 2),
      nc = k - nz - nh;
    inst(
      zigGeo,
      solidMat,
      nz,
      P.midSize,
      0.04,
      ["#ff5391", "#ffbad1", "#00daff"],
      5,
    );
    inst(
      heartGeo,
      solidMat,
      nh,
      P.midSize * 0.85,
      0.04,
      ["#ff5391", "#ffbad1"],
      5,
    );
    // 透明漩渦糖：透明糖殼＋裡面一條粉紅漩渦，兩個實例共用同一組位置
    if (nc > 0) {
      const shell = inst(
        candyGeo,
        clearMat,
        nc,
        P.midSize * 0.9,
        0.05,
        ["#ffffff"],
        7,
      );
      const sp = new THREE.InstancedMesh(spiralGeo, solidMat, nc),
        M = new THREE.Matrix4(),
        col = new Float32Array(nc * 3);
      for (let i = 0; i < nc; i++) {
        shell.getMatrixAt(i, M);
        sp.setMatrixAt(i, M);
        col.set(hexRGB(i % 2 ? "#ff5391" : "#ffbad1"), i * 3);
      }
      spiralGeo.setAttribute(
        "aCol",
        new THREE.InstancedBufferAttribute(col, 3),
      );
      sp.renderOrder = 6;
      sp.frustumCulled = false;
      fill.add(sp);
    }
    // ④ 迷你青蛙頭
    inst(
      miniGeo,
      miniMat,
      Math.round(P.miniCount),
      P.miniSize,
      0.06,
      ["#c8fa6e", "#ffbad1", "#00daff"],
      8,
    );
  }
  buildFill();

  // ---------- 泛紅：被碰的地方紅一塊，越玩越紅、停手慢慢退 ----------
  const blushes = Array.from({ length: MAX_BLUSH }, () => ({ c: new THREE.Vector3(), a: 0, last: 0 }));
  const blushAll = { a: 0, last: 0 }; // 整顆頭的紅（壓扁時慢慢變紅）
  function addBlush(point, amt) {
    if (!point || !(P.blush > 0)) return;
    const now = performance.now(), near = P.blushRadius * 0.8;
    // 附近已經紅了：疊上去（中心稍微往新的點挪）；不然拿最淡的那一格
    let b = blushes.find((e) => e.a > 0.01 && e.c.distanceTo(point) < near);
    if (b) b.c.lerp(point, 0.3);
    else { b = blushes.reduce((m, e) => (e.a < m.a ? e : m)); b.c.copy(point); b.a = 0; }
    b.a = Math.min(1, b.a + amt);
    b.last = now;
  }

  // ---------- 變形狀態＋慢回彈 ----------
  const dents = Array.from({ length: MAX_DENTS }, () => ({
    c: new THREE.Vector3(),
    n: new THREE.Vector3(0, 0, 1),
    d: 0,
    target: 0,
    r: P.pokeRadius,
  }));
  let dentNext = 0;
  const sq = { v: 0, hold: false, t0: 0, u: 0, x0: null };
  const mkPull = () => ({
    g: new THREE.Vector3(),
    o: new THREE.Vector3(),
    u: new THREE.Vector3(),
    target: new THREE.Vector3(),
    active: false,
    x0: null,
  });
  const pull = mkPull(), pull2 = mkPull();   // pull2：兩指拉的第二個點
  let faceMode = "rest",
    faceUntil = 0;

  // 連點太快會讓好幾個坑疊在同一點，總深度超過坑大小的約 1.6 倍時表面會反折（破圖）。
  // 測試結果（坑大小 0.16、深度 0.18、同一點連點）：每秒約 1.7 下就開始反折。
  // 所以每個新坑先算這一點「已經凹了多少（含還在凹下去的）」，總深度最多到坑大小的 SAFE_DEPTH 倍。
  const SAFE_DEPTH = 2; // 使用者指定：最多到坑大小的 2 倍（超過約 1.6 倍時，連點可能會稍微反折）
  // 這一點可以戳多深（倍數）：分三層，交界處平滑過渡
  //   中央（橢圓半徑 < 0.4）→ coreDeep；外圈（0.4～0.72）→ midDeep；更外面、眼睛凸起 → 1
  function depthMul(p) {
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const e = Math.hypot(p.x / 0.87, p.y / 0.69); // 頭的大橢圓（單位：0＝中心、1＝邊緣）
    const core = 1 - ss(0.34, 0.46, e), mid = 1 - ss(0.66, 0.78, e);
    let m = 1 + (P.midDeep - 1) * mid + (P.coreDeep - P.midDeep) * core;
    // 眼睛凸起附近（兩個鼓包）：回到 1 倍
    const dEye = Math.min(Math.hypot(p.x + 0.4, p.y - 0.51), Math.hypot(p.x - 0.4, p.y - 0.51));
    m = 1 + (m - 1) * ss(0.3, 0.44, dEye);
    return m;
  }
  // 戳的位置離臉中心多近：0＝邊緣、1＝正中心（用頭的大橢圓算，給音效「越中心顆粒越多」用）
  function centerOf(p) {
    if (!p) return 0;
    const e = Math.min(1, Math.hypot(p.x / 0.87, p.y / 0.69));
    return 1 - e * e * (3 - 2 * e);
  }
  function addDent(point, normal, depth, r) {
    const mul = depthMul(point);
    depth *= mul;
    const L = SAFE_DEPTH * r * mul; // 上限也跟著分層
    let pend = 0;
    for (const e of dents) {
      const k = Math.max(e.d, e.grow ? e.target : 0);
      if (k <= 0) continue;
      pend +=
        k *
        Math.exp(-point.distanceToSquared(e.c) / (2 * e.r * e.r)) *
        Math.max(0, normal.dot(e.n));
    }
    depth = Math.min(depth, L - pend);
    if (depth < 0.004) return null; // 已經凹到底了：這一下只換表情、出聲，不再加深
    const d = dents[dentNext];
    dentNext = (dentNext + 1) % MAX_DENTS;
    d.c.copy(point);
    d.n.copy(normal);
    d.d = 0;
    d.target = depth;
    d.r = r;
    d.grow = true;
    d.x0 = null;
    d.u = 0;
    return d;
  }

  // ---------- 滑鼠：點＝戳、按住不動＝捏、按住拖＝拉 ----------
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  const toNDC = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
  };
  let press = null;
  const plane = new THREE.Plane(),
    tmp = new THREE.Vector3(),
    invQ = new THREE.Quaternion();
  // 轉動：左右不限、上下最多約 ±60 度
  root.rotation.order = "YXZ";
  const spin = { vx: 0, vy: 0 };
  // base＝使用者拖曳轉到的角度；look＝跟著滑鼠微微轉的角度；兩個加起來就是青蛙現在的朝向
  const base = { x: 0, y: 0 },
    look = { x: 0, y: 0 },
    aim = { x: 0, y: 0 };
  const applyRot = () => {
    root.rotation.y = base.y + look.y;
    root.rotation.x = Math.max(-1.05, Math.min(1.05, base.x + look.x));
    root.updateMatrixWorld();
  };
  const turn = (ay, ax) => {
    base.y += ay;
    base.x = Math.max(-1.05, Math.min(1.05, base.x + ax));
    applyRot();
  };
  // 在青蛙外面空按兩下：慢慢轉回正面（左右走最近的方向）
  let resetting = false;
  canvas.addEventListener("dblclick", (e) => {
    toNDC(e);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(hitMesh).length) return; // 按在青蛙身上不算
    spin.vx = spin.vy = 0;
    base.y = Math.atan2(Math.sin(base.y), Math.cos(base.y)); // 角度換回 -180～180 度，才不會多轉好幾圈
    resetting = true;
  });
  // 通知外面「使用者做了什麼」（首頁的提示對話框用）：'poke'／'squeeze'／'pull'／'rotate'
  const emit = (type) => opts.onAction && opts.onAction(type);
  let touched = false; // 使用者碰過了沒（碰過就不再自己被戳）
  // 滑鼠靠近時的小凹陷
  const hov = { on: false, d: 0, p: new THREE.Vector3(), tp: new THREE.Vector3(), n: new THREE.Vector3(0, 0, 1), fresh: true };
  canvas.addEventListener("pointerleave", () => (hov.on = false));
  // ---------- 觸控：多根手指 ----------
  // fingers：每一根在畫面上的手指；第一根照原本規則（點＝戳、按住＝捏、拖＝拉），
  // 其他手指快速點一下＝各自戳一下；兩根都在青蛙上、距離改變＝兩指捏（靠近壓扁、張開拉長）
  const fingers = new Map();
  let pinch = null, pinchT = 0, lastDropAt = 0;
  // ---------- 兩指捏、兩指拉：照兩根手指的實際位置和方向 ----------
  const hitAt = (x, y) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(hitMesh)[0] || null;
  };
  // 手指在青蛙外面：沿著「這根手指 → 另一根手指」的連線往內找，貼到青蛙邊緣那一點
  const edgeHit = (from, to) => {
    let lo = 0, hi = 1, best = hitAt(to.x, to.y);
    if (!best) return null;
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2, h = hitAt(from.x + (to.x - from.x) * m, from.y + (to.y - from.y) * m);
      if (h) { best = h; hi = m; } else lo = m;
    }
    return best;
  };
  const camRight = new THREE.Vector3(), camUp = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  function grab(f, other) {
    const h = hitAt(f.x, f.y) || edgeHit(f, other);
    if (!h) return null;
    const g = {
      world: h.point.clone(), local: root.worldToLocal(h.point.clone()), n: h.face.normal.clone(),
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), h.point),
      sx: f.x, sy: f.y,
    };
    return g;
  }
  function startPinch(A, B) {
    const ga = grab(A, B), gb = grab(B, A);
    if (!ga || !gb) return;
    pinch.active = true;
    pinch.ga = ga; pinch.gb = gb;
    A.used = B.used = true;
    // 第一根手指原本在捏、拉或轉：交給兩指捏
    if (press && (press.id === pinch.a || press.id === pinch.b)) {
      if (press.mode === "squeeze") { sq.hold = false; if (press.dent) press.dent.grow = false; }
      if (press.mode === "pull") { pull.active = false; pull.target.set(0, 0, 0); }
      press.mode = "pinched";
    }
    // 兩個手指的坑（深度之後跟著捏的程度變）
    const r = P.pokeRadius * 1.3;
    pinch.da = addDent(ga.local, ga.n, P.pokeDepth, r);
    pinch.db = addDent(gb.local, gb.n, P.pokeDepth, r);
    for (const dd of [pinch.da, pinch.db]) if (dd) { dd.hold = true; dd.max = dd.target; dd.target = 0; }
    pull.g.copy(ga.local); pull2.g.copy(gb.local);
    pull.o.set(0, 0, 0); pull2.o.set(0, 0, 0);
    pull.active = pull2.active = true;
    pull.target.set(0, 0, 0); pull2.target.set(0, 0, 0);
    U.uSqC.value.copy(ga.local).add(gb.local).multiplyScalar(0.5);   // 擠壓中心＝兩指中間
  }
  // 手指在畫面上移動多少 → 被抓的那一點在頭的座標裡要跟著移多少（越拉越緊）
  function dragOffset(g, f, out) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((f.x - r.left) / r.width) * 2 - 1, -((f.y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(g.plane, tmpA)) return out.set(0, 0, 0);
    const off = tmpA.sub(g.world), len = off.length();
    off.setLength(P.pullMax * Math.tanh(len / P.pullMax) || 0);
    return out.copy(off).applyQuaternion(tmpQ.copy(root.quaternion).invert());
  }
  function updatePinch(A, B, d) {
    const ratio = d / Math.max(20, pinch.d0);
    const kIn = ratio < 1 ? Math.min(1, (1 - ratio) / 0.55) : 0;   // 捏的程度 0～1
    const kOut = ratio > 1 ? Math.min(1, (ratio - 1) / 0.9) : 0;  // 拉的程度 0～1
    pinchT = kIn > 0 ? P.squeezeMax * kIn : -P.stretchMax * kOut;
    // 壓扁／拉長的方向＝兩指在畫面上的連線，換成頭自己的座標
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    const ax = tmpA.copy(camRight).multiplyScalar(B.x - A.x).addScaledVector(camUp, -(B.y - A.y));
    if (ax.lengthSq() > 1e-6) U.uSqAxis.value.copy(ax.normalize().applyQuaternion(tmpQ.copy(root.quaternion).invert()));
    // 捏：兩個手指的地方凹下去
    for (const dd of [pinch.da, pinch.db]) if (dd) { dd.target = (dd.max || 0) * kIn; dd.grow = true; }
    // 拉：兩個被抓的點跟著各自的手指走
    if (kOut > 0) { dragOffset(pinch.ga, A, pull.target); dragOffset(pinch.gb, B, pull2.target); }
    else { pull.target.set(0, 0, 0); pull2.target.set(0, 0, 0); }
    const fm = kIn > 0 ? "squeeze" : "pull";
    if (faceMode !== fm) emit(fm);
    faceMode = fm;
    faceUntil = performance.now() + 700;
  }
  function endPinch() {
    for (const dd of [pinch.da, pinch.db]) if (dd) { dd.hold = false; dd.grow = false; }
    pull.active = pull2.active = false;
    pull.target.set(0, 0, 0); pull2.target.set(0, 0, 0);
  }
  // 戳一下（滑鼠、第一根手指、其他手指共用）
  function doPoke(local, n, x, y) {
    addDent(local, n, P.pokeDepth, P.pokeRadius);
    addBlush(local, P.blushPoke);
    faceMode = "poke";
    faceUntil = performance.now() + 900;
    const now = performance.now(), noDrop = now - lastDropAt < 150;   // 好幾根手指同時戳：膠囊只掉一顆
    if (!noDrop) lastDropAt = now;
    if (opts.onPoke) opts.onPoke(1, x, y, false, centerOf(local), noDrop);
    hop.v += P.pokeHop; // 整顆微微跳一下
    emit("poke");
  }
  canvas.addEventListener("pointerdown", (e) => {
    touched = true;
    hov.on = false;
    toNDC(e);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(hitMesh)[0];
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== "mouse") {
      fingers.set(e.pointerId, {
        x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), used: false,
        hit: !!hit, local: hit ? root.worldToLocal(hit.point.clone()) : null, n: hit ? hit.face.normal.clone() : null,
      });
      if (press) {
        // 第二根以後的手指：兩根都在青蛙上 → 準備兩指捏
        const a = fingers.get(press.id);
        if (a && (hit || a.hit) && !pinch) {   // 至少一根在青蛙上（另一根之後貼到邊緣算）
          pinch = { a: press.id, b: e.pointerId, d0: Math.hypot(e.clientX - a.x, e.clientY - a.y), active: false };
        }
        return;
      }
    }
    if (!hit) {
      // 點在青蛙外面：拖曳轉動青蛙
      press = {
        id: e.pointerId,
        mode: "rotate",
        x: e.clientX,
        y: e.clientY,
        lx: e.clientX,
        ly: e.clientY,
        t: performance.now(),
        told: false,
      };
      spin.vx = spin.vy = 0;
      canvas.style.cursor = "grabbing";
      return;
    }
    const n = hit.face.normal.clone(); // 頭本身的座標（轉動前）
    const local = root.worldToLocal(hit.point.clone());
    press = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      point: hit.point.clone(),
      local,
      n,
      mode: "wait",
      dent: null,
    };
    plane.setFromNormalAndCoplanarPoint(
      camera.getWorldDirection(tmp).negate(),
      hit.point,
    );
  });
  const baseL = new THREE.Vector3(-0.45, 0.6, 0.7).normalize();
  const lightAim = new THREE.Vector2();
  window.addEventListener("pointermove", (e) => {
    // 滑鼠移動時光源微微跟著轉 → 亮片會一閃一閃
    lightAim.set(
      (e.clientX / innerWidth) * 2 - 1,
      -((e.clientY / innerHeight) * 2 - 1),
    );
    // 青蛙看滑鼠：以畫布中心為準，算滑鼠在左右上下哪邊（-1～1）
    const r = canvas.getBoundingClientRect();
    aim.x = Math.max(
      -1,
      Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)),
    );
    aim.y = Math.max(
      -1,
      Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)),
    );
  });
  canvas.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId);
    if (f) {
      f.x = e.clientX; f.y = e.clientY;
      if (Math.hypot(f.x - f.sx, f.y - f.sy) > 10) f.used = f.used || !press || press.id !== e.pointerId;
      if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
        const A = fingers.get(pinch.a), B = fingers.get(pinch.b);
        if (A && B) {
          const d = Math.hypot(A.x - B.x, A.y - B.y);
          if (!pinch.active && Math.abs(d - pinch.d0) > 12) startPinch(A, B);
          if (pinch && pinch.active) updatePinch(A, B, d);
        }
        return;
      }
      if (press && press.id !== e.pointerId) return;   // 其他手指不影響第一根的動作
    }
    if (press && press.mode === "pinched") return;
    if (!press) {
      toNDC(e);
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObject(hitMesh)[0];
      canvas.style.cursor = h ? "pointer" : "grab";
      // 滑鼠在青蛙上：記下游標底下那一點，讓它微微凹下去
      hov.on = !!h;
      if (h) {
        hov.tp.copy(root.worldToLocal(h.point.clone()));
        hov.n.copy(h.face.normal);
        if (hov.fresh) { hov.p.copy(hov.tp); hov.fresh = false; }
      }
      return;
    }
    if (press.mode === "rotate") {
      const dx = e.clientX - press.lx,
        dy = e.clientY - press.ly,
        dtm = Math.max(1, performance.now() - press.t);
      press.lx = e.clientX;
      press.ly = e.clientY;
      press.t = performance.now();
      turn(dx * 0.009, dy * 0.009);
      if (!press.told && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) { press.told = true; emit("rotate"); }
      spin.vx = (dx * 0.009) / (dtm / 1000);
      spin.vy = (dy * 0.009) / (dtm / 1000); // 放開後慣性繼續轉一下
      return;
    }
    if (
      press.mode === "wait" &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6
    ) {
      press.mode = "pull";
      pull.active = true;
      pull.g.copy(press.local);
      pull.o.set(0, 0, 0);
      faceMode = "pull";
      emit("pull");
      canvas.style.cursor = "grabbing";
    }
    // 捏到一半開始拖：改成拉
    if (
      press.mode === "squeeze" &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14
    ) {
      sq.hold = false;
      if (press.dent) press.dent.grow = false;
      press.mode = "pull";
      pull.active = true;
      pull.g.copy(press.local);
      pull.o.set(0, 0, 0);
      faceMode = "pull";
      emit("pull");
      canvas.style.cursor = "grabbing";
    }
    if (press.mode === "pull") {
      toNDC(e);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, tmp)) {
        const off = tmp.sub(press.point),
          len = off.length();
        const soft = P.pullMax * Math.tanh(len / P.pullMax); // 越拉越緊，拉不到無限長
        pull.target
          .copy(off.setLength(soft || 0))
          .applyQuaternion(invQ.copy(root.quaternion).invert()); // 畫面上的方向 → 頭的座標
      }
    }
  });
  const release = (e) => {
    const f = e && fingers.get(e.pointerId);
    if (f) {
      fingers.delete(e.pointerId);
      if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
        if (pinch.active) { const o = fingers.get(pinch.a === e.pointerId ? pinch.b : pinch.a); if (o) o.used = true; faceUntil = performance.now() + 700; endPinch(); }
        pinch = null;
      }
      if (!press || press.id !== e.pointerId) {
        // 第二根以後的手指：快速點一下就戳那一點
        if (e.type === "pointerup" && !f.used && f.hit && performance.now() - f.t < 260 && Math.hypot(f.x - f.sx, f.y - f.sy) < 10) doPoke(f.local, f.n, f.x, f.y);
        return;
      }
    }
    if (!press) return;
    if (press.mode === "pinched") { press = null; return; }
    if (press.mode === "rotate") {
      press = null;
      canvas.style.cursor = "grab";
      return;
    }
    const dt = performance.now() - press.t;
    if (press.mode === "wait" && dt < 220 && !(e && e.type === "pointercancel")) {
      // 點一下：戳
      doPoke(press.local, press.n, press.x, press.y);
    }
    if (press.mode === "squeeze") {
      sq.hold = false;
      if (press.dent) press.dent.grow = false;
    }
    if (press.mode === "pull") {
      pull.active = false;
      pull.target.set(0, 0, 0);
    }
    if (press.mode !== "wait" || dt >= 220) faceUntil = performance.now() + 700;
    press = null;
    canvas.style.cursor = "grab";
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  const onFrog = (t) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((t.clientX - r.left) / r.width) * 2 - 1, -((t.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(hitMesh).length > 0;
  };
  canvas.addEventListener("touchstart", (e) => {
    if ([...e.touches].some(onFrog)) e.preventDefault();   // 手指在青蛙上：不捲頁面、不放大、不選字
  }, { passive: false });
  canvas.addEventListener("touchmove", (e) => {
    if (pinch || (press && press.mode !== "rotate")) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());   // 長按不要跳出選單

  // ---------- 每一格 ----------
  const fit = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t2 = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fw = typeof P.fitWidth === "function" ? P.fitWidth(w, h) : P.fitWidth;
    if (fw) {
      // 指定青蛙寬度佔畫面寬度的比例（首頁用）
      camera.position.z = Math.max(1.8 / (fw * t2 * camera.aspect), 1.62 / (0.95 * t2));
    } else camera.position.z = (P.camDist || 4.6) * Math.max(1, (1 / camera.aspect) * 0.9);
    // 指定青蛙下緣離畫面底部幾 px（首頁用）：整個畫面往下平移，點擊判斷也會跟著
    if (P.anchorBottom != null) {
      const ppu = h / (camera.position.z * t2); // 1 個場景單位＝幾 px
      const shift = h - P.anchorBottom - (h / 2 + 0.69 * ppu); // 頭的下緣在 y＝-0.69
      camera.setViewOffset(w, h, 0, -shift, w, h);
    } else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(glassU.uRes.value);
    glitterMat.uniforms.uPR.value = renderer.getPixelRatio() * (h / 600);
  };
  new ResizeObserver(fit).observe(canvas);
  fit();
  let last = performance.now(),
    raf = 0,
    paused = false;
  let idleT = 0;
  const hop = { y: 0, v: 0 }; // 戳一下時整顆往上微微跳、再彈回來（彈簧）
  const center = new THREE.Vector3();
  function selfPoke() {
    // 在臉的下半部隨便挑一點（避開眼睛），像被隱形手指戳一下
    center.set(0, 0, 0);
    root.localToWorld(center).project(camera);
    ray.setFromCamera(ndc.set(center.x + (Math.random() - 0.5) * 0.35, center.y - 0.05 - Math.random() * 0.3), camera);
    const h = ray.intersectObject(hitMesh)[0];
    if (!h) return;
    const lp = root.worldToLocal(h.point.clone());
    addDent(lp, h.face.normal, P.pokeDepth * 0.7, P.pokeRadius);
    addBlush(lp, P.blushPoke * 0.6);
    faceMode = "poke";
    hop.v += P.pokeHop * 0.6;
    faceUntil = performance.now() + 900;
    const r = canvas.getBoundingClientRect();
    if (opts.onPoke) opts.onPoke(0.6, r.left + ((ndc.x + 1) / 2) * r.width, r.top + ((1 - ndc.y) / 2) * r.height, true, centerOf(lp));
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (paused) {
      last = now;
      return;
    } // 不在畫面上就不算、不畫（省電）
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now; // 卡頓時也照真實時間回彈
    const prevSq = sq.v,
      prevPull = pull.o.length() + pull2.o.length(),
      prevDent = dents.reduce((a, d) => a + d.d, 0);
    const tau = Math.max(0.05, P.rebound / 4.5); // 回彈：大約 rebound 秒回到原狀
    const relax = 1 - Math.exp(-dt / tau);
    // 回彈：形變大的時候像記憶泡棉慢慢回（過阻尼），快回到原狀時阻尼變小 → 晃一兩下才停（小抖動）
    const zFar = 2.2,
      zNear = 1.0 - 0.8 * Math.min(1, Math.max(0, P.jiggle));
    const omega = zFar / tau; // 整體大約 rebound 秒回到原狀
    const tauD = Math.max(0.05, P.dentRebound / 4.5), omegaD = zFar / tauD; // 凹坑：比較慢鼓回來
    const relaxSpring = (x, u, x0, om = omega) => {
      const omega = om;
      const n = Math.max(1, Math.ceil(dt / (1 / 240))); // 卡頓時切小步算，才不會爆掉
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const r = x0 > 1e-5 ? Math.min(1, Math.abs(x) / x0) : 0;
        const t = Math.max(0, Math.min(1, (r - 0.12) / 0.38)),
          z = zNear + (zFar - zNear) * t * t * (3 - 2 * t);
        u += (-omega * omega * x - 2 * z * omega * u) * h;
        x += u * h;
      }
      return [x, u];
    };
    // 按住超過一下下、沒移動：變成捏
    if (press && press.mode === "wait" && now - press.t > 220) {
      press.mode = "squeeze";
      U.uSqAxis.value.set(0, 1, 0);   // 單指長按：照原本上下壓扁
      U.uSqC.value.set(0, 0.05, 0);
      sq.hold = true;
      sq.t0 = now;
      press.dent = addDent(
        press.local,
        press.n,
        P.squeezeDent,
        P.pokeRadius * 1.6,
      );
      faceMode = "squeeze";
      emit("squeeze");
    }
    // 還沒人碰過：每隔幾秒自己被戳一下（讓人知道它是軟的、可以玩）
    if (!touched && P.idlePoke > 0) {
      idleT += dt;
      if (idleT >= P.idlePoke) { idleT = 0; selfPoke(); }
    }
    // 慢慢呼吸：左右前後鼓一點、上下縮一點
    const br = Math.sin((now / 1000) * 1.7) * P.breathe;
    // 戳一下的微微跳動：彈簧（有一點點晃），往上時稍微拉長、落下時稍微壓扁
    {
      const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n, w = 17, z = 0.32;
      for (let i = 0; i < n; i++) { hop.v += (-w * w * hop.y - 2 * z * w * hop.v) * h; hop.y += hop.v * h; }
    }
    root.position.y = hop.y;
    const st = hop.y * 1.6;
    root.scale.set((1 + br) * (1 - st * 0.5), (1 - br * 0.6) * (1 + st), (1 + br) * (1 - st * 0.5));
    // 滑鼠靠近的小凹陷：跟著游標滑過去，移開就鼓回來
    const hk = 1 - Math.exp(-dt * 12);
    hov.p.lerp(hov.tp, hk);
    hov.d += ((hov.on && !press ? P.hoverDepth : 0) - hov.d) * (1 - Math.exp(-dt * 8));
    if (hov.d < 1e-4 && !hov.on) hov.fresh = true;
    U.uHov.value.set(hov.p.x, hov.p.y, hov.p.z, hov.d);
    U.uHovN.value.copy(hov.n);
    U.uHovR.value = P.pokeRadius * 1.15;
    // 捏：按越久越扁（慢慢壓下去），放開後慢回彈
    if (pinch && pinch.active) {
      sq.v += (pinchT - sq.v) * Math.min(1, dt * 10);   // 兩指捏：跟著手指
      sq.u = 0;
      sq.x0 = null;
    } else if (sq.hold) {
      const k = Math.min(1, (now - sq.t0) / 1000 / P.squeezeTime);
      sq.v +=
        (P.squeezeMax * (1 - Math.pow(1 - k, 2)) - sq.v) * Math.min(1, dt * 8);
    } else {
      if (sq.x0 == null) {
        sq.x0 = Math.abs(sq.v);
        sq.u = 0;
      }
      [sq.v, sq.u] = relaxSpring(sq.v, sq.u, sq.x0);
    }
    if (sq.hold || (pinch && pinch.active)) sq.x0 = null;
    // 凹坑：戳下去很快、鼓回來很慢
    dents.forEach((d, i) => {
      if (d.grow) {
        d.d += (d.target - d.d) * Math.min(1, dt * 18);
        if (Math.abs(d.target - d.d) < 1e-3 && !(press && press.dent === d) && !d.hold)
          d.grow = false;
      } else {
        if (d.x0 == null) {
          d.x0 = Math.abs(d.d);
          d.u = 0;
        }
        [d.d, d.u] = relaxSpring(d.d, d.u, d.x0, omegaD);
      }
      if (d.grow) d.x0 = null;
      U.uDent.value[i].set(d.c.x, d.c.y, d.c.z, d.d);
      U.uDentN.value[i].copy(d.n);
      U.uDentR.value[i] = d.r;
    });
    // 泛紅：捏住、拉住的時候那一點一直變紅；停手 blushHold 秒後慢慢退
    if (press && press.mode === "squeeze") addBlush(press.local, P.blushRate * dt);
    if (pull.active) addBlush(pull.g, P.blushRate * dt);
    if (pull2.active) addBlush(pull2.g, P.blushRate * dt);   // 兩指捏／拉：第二根手指的地方也紅
    if (((press && press.mode === "squeeze") || (pinch && pinch.active && pinchT > 0)) && P.blush > 0) {
      blushAll.a = Math.min(1, blushAll.a + P.blushSqueeze * dt);
      blushAll.last = now;
    } else if (blushAll.a > 0 && now - blushAll.last > P.blushHold * 1000)
      blushAll.a = Math.max(0, blushAll.a - dt / Math.max(0.1, P.blushFade));
    glassU.uBlushAll.value = blushAll.a;
    blushes.forEach((b, i) => {
      if (b.a > 0 && now - b.last > P.blushHold * 1000) b.a = Math.max(0, b.a - dt / Math.max(0.1, P.blushFade));
      glassU.uBlush.value[i].set(b.c.x, b.c.y, b.c.z, b.a);
    });
    glassU.uBlushR.value = P.blushRadius;
    glassU.uBlushCol.value.copy(raw(P.blushColor));
    glassU.uBlushK.value = P.blush;
    // 拉：拉的時候跟手，放開慢慢縮回去（兩個拉的點各自算）
    for (const pl of [pull, pull2]) {
      if (pl.active) {
        pl.o.lerp(pl.target, Math.min(1, dt * 14));
        pl.x0 = null;
      } else {
        if (pl.x0 == null) {
          pl.x0 = pl.o.length();
          pl.u.set(0, 0, 0);
        }
        for (const k of ["x", "y", "z"]) {
          // 三個方向各自彈（用總長度決定阻尼）
          const len = pl.o.length(),
            sc = len > 1e-6 ? Math.abs(pl.o[k]) / len : 0;
          [pl.o[k], pl.u[k]] = relaxSpring(pl.o[k], pl.u[k], pl.x0 * (sc || 1));
        }
      }
    }
    U.uPullG2.value.copy(pull2.g);
    U.uPullO2.value.copy(pull2.o);
    U.uPullG.value.copy(pull.g);
    U.uPullO.value.copy(pull.o);
    U.uPullR.value = P.pullRadius;
    U.uSq.value = sq.v;
    U.uDentMax.value = SAFE_DEPTH * 1.1 * Math.max(P.pokeRadius, 0.03) * Math.max(1, P.coreDeep, P.midDeep); // 身體中央可以更深
    U.uDentK.value = U.uDentMax.value * 0.85; // 著色器的保險上限（比上面的 SAFE_DEPTH 再寬一點）
    // 拖曳轉動放開後的慣性
    if (
      !(press && press.mode === "rotate") &&
      Math.abs(spin.vx) + Math.abs(spin.vy) > 0.01
    ) {
      turn(spin.vx * dt, spin.vy * dt);
      const k = Math.exp(-dt * 4);
      spin.vx *= k;
      spin.vy *= k;
    }
    // 給音效用：各種變形的速度（每秒變多少）
    if (opts.onFrame && dt > 0)
      opts.onFrame(dt, {
        squeezeVel: (sq.v - prevSq) / dt,
        pullVel: (pull.o.length() + pull2.o.length() - prevPull) / dt,
        dentVel: (dents.reduce((a, d) => a + d.d, 0) - prevDent) / dt,
        mode: press ? press.mode : null, // 正在做什麼（音效用：長按、拉伸一段時間後淡出）
      });
    // 表情：形變大致回復後才換回平常的臉
    const busy =
      press ||
      now < faceUntil ||
      sq.v > 0.06 ||
      pull.o.length() > 0.08 ||
      dents.some((d) => d.d > 0.05 && faceMode === "poke");
    setFace(busy ? faceMode : "rest");
    if (!busy) faceMode = "rest";
    U.uTime.value = now / 1000;
    U.uL.value
      .set(baseL.x + lightAim.x * 0.5, baseL.y + lightAim.y * 0.4, baseL.z)
      .normalize();
    // 轉回正面（空按兩下之後）；中途又開始拖曳就停止
    if (resetting) {
      if (press && press.mode === "rotate") resetting = false;
      else {
        const k = 1 - Math.exp(-dt * 6);
        base.x -= base.x * k;
        base.y -= base.y * k;
        if (Math.abs(base.x) + Math.abs(base.y) < 0.002) { base.x = base.y = 0; resetting = false; }
        applyRot();
      }
    }
    // 跟著滑鼠轉：按著戳、捏、拉、拖曳時先停住，放開後再慢慢轉過去
    if (!press) {
      const k = 1 - Math.exp(-dt * 5);
      look.y += (aim.x * 0.5 * P.lookAt - look.y) * k;
      look.x += (aim.y * 0.32 * P.lookAt - look.x) * k;
      applyRot();
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  // 參數即時生效的部分
  function update() {
    U.uTint.value.copy(raw(P.tint));
    frostMat.uniforms.uFace.value.copy(raw(P.faceColor));
    U.uDeep.value = P.deepTint;
    U.uSpark.value = P.sparkle;
    for (const m of [headBackMat, headFrontMat]) {
      const u = m.uniforms;
      u.uBodyA.value = P.bodyA;
      u.uEdgeA.value = P.edgeA;
      u.uBackDark.value = P.backDark;
      u.uRefl.value = P.refl;
      u.uSwirl.value = P.swirl;
      u.uDentShade.value = P.dentShade;
    }
    glitterMat.uniforms.uSize.value = P.glitterSize;
    glitterMat.uniforms.uTw.value = P.twinkle;
  }
  let pageTex = null;
  return {
    params: P,
    update,
    // 給一張「青蛙後面那塊網頁」的圖（大小跟畫布一樣），果凍就會折射後面的字；圖重畫後再呼叫一次
    setPageCanvas(c) {
      if (!c) { glassU.uPageOn.value = 0; return; }
      if (!pageTex || pageTex.image !== c || pageTex.userData.w !== c.width || pageTex.userData.h !== c.height) {
        if (pageTex) pageTex.dispose();
        pageTex = new THREE.CanvasTexture(c); pageTex.userData.w = c.width; pageTex.userData.h = c.height;
        pageTex.minFilter = THREE.LinearFilter; pageTex.generateMipmaps = false;
      } else pageTex.needsUpdate = true;
      glassU.uPage.value = pageTex; glassU.uPageOn.value = 1;
    },
    rebuild() {
      update();
      buildFill();
    },
    setPaused(v) {
      paused = !!v;
    },
    // 這個螢幕座標有沒有點在青蛙身上（首頁掉落膠囊用：沒點到青蛙才讓膠囊接收點擊）
    hitTest(clientX, clientY) {
      toNDC({ clientX, clientY });
      ray.setFromCamera(ndc, camera);
      return ray.intersectObject(hitMesh).length > 0;
    },
    // 現在正在做什麼：'squeeze'＝捏、'pull'＝拉、'rotate'＝轉動、null＝沒按著
    // 頭上某一點（頭本身的座標）現在在螢幕的哪裡（首頁的提示對話框用）
    screenOf(x, y, z) {
      const v = new THREE.Vector3(x, y, z);
      root.localToWorld(v).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    getMode() {
      return press && press.mode !== 'wait' ? press.mode : null;
    },
    poke(x = 0.1, y = 0.1) {
      // 給預覽頁的測試按鈕用
      ray.setFromCamera(ndc.set(x, y), camera);
      const h = ray.intersectObject(hitMesh)[0];
      if (h) {
        addDent(
          root.worldToLocal(h.point.clone()),
          h.face.normal,
          P.pokeDepth,
          P.pokeRadius,
        );
        faceMode = "poke";
        faceUntil = performance.now() + 900;
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      renderer.dispose();
    },
  };
}
