// 結算頁的 3D 分數：粗體立體數字，材質跟著這局青蛙的階段變
//   階段 1、2：萊姆綠玻璃；階段 3：粉紅玻璃；階段 4：彩虹泡泡玻璃（標準色邊光繞圈）
//   動態：數字從 0 跳動累加、沒事時慢慢上下漂浮、點一下整排彈一下
// 用法：const s = createScore3D(容器); s.setStage(n); s.play(分數, 延遲ms, 時長ms);
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

export const SCORE3D_DEFAULTS = {
  fontUrl: 'img/3d/score-digits.json',   // 只轉了 0–9 和逗號：宙黑體 ZevHeiTC-F，粗細 900、字寬 120%
  depth: 0.2,             // 數字厚度（字高約 0.77）
  bevel: 0.045,           // 圓角大小
  exposure: 1.0,          // 整體亮度（色調映射曝光）
  // 三種外觀：green＝階段 1、2，pink＝階段 3，bubble＝階段 4
  //   glow 玻璃自發光｜rimStr／rimPow 邊緣亮光強度／集中度｜transmission 透明度｜iridescence 彩虹薄膜
  //   clearcoat 表面亮漆｜env 環境反射｜thickness 玻璃厚度｜halo／haloBlur 外圈光暈透明度／半徑(px)｜haloColor 光暈顏色
  looks: {
    green: { tint: '#c8fa6e', rim: '#e6ffb0', glow: 0.6, rimStr: 0.25, rimPow: 0.5, transmission: 0.8, iridescence: 1,
      clearcoat: 1, env: 2, thickness: 0.45, halo: 0, haloBlur: 18, haloColor: '#c8fa6e' },
    pink: { tint: '#ff9fd0', rim: '#ffe0f0', glow: 0.6, rimStr: 0.25, rimPow: 0.5, transmission: 0.6, iridescence: 1,
      clearcoat: 1, env: 2, thickness: 0.45, halo: 0, haloBlur: 18, haloColor: '#ff5391' },
    bubble: { tint: '#ffffff', rim: '#ffffff', glow: 0.4, rimStr: 0.25, rimPow: 0.5, transmission: 0.3, iridescence: 1,
      clearcoat: 1, env: 2, thickness: 0.45, halo: 0, haloBlur: 18, haloColor: '#ffbad1' },
  },
  palette: ['#c8fa6e', '#ff5391', '#ffbad1', '#00daff'],             // 階段 4 的標準色
  paletteW: [0.4, 1.0, 1.0, 0.35],                                    // 跟遊戲泡泡一樣：粉色比例高
  chars: '0123456789,',   // 先做好模型的字（其他字用到時才做）
  align: 'left',          // 'left'＝靠左、'center'＝置中
  cap: null,              // 字的高度（null＝用「0」的高度；中文字用 0.9 左右）
  preserve: false,        // true：畫面可以被截圖（結算成績圖用）
  floatAmp: 0.035,        // 上下漂浮的幅度
  bounceAmp: 0.28,        // 點一下彈多大
};

export function createScore3D(container, opts = {}) {
  const P = { ...SCORE3D_DEFAULTS, ...opts };
  P.looks = {};   // 每種外觀各自合併，只給部分參數也可以
  for (const k of Object.keys(SCORE3D_DEFAULTS.looks)) P.looks[k] = { ...SCORE3D_DEFAULTS.looks[k], ...(opts.looks || {})[k] };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 渲染器（透明底，用網頁背景） ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!P.preserve });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = P.exposure;
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(-1.5, 2.5, 2.5); scene.add(key);
  const fill = new THREE.DirectionalLight('#dfe9ff', 0.8); fill.position.set(2, -0.5, 1.5); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(8, 1, 0.1, 200)   // 視角窄一點，左右兩邊的數字才不會看到一大片側面;

  // ---------- 材質：跟青蛙頭一樣的玻璃 ----------
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c8fa6e'), transmission: 1, thickness: 0.45, ior: 1.45, roughness: 0.02,
    attenuationColor: new THREE.Color('#c8fa6e'), attenuationDistance: 0.55,
    emissive: new THREE.Color('#c8fa6e'), emissiveIntensity: 0.28,
    clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, dispersion: 6,
    iridescence: 0.25, iridescenceIOR: 1.3, envMapIntensity: 0.85,
  });
  // 玻璃亮邊（菲涅耳）＋階段 4 的標準色流光
  const lin = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
  const rimMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    uniforms: {
      color: { value: new THREE.Color('#e6ffb0') }, uStr: { value: 0.9 }, uPow: { value: 2.4 }, uPalAmt: { value: 0 }, uTime: { value: 0 }, uSolid: { value: 0 },
      uPw: { value: new THREE.Vector4(...P.paletteW) },
      uP0: { value: lin(P.palette[0]) }, uP1: { value: lin(P.palette[1]) }, uP2: { value: lin(P.palette[2]) }, uP3: { value: lin(P.palette[3]) },
    },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        vW = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color, uP0, uP1, uP2, uP3; uniform vec4 uPw; uniform float uPalAmt, uTime, uSolid;
      uniform float uStr, uPow;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      // 四色繞一圈（綠、桃紅、淡粉、藍），每段前 60% 純色、後 40% 漸變
      vec3 seg(vec3 a, vec3 b, float t){ return mix(a, b, smoothstep(0.6, 1., t)); }
      vec3 pal(float x){
        float tot = uPw.x + uPw.y + uPw.z + uPw.w; x = fract(x) * tot;
        float a1 = uPw.x, a2 = a1 + uPw.y, a3 = a2 + uPw.z;
        if (x < a1) return seg(uP0, uP1, x / uPw.x);
        if (x < a2) return seg(uP1, uP2, (x - a1) / uPw.y);
        if (x < a3) return seg(uP2, uP3, (x - a2) / uPw.z);
        return seg(uP3, uP0, (x - a3) / uPw.w);
      }
      void main(){
        vec3 n = normalize(vN);
        float f = 1. - max(dot(n, normalize(vV)), 0.);
        if (uSolid > 0.5) {
          // 白底上的泡泡數字：標準色沿著字斜斜流過，邊緣（圓角）最濃、正面淡一點
          vec3 c = pal(vW.x * 0.22 + vW.y * 0.35 + f * 0.8 - uTime * 0.12);
          float a = clamp(0.38 + pow(f, uPow) * uStr, 0., 0.95);
          gl_FragColor = vec4(mix(c, vec3(1.), 0.06), a); return;
        }
        gl_FragColor = vec4(color * pow(f, uPow) * uStr, 1.);
      }`,
  });

  // ---------- 字型與每個字的模型（先做好 0–9 和逗號，跳數字時只換模型） ----------
  const group = new THREE.Group(); scene.add(group);
  const geos = {}, adv = {}; let advance = 0.59, comma = 0.325, ready = false;
  const slots = [];          // 每一格：{ pivot, glass, rim, ch, pop }
  let text = '0', layoutW = 1;

  let FONT = null;
  // 做一個字的模型（做過就直接用）；字型裡沒有這個字就回傳 null
  function build(ch) {
    if (geos[ch] !== undefined) return geos[ch];
    const gd = FONT.data.glyphs[ch];
    if (!gd) return (geos[ch] = null);
    const g = new TextGeometry(ch, { font: FONT, size: 1, depth: P.depth, curveSegments: 10,
      bevelEnabled: true, bevelThickness: P.bevel, bevelSize: P.bevel * 0.8, bevelSegments: 6 });
    g.computeVertexNormals();
    g.translate(0, 0, -P.depth / 2);
    adv[ch] = gd.ha / FONT.data.resolution;          // 每個字自己的寬度（宙黑體的 1 比較窄）
    return (geos[ch] = g);
  }
  const onFont = (font) => {
    FONT = font;
    for (const ch of P.chars) build(ch);
    if (font.data.glyphs['0']) advance = font.data.glyphs['0'].ha / font.data.resolution;
    if (font.data.glyphs[',']) comma = font.data.glyphs[','].ha / font.data.resolution;
    if (P.cap) CAP = P.cap;
    else if (geos['0']) { geos['0'].computeBoundingBox(); CAP = geos['0'].boundingBox.max.y; }   // 數字高度跟著字型
    ready = true; setText(text, true); resize();
  };

  function slot(i) {
    if (slots[i]) return slots[i];
    const pivot = new THREE.Group(), inner = new THREE.Group();
    const glass = new THREE.Mesh(undefined, glassMat), rim = new THREE.Mesh(undefined, rimMat);
    rim.renderOrder = 2; inner.add(glass, rim); pivot.add(inner); group.add(pivot);
    return (slots[i] = { pivot, inner, glass, rim, ch: '', pop: 0, bounce: 0, bv: 0 });
  }

  // 換數字：同一格的字變了就換模型，並「跳」一下
  function setText(str, silent = false) {
    text = str;
    if (!ready) return;
    let x = 0;
    for (let i = 0; i < str.length; i++) {
      const s = slot(i), ch = str[i], geo = build(ch);
      if (s.ch !== ch) {
        s.glass.geometry = geo || undefined; s.rim.geometry = geo || undefined;
        s.glass.visible = s.rim.visible = !!geo;
        if (!silent && s.ch !== '') s.pop = 1;
        s.ch = ch;
      }
      s.pivot.visible = true;
      // 以字的下緣中心為支點，壓扁、彈跳時看起來是站在地上
      const w = adv[ch] || (ch === ',' ? comma : advance);
      s.inner.position.set(-w / 2, 0, 0);
      s.pivot.position.x = x + w / 2; s.w = w;
      x += w + GAP;
    }
    for (let i = str.length; i < slots.length; i++) slots[i].pivot.visible = false;
    x -= GAP;
    if (Math.abs(x - layoutW) > 1e-3) { layoutW = x; fit(); }
  }

  // ---------- 鏡頭：讓數字靠左、塞滿容器高度；太寬就縮小 ----------
  let CAP = 0.77;          // 數字高度（載入字型後改成「0」的實際高度）
  const GAP = 0.035;       // 字距
  function fit() {
    const r = container.getBoundingClientRect(); if (!r.width || !r.height) return;
    const aspect = r.width / r.height;
    let visH = CAP / 0.64;                          // 上下留空間給漂浮、彈跳和逗號
    const needW = layoutW + 0.16;
    if (needW > visH * aspect) visH = needW / aspect;
    const dist = visH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.aspect = aspect; camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
    const visW = visH * aspect;
    group.position.set(P.align === 'center' ? -layoutW / 2 : -visW / 2 + 0.08, -CAP / 2 + 0.03, 0);   // 靠左（原本的大分數）或置中
  }
  function resize() {
    const r = container.getBoundingClientRect(); if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    fit();
  }
  const ro = new ResizeObserver(resize); ro.observe(container);

  // 字型：有直接給資料就同步建模，不然從檔案載入
  if (P.fontData) onFont(new FontLoader().parse(P.fontData)); else new FontLoader().load(P.fontUrl, onFont);

  // ---------- 階段 → 材質 ----------
  let curStage = 1;
  function applyLook() {
    const bubble = curStage >= 4, L = P.looks[bubble ? 'bubble' : curStage === 3 ? 'pink' : 'green'];
    const c = new THREE.Color(L.tint);
    glassMat.color.copy(c); glassMat.attenuationColor.copy(c); glassMat.emissive.copy(c);
    glassMat.emissiveIntensity = L.glow;
    glassMat.transmission = L.transmission;                     // 白底上的泡泡要調低，不然會透出黑色
    glassMat.iridescence = L.iridescence;
    glassMat.clearcoat = L.clearcoat;
    glassMat.envMapIntensity = L.env;
    glassMat.thickness = L.thickness;
    rimMat.uniforms.color.value.set(L.rim);
    rimMat.uniforms.uStr.value = L.rimStr; rimMat.uniforms.uPow.value = L.rimPow;
    rimMat.uniforms.uSolid.value = bubble ? 1 : 0;
    const bl = bubble ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (rimMat.blending !== bl) { rimMat.blending = bl; rimMat.needsUpdate = true; }
    renderer.toneMappingExposure = P.exposure;
    // 外圈光暈：用 CSS 的 drop-shadow 在數字外面暈開一圈
    const hx = parseInt(L.haloColor.slice(1), 16), a = Math.max(0, Math.min(1, L.halo));
    const rgba = `rgba(${hx >> 16},${(hx >> 8) & 255},${hx & 255},${a})`;
    renderer.domElement.style.filter = a > 0
      ? `drop-shadow(0 0 ${L.haloBlur * 0.4}px ${rgba}) drop-shadow(0 0 ${L.haloBlur}px ${rgba})` : 'none';
  }
  function setStage(n) { curStage = Math.max(1, Math.min(4, n | 0)); applyLook(); }
  setStage(1);

  // ---------- 數字跳動累加 ----------
  const fmt = (v) => Math.round(v).toLocaleString('en-US');
  let countAnim = null;
  function play(to, delay = 0, dur = 1400) {
    if (reduceMotion) { countAnim = null; setText(fmt(to), true); return; }
    countAnim = { to, t0: performance.now() + delay, dur };
    setText('0', true);
  }
  function setValue(v) { countAnim = null; setText(fmt(v), true); }

  // ---------- 點一下彈一下：從左到右一顆一顆彈 ----------
  const bounceQ = [];
  function bounce() {
    const now = performance.now();
    slots.forEach((s, i) => { if (s.pivot.visible) bounceQ.push({ s, at: now + i * 45 }); });
  }
  renderer.domElement.addEventListener('pointerdown', bounce);
  renderer.domElement.style.cursor = 'pointer';

  // ---------- 每一格 ----------
  let visible = true, raf = 0, last = performance.now();
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(container);
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || !ready) return;
    if (countAnim && now >= countAnim.t0) {
      const k = Math.min(1, (now - countAnim.t0) / countAnim.dur);
      setText(fmt(countAnim.to * (1 - Math.pow(1 - k, 3))));
      if (k >= 1) countAnim = null;
    }
    for (let i = bounceQ.length - 1; i >= 0; i--) if (now >= bounceQ[i].at) { bounceQ[i].s.bv += P.bounceAmp * 22; bounceQ.splice(i, 1); }
    const t = now / 1000;
    slots.forEach((s, i) => {
      if (!s.pivot.visible) return;
      // 彈簧：bounce 是「壓扁量」，正＝壓扁、負＝拉高
      s.bv += (-s.bounce * 260 - s.bv * 11) * dt; s.bounce += s.bv * dt;
      s.pop = Math.max(0, s.pop - dt * 5);
      const sq = s.bounce, pop = Math.sin(s.pop * Math.PI) * 0.12;
      s.pivot.scale.set(1 + sq * 0.6 + pop, 1 - sq + pop, 1 + sq * 0.6 + pop);
      // 漂浮：每顆數字錯開一點，像一排泡泡
      const fl = reduceMotion ? 0 : Math.sin(t * 1.6 - i * 0.55) * P.floatAmp;
      s.pivot.position.y = fl + Math.max(0, -sq) * 0.25;
      s.pivot.rotation.y = reduceMotion ? 0 : Math.sin(t * 0.9 - i * 0.4) * 0.07;
      s.pivot.rotation.z = reduceMotion ? 0 : Math.sin(t * 1.1 - i * 0.7) * 0.025;
    });
    rimMat.uniforms.uTime.value = t;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function destroy() {
    cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
    Object.values(geos).forEach((g) => g && g.dispose()); glassMat.dispose(); rimMat.dispose(); renderer.dispose();
    renderer.domElement.remove();
  }
  // 直接顯示一段字（不跳數字），推薦名稱用
  function show(str) { countAnim = null; setText(String(str), true); }
  return { play, setValue, show, setStage, bounce, resize, destroy, update: applyLook, params: P, canvas: renderer.domElement,
    isReady: () => ready };   // 改了 params 之後呼叫 update()
}
