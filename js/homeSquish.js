// ===== 首頁第一屏：大字＋慢回彈舒壓青蛙 =====
// 大字「FROG+FORGET / =FROGet / FORGET TO / SELF-CARE」塞滿左右 margin 內的寬度；
// 舒壓青蛙（squishFrog.js）放在字前面，可以戳、捏、拉，拖曳青蛙外面可以轉動；
// 音效（squishSound.js）預設開；玩青蛙會掉下症狀小膠囊（homeCapsules.js）。
import * as THREE from 'three';
import { createSquishFrog } from './squishFrog.js';
import { createSquishSound } from './squishSound.js';
import { createCapsuleRain } from './homeCapsules.js';
import { createSquishHints } from './homeHints.js';

const section = document.getElementById('home-squish');
const title = document.getElementById('home-squish-title');
const canvas = document.getElementById('home-squish-canvas');

// ---------- 大字：左右兩欄各四行，字的區塊高度佔畫面約 60% ----------
const TEXT_H = 0.6;                               // 四行字佔整個第一屏高度的比例
function fitTitle() {
  const cols = [...title.querySelectorAll('.sq-col')];
  const cs = getComputedStyle(section);
  const w = section.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  title.style.fontSize = '100px';
  const lh = parseFloat(getComputedStyle(title).lineHeight) / 100;  // 行高（字級的倍數）
  let size = (section.clientHeight * TEXT_H) / (4 * lh);
  // 保險：左右兩欄最長的一段加起來不能超過寬度（窄螢幕時縮小）
  const longest = cols.map((c) => Math.max(...[...c.children].map((x) => x.getBoundingClientRect().width)));
  size = Math.min(size, (100 * w * 0.92) / (longest[0] + longest[1]));
  title.style.fontSize = `${Math.floor(size * 10) / 10}px`;
  requestAnimationFrame(drawPage);   // 字的大小、位置變了：重畫給青蛙折射用的那張圖
}

// ---------- 液態玻璃：把青蛙後面那塊網頁（白底＋大字＋掉下來的膠囊）畫成一張圖，給果凍折射 ----------
// 大字：每一行用 Range 量出它在網頁上的實際位置和寬度，一比一畫在 staticCv（字變了才重畫）
// 膠囊：每一格照物理的位置疊上去（有動才重新上傳給青蛙）
const staticCv = document.createElement('canvas'), pageCv = document.createElement('canvas');
const PAGE_DPR = Math.min(devicePixelRatio || 1, 1.5);   // 折射用的圖不用太細（每一格要上傳，省一點）
let pageW = 0, pageH = 0, pageDirty = true;
function drawPage() {
  const r = canvas.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  pageW = r.width; pageH = r.height;
  for (const c of [staticCv, pageCv]) { c.width = Math.round(r.width * PAGE_DPR); c.height = Math.round(r.height * PAGE_DPR); }
  const x = staticCv.getContext('2d');
  x.setTransform(PAGE_DPR, 0, 0, PAGE_DPR, 0, 0);
  x.fillStyle = getComputedStyle(section).backgroundColor || '#fff';
  if (/rgba\(0, 0, 0, 0\)|transparent/.test(x.fillStyle)) x.fillStyle = '#fff';
  x.fillRect(0, 0, r.width, r.height);
  const cs = getComputedStyle(title);
  x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  x.fillStyle = cs.color; x.textBaseline = 'middle';
  for (const line of title.querySelectorAll('.sq-col > span')) {
    const n = line.firstChild; if (!n || n.nodeType !== 3) continue;
    const t = n.textContent, rg = document.createRange(); rg.selectNodeContents(n);
    const lr = rg.getBoundingClientRect(); if (!lr.width) continue;
    const mw = x.measureText(t).width || 1;
    x.save();
    x.translate(lr.left - r.left, lr.top - r.top + lr.height / 2);
    x.scale(lr.width / mw, 1);                   // 寬度對齊網頁上的字（字寬設定 wdth 120 也對得上）
    x.fillText(t, 0, 0);
    x.restore();
  }
  pageDirty = true;
}
let capSig = '';
function composePage() {
  let f, rn; try { f = frog; rn = rain; } catch (e) { return; }   // 青蛙、膠囊還沒建好
  if (!f || !f.setPageCanvas || !pageW) return;
  const caps = rn && rn.snapshot ? rn.snapshot() : [];
  const sig = caps.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)},${c.a.toFixed(3)},${c.o.toFixed(2)},${c.hov ? 1 : 0}`).join('|');
  if (!pageDirty && sig === capSig) return;      // 都沒動：不用重新上傳
  capSig = sig; pageDirty = false;
  const x = pageCv.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.drawImage(staticCv, 0, 0);
  x.setTransform(PAGE_DPR, 0, 0, PAGE_DPR, 0, 0);
  if (caps.length) {
    const cs = getComputedStyle(caps[0].el);
    x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    x.letterSpacing = cs.letterSpacing;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 1;
    for (const c of caps) {
      x.save();
      x.globalAlpha = c.o;
      x.translate(c.x, c.y); x.rotate(c.a);
      x.beginPath(); x.roundRect(-c.w / 2 + 0.5, -c.h / 2 + 0.5, c.w - 1, c.h - 1, c.h / 2);
      x.fillStyle = c.hov ? '#e7ffc4' : '#fff'; x.fill();
      x.strokeStyle = '#000'; x.stroke();
      x.fillStyle = '#000'; x.fillText(c.t, 0, 1);
      x.restore();
    }
  }
  f.setPageCanvas(pageCv);
}
(function pageLoop() { requestAnimationFrame(pageLoop); composePage(); })();
// 字型載入後才量得準
(document.fonts ? document.fonts.ready : Promise.resolve()).then(fitTitle);
// 第一屏高度＝螢幕高度扣掉導覽列的實際高度（手機的導覽列會換行變高）。
// 用 svh（瀏覽器工具列顯示時的高度），膠囊落地的地板才不會被 Safari 底下的網址列蓋住
const nav = document.querySelector('.nav');
const fitHeight = () => { if (nav) section.style.height = `calc(100svh - ${nav.offsetHeight}px)`; };
fitHeight();
if (nav) new ResizeObserver(fitHeight).observe(nav);
new ResizeObserver(fitTitle).observe(section);

// ---------- 舒壓青蛙＋音效 ----------
const snd = createSquishSound();
const frog = createSquishFrog(THREE, canvas, {
 // 手機、直拿的平板：80vw；其他：60%
  fitWidth: () => (matchMedia("(max-width: 760px), (orientation: portrait) and (max-width: 1100px)").matches ? 0.8 : 0.6),                                   // 青蛙寬度佔畫面 60%（上下自動置中在畫布正中間）
  onPoke: (s, x, y, idle, center, noDrop) => { snd.poke(s, center); if (!noDrop) rain.drop(x, y); },   // center：越往中心戳，夾的顆粒聲越多   // 戳一下（或閒置時自己被戳）：出聲＋從那一點掉一顆症狀膠囊
  onAction: (type) => hints.done(type),           // 使用者做了某個動作 → 提示對話框換下一句
  onFrame: (dt, v) => snd.update(dt, v),
});
canvas.addEventListener('pointerdown', () => snd.resume());

// 玩青蛙就會掉症狀小膠囊（戳一下一顆；捏、拉時每 0.6 秒一顆），堆在畫面底部
const rain = createCapsuleRain({ section, layer: document.getElementById('home-squish-caps'), canvas, frog });

// 青蛙說話的提示：戳 → 捏 → 拉 → 轉，做過一招換下一句
const hints = createSquishHints({ section, bubble: document.getElementById('home-squish-hint'), frog });

// 不在畫面上就暫停（滑到下面的區塊時省電）
new IntersectionObserver(([e]) => frog.setPaused(!e.isIntersecting)).observe(section);

