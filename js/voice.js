/* ============================================================
   voice.js —— 朗读（浏览器自带语音合成，零依赖、零下载）
   - 中文：念汉字本身最准（TTS 比念拼音准）
   - 英文：单独挑英文语音，避免中文语音把 cat 念成「卡特」
   - 语音列表是异步加载的，所以要等 voiceschanged
   ============================================================ */

let enabled = true;
let list = [];          // 当前拿到的语音列表
let ready = false;      // 是否已经成功拿到过非空列表
let waiters = [];       // 等语音加载完的回调

function refresh() {
  if (typeof speechSynthesis === 'undefined') return;
  const l = speechSynthesis.getVoices() || [];
  if (!l.length) return;
  list = l;
  if (!ready) {
    ready = true;
    const ws = waiters;
    waiters = [];
    for (const fn of ws) { try { fn(); } catch { /* 忽略 */ } }
  }
}

/* 语音列表加载完就调一次 cb；已经就绪则立刻调 */
function whenReady(cb) {
  if (typeof speechSynthesis === 'undefined') return;
  if (ready) { cb(); return; }
  refresh();
  if (ready) { cb(); return; }
  waiters.push(cb);
  // 保险：有些浏览器不派发 voiceschanged，自己再轮询几次
  let tries = 0;
  const timer = setInterval(() => {
    refresh();
    if (ready || ++tries > 20) {
      clearInterval(timer);
      if (!ready) {           // 始终拿不到，也要放行，否则按钮永远没反应
        const ws = waiters;
        waiters = [];
        for (const fn of ws) { try { fn(); } catch { /* 忽略 */ } }
      }
    }
  }, 250);
}

/* 挑一个语音：优先本地（离线、一定能出声）、优先指定地区、优先女声
   注意：Chrome 里「Google US English」是联网语音，网络不稳或代理设置异常时
   全程静音，而且 speak() 不报错。所以本地语音的权重必须压过它。 */
function pick(langRe) {
  const cands = list.filter(v => langRe.test(v.lang || ''));
  if (!cands.length) return null;
  const score = v => {
    let s = 0;
    if (v.localService) s += 10;                 // 本地语音：离线也能念
    else s -= 5;                                 // 联网语音：可能静音失败
    if (/[-_]CN$/i.test(v.lang || '') && /^zh/i.test(v.lang || '')) s += 3;
    if (/[-_]US$/i.test(v.lang || '') && /^en/i.test(v.lang || '')) s += 3;
    if (/xiaoxiao|yaoyao|huihui|tingting|zira|aria|jenny|female|女/i.test(v.name || '')) s += 2;
    if (/google|microsoft|apple/i.test(v.name || '')) s += 1;
    return s;
  };
  return cands.slice().sort((a, b) => score(b) - score(a))[0];
}

export function initVoice() {
  if (typeof speechSynthesis === 'undefined') return false;
  refresh();
  try {
    speechSynthesis.addEventListener('voiceschanged', refresh);
  } catch { /* 忽略 */ }
  whenReady(() => {});
  return true;
}

export function setVoiceOn(on) { enabled = !!on; }
export function isVoiceOn() { return enabled; }

/* 这台机器有没有中文语音 */
export function hasChineseVoice() {
  if (!ready) refresh();
  return !!pick(/^zh([-_]|$)/i);
}

/* 这台机器有没有英文语音 */
export function hasEnglishVoice() {
  if (!ready) refresh();
  return !!pick(/^en([-_]|$)/i);
}

/* 去掉拼音上的声调符号，得到可朗读的近似音节（兜底用） */
function stripTone(py) {
  const map = {
    'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a',
    'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e',
    'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i',
    'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o',
    'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u',
    'ǖ': 'ü', 'ǘ': 'ü', 'ǚ': 'ü', 'ǜ': 'ü',
  };
  return String(py || '').replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, c => map[c] || c);
}

/* 核心：读一段文字。lang 决定用哪套语音 */
let lastUtter = null;   // 防止 GC 把正在念的 utterance 回收掉（Chrome 老 bug）

function speak(text, opts = {}) {
  if (!enabled) return false;
  if (typeof speechSynthesis === 'undefined') return false;
  if (!ready) refresh();

  const isEn = opts.lang === 'en';
  const v = isEn ? pick(/^en([-_]|$)/i) : pick(/^zh([-_]|$)/i);

  const u = new SpeechSynthesisUtterance(String(text));
  // 找不到对应语音时不要硬塞给另一个语种念，宁可不发声
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else {
    u.lang = isEn ? 'en-US' : 'zh-CN';
  }
  u.rate = opts.rate != null ? opts.rate : (isEn ? 0.8 : 0.85);
  u.pitch = opts.pitch != null ? opts.pitch : (isEn ? 1.05 : 1.12);
  u.volume = 1;

  // 念不出声时的兜底：如果选中的是联网语音，立刻换成任意本地语音再念一次
  u.onerror = () => {
    const local = list.filter(x => x.localService && /^en([-_]|$)/i.test(x.lang || ''));
    if (isEn && local.length) {
      const retry = new SpeechSynthesisUtterance(String(text));
      retry.voice = local[0];
      retry.lang = local[0].lang;
      retry.rate = u.rate;
      retry.pitch = u.pitch;
      retry.volume = 1;
      lastUtter = retry;
      try { speechSynthesis.speak(retry); } catch { /* 忽略 */ }
    }
  };

  try {
    speechSynthesis.cancel();       // 连点时不叠音
    lastUtter = u;                  // 持有引用，避免被回收后静默失败
    speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeak() {
  try { speechSynthesis.cancel(); } catch { /* 忽略 */ }
}

/* 读一个汉字：先念字本身（最准），失败就用拼音近似念 */
export function speakHan(han, py) {
  if (!enabled) return false;
  if (speak(han, { lang: 'zh' })) return true;
  if (py) return speak(stripTone(py), { lang: 'zh' });
  return false;
}

/* 读一个英文单词；可选再念一遍中文意思 */
export function speakEn(word, cn) {
  if (!enabled) return false;
  if (!cn) return speakWord(word);
  // 有中文意思时：先播本地英文音频，再念中文意思
  const ok = speakWord(word);
  setTimeout(() => speak(cn, { lang: 'zh' }), ok ? 780 : 0);
  return ok;
}

/* 只念英文单词，不带中文（给「听发音」按钮用） */
export function speakEnOnly(word) { return speakWord(word); }

/* ---------- 英文单词：优先播本地 wav（一定能出声），没有再退回语音合成 ----------
   为什么这样做：Chrome 把 Windows 的英文语音当作「远端」语音，本机装了
   Microsoft Zira 也只暴露 Google US English，而那个要联网，国内网络下静默失败。
   所以 24 个常用单词在 assets/audio/words/ 里预先生成了真实发音，直接播音频。 */
const WORD_AUDIO_DIR = './assets/audio/words/';
const wordCache = {};
let curWordAudio = null;

function wordFile(word) {
  const key = String(word || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!/^[a-z_]+$/.test(key)) return null;
  return WORD_AUDIO_DIR + key + '.wav';
}

/* 本地有没有这个词的音频；返回 Audio 对象或 null */
export function getWordAudio(word) {
  const src = wordFile(word);
  if (!src) return null;
  if (!wordCache[src]) {
    const a = new Audio(src);
    a.preload = 'auto';
    a.volume = 1;
    wordCache[src] = a;
  }
  return wordCache[src];
}

/* 统一入口：英文发音先试本地音频，没有再走系统语音 */
let lastPlayState = 'idle';   // 上一句英文是怎么播的，给自检用

function speakWord(word) {
  if (!enabled) return false;
  const base = getWordAudio(word);
  if (base) {
    try {
      if (curWordAudio) { curWordAudio.pause(); curWordAudio.currentTime = 0; }
      const c = base.cloneNode();
      c.volume = 1;
      curWordAudio = c;
      // 播放失败（文件缺失 / 编码不支持）就回落到语音合成
      c.play().then(() => { lastPlayState = 'audio-ok'; }).catch(() => {
        lastPlayState = 'audio-fail';
        speak(word, { lang: 'en' });
      });
      return true;
    } catch { /* 落到语音合成 */ }
  }
  lastPlayState = 'tts';
  return speak(word, { lang: 'en' });
}

/* 自检用：上一次英文是怎么念出来的 */
export function lastWordPlayback() { return lastPlayState; }

/* 自检用：这个词有没有本地音频文件 */
export function hasWordAudio(word) { return !!wordFile(word); }

export function speakWordOnly(word) { return speakWord(word); }

/* 用文字描述当前实际选中的语音，方便家长看出到底在用哪个 */
export function describeVoice(lang) {
  refresh();
  const v = lang === 'en' ? pick(/^en([-_]|$)/i) : pick(/^zh([-_]|$)/i);
  if (!v) return null;
  return { name: v.name, lang: v.lang, local: !!v.localService };
}

/* 诊断：把浏览器实际拿到的语音列表交出来，给「家长设置」里的自检用 */
export function voiceReport() {
  if (typeof speechSynthesis === 'undefined') {
    return { supported: false, ready, list: [], hasZh: false, hasEn: false };
  }
  refresh();
  return {
    supported: true,
    ready,
    list: (list || []).map(v => ({ name: v.name, lang: v.lang, local: !!v.localService })),
    hasZh: !!pick(/^zh([-_]|$)/i),
    hasEn: !!pick(/^en([-_]|$)/i),
  };
}

/* 诊断：不管有没有对应语音都强行念一次（用来判断「是没语音」还是「浏览器整个不出声」） */
export function testSpeak(lang) {
  if (typeof speechSynthesis === 'undefined') return false;
  refresh();
  const u = new SpeechSynthesisUtterance(lang === 'en' ? 'Hello, this is a test.' : '你好，这是一次测试。');
  const v = lang === 'en' ? pick(/^en([-_]|$)/i) : pick(/^zh([-_]|$)/i);
  if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = lang === 'en' ? 'en-US' : 'zh-CN'; }
  u.volume = 1;
  u.rate = 1;
  try {
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}