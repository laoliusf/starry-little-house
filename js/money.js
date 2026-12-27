/* ============================================================
   money.js —— 题目生成（纯逻辑，无 DOM）
   题目池：100 以内加减法 / 拼音识字 / 外研社一年级单词 / 脑筋急转弯
   ============================================================ */

/* ---------- 洗牌 ---------- */
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ============================================================
   题型一：加减法
   三个难度档（按已答对题数自动爬坡）：
     easy —— 20 以内，多是 10 以内
     mid  —— 20 以内的进位加法 / 退位减法
     hard —— 100 以内
   ============================================================ */
export function makeMathQuestion(rng = Math.random, level = 'mid', progress = null, recent = []) {
  const sets = level === 'easy' ? MATH_EASY : level === 'hard' ? MATH_HARD : MATH_MID;
  const keyBase = 'math-' + level;

  // 四种算术题轮着来：算式计算 / 比大小 / 找规律 / 填空
  const forms = ['calc', 'compare', 'pattern', 'fill'];
  for (let attempt = 0; attempt < 24; attempt++) {
    const s = pickByUnit(sets, rng, progress, keyBase) || sets[0];
    const form = forms[Math.floor(rng() * forms.length)];
    const q = makeArith(s, form, rng, level);
    if (q && q.options.length >= 2 && new Set(q.options).size === q.options.length && !recent.includes('math|' + q.text)) {
      return q;
    }
  }
  // 实在撞车太多次就硬出
  const s = sets[0];
  return makeArith(s, 'calc', rng, level) || {
    kind: 'math', text: '8 + 5 = ?', correct: 13,
    options: shuffle([11, 12, 13, 14], rng), unit: '', rank: 0,
  };
}

/* 干扰项：接近正确答案、不重复、非负 */
function numOptions(correct, rng, cap) {
  const pool = new Set([correct]);
  const deltas = shuffle([-10, -9, -3, -2, -1, 1, 2, 3, 9, 10], rng);
  for (const d of deltas) {
    if (pool.size >= 4) break;
    const v = correct + d;
    if (v > 0 && v <= cap) pool.add(v);
  }
  let extra = 1;
  while (pool.size < 4) pool.add(correct + extra++);
  return shuffle([...pool], rng);
}

function makeArith(s, form, rng, level) {
  const cap = level === 'easy' ? 25 : level === 'mid' ? 25 : 100;
  const rd = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  // 一年级只学 100 以内，硬上限 100（退位减、进位加都不会超）
  const clamp = v => Math.min(v, level === 'easy' ? 20 : level === 'mid' ? 20 : 100);
  let a = rd(s.a, s.b);
  let b = rd(s.c, s.d);
  if (level !== 'hard') {
    // 中间档只出 20 以内的数：调完再算
    a = Math.min(a, 20);
    b = Math.min(b, 20);
  }
  if (a + b > 100) b = Math.max(1, 100 - a);

  if (form === 'calc') {
    let big = Math.max(a, b);
    let small = Math.min(a, b);
    let correct, text;
    if (rng() < 0.5) {
      correct = a + b;
      text = `${a} + ${b} = ?`;
    } else {
      if (big === small) big += 1;
      correct = big - small;
      text = `${big} − ${small} = ?`;
    }
    return { kind: 'math', text, correct, options: numOptions(correct, rng, cap), unit: '', rank: s.r };
  }

  if (form === 'fill') {
    // 8 + □ = 14 / □ − 3 = 6 —— 期末卷子上很常见
    const sub = Math.min(a, b);
    if (rng() < 0.5) {
      const sum = clamp(a + b + rd(0, 6));
      if (sum <= a) return null;
      return {
        kind: 'math', text: `${a} + □ = ${sum}，□ 里填几？`, correct: sum - a,
        options: numOptions(sum - a, rng, cap), unit: '', rank: s.r,
      };
    }
    const minuend = clamp(a + b);
    const diff = minuend - sub;
    if (diff < 0) return null;
    return {
      kind: 'math', text: `□ − ${sub} = ${diff}，□ 里填几？`, correct: minuend,
      options: numOptions(minuend, rng, cap), unit: '', rank: s.r,
    };
  }

  if (form === 'compare') {
    // 先算左边，再和右边比：3 + 4 ○ 6 填 > < = 里的哪个
    const left = a + b;
    const right = clamp(left + rd(-3, 3));
    const sign = left > right ? '>' : left < right ? '<' : '=';
    return {
      kind: 'math',
      text: `${a} + ${b} ○ ${right}，○ 里填什么？`,
      correct: sign,
      options: shuffle(['>', '<', '='], rng),
      unit: '',
      rank: s.r,
    };
  }

  // pattern：找规律，下一个是几
  const step = rd(1, level === 'easy' ? 3 : level === 'mid' ? 5 : 9);
  const maxStart = level === 'easy' ? 10 : level === 'mid' ? 12 : 60;
  const start = rd(1, Math.max(2, maxStart - step * 4));
  const seq = [start, start + step, start + step * 2, start + step * 3];
  const correct = start + step * 4;
  if (correct > 100) return null;
  return {
    kind: 'math',
    text: `${seq.join('、')}、… 下一个数是几？`,
    correct,
    options: numOptions(correct, rng, cap),
    unit: '',
    rank: s.r,
  };
}

/* 题库里的知识点清单：[单元序号, 加数下限, 加数上限, 另一个数下限, 另一个数上限] */
const MATH_EASY = [
  { r: 0, a: 1, b: 5, c: 1, d: 5 },       // 一 快乐的校园：10 以内数的认识 → 5 以内数一数
  { r: 0, a: 1, b: 9, c: 1, d: 5 },       // 一 10 以内数的加减（不进位）
  { r: 1, a: 1, b: 5, c: 1, d: 4 },       // 三 走进花果山：5 以内加减
  { r: 1, a: 1, b: 9, c: 1, d: 9 },       // 三 10 以内加减
  { r: 2, a: 10, b: 19, c: 1, d: 9 },     // 五 海鸥回来了：11~20 各数
  { r: 3, a: 2, b: 9, c: 1, d: 9 },       // 三 连加连减 / 加减混合的底子
];

const MATH_MID = [
  { r: 0, a: 1, b: 9, c: 1, d: 9 },       // 10 以内加减熟练
  { r: 1, a: 10, b: 19, c: 1, d: 9 },     // 11~20 各数
  { r: 2, a: 11, b: 18, c: 2, d: 9 },     // 七 小小运动会：20 以内进位加法
  { r: 3, a: 2, b: 9, c: 11, d: 20 },     // 八 雪山乐园：20 以内退位减法
  { r: 4, a: 11, b: 20, c: 2, d: 9 },     // 一下 一 逛公园：20 以内退位减法（十几减几）
];

const MATH_HARD = [
  { r: 0, a: 10, b: 49, c: 1, d: 49 },    // 100 以内不进位加
  { r: 1, a: 51, b: 99, c: 1, d: 48 },    // 100 以内不退位减
  { r: 2, a: 11, b: 89, c: 2, d: 9 },     // 两位数加一位数进位
  { r: 3, a: 21, b: 99, c: 2, d: 9 },     // 两位数减一位数退位
  { r: 4, a: 11, b: 79, c: 11, d: 20 },   // 两位数加两位数（进位）
  { r: 5, a: 30, b: 99, c: 11, d: 29 },   // 两位数减两位数（退位）
];

/* ============================================================
   题型二：拼音（看汉字选拼音 / 看拼音选汉字）
   ============================================================ */
/* 一年级常用字，按课本出现顺序（识字课 + 拼音课配图），约 140 字。
   同音字（yí/yǐ、shì/shí、zài/zài…）刻意都留着——干扰项从拼音本身取，不会混。 */
const PINYIN_BANK = [
  /* 第一单元 识字 1~4 天地人 / 金木水火土 / 口耳目手足 / 日月山川 */
  { han: '天', py: 'tiān', r: 0 }, { han: '地', py: 'dì', r: 0 }, { han: '人', py: 'rén', r: 0 },
  { han: '你', py: 'nǐ', r: 0 }, { han: '我', py: 'wǒ', r: 0 }, { han: '他', py: 'tā', r: 0 },
  { han: '金', py: 'jīn', r: 0 }, { han: '木', py: 'mù', r: 0 }, { han: '水', py: 'shuǐ', r: 0 },
  { han: '火', py: 'huǒ', r: 0 }, { han: '土', py: 'tǔ', r: 0 }, { han: '上', py: 'shàng', r: 0 },
  { han: '下', py: 'xià', r: 0 }, { han: '口', py: 'kǒu', r: 0 }, { han: '耳', py: 'ěr', r: 0 },
  { han: '目', py: 'mù', r: 0 }, { han: '手', py: 'shǒu', r: 0 }, { han: '足', py: 'zú', r: 0 },
  { han: '站', py: 'zhàn', r: 0 }, { han: '坐', py: 'zuò', r: 0 }, { han: '日', py: 'rì', r: 0 },
  { han: '月', py: 'yuè', r: 0 }, { han: '山', py: 'shān', r: 0 }, { han: '川', py: 'chuān', r: 0 },
  /* 第二单元 识字 5~8 对韵歌 / 日月明 / 小书包 / 升国旗 */
  { han: '云', py: 'yún', r: 1 }, { han: '雨', py: 'yǔ', r: 1 }, { han: '风', py: 'fēng', r: 1 },
  { han: '花', py: 'huā', r: 1 }, { han: '鸟', py: 'niǎo', r: 1 }, { han: '虫', py: 'chóng', r: 1 },
  { han: '明', py: 'míng', r: 1 }, { han: '力', py: 'lì', r: 1 }, { han: '男', py: 'nán', r: 1 },
  { han: '尘', py: 'chén', r: 1 }, { han: '从', py: 'cóng', r: 1 }, { han: '众', py: 'zhòng', r: 1 },
  { han: '双', py: 'shuāng', r: 1 }, { han: '书', py: 'shū', r: 1 }, { han: '包', py: 'bāo', r: 1 },
  { han: '尺', py: 'chǐ', r: 1 }, { han: '本', py: 'běn', r: 1 }, { han: '笔', py: 'bǐ', r: 1 },
  { han: '刀', py: 'dāo', r: 1 }, { han: '课', py: 'kè', r: 1 }, { han: '早', py: 'zǎo', r: 1 },
  { han: '校', py: 'xiào', r: 1 }, { han: '升', py: 'shēng', r: 1 }, { han: '国', py: 'guó', r: 1 },
  { han: '旗', py: 'qí', r: 1 }, { han: '中', py: 'zhōng', r: 1 }, { han: '红', py: 'hóng', r: 1 },
  { han: '歌', py: 'gē', r: 1 }, { han: '起', py: 'qǐ', r: 1 }, { han: '立', py: 'lì', r: 1 },
  { han: '正', py: 'zhèng', r: 1 }, { han: '美', py: 'měi', r: 1 }, { han: '丽', py: 'lì', r: 1 },
  /* 第三单元 阅读 秋天 / 江南 / 雪地里的小画家 / 四季 */
  { han: '秋', py: 'qiū', r: 2 }, { han: '气', py: 'qì', r: 2 }, { han: '凉', py: 'liáng', r: 2 },
  { han: '树', py: 'shù', r: 2 }, { han: '叶', py: 'yè', r: 2 }, { han: '片', py: 'piàn', r: 2 },
  { han: '飞', py: 'fēi', r: 2 }, { han: '江', py: 'jiāng', r: 2 }, { han: '南', py: 'nán', r: 2 },
  { han: '鱼', py: 'yú', r: 2 }, { han: '采', py: 'cǎi', r: 2 }, { han: '莲', py: 'lián', r: 2 },
  { han: '东', py: 'dōng', r: 2 }, { han: '西', py: 'xī', r: 2 }, { han: '白', py: 'bái', r: 2 },
  { han: '雪', py: 'xuě', r: 2 }, { han: '画', py: 'huà', r: 2 }, { han: '竹', py: 'zhú', r: 2 },
  { han: '牙', py: 'yá', r: 2 }, { han: '马', py: 'mǎ', r: 2 }, { han: '用', py: 'yòng', r: 2 },
  { han: '几', py: 'jǐ', r: 2 }, { han: '步', py: 'bù', r: 2 }, { han: '地', py: 'de', r: 0 },
  { han: '四', py: 'sì', r: 2 }, { han: '季', py: 'jì', r: 2 }, { han: '草', py: 'cǎo', r: 2 },
  { han: '尖', py: 'jiān', r: 2 }, { han: '圆', py: 'yuán', r: 2 }, { han: '说', py: 'shuō', r: 2 },
  /* 第四单元 阅读 小小的船 / 影子 / 两件宝 */
  { han: '船', py: 'chuán', r: 3 }, { han: '星', py: 'xīng', r: 3 }, { han: '看', py: 'kàn', r: 3 },
  { han: '蓝', py: 'lán', r: 3 }, { han: '闪', py: 'shǎn', r: 3 }, { han: '影', py: 'yǐng', r: 3 },
  { han: '前', py: 'qián', r: 3 }, { han: '后', py: 'hòu', r: 3 }, { han: '跟', py: 'gēn', r: 3 },
  { han: '黑', py: 'hēi', r: 3 }, { han: '狗', py: 'gǒu', r: 3 }, { han: '常', py: 'cháng', r: 3 },
  { han: '件', py: 'jiàn', r: 3 }, { han: '宝', py: 'bǎo', r: 3 }, { han: '双', py: 'shuāng', r: 1 },
  { han: '脑', py: 'nǎo', r: 3 }, { han: '会', py: 'huì', r: 3 }, { han: '创', py: 'chuàng', r: 3 },
  { han: '造', py: 'zào', r: 3 }, { han: '才', py: 'cái', r: 3 },
  /* 第五单元 阅读 比尾巴 / 乌鸦喝水 / 雨点儿 */
  { han: '比', py: 'bǐ', r: 4 }, { han: '尾', py: 'wěi', r: 4 }, { han: '巴', py: 'ba', r: 4 },
  { han: '长', py: 'cháng', r: 4 }, { han: '短', py: 'duǎn', r: 4 }, { han: '把', py: 'bǎ', r: 4 },
  { han: '伞', py: 'sǎn', r: 4 }, { han: '兔', py: 'tù', r: 4 }, { han: '公', py: 'gōng', r: 4 },
  { han: '鸡', py: 'jī', r: 4 }, { han: '鸦', py: 'yā', r: 4 }, { han: '喝', py: 'hē', r: 4 },
  { han: '渴', py: 'kě', r: 4 }, { han: '找', py: 'zhǎo', r: 4 }, { han: '办', py: 'bàn', r: 4 },
  { han: '法', py: 'fǎ', r: 4 }, { han: '石', py: 'shí', r: 4 }, { han: '放', py: 'fàng', r: 4 },
  { han: '点', py: 'diǎn', r: 4 }, { han: '儿', py: 'ér', r: 4 }, { han: '问', py: 'wèn', r: 4 },
  { han: '有', py: 'yǒu', r: 4 }, { han: '空', py: 'kōng', r: 4 }, { han: '从', py: 'cóng', r: 1 },
  /* 生活常用 + 家具（游戏里的东西，孩子更有感觉） */
  { han: '妈', py: 'mā', r: 5 }, { han: '爸', py: 'bà', r: 5 }, { han: '猫', py: 'māo', r: 5 },
  { han: '糖', py: 'táng', r: 5 }, { han: '果', py: 'guǒ', r: 5 }, { han: '熊', py: 'xióng', r: 5 },
  { han: '鞋', py: 'xié', r: 5 }, { han: '帽', py: 'mào', r: 5 }, { han: '灯', py: 'dēng', r: 5 },
  { han: '门', py: 'mén', r: 5 }, { han: '窗', py: 'chuāng', r: 5 }, { han: '床', py: 'chuáng', r: 5 },
  { han: '桌', py: 'zhuō', r: 5 }, { han: '椅', py: 'yǐ', r: 5 }, { han: '柜', py: 'guì', r: 5 },
  { han: '球', py: 'qiú', r: 5 }, { han: '车', py: 'chē', r: 5 }, { han: '饭', py: 'fàn', r: 5 },
  { han: '菜', py: 'cài', r: 5 }, { han: '蛋', py: 'dàn', r: 5 }, { han: '肉', py: 'ròu', r: 5 }
];

export function makePinyinQuestion(rng = Math.random, progress = null, recent = []) {
  const fresh = PINYIN_BANK.filter(x => !recent.includes('pinyin|' + pytText(x, true)) && !recent.includes('pinyin|' + pytText(x, false)));
  const target = pickByUnit(fresh.length >= 10 ? fresh : PINYIN_BANK, rng, progress, 'pinyin') || PINYIN_BANK[0];
  const others = shuffle(PINYIN_BANK.filter(x => x.han !== target.han || x.py !== target.py), rng);

  // 一半题目「看汉字选拼音」，一半「看拼音选汉字」
  const askHan = rng() < 0.5;

  if (askHan) {
    const set = new Set([target.py]);
    for (const o of others) {
      if (set.size >= 4) break;
      if (!set.has(o.py) && !isTooClose(o.py, target.py)) set.add(o.py);
    }
    for (const o of others) {          // 兜底：太难区分的都排除了还不够就放宽
      if (set.size >= 4) break;
      if (!set.has(o.py)) set.add(o.py);
    }
    return {
      kind: 'pinyin',
      text: pytText(target, true),
      hint: '选出正确的拼音',
      correct: target.py,
      options: shuffle([...set], rng),
      unit: '',
      /* 朗读用：题目里出现的是哪个字，以及要不要把拼音读出来 */
      speak: { han: target.han, py: target.py, showPinyin: true },
    };
  }
  const set = new Set([target.han]);
  for (const o of others) {
    if (set.size >= 4) break;
    if (!set.has(o.han)) set.add(o.han);
  }
  return {
    kind: 'pinyin',
    text: pytText(target, false),
    hint: '选出正确的汉字',
    correct: target.han,
    options: shuffle([...set], rng),
    unit: '',
    /* 这题题干里已经给了拼音，朗读时读出这个字，但不要把拼音再念一遍 */
    speak: { han: target.han, py: target.py, showPinyin: false },
  };
}

function pytText(item, askHan) {
  return askHan ? `「${item.han}」怎么读？` : `${item.py} 是哪个字？`;
}

/* 两个拼音只差声调（mā / mǎ）时，光听是分不出来的，当干扰项太狠 */
function isTooClose(a, b) {
  const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return strip(a) === strip(b) || a === b;
}

/* ============================================================
   题型三：简单英语单词（看图/看中文选单词）
   ============================================================ */
/* 外研社（一年级起点）第一册 Module 1~10 里、且本地有发音的词（见 js/voice.js wordFile） */
const WORD_BANK = [
  /* M1 打招呼 */
  { emo: '👋', cn: '你好', en: 'hello', r: 0 }, { emo: '👋', cn: '再见', en: 'goodbye', r: 0 },
  { emo: '🌅', cn: '早晨', en: 'morning', r: 0 }, { emo: '🌇', cn: '下午', en: 'afternoon', r: 0 },
  /* M2 我叫什么 */
  { emo: '🐦', cn: '鸟', en: 'bird', r: 1 }, { emo: '🐼', cn: '熊猫', en: 'panda', r: 1 },
  { emo: '👦', cn: '男孩', en: 'boy', r: 1 }, { emo: '👧', cn: '女孩', en: 'girl', r: 1 },
  { emo: '🙂', cn: '好的', en: 'good', r: 1 },
  /* M3 数字 */
  { emo: '1️⃣', cn: '一', en: 'one', r: 2 }, { emo: '2️⃣', cn: '二', en: 'two', r: 2 },
  { emo: '3️⃣', cn: '三', en: 'three', r: 2 }, { emo: '4️⃣', cn: '四', en: 'four', r: 2 },
  { emo: '5️⃣', cn: '五', en: 'five', r: 2 }, { emo: '6️⃣', cn: '六', en: 'six', r: 2 },
  { emo: '7️⃣', cn: '七', en: 'seven', r: 2 }, { emo: '8️⃣', cn: '八', en: 'eight', r: 2 },
  { emo: '9️⃣', cn: '九', en: 'nine', r: 2 }, { emo: '🔟', cn: '十', en: 'ten', r: 2 },
  /* M4 颜色 */
  { emo: '🟢', cn: '绿色', en: 'green', r: 3 }, { emo: '⚫', cn: '黑色', en: 'black', r: 3 },
  { emo: '🔵', cn: '蓝色', en: 'blue', r: 3 }, { emo: '⚪', cn: '白色', en: 'white', r: 3 },
  { emo: '🔴', cn: '红色', en: 'red', r: 3 }, { emo: '🟡', cn: '黄色', en: 'yellow', r: 3 },
  /* M5 教室 */
  { emo: '🪟', cn: '窗户', en: 'window', r: 4 }, { emo: '🚪', cn: '门', en: 'door', r: 4 },
  { emo: '👩‍🏫', cn: '老师', en: 'teacher', r: 4 }, { emo: '🪑', cn: '座位', en: 'seat', r: 4 },
  /* M7 文具 */
  { emo: '✏️', cn: '铅笔', en: 'pencil', r: 5 }, { emo: '📏', cn: '尺子', en: 'ruler', r: 5 },
  { emo: '📚', cn: '书', en: 'book', r: 5 }, { emo: '🖊️', cn: '钢笔', en: 'pen', r: 5 },
  { emo: '🖍️', cn: '蜡笔', en: 'crayon', r: 5 }, { emo: '🧽', cn: '橡皮', en: 'eraser', r: 5 },
  /* M8 看和找 */
  { emo: '🦊', cn: '狐狸', en: 'fox', r: 6 }, { emo: '🪁', cn: '风筝', en: 'kite', r: 6 },
  { emo: '🏠', cn: '房子', en: 'house', r: 6 }, { emo: '📦', cn: '盒子', en: 'box', r: 6 },
  /* M9 生日快乐 */
  { emo: '🎂', cn: '蛋糕', en: 'cake', r: 7 }, { emo: '🎉', cn: '快乐的', en: 'happy', r: 7 },
  /* 家里和身边的东西 */
  { emo: '🎈', cn: '气球', en: 'balloon', r: 8 }, { emo: '🐻', cn: '熊', en: 'bear', r: 8 },
  { emo: '🛏️', cn: '床', en: 'bed', r: 8 }, { emo: '🎩', cn: '帽子', en: 'hat', r: 8 },
  { emo: '🎎', cn: '娃娃', en: 'doll', r: 8 }, { emo: '🐱', cn: '猫', en: 'cat', r: 8 },
  { emo: '🐶', cn: '狗', en: 'dog', r: 8 }, { emo: '🐟', cn: '鱼', en: 'fish', r: 8 },
  { emo: '🌳', cn: '树', en: 'tree', r: 8 }, { emo: '🌸', cn: '花', en: 'flower', r: 8 },
  { emo: '☀️', cn: '太阳', en: 'sun', r: 8 }, { emo: '🌙', cn: '月亮', en: 'moon', r: 8 },
  { emo: '⭐', cn: '星星', en: 'star', r: 8 }, { emo: '🍬', cn: '糖果', en: 'candy', r: 8 },
  { emo: '🍎', cn: '苹果', en: 'apple', r: 8 }, { emo: '🍌', cn: '香蕉', en: 'banana', r: 8 },
  { emo: '🥛', cn: '牛奶', en: 'milk', r: 8 }, { emo: '🚗', cn: '汽车', en: 'car', r: 8 },
  { emo: '🐰', cn: '兔子', en: 'rabbit', r: 8 }, { emo: '🧁', cn: '纸杯蛋糕', en: 'cupcake', r: 8 },
];

export function makeWordQuestion(rng = Math.random, progress = null, recent = []) {
  // 出过的词就跳过，尽量连着几道不重样
  const fresh = WORD_BANK.filter(w => !recent.includes('word|' + wordText(w, true)) && !recent.includes('word|' + wordText(w, false)));
  const target = pickByUnit(fresh.length >= 8 ? fresh : WORD_BANK, rng, progress, 'word') || WORD_BANK[0];
  const others = shuffle(WORD_BANK.filter(x => x.en !== target.en), rng);

  // 一半「看图选单词」，一半「看中文选单词」
  const byEmo = rng() < 0.5;

  const set = new Set([target.en]);
  for (const o of others) {
    if (set.size >= 4) break;
    if (!set.has(o.en)) set.add(o.en);
  }

  return {
    kind: 'word',
    text: wordText(target, byEmo),
    hint: `这是「${target.cn}」`,
    correct: target.en,
    options: shuffle([...set], rng),
    unit: '',
    // 供朗读：byEmo=false 时题干已经是汉字，不必再念；byEmo=true 时看图题需要念中文
    speak: { en: target.en, cn: target.cn, byEmo },
  };
}

function wordText(w, byEmo) {
  return byEmo ? `${w.emo} 用英语怎么说？` : `「${w.cn}」的英语是？`;
}

/* ============================================================
   题型四：脑筋急转弯
   ============================================================ */
const RIDDLE_BANK = [
  { q: '什么东西越洗越脏？', a: '水', wrong: ['肥皂', '手', '毛巾'] },
  { q: '什么东西有头没有脚？', a: '火柴', wrong: ['桌子', '书', '鞋子'] },
  { q: '一年有几个月有 28 天？', a: '12 个月', wrong: ['1 个', '2 个', '3 个'] },
  { q: '什么门永远关不上？', a: '球门', wrong: ['大门', '校门', '车门'] },
  { q: '什么水不能喝？', a: '薪水', wrong: ['河水', '开水', '汽水'] },
  { q: '什么灯不能亮？', a: '关灯', wrong: ['台灯', '路灯', '花灯'] },
  { q: '什么东西明明是你的，别人却用得比你多？', a: '名字', wrong: ['铅笔', '书包', '雨伞'] },
  { q: '什么动物最容易摔倒？', a: '狐狸', wrong: ['兔子', '大象', '熊猫'] },
  { q: '什么东西越剪越大？', a: '洞', wrong: ['纸', '布', '头发'] },
  { q: '什么车没有轮子？', a: '风车', wrong: ['汽车', '自行车', '火车'] },
  { q: '什么球离你最近？', a: '眼球', wrong: ['皮球', '篮球', '足球'] },
  { q: '什么人天天看病却从不生病？', a: '医生', wrong: ['老师', '警察', '厨师'] },
  { q: '什么东西越用越少？', a: '橡皮', wrong: ['铅笔', '尺子', '书本'] },
  { q: '什么鸡没有翅膀？', a: '田鸡', wrong: ['公鸡', '母鸡', '小鸡'] },
  { q: '什么东西可以一年不洗？', a: '日历', wrong: ['衣服', '碗', '脸'] },
];

export function makeRiddleQuestion(rng = Math.random) {
  const r = RIDDLE_BANK[Math.floor(rng() * RIDDLE_BANK.length)];
  const set = [r.a];
  const wrongs = shuffle([...r.wrong], rng);
  for (const w of wrongs) {
    if (set.length >= 4) break;
    if (!set.includes(w)) set.push(w);
  }
  return {
    kind: 'riddle',
    text: r.q,
    hint: '脑筋急转弯，别想太复杂',
    correct: r.a,
    options: shuffle(set, rng),
    unit: '',
  };
}

/* ============================================================
   题目调度：按家长设置（题型开关 / 难度 / 自定义题库）出题
   ============================================================ */
const GENERATORS = {
  math: (rng, level, progress, recent) => makeMathQuestion(rng, level, progress, recent),
  pinyin: (rng, level, progress, recent) => makePinyinQuestion(rng, progress, recent),
  word: (rng, level, progress, recent) => makeWordQuestion(rng, progress, recent),
  riddle: rng => makeRiddleQuestion(rng),
};

/**
 * @param {object} opt
 *   opt.settings  家长设置 { types:{math,pinyin,word,riddle}, level }
 *   opt.bank      自定义题库（可选）
 *   opt.answered  已答对题数（level==='auto' 时用来升级）
 *   opt.forceKind 强制某一种题型（测试用）
 *   opt.recent    最近出过的题（字符串数组），尽量不再出
 *   opt.progress  按单元轮转的游标 { math:'三 走进花果山', pinyin:'...' }，会被就地更新
 */
export function makeQuestion(opt = {}) {
  const rng = opt.rng || Math.random;
  const settings = opt.settings || { types: { math: true, pinyin: true, word: true, riddle: false }, level: 'auto' };
  const types = settings.types || {};
  const recent = Array.isArray(opt.recent) ? opt.recent : [];

  // 1) 自定义题库优先
  const bank = opt.bank;
  if (bank && Array.isArray(bank.items) && bank.items.length) {
    const q = pickFromBank(bank.items.filter(it => types[it.kind] !== false), rng, recent);
    if (q) return q;
  }

  // 2) 内置生成器：只从开着的题型里挑
  const enabled = Object.keys(GENERATORS).filter(k => types[k]);
  const kinds = enabled.length ? enabled : ['math'];

  // 小学数学比重高一点
  const weighted = [];
  for (const k of kinds) {
    const w = k === 'math' ? 3 : k === 'riddle' ? 1 : 2;
    for (let i = 0; i < w; i++) weighted.push(k);
  }
  const kind = opt.forceKind && kinds.includes(opt.forceKind)
    ? opt.forceKind
    : weighted[Math.floor(rng() * weighted.length)];

  // 3) 难度：auto 时按已答对题数爬坡
  let level = settings.level || 'auto';
  if (level === 'auto') {
    const n = opt.answered || 0;
    level = n < 8 ? 'easy' : n < 24 ? 'mid' : 'hard';
  }
  if (!['easy', 'mid', 'hard'].includes(level)) level = 'mid';

  // 4) 尽量避免和最近出过的题撞车（可选：同一难度档里换一个生成范围/换一个字）
  let q = null;
  for (let i = 0; i < 24; i++) {
    q = GENERATORS[kind](rng, level, opt.progress, recent);
    if (!recent.includes(sigOf(q))) return q;
  }
  return q;
}

/* 题的指纹：题型 + 题干 */
function sigOf(q) {
  return `${q.kind}|${q.text}`;
}
export { sigOf };

/* 从自定义题库里抽一题：先把最近出过的排掉，再从没出现过的那批里随机取 */
function pickFromBank(pool, rng, recent) {
  if (!pool.length) return null;
  let cand = pool.filter(it => !recent.includes(`${it.kind}|${it.text}`));
  if (!cand.length) cand = pool;
  return cloneQuestion(cand[Math.floor(rng() * cand.length)]);
}

/* 按单元轮转：同一个题型里，每次换到下一个单元，单元内随机。
   这样「20 以内进位加法」出 3 道之后会自动跳去「认识钟表」，
   而不是在同一个 300 道的大池子里反复抽到某几十道。 */
function pickByUnit(list, rng, progress, key) {
  if (!list.length) return undefined;
  const ranks = [];
  for (const it of list) {
    const r = it.rank == null ? 0 : it.rank;
    if (!ranks.includes(r)) ranks.push(r);
  }
  ranks.sort((a, b) => a - b);
  if (ranks.length === 1) return list[Math.floor(rng() * list.length)];

  const cur = progress ? progress[key] : null;
  let next;
  if (cur != null && ranks.includes(cur)) {
    const i = ranks.indexOf(cur);
    next = ranks[(i + 1) % ranks.length];
  } else {
    // 第一次出题（或换了题库）：从游标位置开始，而不是永远从第一单元开始
    next = ranks[ranks.length - 1];
  }
  if (progress) progress[key] = next;

  let group = list.filter(it => (it.rank == null ? 0 : it.rank) === next);
  // 这个单元里剩下的字/词不够了：退回全表挑，别老是同一个
  if (group.length < 2) group = list;
  return group[Math.floor(rng() * group.length)];
}

/* 题库题目的副本，避免选项被就地打乱影响下次出题 */
function cloneQuestion(q) {
  return {
    kind: q.kind,
    text: q.text,
    hint: q.hint || '',
    correct: q.correct,
    options: Array.isArray(q.options) ? [...q.options] : [],
    unit: q.unit || '',
    fromBank: !!q.fromBank,
    speak: q.speak || null,
  };
}

/* 兼容旧接口 */
export function makeAnswerQuestion(change, rng = Math.random) {
  return makeQuestion({ rng });
}
