/* bank.js 解析器回归测试：node _test_bank.mjs
   重点覆盖曾经的坑：单字选项含字母、纯数字选项、英文单词选项含 A-D。 */
import { parseBankFile } from './js/bank.js';

let fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log(`✗ ${name}\n   得到 ${JSON.stringify(got)}\n   期望 ${JSON.stringify(want)}`); }
  else console.log(`✓ ${name}`);
}

/* ---------- Markdown ---------- */
{
  // 1. 数字选项：4 不能被当答案位
  const md = `## 数学
- 3+1=? | 4 | 5 | 6 | A | 加法
- 9-3=? | 5 | 6 | 7 | B | 减法`;
  const r = parseBankFile('t.md', md);
  eq('md 数字选项', r.errors.length, 0);
  eq('md 数字选项答案', r.items.map(i => i.correct), ['4', '6']);
}

{
  // 2. 语文单字选项含 A-D（「大」里没有；「八」也没有）——用真的会踩坑的字母
  const md = `## 语文
- 「天」的拼音是？ | tiān | tián | diān | A | 一声
- 「目」的拼音是？ | mù | mǔ | bù | A | 四声
- 「足」的拼音是？ | zú | zhú | cú | A | 平舌`;
  const r = parseBankFile('t.md', md);
  eq('md 单字拼音选项', r.errors.length, 0);
  eq('md 单字拼音答案', r.items.map(i => i.correct), ['tiān', 'mù', 'zú']);
  eq('md 类型归类', r.counts, { pinyin: 3 });
}

{
  // 3. 英文选项里带 A-D 字母（cat 里没有 A-D 大写，但 d 小写有；b 也在）
  const md = `## 英语
- 🐱 用英语怎么说？ | cat | dog | bird | A | 猫
- 🐶 用英语怎么说？ | cat | dog | bird | B | 狗
- 🐦 用英语怎么说？ | cat | dog | bird | C | 鸟`;
  const r = parseBankFile('t.md', md);
  eq('md 英文选项', r.errors.length, 0);
  eq('md 英文答案', r.items.map(i => i.correct), ['cat', 'dog', 'bird']);
}

{
  // 4. 四个选项 + 提示里有字母
  const md = `## 数学
- 5 和 8 哪个大？ | 5 | 8 | 一样大 | 不知道 | B | 比大小（A/B 都行）`;
  const r = parseBankFile('t.md', md);
  eq('md 提示含字母', r.errors.length, 0);
  eq('md 提示含字母答案', r.items[0] && r.items[0].correct, '8');
  eq('md 提示保留', r.items[0] && r.items[0].hint, '比大小（A/B 都行）');
}

{
  // 5. 只有两个选项
  const md = `## 数学
- 2 是单数还是双数？ | 单数 | 双数 | B | 偶数`;
  const r = parseBankFile('t.md', md);
  eq('md 两选项', r.errors.length, 0);
  eq('md 两选项答案', r.items[0] && r.items[0].correct, '双数');
}

{
  // 6. 编号答案 1-4 也认
  const md = `## 数学
- 1+1=? | 1 | 2 | 3 | 2 | 加法`;
  const r = parseBankFile('t.md', md);
  eq('md 数字序号答案', r.items[0] && r.items[0].correct, '2');
}

{
  // 7. 没有答案字母要报错
  const md = `## 数学
- 1+1=? | 1 | 2 | 3`;
  const r = parseBankFile('t.md', md);
  eq('md 缺答案报错', r.errors.length, 1);
}

/* ---------- CSV ---------- */
{
  const csv = '\uFEFF类型,题目,答案A,答案B,答案C,答案D,正确答案,提示\r\n' +
    'math,"2+3=?",5,4,6,,A,加法\r\n' +
    'pinyin,「月」的拼音？,yuè,yüè,yùe,,A,整体认读\r\n' +
    'word,🐱用英语怎么说？,cat,dog,bird,,A,猫\r\n' +
    'riddle,一个都没有用什么数？,0,1,10,,A,0\r\n';
  const r = parseBankFile('t.csv', csv);
  eq('csv 无错误', r.errors.length, 0);
  eq('csv 题数', r.total, 4);
  eq('csv 分类', r.counts, { math: 1, pinyin: 1, word: 1, riddle: 1 });
  eq('csv 引号题干', r.items[0] && r.items[0].text, '2+3=?');
}

{
  // csv 中文类型名 + 选项重复要报错
  const csv = '类型,题目,答案A,答案B,正确答案,提示\n数学,1+1=?,2,2,A,加法';
  const r = parseBankFile('t.csv', csv);
  eq('csv 重复选项报错', r.errors.length, 1);
}

{
  // csv 正确答案越界要报错
  const csv = '类型,题目,答案A,答案B,正确答案,提示\n数学,1+1=?,2,3,D,加法';
  const r = parseBankFile('t.csv', csv);
  eq('csv 答案越界报错', r.errors.length, 1);
}

console.log(fail ? `\n${fail} 项失败` : '\n全部通过');
process.exit(fail ? 1 : 0);