/* ============================================================
   level.js —— 小屋等级 & 升级（纯逻辑，无 DOM）
   等级唯一作用：把房间变大。星星是升级的唯一代价。
   ============================================================ */
import { roomSizeFor } from './world.js';

export const MAX_LEVEL = 10;

/* 升到第 n 级要花多少星星：2, 3, 5, 7, 10, 14, 19, 25, 32 → 一共 117 ⭐ */
export function levelCost(level) {
  const lv = Math.max(1, Math.floor(level) || 1);
  if (lv >= MAX_LEVEL) return null;
  return Math.round(2 * Math.pow(1.33, lv - 1));
}

/* 各级房间尺寸 + 面积倍数，给升级面板做预览用 */
export function levelInfo(level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  const now = roomSizeFor(lv);
  const next = lv < MAX_LEVEL ? roomSizeFor(lv + 1) : null;
  const base = roomSizeFor(1);
  const area = now.W * now.D;
  const r2 = v => Math.round(v * 100) / 100;      // 统一保留两位，别让 5.5200000000000005 跑到界面上去
  return {
    level: lv,
    max: MAX_LEVEL,
    W: r2(now.W),
    D: r2(now.D),
    area: r2(area),
    ratio: r2(area / (base.W * base.D)),
    next: next ? { level: lv + 1, W: r2(next.W), D: r2(next.D), cost: levelCost(lv) } : null,
    cost: levelCost(lv),
  };
}

/* 是否够星升级 */
export function canLevelUp(state) {
  const cost = levelCost(state.level || 1);
  if (cost == null) return false;
  return (state.stars || 0) >= cost;
}

/* 升级：扣星星、等级 +1。返回值交给 main.js 去重建场景（这里不碰 DOM / three） */
export function doLevelUp(state) {
  const cost = levelCost(state.level || 1);
  if (cost == null) return { ok: false, reason: 'max' };
  if ((state.stars || 0) < cost) return { ok: false, reason: 'poor', need: cost - (state.stars || 0) };
  state.stars -= cost;
  state.starsSpent = (state.starsSpent || 0) + cost;
  state.level = (state.level || 1) + 1;
  return { ok: true, cost, level: state.level };
}