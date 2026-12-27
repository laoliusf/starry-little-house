/* ============================================================
   bank.js —— 家长题库：格式解析 + 校验
   支持 .csv / .md 两种文件

   CSV 格式（第一行是表头）：
     类型,题目,答案A,答案B,答案C,答案D,正确答案,提示
     math,23+7=?,30,29,33,,A,进位加法
     pinyin,yún是哪个字？,笔,云,窗,,B,云朵的云
     word,🍎用英语怎么说？,apple,rabbit,tulip,,A,
     riddle,什么东西越洗越脏？,水,肥皂,手,,A,

   Markdown 格式：
     ## 类型
     - 题目 | 答案A | 答案B | 答案C | 答案D | 正确序号A~D | 提示
   ============================================================ */

const TYPES = ['math', 'pinyin', 'word', 'riddle'];
const TYPE_CN = {
  math: '数学', pinyin: '拼音', word: '英语', riddle: '脑筋急转弯',
};
const LETTER = { A: 0, B: 1, C: 2, D: 3, a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
/* 分节标题的别名：家长很可能把语文写成「语文」「拼音」等，语文题在游戏里是 pinyin 类。
   注意要排在 TYPE_CN 之前判断——比如「拼音」并不是 TYPE_CN.pinyin，而是另一个写法。 */
const TYPE_ALIAS = {
  '语文': 'pinyin', '识字': 'pinyin', '拼音': 'pinyin', '语文拼音': 'pinyin',
  '算术': 'math', '口算': 'math', '计算': 'math',
  '单词': 'word', '英文': 'word',
  '拓展': 'riddle', '思考': 'riddle', '脑筋': 'riddle', '智力题': 'riddle',
};

/* 把一行 CSV 拆成字段，支持双引号包裹 */
function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/* 按行拆，兼容 \r\n */
function lines(text) {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/);
}

/* ---------- 一条记录 → 标准题目对象 ---------- */
function makeItem(type, text, options, letter, hint, where) {
  const key = (type || '').trim().toLowerCase();
  let kind = key;
  // 允许中文类型名
  for (const [k, cn] of Object.entries(TYPE_CN)) {
    if (key === cn) kind = k;
  }
  if (!TYPES.includes(kind)) {
    return { error: `${where}：类型「${type}」不认识（只能是 math / pinyin / word / riddle 或中文名）` };
  }
  if (!text) return { error: `${where}：题目为空` };

  const opts = options.filter(o => o !== '' && o != null);
  if (opts.length < 2) return { error: `${where}：至少要有 2 个答案` };
  if (opts.length > 4) return { error: `${where}：最多 4 个答案` };

  const idx = LETTER[String(letter || '').trim()];
  if (idx === undefined) {
    return { error: `${where}：正确答案要填 A / B / C / D，收到的是「${letter}」` };
  }
  if (idx >= opts.length) {
    return { error: `${where}：正确答案填了 ${letter}，但只有 ${opts.length} 个答案` };
  }

  const correct = opts[idx];
  // 选项不能重复
  if (new Set(opts).size !== opts.length) {
    return { error: `${where}：答案里有重复的「${opts.find((v, i) => opts.indexOf(v) !== i)}」` };
  }

  return {
    ok: {
      kind,
      text: String(text).trim(),
      correct,
      options: opts,
      hint: (hint || '').trim(),
      unit: '',
      fromBank: true,
    },
  };
}

/* ============================================================
   解析 CSV
   ============================================================ */
export function parseCsv(raw) {
  const rows = lines(raw).filter(l => l.trim() !== '');
  if (rows.length < 2) {
    return { items: [], errors: ['文件里没有数据行（第一行应该是表头）'] };
  }

  // 找表头
  const head = splitCsvLine(rows[0]).map(h => h.replace(/\s/g, ''));
  const find = (...names) => {
    for (const n of names) {
      const i = head.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  const iType = find('类型', 'type', 'kind');
  const iText = find('题目', 'text', 'question', '问题');
  const iA = find('答案A', 'A', 'optionA', '选项A');
  const iB = find('答案B', 'B', 'optionB', '选项B');
  const iC = find('答案C', 'C', 'optionC', '选项C');
  const iD = find('答案D', 'D', 'optionD', '选项D');
  const iAns = find('正确答案', 'answer', '答案', 'correct');
  const iHint = find('提示', 'hint', 'note');

  if (iText < 0) return { items: [], errors: ['表头里找不到「题目」这一列'] };
  if (iA < 0 || iB < 0) return { items: [], errors: ['表头里找不到「答案A」「答案B」这两列'] };
  if (iAns < 0) return { items: [], errors: ['表头里找不到「正确答案」这一列'] };

  const items = [];
  const errors = [];
  for (let r = 1; r < rows.length; r++) {
    const c = splitCsvLine(rows[r]);
    if (c.join('').trim() === '') continue;
    const where = `第 ${r + 1} 行`;
    const res = makeItem(
      iType >= 0 ? c[iType] : '',
      c[iText],
      [c[iA], c[iB], iC >= 0 ? c[iC] : '', iD >= 0 ? c[iD] : ''],
      c[iAns],
      iHint >= 0 ? c[iHint] : '',
      where
    );
    if (res.error) errors.push(res.error);
    else items.push(res.ok);
  }
  return { items, errors };
}

/* 把分节标题认回四类之一，认不出返回 '' */
function matchType(key, raw) {
  if (TYPE_ALIAS[key]) return TYPE_ALIAS[key];
  if (TYPES.includes(key)) return key;
  for (const [k, cn] of Object.entries(TYPE_CN)) if (raw === cn || raw.startsWith(cn)) return k;
  return '';
}

/* ============================================================
   解析 Markdown
   ## 数学
   - 23+7=? | 30 | 29 | 33 |  | B
   ============================================================ */
export function parseMarkdown(raw) {
  const rows = lines(raw);
  const items = [];
  const errors = [];
  let curType = '';

  for (let r = 0; r < rows.length; r++) {
    const line = rows[r].trim();
    if (!line) continue;

    // 二级标题 → 类型
    const h = line.match(/^#{1,6}\s*(.+?)\s*$/);
    if (h) {
      const t = h[1].replace(/[（(].*$/, '').trim();
      const key = t.toLowerCase();
      const hit = matchType(key, t);
      // 认不出类型的小标题（比如「一 10以内数的认识」）不改变当前类型，只是分个段
      if (hit) curType = hit;
      continue;
    }

    // 列表项 → 题目
    const m = line.match(/^[-*+]\s+(.+)$/);
    if (!m) continue;

    const parts = m[1].split('|').map(s => s.trim());
    if (parts.length < 4) {
      errors.push(`第 ${r + 1} 行：至少要有「题目 | 答案A | 答案B | 正确答案」四段`);
      continue;
    }
    const text = parts[0];

    // 找正确答案字母的位置。
    // 注意：选项本身可能就是一个字母或数字（「A」「B」「3」「4」），
    // 所以不能取「第一个长得像字母的段」，而要从右往左找第一个真正可用的：
    // 它左边 2~4 个选项且不重复，并且按它取出来不会越界。
    // 另一边：选项里本身可能含 A-D 的英文单词（cat、dog、apple、bear…），
    // 语文单字选项也可能是「大」这类含字母的拼音，所以还要求 —— 这个候选
    // 必须「真的能选对」：它左边的选项按 LETTER 取出来，得出的答案要等于
    // 它左边选项里被指到的那个。简言之：取最靠右、且左边选项数合法的那一个。
    let ansPos = -1;
    for (let i = parts.length - 1; i >= 1; i--) {
      const v = parts[i];
      if (!/^[A-Da-d]$/.test(v) && !/^[1-4]$/.test(v)) continue;
      const n = parts.slice(1, i).filter(x => x !== '').length;
      if (n < 2 || n > 4) continue;
      const idx = LETTER[v];
      if (idx === undefined || idx >= n) continue;
      const opts = parts.slice(1, i).filter(x => x !== '');
      if (new Set(opts).size !== opts.length) continue;
      ansPos = i;
      break;
    }
    if (ansPos < 0) {
      errors.push(`第 ${r + 1} 行：找不到正确答案字母（A / B / C / D）——选项 2~4 个，字母要放在选项右边`);
      continue;
    }
    const options = parts.slice(1, ansPos).filter(v => v !== '');
    const letter = parts[ansPos];
    const hint = parts.slice(ansPos + 1).filter(v => v !== '').join(' ');

    const res = makeItem(curType, text, options, letter, hint, `第 ${r + 1} 行`);
    if (res.error) errors.push(res.error);
    else items.push(res.ok);
  }

  if (!items.length && !errors.length) {
    errors.push('没找到题目。请按模板写：`## 数学` 下面每行 `- 题目 | A | B | 正确答案字母`');
  }
  return { items, errors };
}

/* ============================================================
   自动识别格式并解析
   ============================================================ */
export function parseBankFile(filename, raw) {
  const name = (filename || '').toLowerCase();
  let res;
  if (name.endsWith('.md') || name.endsWith('.markdown') || name.endsWith('.txt')) {
    res = parseMarkdown(raw);
  } else if (name.endsWith('.csv')) {
    res = parseCsv(raw);
  } else {
    // 猜一下：有 ## 就按 md，有逗号就按 csv
    if (/^#{1,3}\s/m.test(raw)) res = parseMarkdown(raw);
    else if (raw.includes(',')) res = parseCsv(raw);
    else return { items: [], errors: ['认不出这个文件格式，请用 .csv 或 .md'] };
  }

  const items = res.items || [];
  const counts = {};
  for (const it of items) counts[it.kind] = (counts[it.kind] || 0) + 1;

  return {
    items,
    errors: res.errors || [],
    counts,
    total: items.length,
  };
}

export { TYPES, TYPE_CN };