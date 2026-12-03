// ===== 商品展示 3D：夾鏈袋＋旁邊擺三片四層果凍貼布（商店購買區用；跟青蛙貼布主視覺網站同一套） =====
// 取代原本的平面圖片：不放陰影，立體感只靠玻璃高光、透光、彩虹邊光
// 滑鼠：每個物件朝滑鼠微微傾斜（前面的動得多），高光跟著滑鼠移動；不能戳
// 用法：const fx = createPouchDisplay(容器, { layout: 'buy' }); fx.dispose();
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeFourLayerPatch } from './patch.js?v=20261202a';
import { createPouchKit } from './pouchGloss.js?v=20261203a';

export const POSTER_PARAMS = {
  tilt: 0.16,          // 滑鼠傾斜幅度（弧度）
  jelly: 2,            // 貼布加厚倍數（原本 3.5 mm；2＝約 7 mm，薄但看得出果凍厚度）
  rim: 0.9,            // 貼布彩虹邊光強度
  palette: ['#c8fa6e', '#ff5391', '#ffbad1', '#00daff'],   // 彩虹邊光（跟青蛙同一組）
};

// 構圖：x、y＝在左邊圖片區裡的位置（0～1，左上是 0,0）；h＝高度（圖片區高度的幾倍）；rz＝轉幾度；
//       back＝袋子翻到背面；depth＝前後（越大越前面、滑鼠傾斜越多）；lean＝往後躺的角度
const LAYOUTS = {
  // 商店購買區：直式商品框，袋子在左、三片貼布錯開疊在右邊
  buy: [   // 照草圖（整組往上移 0.06）：袋子往右斜放，三片貼布由左上往右下錯開疊在袋子右半邊
    { type: 'pouch', x: 0.34, y: 0.37, h: 0.62, rz: -13, depth: 0.3 },
    { type: 'patch', x: 0.57, y: 0.42, h: 0.39, rz: -7.5, depth: 0.5 },
    { type: 'patch', x: 0.64, y: 0.50, h: 0.39, rz: 5, depth: 0.65 },
    { type: 'patch', x: 0.76, y: 0.66, h: 0.39, rz: 9, depth: 0.8 },
  ],
  // 1：照原本的構圖（兩袋＋三片貼布，全部斜放在桌上）
  1: [
    { type: 'patch', x: 0.05, y: 0.12, h: 0.62, rz: -24, depth: 0.2 },
    { type: 'patch', x: 0.02, y: 0.95, h: 0.62, rz: -24, depth: 0.25, tint: 'blue' },
    { type: 'pouch', x: 0.84, y: 0.18, h: 1.0, rz: -24, back: true, depth: 0.35 },
    { type: 'pouch', x: 0.36, y: 0.47, h: 1.02, rz: -24, depth: 0.8 },
    { type: 'patch', x: 0.74, y: 0.86, h: 0.66, rz: -24, depth: 0.6 },
  ],
  // 2：一袋＋一片（大量留白）
  2: [
    { type: 'pouch', x: 0.38, y: 0.5, h: 0.92, rz: -8, depth: 0.5 },
    { type: 'patch', x: 0.7, y: 0.6, h: 0.62, rz: 12, depth: 0.9 },
  ],
  // 3：一袋＋三片貼布疊在旁邊
  3: [
    { type: 'pouch', x: 0.3, y: 0.5, h: 0.9, rz: -6, depth: 0.4 },
    { type: 'patch', x: 0.66, y: 0.42, h: 0.5, rz: -14, depth: 0.55 },
    { type: 'patch', x: 0.74, y: 0.52, h: 0.5, rz: 2, depth: 0.7 },
    { type: 'patch', x: 0.82, y: 0.62, h: 0.5, rz: 16, depth: 0.85 },
  ],
};

export function createPouchDisplay(container, opts = {}) {
  const P = { ...POSTER_PARAMS, ...opts };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.className = 'pouch-display';
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  const key = new THREE.DirectionalLight('#ffffff', 2.8); scene.add(key);
  const fill = new THREE.DirectionalLight('#eef6ff', 0.6); fill.position.set(1.5, -1, 2); scene.add(fill);
  scene.add(new THREE.AmbientLight('#ffffff', 0.5));
  // 視角很窄：看起來接近平面排版，但有一點立體
  const camera = new THREE.PerspectiveCamera(14, 1, 0.1, 100);
  const CAM_Z = 1 / (2 * Math.tan((14 * Math.PI / 180) / 2));   // 在 z=0 這個平面，畫面高度剛好 1

  // ---------- 袋子 ----------
  const pouchKit = createPouchKit(THREE, P.texture || 'img/store-pouch-texture.jpg');

  // ---------- 果凍貼布：網站的四層模型，材質換成液態玻璃（顏色維持綠＋水藍） ----------
  const lin = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
  // 果凍外皮：只畫光（高光、斜向亮帶、彩虹邊光、白色亮邊），讓裡面的四層透出來
  const skinMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uRim: { value: P.rim }, uL: { value: new THREE.Vector3(-0.45, 0.6, 0.75).normalize() }, uOff: { value: 0 },
      uP0: { value: lin(P.palette[0]) }, uP1: { value: lin(P.palette[1]) }, uP2: { value: lin(P.palette[2]) }, uP3: { value: lin(P.palette[3]) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vO; varying vec3 vNo;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz);
        vO = position; vNo = normal; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uRim, uOff; uniform vec3 uL, uP0,uP1,uP2,uP3; varying vec3 vN; varying vec3 vV; varying vec3 vO; varying vec3 vNo;
      vec3 pal(float x){ x = fract(x)*4.; if(x<1.) return mix(uP0,uP1,smoothstep(.6,1.,x)); if(x<2.) return mix(uP1,uP2,smoothstep(.6,1.,x-1.));
        if(x<3.) return mix(uP2,uP3,smoothstep(.6,1.,x-2.)); return mix(uP3,uP0,smoothstep(.6,1.,x-3.)); }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV);
        float f = 1. - max(dot(n, v), 0.);
        float top = smoothstep(0.6, 0.95, vNo.z);                       // 正面
        // 圓角、側邊：真的高光；正面是平的，改用一顆跟著光源移動的柔和光斑
        float spec = pow(max(dot(n, normalize(uL + v)), 0.), 120.) * 1.2 * (1. - top);
        vec2 q = vO.xy / vec2(0.1, 0.14) - vec2(-uL.x, uL.y - 0.7) * 0.6;
        spec += exp(-dot(q, q) / 0.02) * 0.55 * top + exp(-dot(q, q) / 0.0012) * 0.5 * top;
        float s = dot(vO.xy / 0.14, normalize(vec2(0.8, -0.6)));         // 斜向亮帶（跟著滑鼠滑動）
        float band = (exp(-pow((s - uOff) / 0.06, 2.)) * 0.16 + exp(-pow((s - uOff - 0.12) / 0.018, 2.)) * 0.22) * top;
        float edge = pow(f, 2.2);
        vec3 col = vec3(1.) * (spec + band) + pal(atan(vO.y, vO.x) / 6.2832 + f * .5) * edge * uRim + vec3(1.) * pow(f, 5.) * 0.6;
        float a = clamp(spec + band + edge * 0.75, 0., 1.);
        gl_FragColor = vec4(col / max(a, 1e-3), a);
        #include <colorspace_fragment>
      }`,
  });
  function makePatch(tint) {
    const p = makeFourLayerPatch(THREE, RoundedBoxGeometry, { transparentBackground: true });
    const M = p.materials;
    // 白層：薄霧玻璃（看得到裡面的凸起和電路）
    M.white.opacity = 0.32; M.white.roughness = 0.25; M.white.clearcoat = 1; M.white.clearcoatRoughness = 0.04;
    M.white.envMapIntensity = 1.2;
    // 綠層：萊姆綠果凍
    Object.assign(M.green, { opacity: 0.62, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02,
      iridescence: 0.5, iridescenceIOR: 1.3, envMapIntensity: 1.6, specularIntensity: 1 });
    if (tint === 'blue') M.green.color.set('#bdeef8');
    // 水藍電路層：透明、亮面
    Object.assign(M.blue, { opacity: 0.72, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 });
    // 凸起：亮晶晶的果凍小珠
    Object.assign(M.bump, { opacity: 0.92, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.01,
      envMapIntensity: 2.5, iridescence: 0.4, specularIntensity: 1, specularColor: new THREE.Color('#ffffff') });
    p.group.scale.z = P.jelly;
    // 外面包一層彩虹邊光
    const { W, H, T } = p.size;
    const ST = T * P.jelly * 1.3;
    const shell = new THREE.Mesh(new RoundedBoxGeometry(W * 1.008, H * 1.008, ST, 5, Math.min(0.006, ST * 0.45)), skinMat);
    shell.position.z = 0.00065 * P.jelly;   // 四層的中心不在 0，外皮跟著對齊
    shell.renderOrder = 2;               // 外皮最後畫，蓋在四層上面
    const g = new THREE.Group(); g.add(p.group, shell);
    g.userData.unit = H;          // 這片的高度（公尺）
    return g;
  }

  // ---------- 構圖 ----------
  const root = new THREE.Group(); scene.add(root);
  let items = [], layoutId = 0;
  let view = { w: 1, h: 1, left: 0, right: 1 };   // 圖片區（世界座標）
  function regionFromDom() {
    // 圖片區＝畫布左邊到右側文字欄的左緣
    const r = container.getBoundingClientRect();
    const col = container.parentElement.querySelector('.pb-text');
    const cr = col ? col.getBoundingClientRect() : null;
    const aspect = r.width / Math.max(1, r.height);
    const usable = cr && cr.left > r.left + 50 && cr.top < r.top + 10 ? (cr.left - r.left) / r.width : 1;
    view = { w: aspect, h: 1, left: -aspect / 2, right: -aspect / 2 + aspect * usable };
  }
  function place(it) {
    const d = it.def, w = view.right - view.left;
    const unit = it.obj.userData.unit || 1;
    const s = d.h / unit;
    it.base = {
      x: view.left + d.x * w,
      y: 0.5 - d.y,
      z: (d.depth || 0.5) * 0.06,
      s,
    };
    it.obj.scale.setScalar(s);
    it.obj.position.set(it.base.x, it.base.y, it.base.z);
  }
  function setLayout(n) {
    layoutId = LAYOUTS[n] ? n : 'buy';
    items.forEach((it) => root.remove(it.obj));
    items = LAYOUTS[layoutId].map((def) => {
      let obj;
      if (def.type === 'pouch') { obj = new THREE.Group(); const p = pouchKit.make(); if (def.back) p.rotation.y = Math.PI; obj.add(p); obj.userData.unit = 1; }
      else obj = makePatch(def.tint);
      root.add(obj);
      return { def, obj };
    });
    regionFromDom();
    items.forEach(place);
  }

  // ---------- 尺寸 ----------
  function resize() {
    const r = container.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.position.set(0, 0, CAM_Z); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
    regionFromDom(); items.forEach(place);
    dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---------- 滑鼠：傾斜＋高光 ----------
  const aim = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  const onMove = (e) => { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = (e.clientY / innerHeight) * 2 - 1; };
  if (!reduceMotion) window.addEventListener('pointermove', onMove, { passive: true });

  let visible = true, dirty = true, raf = 0;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(container);
  const L = new THREE.Vector3();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!visible) return;
    const t = now / 1000;
    const k = reduceMotion ? 1 : 0.08;
    const moved = Math.abs(aim.x - cur.x) + Math.abs(aim.y - cur.y) > 1e-4;
    cur.x += (aim.x - cur.x) * k; cur.y += (aim.y - cur.y) * k;
    if (!moved && !dirty && reduceMotion) return;
    items.forEach((it, i) => {
      const d = it.def, dep = d.depth || 0.5;
      const breathe = reduceMotion ? 0 : Math.sin(t * 0.8 + i * 1.3) * 0.004;   // 很慢的漂浮，看起來是活的
      it.obj.rotation.set(-0.42 + cur.y * P.tilt * dep, cur.x * P.tilt * dep, THREE.MathUtils.degToRad(d.rz));
      it.obj.position.set(it.base.x - cur.x * 0.012 * dep, it.base.y + cur.y * 0.01 * dep + breathe, it.base.z);
    });
    // 光源跟著滑鼠：高光在表面滑動
    L.set(-0.25 + cur.x * 0.9, 0.72 - cur.y * 0.6, 0.66).normalize();   // 靜止時高光剛好落在斜放的物件上
    key.position.copy(L).multiplyScalar(3);
    pouchKit.material.uniforms.uLight.value.copy(L);
    skinMat.uniforms.uL.value.copy(L);
    skinMat.uniforms.uOff.value = -0.25 + cur.x * 0.35 + cur.y * 0.1;
    renderer.render(scene, camera);
    dirty = false;
  }

  setLayout(opts.layout || 1);
  resize();
  raf = requestAnimationFrame(frame);

  function dispose() {
    cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
    window.removeEventListener('pointermove', onMove);
    renderer.dispose(); renderer.domElement.remove();
  }
  return { setLayout, dispose, params: P, canvas: renderer.domElement };
}
