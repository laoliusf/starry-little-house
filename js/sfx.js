/* ============================================================
   sfx.js —— 音效（本地 wav，零依赖）
   ============================================================ */
const files = {
  coin: './assets/audio/coin.wav',
  pop: './assets/audio/pop.wav',
  click: './assets/audio/click.wav',
  star: './assets/audio/star.wav',
};

const cache = {};
let enabled = true;

export function initAudio() {
  for (const [k, src] of Object.entries(files)) {
    const a = new Audio(src);
    a.preload = 'auto';
    a.volume = 0.75;
    cache[k] = a;
  }
}

export function setSound(on) { enabled = on; }
export function isSoundOn() { return enabled; }

export function play(name) {
  if (!enabled) return;
  const src = cache[name];
  if (!src) return;
  try {
    const c = src.cloneNode();
    c.volume = src.volume;
    c.play().catch(() => {});
  } catch { /* 浏览器未授权音频 */ }
}