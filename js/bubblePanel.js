// 結算頁右邊的泡泡色塊（階段 4）：一片會慢慢起伏的 3D 泡泡膜
//   顏色＝跟 3D 推薦名稱同一組標準色（綠、桃紅、淡粉、藍），沿同一個方向、同一個速度流動，兩邊一起跑
//   膜面有起伏（像泡泡在呼吸），表面有亮光；色帶比字粗兩倍、交界更柔
// 用法：const bp = createBubblePanel(容器); bp.setActive(true/false); bp.destroy();
import * as THREE from 'three';
import { SCORE3D_DEFAULTS } from './score3d.js';

export const BUBBLE_PANEL_DEFAULTS = {
  unitPx: 125,        // 1 個 3D 單位＝幾 px（跟 3D 推薦名稱的字差不多大，顏色流動的節奏才會一致）
  flow: 0.12,         // 顏色流動速度（跟 3D 字的 uTime * 0.12 一樣）
  tintAmt: 0.5,       // 標準色的濃度（0＝白、1＝全彩）；太濃上面的黑字會不好讀
  wave: 9,            // 膜面起伏的高度（px）
  stripe: 2,         // 條紋粗細：3D 字的幾倍（顏色循環的節奏還是跟字一樣）
  soft: 1,           // 色帶交界的柔和度（0＝跟 3D 字一樣 60% 純色、1＝整段都在漸變）
  spec: 0.55,         // 表面亮光強度
  preserve: false,    // true：可以被截圖
};

export function createBubblePanel(container, opts = {}) {
  const P = { ...BUBBLE_PANEL_DEFAULTS, ...opts };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: !!P.preserve });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cv = renderer.domElement;
  cv.className = 'r-bubble';
  cv.setAttribute('aria-hidden', 'true');
  container.prepend(cv);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1000, 1000);
  const lin = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
  const pal = SCORE3D_DEFAULTS.palette, pw = SCORE3D_DEFAULTS.paletteW;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) },
      uUnit: { value: P.unitPx }, uFlow: { value: P.flow }, uTint: { value: P.tintAmt },
      uWave: { value: P.wave }, uSpec: { value: P.spec }, uStripe: { value: P.stripe }, uSoft: { value: P.soft },
      uPw: { value: new THREE.Vector4(...pw) },
      uP0: { value: lin(pal[0]) }, uP1: { value: lin(pal[1]) }, uP2: { value: lin(pal[2]) }, uP3: { value: lin(pal[3]) },
    },
    vertexShader: `
      uniform float uTime, uWave; uniform vec2 uSize;
      varying vec3 vN; varying vec2 vP;
      // 膜面高度：幾道很慢的波疊在一起（px）
      float h(vec2 p){
        float t = uTime;
        return uWave * (0.55 * sin(p.x * 0.011 + p.y * 0.006 + t * 0.7)
                      + 0.35 * sin(p.y * 0.017 - p.x * 0.004 - t * 0.9)
                      + 0.25 * sin((p.x + p.y) * 0.023 + t * 1.3));
      }
      void main(){
        vec2 p = position.xy;
        float z = h(p);
        // 法線：用高度差算
        float d = 2.;
        vec3 n = normalize(vec3(-(h(p + vec2(d, 0.)) - h(p - vec2(d, 0.))) / (2. * d),
                                -(h(p + vec2(0., d)) - h(p - vec2(0., d))) / (2. * d), 1.));
        vN = n;
        vP = p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, z, 1.);
      }`,
    fragmentShader: `
      uniform vec3 uP0, uP1, uP2, uP3; uniform vec4 uPw;
      uniform float uTime, uUnit, uFlow, uTint, uSpec, uStripe, uSoft; uniform vec2 uSize;
      varying vec3 vN; varying vec2 vP;
      // 跟 3D 字同一組調色盤：四色繞一圈；交界比字更柔（uSoft＝1 時整段都在慢慢漸變）
      vec3 seg(vec3 a, vec3 b, float t){ return mix(a, b, smoothstep(0.6 * (1. - uSoft), 1., t)); }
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
        vec3 v = vec3(0., 0., 1.);
        float f = 1. - max(dot(n, v), 0.);               // 斜的地方（起伏的坡、左邊厚邊）
        vec2 w = vP / (uUnit * uStripe);                  // 換成 3D 字的單位（再放大 uStripe 倍＝條紋變粗）
        // 跟 3D 字一樣的方向和節奏：x*0.22 + y*0.35 + 斜度 - 時間*0.12
        vec3 c = pal(w.x * 0.22 + w.y * 0.35 + f * 3. - uTime * uFlow);
        vec3 col = mix(vec3(1.), c, clamp(uTint + f * 2.5, 0., 1.));
        // 表面亮光：左上一盞、右下一盞淡的
        vec3 l1 = normalize(vec3(-0.5, 0.6, 1.)), l2 = normalize(vec3(0.6, -0.4, 1.));
        float s = pow(max(dot(reflect(-l1, n), v), 0.), 60.) * uSpec
                + pow(max(dot(reflect(-l2, n), v), 0.), 30.) * uSpec * 0.35;
        col = col + vec3(s);
        gl_FragColor = vec4(min(col, vec3(1.)), 1.);
        #include <colorspace_fragment>
      }`,
  });

  let mesh = null;
  function build(w, h) {
    if (mesh) { mesh.geometry.dispose(); scene.remove(mesh); }
    const sx = Math.max(8, Math.round(w / 10)), sy = Math.max(8, Math.round(h / 10));
    const g = new THREE.PlaneGeometry(w, h, sx, sy);
    g.translate(w / 2, h / 2, 0);
    mesh = new THREE.Mesh(g, mat); scene.add(mesh);
  }
  function resize() {
    const r = container.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    renderer.setSize(w, h, false);
    camera.left = 0; camera.right = w; camera.top = h; camera.bottom = 0; camera.updateProjectionMatrix();
    mat.uniforms.uSize.value.set(w, h);
    build(w, h);
    // 網頁座標往下是正：把 y 翻過來，讓顏色往右上流（跟 3D 字同方向）
    mesh.scale.y = 1;
  }
  const ro = new ResizeObserver(resize); ro.observe(container);

  let active = false, raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!active) return;
    mat.uniforms.uTime.value = reduceMotion ? 0 : now / 1000;   // 跟 3D 字用同一個時鐘
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function setActive(on) {
    active = !!on;
    cv.style.display = active ? 'block' : 'none';
    if (active) { resize(); renderer.render(scene, camera); }
  }
  setActive(false);

  function destroy() {
    cancelAnimationFrame(raf); ro.disconnect();
    if (mesh) mesh.geometry.dispose();
    mat.dispose(); renderer.dispose(); cv.remove();
  }
  return { setActive, resize, destroy, params: P, canvas: cv };
}
