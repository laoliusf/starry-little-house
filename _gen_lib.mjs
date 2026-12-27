/* 一年级题库数据源：上册 + 下册（青岛版五四制数学 / 统编版语文）
   生成：node _gen_bank.mjs   → 一年级题库·上册.csv/.md、一年级题库·下册.csv/.md
   说明：纯数据 + 渲染，不用随机数，选项顺序靠固定旋转，答案字母自动算。 */
import fs from 'node:fs';

/* ---------- 工具 ---------- */
function rot(list, k) {
  const out = [];
  for (let i = 0; i < list.length; i++) out.push(list[(i + k) % list.length]);
  return out;
}
const N4 = v => (/^\d+$/.test(String(v)) ? `${v}个` : String(v));

const BOOKS = { up: [], down: [] };

function mk(book, kind, unit, text, correct, wrong, hint = '') {
  const rows = BOOKS[book];
  const all = [correct, ...wrong];
  const k = (text.length + unit.length + rows.length) % all.length;
  const opts = rot(all, k);
  const letter = 'ABCD'[opts.findIndex(v => v === correct)];
  rows.push({ kind, unit, text, opts, letter, hint: `[${unit}] ${hint}`.replace(/\s+/g, ' ').trim() });
}
/* 同一个音可能对应几个字（mù = 木/目），题干带义项才不会重复 */
function mkHomo(book, unit, syll, hanzi, meaning, wrong) {
  const rows = BOOKS[book];
  const all = [hanzi, ...wrong];
  const k = (syll.length + hanzi.codePointAt(0) + rows.length) % all.length;
  const opts = rot(all, k);
  const letter = 'ABCD'[opts.findIndex(v => v === hanzi)];
  rows.push({
    kind: 'pinyin', unit, text: `${syll} 是哪个字？（${meaning}）`, opts, letter,
    hint: `[${unit}] 同音字要分清：${[hanzi, ...wrong].join('、')}`,
  });
}

export { BOOKS };
export const DEFS = {
  up: {
    M: (u, t, c, w, h) => mk('up', 'math', u, t, String(c), w.map(String), h),
    P: (u, t, c, w, h) => mk('up', 'pinyin', u, t, c, w, h),
    W: (u, t, c, w, h) => mk('up', 'word', u, t, c, w, h),
    R: (u, t, c, w, h) => mk('up', 'riddle', u, t, c, w, h),
    H: (u, s, h, m, w) => mkHomo('up', u, s, h, m, w),
  },
  down: {
    M: (u, t, c, w, h) => mk('down', 'math', u, t, String(c), w.map(String), h),
    P: (u, t, c, w, h) => mk('down', 'pinyin', u, t, c, w, h),
    W: (u, t, c, w, h) => mk('down', 'word', u, t, c, w, h),
    R: (u, t, c, w, h) => mk('down', 'riddle', u, t, c, w, h),
    H: (u, s, h, m, w) => mkHomo('down', u, s, h, m, w),
  },
};