// ===== 首頁第一屏：青蛙說話的提示對話框 =====
// 第一次來的人一步一步學會怎麼玩：戳 → 捏 → 拉 → 轉。做過一招就換下一句，四招都會了就不再出現。
// 進度記在這台電腦的瀏覽器裡（localStorage），下次來不會再教一次。
// 對話框在青蛙右上方、跟著青蛙動（被捏扁、轉動時一起對齊），尾巴指向青蛙。

const STEPS = [
  ['poke', '呱！戳戳我'],
  ['squeeze', '按住我，捏久一點～'],
  ['pull', '抓住我拉拉看'],
  ['rotate', '在旁邊拖一拖，幫我轉個身'],
];
const KEY = 'froget.squishHints';
const SHOW_AFTER = 1.5;       // 進來或做完一招後，停幾秒才出現下一句
const ANCHOR = [0.72, 0.62, 0.35];   // 對話框尾巴指的地方：青蛙右眼的右上方（頭本身的座標）

export function createSquishHints({ section, bubble, frog }) {
  let done = new Set();
  try { done = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch {}
  const textEl = bubble.querySelector('span');
  const current = () => STEPS.find(([k]) => !done.has(k));
  let wait = 0, shown = false, visible = true;

  function show(on) {
    if (on === shown) return;
    shown = on;
    if (on) textEl.textContent = current()[1];
    bubble.classList.toggle('is-on', on);
  }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);

  // 跟著青蛙：每一格把對話框的尾巴放到青蛙右上方那一點
  let last = performance.now();
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!visible) return;
    const step = current();
    if (!step) { show(false); return; }
    const busy = frog.getMode() !== null;              // 正在捏、拉、轉的時候先收起來
    wait = busy ? 0 : wait + dt;
    show(!busy && wait >= SHOW_AFTER);
    if (!shown) return;
    const r = section.getBoundingClientRect();
    const p = frog.screenOf(...ANCHOR);
    bubble.style.transform = `translate(${p.x - r.left}px, ${p.y - r.top}px)`;
  })(last);

  return {
    // 使用者做了某一招：記下來，收起對話框，等一下換下一句
    done(type) {
      if (done.has(type)) return;
      done.add(type);
      try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch {}
      show(false); wait = 0;
    },
    reset() { done.clear(); try { localStorage.removeItem(KEY); } catch {} },   // 測試用：重新教一次
  };
}
