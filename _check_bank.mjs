/* 校验：用游戏真正的解析器读题库，打印统计与所有错误
   用法：node _check_bank.mjs */
import fs from 'node:fs';
import { parseBankFile } from './js/bank.js';

const files = ['一年级题库·上册.csv', '一年级题库·上册.md', '一年级题库·下册.csv', '一年级题库·下册.md'];
let bad = 0;

for (const f of files) {
  if (!fs.existsSync(f)) { console.log(`✗ 缺文件 ${f}`); bad++; continue; }
  const raw = fs.readFileSync(f, 'utf8');
  const res = parseBankFile(f, raw);
  const counts = res.counts || {};
  console.log(`\n=== ${f} ===`);
  console.log(`  解析 ${res.total} 题 ｜ ${Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' ')} ｜ 错误 ${res.errors.length} 条`);
  if (res.errors.length) {
    bad++;
    for (const e of res.errors.slice(0, 30)) console.log('   ✗ ' + e);
    if (res.errors.length > 30) console.log(`   ... 还有 ${res.errors.length - 30} 条`);
  }

  /* 逐题自检：正确答案必须在选项里、选项不重复、题干与提示非空 */
  const problems = [];
  const seen = new Map();
  for (const it of res.items) {
    if (!it.options.includes(it.correct)) problems.push(`正确答案不在选项里：${it.text}`);
    if (new Set(it.options).size !== it.options.length) problems.push(`选项重复：${it.text}`);
    if (it.options.length < 2 || it.options.length > 4) problems.push(`选项数 ${it.options.length}：${it.text}`);
    if (!it.text.trim()) problems.push('题干为空');
    if (!it.hint.trim()) problems.push(`提示为空：${it.text}`);
    const key = it.kind + '|' + it.text;
    if (seen.has(key)) problems.push(`同类型重复题干：${it.text}`);
    seen.set(key, true);
  }
  if (problems.length) {
    bad++;
    console.log(`   ✗ 自检问题 ${problems.length} 条：`);
    for (const p of problems.slice(0, 20)) console.log('     ' + p);
  } else if (res.total > 0) {
    console.log('   ✓ 逐题自检通过');
  }

  /* 答案分布，检查会不会都堆在一个字母上 */
  const dist = {};
  for (const it of res.items) {
    const i = it.options.indexOf(it.correct);
    dist['ABCD'[i]] = (dist['ABCD'[i]] || 0) + 1;
  }
  console.log('  答案分布', JSON.stringify(dist));
}

console.log(bad ? `\n共 ${bad} 个文件有问题` : '\n全部通过');
process.exit(bad ? 1 : 0);