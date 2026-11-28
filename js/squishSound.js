// ===== 舒壓青蛙頭的音效（Web Audio 即時合成，不用音檔） =====
// 參考影片：枕頭形捏捏球（軟黏土底＋脆脆的方塊顆粒）。聲音拆成三層：
//   1. 顆粒脆響：很多 1～3 毫秒的小「喀」，高頻（1～10kHz），捏得越快越密，像一大把顆粒在互相摩擦
//   2. 沙沙聲：顆粒聲底下一層柔軟的高頻嘶嘶聲，讓聲音連成一片
//   3. 悶聲：黏土被擠壓的低沉「噗」，戳下去、用力捏的時候比較明顯
// 聲音跟著「變形的速度」走：正在捏、拉、戳的時候響，停住不動就安靜；
// 放開慢慢鼓回來的時候，顆粒會零星地「喀、喀」歸位。
//
// 用法：
//   const snd = createSquishSound();                  // 先建立（還不會出聲）
//   canvas.addEventListener('pointerdown', () => snd.resume());   // 瀏覽器規定要使用者動作後才能出聲
//   snd.poke(力道 0～1);                              // 戳下去的瞬間
//   每一格：snd.update(dt, { squeezeVel, pullVel, dentVel });     // 各種變形的速度

export const SOUND_PARAMS = {
  volume: 0.55,      // 總音量（原 0.4）
  crunch: 0.5,          // 顆粒脆響的量
  density: 3,        // 顆粒密度（越大越像一大把細顆粒）
  pitch: 0.9,          // 顆粒音高（越大越清脆、越小越鈍）
  rustle: 0.05,       // 沙沙聲
  thump: 0.02,        // 悶聲（戳下去的低頻「咕」、黏土被擠壓）
  settle: 0.16,         // 鼓回來時顆粒歸位的零星喀喀聲
  wet: 0.71,            // 戳：濕濕的氣泡「啵」
  suction: 0.71,      // 戳：手指離開時的吸附「啾」
  pokeCrunch: 0.2,   // 戳：夾一點顆粒脆響（戳在邊緣的量）
  pokeCrunchMax: 0.32, // 戳：越往中心戳顆粒越多，正中心是這個量
  dong: 0.02,         // 戳：清脆的「冬」（短短一聲帶音高的敲擊，0＝關）
  dongPitch: 830,    // 「冬」的音高（Hz，越高越清脆、越低越圓）
  dongDecay: 0.04,   // 「冬」的長度（秒）
};

export function createSquishSound(opts = {}, ctxIn, outNode) {
  const P = { ...SOUND_PARAMS, ...opts };
  const ctx = ctxIn || new (window.AudioContext || window.webkitAudioContext)();
  const sr = ctx.sampleRate;

  // 總輸出：壓縮器讓很多顆粒疊在一起也不會爆音
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.12;
  const master = ctx.createGain(); master.gain.value = P.volume;
  // 壓縮後再補一點音量（壓縮器會把加大的部分壓回去，所以放大要放在它後面）
  const makeup = ctx.createGain(); makeup.gain.value = 1.6;   // 約 +4dB
  master.connect(comp); comp.connect(makeup); makeup.connect(outNode || ctx.destination);

  // ---------- 1. 顆粒：事先做好 32 種小「喀」 ----------
  const clicks = [];
  for (let k = 0; k < 32; k++) {
    const len = Math.round(sr * (0.004 + Math.random() * 0.006));
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    const tau = sr * (0.0005 + Math.random() * 0.0018);          // 衰減很快：0.5～2.3 毫秒
    const f = 900 + Math.random() * 3600, w = (2 * Math.PI * f) / sr;   // 參考影片的顆粒聲集中在 1～4kHz
    const ring = Math.random() * 0.6;                            // 有些顆粒帶一點點「叮」的共鳴
    let ph = Math.random() * 6.28;
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / tau);
      d[i] = ((Math.random() * 2 - 1) * (1 - ring) + Math.sin(ph) * ring) * env;
      ph += w;
    }
    // 去掉低頻（顆粒聲是很「乾」的高頻）
    let prev = 0, y = 0;
    for (let i = 0; i < len; i++) { y = 0.96 * (y + d[i] - prev); prev = d[i]; d[i] = y; }
    clicks.push(b);
  }
  const clickBus = ctx.createGain(); clickBus.gain.value = 0.8;
  const clickLP = ctx.createBiquadFilter(); clickLP.type = 'lowpass'; clickLP.frequency.value = 6000; clickLP.Q.value = 0.5;   // 去掉太刺的高頻
  clickBus.connect(clickLP); clickLP.connect(master);
  function click(t, amp) {
    const s = ctx.createBufferSource();
    s.buffer = clicks[(Math.random() * clicks.length) | 0];
    s.playbackRate.value = P.pitch * (0.7 + Math.random() * 0.7);
    const g = ctx.createGain(); g.gain.value = amp;
    s.connect(g); g.connect(clickBus); s.start(t);
  }

  // ---------- 2. 沙沙聲、3. 悶聲：一直在跑的雜訊，用音量開關 ----------
  const noiseBuf = ctx.createBuffer(1, sr * 2, sr);
  { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const loop = (filterType, freq, q) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(master); s.start();
    return { f, g };
  };
  const rustle = loop('bandpass', 2400, 0.8);
  const low = loop('lowpass', 650, 0.7);

  // 戳：參考史萊姆影片——戳下去是很重的低頻「咕」（30～200Hz 為主），
  //       加上 60 毫秒內連續幾顆濕濕的小氣泡「啵」（500Hz～5kHz），手指離開時再一聲小小的吸附「啾」
  function bubble(t, f0, dur, amp) {                               // 一顆小氣泡：短短的正弦，音高往上滑（水聲的特徵）
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (1.6 + Math.random() * 0.8), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.01);
  }
  function wetClick(t, amp, f) {                                   // 黏黏的「嘖」：很短的帶通雜訊
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.012 + Math.random() * 0.01);
    n.connect(bp); bp.connect(g); g.connect(master); n.start(t, Math.random() * 1.8); n.stop(t + 0.04);
  }
  // center：戳的位置離青蛙中心多近（0＝邊緣、1＝正中心），越中心夾的顆粒聲越多
  function poke(strength = 1, center = 0) {
    if (ctx.state !== 'running') return;                         // 還不能出聲（使用者還沒點過）就不排，免得之後一次全部響
    const t = ctx.currentTime + 0.005, s = Math.max(0.2, Math.min(1, strength));
    // 1. 低頻「咕」：正弦往下掉＋低通雜訊，比較長、比較重
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.22);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.55 * P.thump * s, t + 0.012); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.32);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.setValueAtTime(300, t); nf.frequency.exponentialRampToValueAtTime(90, t + 0.25); nf.Q.value = 1.4;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.5 * P.thump * s, t + 0.015); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    n.connect(nf); nf.connect(ng); ng.connect(master); n.start(t, Math.random()); n.stop(t + 0.3);
    // 1.5 清脆的「冬」：正弦一下就往下滑一點（像敲到很Q的東西），加一點高泛音讓它脆；很短的雜訊當「敲擊感」
    if (P.dong > 0) {
      const f0 = P.dongPitch * (0.96 + Math.random() * 0.08), dec = Math.max(0.04, P.dongDecay);
      const amp = 0.6 * P.dong * (0.6 + 0.4 * s);
      for (const [mul, a, dd] of [[1, 1, 1], [2.32, 0.28, 0.45], [4.1, 0.1, 0.25]]) {   // 基音＋兩個不和諧泛音（木頭／果凍的感覺）
        const ov = ctx.createOscillator(), g = ctx.createGain();
        ov.type = 'sine';
        ov.frequency.setValueAtTime(f0 * mul * 1.18, t);
        ov.frequency.exponentialRampToValueAtTime(f0 * mul, t + 0.035);        // 一開始稍微高一點再落下：「冬」的那個彈性
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp * a, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.001, t + dec * dd);
        ov.connect(g); g.connect(master); ov.start(t); ov.stop(t + dec * dd + 0.02);
      }
      const hn = ctx.createBufferSource(); hn.buffer = noiseBuf;
      const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = f0 * 3; hf.Q.value = 1.2;
      const hg = ctx.createGain(); hg.gain.setValueAtTime(0.35 * P.dong * s, t); hg.gain.exponentialRampToValueAtTime(0.001, t + 0.012);
      hn.connect(hf); hf.connect(hg); hg.connect(master); hn.start(t, Math.random()); hn.stop(t + 0.02);
    }
    // 2. 濕濕的小氣泡：60 毫秒內 3～6 顆
    const k = Math.round(4 + Math.random() * 4 * P.wet);
    for (let i = 0; i < k; i++) {
      const tt = t + 0.008 + Math.pow(Math.random(), 1.3) * 0.06;
      if (Math.random() < 0.5) bubble(tt, 500 + Math.random() * 900, 0.015 + Math.random() * 0.02, (0.09 + Math.random() * 0.1) * P.wet * s);
      wetClick(tt, (0.3 + Math.random() * 0.35) * P.wet * s, 1800 + Math.random() * 5000);
    }
    // 3. 手指離開時的吸附「啾」：比較小聲、晚一點
    const tr = t + 0.16 + Math.random() * 0.06;
    bubble(tr, 700 + Math.random() * 500, 0.025, 0.05 * P.suction * s);
    wetClick(tr, 0.3 * P.suction * s, 3000);
    wetClick(tr + 0.012, 0.18 * P.suction * s, 4500);
    // 一點點顆粒聲（原本捏捏球的脆響，戳的時候只留一點）
    const ce = Math.max(0, Math.min(1, center));
    const pk = P.pokeCrunch + (Math.max(P.pokeCrunch, P.pokeCrunchMax) - P.pokeCrunch) * ce;   // 邊緣 pokeCrunch → 中心 pokeCrunchMax
    const c = Math.round(4 * P.density * pk);
    for (let i = 0; i < c; i++) click(t + Math.random() * 0.12, (0.15 + Math.random() * 0.3) * P.crunch * s * (0.85 + 0.3 * ce));
  }

  // ---------- 每一格：依變形速度排顆粒、調沙沙聲和悶聲 ----------
  let carry = 0;
  function update(dt, v) {
    if (ctx.state !== 'running') return;
    const sqV = Math.abs(v.squeezeVel || 0), plV = Math.abs(v.pullVel || 0), dnV = Math.abs(v.dentVel || 0);
    const active = sqV * 3 + plV * 0.9;                          // 正在捏、拉
    const settle = dnV * 0.6 + (v.relaxing || 0) * 0.5;           // 戳的坑、鼓回來的時候
    let act = active + settle * P.settle;
    if (act < 0.03) act = 0;                                     // 幾乎不動了就完全安靜
    // 顆粒：泊松分布地撒在這一格的時間裡
    const rate = Math.min(420, 240 * act * P.density);           // 每秒幾顆
    carry += rate * dt;
    const now = ctx.currentTime + 0.03;
    const amp = Math.min(1, 0.25 + act * 0.6) * P.crunch;
    while (carry >= 1) { carry -= 1; click(now + Math.random() * dt, amp * (0.3 + Math.random() * 0.7)); }
    if (Math.random() < carry) { carry = 0; click(now + Math.random() * dt, amp * (0.3 + Math.random() * 0.7)); }
    // 沙沙聲跟著動作大小；悶聲只在用力捏、拉的時候
    rustle.g.gain.setTargetAtTime(Math.min(0.5, active * 0.45) * P.rustle, ctx.currentTime, 0.05);
    rustle.f.frequency.setTargetAtTime((1900 + 1400 * Math.min(1, active)) * P.pitch, ctx.currentTime, 0.08);
    low.g.gain.setTargetAtTime(Math.min(0.5, sqV * 2.2 + plV * 0.25) * P.thump, ctx.currentTime, 0.06);
  }

  return {
    ctx, params: P, poke, update,
    resume() { if (ctx.state !== 'running') ctx.resume(); },
    setVolume(v) { P.volume = v; master.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    mute(on) { master.gain.setTargetAtTime(on ? 0 : P.volume, ctx.currentTime, 0.03); },
  };
}
