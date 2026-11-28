// ===== 商店頁（store.html）=====
// 主視覺：青蛙細胞分裂（3D，js/storeHero.js）；最後兩個商品入口淡入
// 本檔以 ES module 載入（store.html 用 type="module"），才能匯入 3D 模組

import { createStoreHero } from "./storeHero.js";

const canvas = document.getElementById("store-hero-canvas");
const replayBtn = document.getElementById("hero-replay");

const hero = createStoreHero({
  canvas,
  labels: {
    a: document.getElementById("hero-label-a"), // 青蛙貼布入口
    b: document.getElementById("hero-label-b"), // 不累不累丸入口
  },
  textureUrl: "img/store-pouch-texture.jpg",
  // 點青蛙泡泡：彈一下，同時播青蛙音效（frogSound.js 提供）
  onBubble: () => {
    if (window.playFrogSound) window.playFrogSound();
  },
});

// 動畫播完（約 5.6 秒）後顯示「再看一次」
const DURATION_MS = 5800;
let replayTimer = null;
function showReplayLater() {
  clearTimeout(replayTimer);
  replayBtn.classList.remove("is-shown");
  replayTimer = setTimeout(() => replayBtn.classList.add("is-shown"), DURATION_MS);
}

if (hero) {
  // 第一次看到主視覺才開始計時（動畫也是那時才開始播）
  const io = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        showReplayLater();
        io.disconnect();
      }
    },
    { threshold: 0.3 },
  );
  io.observe(canvas);

  replayBtn.addEventListener("click", () => {
    hero.replay();
    showReplayLater();
  });
} else {
  // 瀏覽器不支援 WebGL：直接顯示商品入口
  document.querySelectorAll(".hero-label").forEach((el, i) => {
    el.style.opacity = 1;
    el.style.pointerEvents = "auto";
    el.style.left = i === 0 ? "30%" : "70%";
    el.style.top = "50%";
    el.style.transform = "translate(-50%, -50%)";
  });
}
