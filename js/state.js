/* ============================================================
   state.js —— 存盘（localStorage）
   货币只有一种：星星 ⭐（答对题获得）
   ============================================================ */
import { clearImages } from './art-storage.js';

const KEY = 'xiaoyun-magic-house-v1';
const QKEY = 'xiaoyun-question-bank-v1';
const SKEY = 'xiaoyun-parent-settings-v1';

/* 开局就送的家具（不用花星星） */
export const FREE_ITEMS = ['bed', 'nightstand', 'chair', 'table', 'rug', 'window', 'picture', 'plant', 'toybox'];

/* 招牌上的名字，家长可以在设置里改 */
export const DEFAULT_SIGN = '星星小屋';

export function defaultState() {
  return {
    stars: 0,             // 唯一货币
    starsSpent: 0,        // 累计花掉的星星（用于统计，不参与计算）
    level: 1,
    sign: DEFAULT_SIGN,   // 后墙招牌上的字
    placed: [],           // { id, slot }
    seeded: false,        // 是否已经摆过「开局三件套」（只发一次，删光了也不再补）
    shelves: ['candy'],   // 已解锁的货架（卖什么）
    unlocked: [...FREE_ITEMS],  // 已解锁的物件 id
    sold: 0,              // 累计卖出件数
    answered: 0,          // 累计答对题数（用于难度自适应）
    sound: true,
    tutorialDone: false,
    daily: null,          // 每日一题：{ day:'2026-11-19', done:bool, streak:N, lastDay:'...' }
    dailyTip: '',         // 上一次弹出「今天的每日一题在等你」是哪天（每天只提醒一次）
    recent: [],           // 最近出过的题（题型|题干），避免反复出同一道
    progress: {},         // 按单元轮转的游标：{ math:'三 走进花果山…', pinyin:'第一单元' }
  };
}

/* 可用星星 = 攒到的 - 花掉的。state.stars 直接当余额用 */
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    const d = defaultState();
    const merged = { ...d, ...s };

    // 老存档迁移：以前有 coins 字段，把 coins 扔掉，星星保留
    delete merged.coins;

    // 老存档没有 unlocked → 补上免费家具 + 以前花钱买过的（cost 已废弃，不再判断）
    if (!Array.isArray(merged.unlocked) || merged.unlocked.length === 0) {
      merged.unlocked = [...FREE_ITEMS];
    }

    // 老存档没有 seeded 字段：屋里已经有东西就当成「发过了」，
    // 免得老玩家删空房间后被补发一次开局三件套
    if (typeof merged.seeded !== 'boolean') {
      merged.seeded = Array.isArray(merged.placed) && merged.placed.length > 0;
    }
    return merged;
  } catch {
    return defaultState();
  }
}

/* ---------- 家长设置 ---------- */
export function defaultSettings() {
  return {
    types: { math: true, pinyin: true, word: true, riddle: false },
    level: 'auto',          // 'easy' | 'mid' | 'hard' | 'auto'
    customBank: false,      // 是否使用家长上传的题库
  };
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SKEY);
    if (!raw) return defaultSettings();
    const s = JSON.parse(raw);
    const d = defaultSettings();
    return { ...d, ...s, types: { ...d.types, ...(s.types || {}) } };
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s) {
  if (wiped) return;
  try {
    localStorage.setItem(SKEY, JSON.stringify(s));
  } catch (e) {
    console.warn('设置存盘失败', e);
    reportFailure('家长设置未保存，请检查浏览器存储空间和权限。');
  }
}

/* ---------- 家长上传的自定义题库 ---------- */
export function loadBank() {
  try {
    const raw = localStorage.getItem(QKEY);
    if (!raw) return null;
    const bank = JSON.parse(raw);
    if (!bank || !Array.isArray(bank.items) || bank.items.length === 0) return null;
    return bank;
  } catch {
    return null;
  }
}

export function saveBank(bank) {
  if (wiped) return false;
  try {
    localStorage.setItem(QKEY, JSON.stringify(bank));
    return true;
  } catch (e) {
    console.warn('题库存盘失败', e);
    return false;
  }
}

export function clearBank() {
  try { localStorage.removeItem(QKEY); } catch {}
}

let timer = null;
let holder = null;
/* 清空存档后上锁：防止 beforeunload / pagehide 把内存里的旧状态又写回去 */
let wiped = false;
function reportFailure(message) {
  globalThis.dispatchEvent?.(new CustomEvent('house-save-error', { detail: message }));
}
export function saveNow(state) {
  if (wiped) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.warn('存盘失败', e);
    reportFailure('游戏进度未保存，请检查浏览器存储空间和权限。');
    return false;
  }
}

/** 记住当前状态对象，方便在页面隐藏/刷新时立刻落盘（不必等到 260ms 防抖） */
export function bindState(state) { holder = state; }

export function save(state) {
  if (wiped) return;
  holder = state;
  clearTimeout(timer);
  timer = setTimeout(() => saveNow(state), 260);
}

if (typeof addEventListener === 'function') {
  const flush = () => { if (holder && !wiped) saveNow(holder); };
  addEventListener('pagehide', flush);
  addEventListener('beforeunload', flush);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

export async function resetAll() {
  clearTimeout(timer);
  wiped = true;
  try {
    if (globalThis.indexedDB) await clearImages();
    localStorage.removeItem(KEY);
    holder = null;
  } catch (error) {
    wiped = false;
    throw error;
  }
}

export async function resetEverything() {
  await resetAll();
  localStorage.removeItem(SKEY);
  localStorage.removeItem(QKEY);
}
