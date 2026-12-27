/* ============================================================
   main.js —— 串起来：UI、建造、小卖部、画画
   ============================================================ */
import * as THREE from 'three';
import { createWorld, ROOM, WALLS } from './world.js';
import { ITEMS, ITEM_MAP, GOODS, GUESTS } from './catalog.js';
import {
  load, save, bindState, resetAll, resetEverything, DEFAULT_SIGN,
  loadSettings, saveSettings, loadBank, saveBank, clearBank,
} from './state.js';
import { parseBankFile, TYPE_CN } from './bank.js';
import { initPaint, COLORS } from './paint.js';
import { initAudio, play, setSound, isSoundOn } from './sfx.js';
import { initVoice, speakHan, speakEn, speakEnOnly, speakWordOnly, setVoiceOn, isVoiceOn, hasChineseVoice, hasEnglishVoice, stopSpeak, voiceReport, testSpeak, describeVoice, getWordAudio, hasWordAudio, lastWordPlayback } from './voice.js';
import { makeQuestion } from './money.js';
import { levelInfo, levelCost, canLevelUp, doLevelUp, MAX_LEVEL } from './level.js';
import { createRoam } from './roam.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const state = load();
bindState(state);
let settings = loadSettings();
let bank = loadBank();

/* 最近的题（题目指纹），用来避免「同一道题一会儿又出来」 */
const RECENT_MAX = 120;
function remember(q) {
  const sig = `${q.kind}|${q.text}`;
  if (!Array.isArray(state.recent)) state.recent = [];
  state.recent.push(sig);
  if (state.recent.length > RECENT_MAX) state.recent.splice(0, state.recent.length - RECENT_MAX);
}
/* 所有出题口都走这里：带上最近出过的题 + 按单元轮转的游标 */
function nextQuestion(extra = {}) {
  if (!state.progress || typeof state.progress !== 'object') state.progress = {};
  const q = makeQuestion({
    settings,
    bank: settings.customBank ? bank : null,
    answered: state.answered || 0,
    recent: state.recent || [],
    progress: state.progress,
    ...extra,
  });
  remember(q);
  save(state);
  return q;
}
const world = createWorld($('#stage'));
initAudio();
setSound(state.sound !== false);
initVoice();
setVoiceOn(state.sound !== false);

/* ============================================================
   小女孩：自己在屋里屋外走来走去、做动作、打招呼
   ============================================================ */
const girlRoam = createRoam({
  girl: world.girl,
  camera: () => world.camera,
  bounds: () => world.girlBounds(),
  blocked: (x, z) => world.girlBlocked(x, z),
  onSpeak: text => showGirlBubble(text),
  onGreet: () => {},
});
world.scene.add(world.girl.group);

/* 小女孩的说话气泡：跟着她的世界坐标投影到屏幕上 */
let bubbleTimer = null;
function showGirlBubble(text) {
  const el = $('#girlBubble');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => el.classList.remove('show'), Math.max(1600, text.length * 190));
}
const bubbleVec = new THREE.Vector3();
function updateGirlBubble() {
  const el = $('#girlBubble');
  if (!el) return;
  const p = world.girl.head;
  p.getWorldPosition(bubbleVec);
  bubbleVec.y += 0.42;
  bubbleVec.project(world.camera);
  const x = (bubbleVec.x * 0.5 + 0.5) * innerWidth;
  const y = (-bubbleVec.y * 0.5 + 0.5) * innerHeight;
  el.style.transform = `translate(-50%,-100%) translate(${x}px, ${y}px)`;
}

/* ============================================================
   Toast / 浮字
   ============================================================ */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hide-now');   // 上一次是自己点掉的（没有过渡），这里要能重新淡入
  void el.offsetWidth;               // 强制回流：连点两次同一条提示也能重新播动画
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

/* 马上把提示收掉（点一下提示本身就走这里，不等 1.8 秒） */
function hideToast() {
  const el = $('#toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.classList.remove('show');
  el.classList.add('hide-now');      // opacity:0 且无过渡 → 立刻消失，不会被淡出动画拖住
}

function flyText(text, x, y, color = '#f2a213') {
  const el = document.createElement('div');
  el.className = 'coin-fly';
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.color = color;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

/* ============================================================
   HUD
   ============================================================ */
function renderHud(pulse = {}) {
  $('#starText').textContent = state.stars;
  $('#levelText').textContent = `小屋 Lv.${state.level}`;
  if (pulse.star) {
    $('#badgeStar').classList.add('pulse');
    setTimeout(() => $('#badgeStar').classList.remove('pulse'), 240);
  }
  save(state);
}

function addStars(n) {
  if (n <= 0) return;
  state.stars += n;
  renderHud({ star: true });
  play('star');
  flyText('+' + n + ' ⭐', innerWidth / 2, innerHeight * 0.36, '#f2a213');
}

function spendStars(n) {
  if (state.stars < n) return false;
  state.stars -= n;
  state.starsSpent = (state.starsSpent || 0) + n;
  renderHud({ star: true });
  save(state);
  return true;
}

/* ============================================================
   页签
   ============================================================ */
function switchTab(name) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + name));
  setFolded(false);            // 换页签时把面板展开
  play('click');
  if (name === 'shop') startShopRound();
  if (name === 'build') cancelGhost();
}
// 注意：不能顺手写成 $$('.tab')，否则「收起」按钮会被当成页签、切到 panel-undefined
$$('.tab').forEach(t => {
  if (t.dataset.tab) t.addEventListener('click', () => switchTab(t.dataset.tab));
});

/* ---------------- 面板收起 / 展开 ----------------
   底部面板会挡住房子下半部分，想看全景时点「收起」把它藏下去。
   页签上的 ▾ 按钮随时能展开回来；桌上的东西、正在做的题都不会丢。 */
function setFolded(folded) {
  document.body.classList.toggle('panel-folded', folded);
  const label = $('#btnFoldTab span:last-child');
  const ico = $('#btnFoldTab .tico');
  if (label) label.textContent = folded ? '展开' : '收起';
  if (ico) ico.textContent = folded ? '▴' : '▾';
  $$('.panel-fold').forEach(b => { b.textContent = '收起 ▾'; });
  if (folded) cancelGhost();
}
function toggleFold() { setFolded(!document.body.classList.contains('panel-folded')); }
$('#btnFoldTab').addEventListener('click', toggleFold);
$$('.panel-fold').forEach(b => b.addEventListener('click', toggleFold));

/* ============================================================
   ① 布置小屋
   ============================================================ */
const drawer = $('#drawer');
let pickedItem = null;
let pendingDrop = null;
let dragStart = null;

const GROUPS = [
  { title: '家具', ids: ['bed', 'nightstand', 'bookshelf', 'chair', 'table', 'rug', 'toybox', 'lamp', 'sofa', 'plant'] },
  { title: '挂在墙上', ids: ['window', 'mirror', 'picture', 'clock', 'shelf', 'banner', 'starMobile'] },
  { title: '公主和魔法', ids: ['throne', 'tent', 'castle', 'magicWand'] },
  { title: '玩具和零食', ids: ['candyJar', 'cake', 'rubik', 'bear', 'balloons', 'telescope', 'skateboard', 'rockinghorse'] },
  { title: '院子外面', ids: ['tree', 'flowers', 'lantern', 'fence', 'mailbox', 'slide', 'swings'] },
];

function renderDrawer() {
  drawer.innerHTML = '';
  for (const g of GROUPS) {
    const head = document.createElement('div');
    head.className = 'group-head';
    head.textContent = g.title;
    drawer.appendChild(head);

    for (const id of g.ids) {
      const item = ITEM_MAP[id];
      if (!item) continue;
      const owned = state.unlocked.includes(id);
      const el = document.createElement('button');
      el.className = 'item' + (owned ? '' : ' locked') + (pickedItem === id ? ' picked' : '');
      el.innerHTML = `<span class="emo">${item.emo}</span><span class="nm">${item.name}</span>` +
        (owned ? '' : `<span class="price-tag">${item.star || 0}⭐</span>`);
      el.addEventListener('click', () => onPickItem(item, el));
      drawer.appendChild(el);
    }
  }
}

function onPickItem(item, el) {
  play('click');
  if (!state.unlocked.includes(item.id)) {
    const need = item.star || 0;
    const have = state.stars;
    toast(`「${item.name}」还没解锁，需要 ${need}⭐（你有 ${have}⭐）`);
    openUnlockPanel(item.id);
    return;
  }
  if (pickedItem === item.id) { cancelGhost(); return; }

  pickedItem = item.id;
  $$('.item').forEach(e => e.classList.remove('picked'));
  el.classList.add('picked');
  world.startGhost(item.id);

  if (!isTouch()) {
    const r = world.updateGhost(innerWidth / 2, innerHeight * 0.56);
    pendingDrop = r.slot ? { slot: r.slot } : null;
  }
  toast(item.mount === 'wall' ? '走到墙边，点一下墙上就挂好了' : '点地面放下 · 再点一次就取消');
}

function cancelGhost() {
  pickedItem = null;
  pendingDrop = null;
  world.endGhost();
  $$('.item').forEach(e => e.classList.remove('picked'));
  stage.style.cursor = 'grab';
}

const isTouch = () => matchMedia('(hover: none)').matches;
const stage = $('#stage');

/* ---------- 3D 上的指针操作 ---------- */
stage.addEventListener('pointermove', e => {
  if (moving) { updateMove(e.clientX, e.clientY); return; }
  if (!world.state.ghost) return;
  const r = world.updateGhost(e.clientX, e.clientY);
  pendingDrop = r.slot ? { slot: r.slot } : null;
  stage.style.cursor = r.valid ? 'copy' : 'not-allowed';
});

stage.addEventListener('pointerdown', e => {
  if (moving) return;
  if (world.state.ghost) {
    dragStart = { x: e.clientX, y: e.clientY };
    return;
  }
  startHold(e);
});

stage.addEventListener('pointerup', e => {
  clearTimeout(holdTimer);
  holdTimer = null;

  // 长按拖动结束 → 落位
  if (moving) {
    if (e) updateMove(e.clientX, e.clientY);
    finishMove();
    return;
  }

  if (world.state.ghost && dragStart) {
    const moved = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
    dragStart = null;
    if (moved > 14) return;          // 是在转视角，不放置
    if (dropHere(e.clientX, e.clientY) === false) {
      // 真人鼠标自由摆放失败时，用自动找位兜底
      tryAutoDrop();
    }
  }
});

// 兜底：指针事件可能被代理吞掉，用 stage 上的 click 做轻点自动落位
function tryAutoDrop() {
  const gh = world.state.ghost;
  if (!gh) return;
  let spot = null;
  if (gh.item.mount === 'wall') {
    spot = world.autoWallSpot();
    if (!spot) { toast('墙上没有空位啦'); return; }
  } else {
    spot = world.autoSpot();
  }
  if (!spot) return;
  if (dropHere(spot, { direct: true }) === false) {
    toast('这里放不下，换个地方～');
  }
}
stage.addEventListener('click', e => {
  if (moving) { finishMove(); return; }
  if (!world.state.ghost) return;
  tryAutoDrop();
});

// 右键只用来取消当前操作，不再删除物件
stage.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (world.state.ghost) cancelGhost();
  deselect();
});

function startHold(e) {
  const rec = recAt(e);
  if (!rec) return;
  holdTimer = setTimeout(() => beginMove(rec, e), 320);
}

/* ---------- 长按拖动：把已放好的物件换个位置 ---------- */
let moving = null;        // { rec, slot }
let justMoved = false;    // 刚拖完，忽略紧随其后的 click 选中

function beginMove(rec, e) {
  if (!rec || moving) return;
  moving = { rec, slot: { ...rec.slot } };
  // 从 world 的清单里摘掉这条记录（拖到新位置后再加回，避免重复占位）
  const wi = world.state.placed.indexOf(rec);
  if (wi >= 0) world.state.placed.splice(wi, 1);
  // 同时从存档里摘掉这条记录，避免拖到新位置时重复
  const i = state.placed.findIndex(p => p.id === rec.id && sameSlot(p.slot, rec.slot));
  if (i >= 0) state.placed.splice(i, 1);
  deselect();
  world.controls.enabled = false;      // 拖物件时别让视角跟着转
  world.startMoveGhost(rec);
  play('pop');
  stage.style.cursor = 'grabbing';
  toast('拖到想放的地方，松手就好');
  if (e) updateMove(e.clientX, e.clientY);
}

function updateMove(cx, cy) {
  if (!moving || !world.state.ghost) return;
  // 有些输入环境（触控板/辅助工具）给的坐标无效，退回画面中心，保证拖动能继续
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || (!cx && !cy)) {
    cx = innerWidth / 2;
    cy = innerHeight / 2;
  }
  world.updateGhost(cx, cy);
}

function finishMove() {
  if (!moving) return;
  const rec = moving.rec;
  moving = null;
  justMoved = true;
  world.controls.enabled = true;
  stage.style.cursor = 'grab';

  let slot = null;
  const gh = world.state.ghost;
  if (gh && gh.mesh && gh.mesh.visible) {
    if (rec.slot.kind === 'wall') {
      const u = rec.slot.wall === 'back' ? gh.mesh.position.x : gh.mesh.position.z;
      slot = {
        kind: 'wall',
        wall: rec.slot.wall,
        u: Math.max(-2.0, Math.min(2.0, u)),
        y: Math.max(0.55, Math.min(2.3, gh.mesh.position.y)),
      };
    } else {
      const limX = ROOM.W / 2 + 1.6;      // 允许放到院子里一点点
      const limZ = ROOM.D / 2 + 1.6;
      slot = {
        kind: 'floor',
        x: Math.max(-limX, Math.min(limX, gh.mesh.position.x)),
        z: Math.max(-limZ, Math.min(limZ, gh.mesh.position.z)),
        rot: rec.slot.rot,
      };
    }
  }

  const moved = world.endMoveGhost(slot);
  if (!moved) return;

  // 拖到别人占着的地方 → 放回原位，不叠
  if (slot && world.spotTaken(rec.item, slot, moved)) {
    world.setRecordRotation(moved, (rec.slot?.rot || 0) * 180 / Math.PI);
    state.placed.push({ id: moved.id, slot: moved.slot });
    save(state);
    toast('这里已经有东西啦，换个位置～');
    return;
  }

  state.placed.push({ id: moved.id, slot: moved.slot });
  save(state);
  play('click');
}

function cancelMove() {
  if (!moving) return;
  const rec = moving.rec;
  moving = null;
  world.controls.enabled = true;
  stage.style.cursor = 'grab';
  world.endMoveGhost(rec.slot);
  if (!world.state.placed.includes(rec)) world.state.placed.push(rec);
  state.placed.push({ id: rec.id, slot: rec.slot });
  save(state);
}

stage.addEventListener('pointercancel', () => {
  clearTimeout(holdTimer);
  holdTimer = null;
  cancelMove();
});
stage.addEventListener('pointerleave', () => {
  clearTimeout(holdTimer);
  holdTimer = null;
});

function dropHere(cx, cy, opt) {
  const gh = world.state.ghost;
  if (!gh) return false;

  // opt.direct = true 时第一参数直接就是一个槽位对象
  const direct = opt && opt.direct;
  let r;
  if (direct) {
    // 自动找位给的点也要按同一套规则验一遍，别绕过占用检查
    r = { valid: !world.spotTaken(gh.item, cx, null), slot: { ...cx } };
  } else {
    r = world.updateGhost(cy === undefined ? NaN : cx, cy);
  }
  if (!r.slot || !r.valid) return false;

  const item = gh.item;
  // 放置不花钱：解锁是一次性买的，摆多少次都免费
  try {
    world.placeItem(item.id, r.slot);
    state.placed.push({ id: item.id, slot: r.slot });
  } catch (err) {
    return false;
  }
  play('pop');
  cancelGhost();
  renderDrawer();
  checkRoomFull();
  save(state);
  return true;
}

/* ---------- 选中物件 → 可旋转 ---------- */
let selectedRec = null;

function selectRec(rec) {
  if (selectedRec === rec) return;
  deselect();
  selectedRec = rec;
  if (!rec) return;
  // 脚下画个圈，表示"这个被选中了"
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.33, 40),
    new THREE.MeshBasicMaterial({ color: 0x3aa7e0, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(rec.mesh.position);
  ring.position.y = 0.012;
  ring.renderOrder = 3;
  world.scene.add(ring);
  rec._ring = ring;
  showRotateBar(true);
}

function deselect() {
  if (selectedRec && selectedRec._ring) {
    world.scene.remove(selectedRec._ring);
    selectedRec._ring.geometry.dispose();
    selectedRec._ring.material.dispose();
    selectedRec._ring = null;
  }
  selectedRec = null;
  showRotateBar(false);
}

function showRotateBar(on) {
  const bar = document.getElementById('rotateBar');
  if (!bar) return;
  bar.classList.toggle('open', !!on);
}

function rotateSelected(deg) {
  if (!selectedRec) return;
  if (selectedRec.slot.kind !== 'floor') {
    toast('挂在墙上的东西不能转哦');
    return;
  }
  world.rotateRecord(selectedRec, deg);
  if (selectedRec._ring) selectedRec._ring.position.copy(selectedRec.mesh.position);
  play('click');
  save(state);
}

// 点空白处取消选中；点物件选中它；点小女孩她会回应你
stage.addEventListener('pointerdown', e => {
  if (moving) return;
  if (world.state.ghost) return;
  if (e.button !== 0) return;
  if (hitGirl(e)) {
    girlRoam.pet();
    play('pop');
    deselect();
    return;
  }
  const rec = recAt(e);
  selectRec(rec);
});

// 兜底：某些环境下 click 的坐标不可靠（恒为 0,0），用它也能选中物件
stage.addEventListener('click', e => {
  if (moving || justMoved) { justMoved = false; return; }
  if (world.state.ghost) return;
  if (e.clientX || e.clientY) {
    // 坐标正常但没命中物件时，看看是不是点到了小女孩
    if (!recAt(e) && hitGirl(e)) { girlRoam.pet(); play('pop'); deselect(); }
    return;
  }
  const p = world.pointerToWorld(innerWidth / 2, innerHeight / 2);
  if (!p) return;
  let best = null, bestD = 1e9;
  for (const child of world.placedRoot.children) {
    const rec = child.userData.record;
    if (!rec) continue;
    const d = (child.position.x - p.x) ** 2 + (child.position.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = rec; }
  }
  selectRec(bestD < 4 ? best : null);
});

// 只把一次轻点空地解释为移动，拖视角、双指缩放和摆家具都优先。
let floorTap = null;
stage.addEventListener('pointerdown', e => {
  floorTap = null;
  if (!e.isPrimary || e.button !== 0 || moving || world.state.ghost || recAt(e) || hitGirl(e)) return;
  floorTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
stage.addEventListener('pointermove', e => {
  if (floorTap && Math.hypot(e.clientX - floorTap.x, e.clientY - floorTap.y) > 8) floorTap = null;
});
stage.addEventListener('pointercancel', () => { floorTap = null; });
stage.addEventListener('pointerup', e => {
  const tap = floorTap;
  floorTap = null;
  if (!tap || tap.id !== e.pointerId || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) return;
  const point = world.pointerToWorld(e.clientX, e.clientY);
  if (point && world.isInsideRoom(point.x, point.z)) girlRoam.runTo(point.x, point.z);
});

// 键盘：← → 转 45°，Delete/Backspace 收起
addEventListener('keydown', e => {
  if (!selectedRec) return;
  if (e.key === 'ArrowLeft') { rotateSelected(-45); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { rotateSelected(45); e.preventDefault(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { removeRec(selectedRec); deselect(); e.preventDefault(); }
  else if (e.key === 'Escape') { deselect(); }
});

// 旋转条按钮
$('#btnRotL').addEventListener('click', () => rotateSelected(-45));
$('#btnRotR').addEventListener('click', () => rotateSelected(45));
$('#btnRotDel').addEventListener('click', () => { if (selectedRec) { removeRec(selectedRec); deselect(); } });

/* ---------- 收起来 ---------- */
let holdTimer = null;

let lastHoldRec = null;

function recAt(e) {
  const ndc = new THREE.Vector2(
    (e.clientX / innerWidth) * 2 - 1,
    -(e.clientY / innerHeight) * 2 + 1
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, world.camera);
  const hits = ray.intersectObjects(world.placedRoot.children, true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.record) o = o.parent;
    if (o?.userData.record) return o.userData.record;
  }
  return null;
}

/* 点没点中小女孩 */
function hitGirl(e) {
  const ndc = new THREE.Vector2(
    (e.clientX / innerWidth) * 2 - 1,
    -(e.clientY / innerHeight) * 2 + 1
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, world.camera);
  const hits = ray.intersectObject(world.girl.group, true);
  return hits.length > 0;
}

function removeRec(rec) {
  lastHoldRec = rec;
  if (selectedRec === rec) deselect();
  world.removeRecord(rec);          // 摘掉 3D 网格 + world 自己的占位清单

  /* 再摘掉存档记录。world 的清单只服务碰撞/吸附判定，
     和存档是两个独立数组，必须各自删一次 ——
     以前这里只删 world 那边，存档没动，于是「删了刷新又回来」。 */
  let i = state.placed.findIndex(p => p.id === rec.id && sameSlot(p.slot, rec.slot));
  if (i < 0) i = state.placed.findIndex(p => p.id === rec.id);
  if (i >= 0) state.placed.splice(i, 1);

  play('pop');
  toast(`把「${rec.item.name}」收起来啦`);
  save(state);
}

function sameSlot(a, b) {
  if (!a || !b) return false;
  return a.kind === b.kind && a.x === b.x && a.z === b.z && a.u === b.u && a.y === b.y && a.wall === b.wall;
}

/* ---------- 小屋热闹奖励 ---------- */
let fullChecked = false;
function checkRoomFull() {
  if (fullChecked) return;
  if (state.placed.length >= 14) {
    fullChecked = true;
    addStars(1);
    toast('小屋好热闹！送你一颗星星 ⭐');
  }
}

/* ============================================================
   ② 小卖部
   ============================================================ */
const shop = {
  guest: null,
  good: null,
  picked: null,
  phase: 'asking',
  changeQ: null,
};

const unlockedGoods = () => GOODS.filter(g => state.shelves.includes(g.id));

/* 贵的商品出现频率高一点：星星攒得快，题也练得多 */
function weightFor(list) {
  const total = list.reduce((a, b) => a + b.price, 0);
  let r = Math.random() * total;
  for (const g of list) {
    r -= g.price;
    if (r <= 0) return g;
  }
  return list[list.length - 1];
}

function startShopRound() {
  if (!$('#panel-shop').classList.contains('active')) return;
  if (shop.phase === 'done' || !shop.good) newRound();
}

function newRound() {
  shop.guest = GUESTS[Math.floor(Math.random() * GUESTS.length)];
  shop.good = weightFor(unlockedGoods());
  shop.picked = null;
  shop.phase = 'asking';
  shop.changeQ = null;
  shop.qLocked = false;
  removeAnswerPanel();
  renderShop();
}

function renderShop() {
  const g = shop.good;
  $('#guestFace').textContent = shop.guest.face;
  $('#guestName').textContent = shop.guest.name;
  $('#guestBubble').textContent = shop.guest.lines[Math.floor(Math.random() * shop.guest.lines.length)];

  $('#questTarget').textContent = `${g.emo} ${g.name}`;

  const hint = $('#questHint');
  hint.className = 'hint';

  if (shop.phase === 'asking') {
    hint.textContent = `客人要的是「${g.name}」，在货架上点它拿给客人 👇`;
  } else if (shop.phase === 'change') {
    hint.className = 'hint warn';
    hint.textContent = `只有一次机会哦，想好再点 ⭐`;
  } else {
    hint.className = 'hint ok';
    hint.textContent = '谢谢光临～ 下一单马上来！';
  }

  renderShelf();
  if (shop.phase === 'change') renderAnswerPanel();
  else if (shop.phase === 'done' && shop.changeQ && shop.changeQ.answered) {
    // 答完这一题了，但先别把面板收掉——留一会儿让她看清哪个是正确答案（绿色）
  } else removeAnswerPanel();
}

function renderShelf() {
  const shelf = $('#shelf');
  shelf.innerHTML = '';
  for (const good of unlockedGoods()) {
    const el = document.createElement('button');
    el.className = 'shelf-item' + (shop.picked === good.id ? ' chosen' : '');
    el.innerHTML = `<span class="emo">${good.emo}</span><span class="nm">${good.name}</span><span class="pr">${good.price} 元</span>`;
    el.addEventListener('click', () => {
      if (shop.phase !== 'asking') return;
      shop.picked = good.id;
      play('pop');
      takeGood(good);
    });
    shelf.appendChild(el);
  }
  for (const good of GOODS.filter(g => !state.shelves.includes(g.id))) {
    const el = document.createElement('button');
    el.className = 'shelf-item sold-out';
    el.innerHTML = `<span class="emo">${good.emo}</span><span class="nm">${good.name}</span><span class="pr">未进货</span>`;
    el.addEventListener('click', () => toast('点右上角「🍭 进货架」才能卖这个哦'));
    shelf.appendChild(el);
  }
}

/* ---------- 拿货即结算：点对货架 → 出题 ---------- */
function takeGood(good) {
  if (good.id !== shop.good.id) {
    toast(`客人要的是「${shop.good.name}」哦，再看看～`);
    flashWarn();
    shop.picked = null;
    renderShop();
    return;
  }
  shop.picked = good.id;

  state.sold += 1;
  save(state);

  // 每卖出一单都要答一道题（按家长设置抽题型）
  shop.phase = 'change';
  shop.changeQ = nextQuestion();
  shop.qLocked = false;
  renderShop();
}

function flashWarn() {
  const card = $('#questCard');
  card.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' },
     { transform: 'translateX(7px)' }, { transform: 'translateX(0)' }],
    { duration: 260, easing: 'ease-in-out' }
  );
}

/* ---------- 题目面板：加减法 / 拼音 / 英语单词 ---------- */
function renderAnswerPanel() {
  let panel = $('#answerPanel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'answerPanel';
    $('#shelf').parentElement.insertBefore(panel, $('#shelf'));
  }
  panel.innerHTML = '';
  const q = shop.changeQ;

  // 题干（数学题是算式，拼音/单词题是问句）
  const title = document.createElement('div');
  title.className = 'q-title';
  title.textContent = q.text;
  panel.appendChild(title);

  // 朗读按钮：拼音题读汉字；英语题只在「看图猜词」时读中文，绝不念答案
  const speakBtn = buildSpeakButton(q);
  if (speakBtn) {
    const wrap = document.createElement('div');
    wrap.className = 'q-speak-row';
    wrap.appendChild(speakBtn);
    panel.appendChild(wrap);
  }

  const row = document.createElement('div');
  row.className = 'q-options';
  for (const opt of q.options) {
    const b = document.createElement('button');
    b.className = 'answer-btn';
    b.textContent = opt;
    b.addEventListener('click', () => answerQuestion(opt));
    // 英语题：选项左边带一个 🔊 小图标，点了单独听这个词怎么读（点选项本体才是选答案）
    if (q.kind === 'word') {
      const ico = buildSpeakIcon(opt);
      if (ico) {
        b.classList.add('has-ico');
        const cw = document.createElement('span');
        cw.className = 'answer-cell';
        cw.appendChild(ico);
        cw.appendChild(b);
        row.appendChild(cw);
        continue;
      }
    }
    row.appendChild(b);
  }
  panel.appendChild(row);
  panel.style.display = 'block';
}

/* 按题型造一个「🔊 听一听」按钮；不支持的题型返回 null */
function buildSpeakButton(q) {
  if (!q || !q.kind) return null;
  let onClick = null;
  let label = '';

  if (q.kind === 'pinyin' && q.speak && q.speak.han) {
    const han = q.speak.han;
    const py = q.speak.py;
    label = '🔊 听一听';
    onClick = () => speakHan(han, py);
  } else if (q.kind === 'word') {
    // 英语题：题目是「🌷 用英语怎么说？」时只看到图，孩子可能不知道中文叫什么，
    // 这时念中文帮她一把；题目已经是「『花』的英语是？」时题干就有中文，不必再念。
    // 两种情况都绝不念英文，否则等于直接报答案。
    const en = (q.speak && q.speak.en) || q.correct;
    const cn = q.speak && q.speak.cn;
    if (!/^[a-zA-Z ]+$/.test(en || '')) return null;
    if (!cn || !q.speak || !q.speak.byEmo) return null;
    label = '🔊 这是什么';
    onClick = () => speakHan(cn);
  } else {
    return null;
  }

  const isEn = q.kind === 'word';
  const b = document.createElement('button');
  b.className = 'speak-btn';
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const ok = onClick();
    if (!ok) {
      toast(isEn
        ? '这台电脑还没有英文语音，装一个就能听啦'
        : '这台电脑还没有中文语音，装一个就能听啦');
      return;
    }
    b.classList.add('speaking');
    setTimeout(() => b.classList.remove('speaking'), 620);
  });
  return b;
}

/* 英语选项旁边的 🔊 小图标：点它只读这个词，不会选中答案 */
function buildSpeakIcon(word) {
  if (!/^[a-zA-Z ]+$/.test(word || '')) return null;
  const ico = document.createElement('button');
  ico.className = 'speak-ico';
  ico.type = 'button';
  ico.title = '点一下听发音';
  ico.setAttribute('aria-label', '听 ' + word + ' 怎么读');
  ico.textContent = '🔊';
  ico.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const ok = speakWordOnly(word);
    if (!ok) {
      toast('这个单词还没有发音，试试别的？');
      return;
    }
    ico.classList.add('speaking');
    setTimeout(() => ico.classList.remove('speaking'), 620);
  });
  return ico;
}

function removeAnswerPanel() {
  const panel = $('#answerPanel');
  if (panel) panel.style.display = 'none';
}

/* 只点一次：点了就定论。答对拿星星，答错直接跳到下一题（不给逐个试的机会）。 */
function answerQuestion(opt) {
  const q = shop.changeQ;
  if (!q || q.answered) return;
  q.answered = true;
  lockAnswerPanel(opt);

  if (opt === q.correct) {
    state.answered = (state.answered || 0) + 1;
    // 答对了，把正确的英文/汉字读一遍，让她听见「原来这样念」
    if (q.kind === 'word' && q.speak && q.speak.en) speakEn(q.speak.en, q.speak.cn);
    else if (q.kind === 'pinyin' && q.speak && q.speak.han) speakHan(q.speak.han, q.speak.py);
    toast('答对啦！⭐');
    finishRound(1);
  } else {
    play('pop');
    flashWarn();
    // 答错也把正确答案念一遍 —— 一次没对，但要让她记住
    if (q.kind === 'word' && q.speak && q.speak.en) speakEn(q.speak.en, q.speak.cn);
    else if (q.kind === 'pinyin' && q.speak && q.speak.han) speakHan(q.speak.han, q.speak.py);
    toast(`答对的是「${q.correct}」，下一题～`);
    finishRound(0);
  }
}

/* 锁定选项：点完就把所有按钮禁用，选错的标红、正确的标绿，然后不再响应点击 */
function lockAnswerPanel(picked) {
  const q = shop.changeQ;
  const panel = $('#answerPanel');
  if (!panel) return;
  const btns = panel.querySelectorAll('.answer-btn');
  btns.forEach(b => {
    b.disabled = true;
    b.classList.add('locked');
    if (b.textContent === q.correct) b.classList.add('is-right');
    else if (b.textContent === picked) b.classList.add('is-wrong');
  });
  panel.querySelectorAll('.speak-ico').forEach(i => { i.disabled = true; });
}

function finishRound(gotStar) {
  shop.phase = 'done';
  if (gotStar) addStars(1);
  renderShop();
  save(state);
  // 答错时要多留一会儿，让她看清正确答案（绿色的那个）
  setTimeout(() => {
    if ($('#panel-shop').classList.contains('active')) newRound();
  }, gotStar ? 1300 : 2600);
}

/* ---------- 进货架（用星星换） ---------- */
function renderStore() {
  const grid = $('#storeGrid');
  grid.innerHTML = '';
  for (const g of GOODS) {
    const owned = state.shelves.includes(g.id);
    const cost = g.unlock;
    const el = document.createElement('div');
    el.className = 'store-card' + (owned ? ' owned' : '');
    el.innerHTML = `
      <span class="emo">${g.emo}</span>
      <span class="nm">${g.name}</span>
      <span class="ds">每份卖 ${g.price} 枚</span>
      ${owned
        ? '<span class="tag">✅ 已进货</span>'
        : `<button ${state.stars < cost ? 'disabled' : ''}>⭐ ${cost} 进货</button>`}
    `;
    if (!owned) el.querySelector('button').addEventListener('click', () => buyShelf(g, cost));
    grid.appendChild(el);
  }
}

function buyShelf(good, cost) {
  if (state.stars < cost) { toast(`还差 ${cost - state.stars} ⭐ 哦～`); return; }
  if (!spendStars(cost)) return;
  state.shelves.push(good.id);
  play('star');
  toast(`进货成功！现在可以卖「${good.name}」了`);
  renderStore();
  renderShop();
  renderDrawer();
  save(state);
}

$('#btnStore').addEventListener('click', () => { renderStore(); $('#modalStore').classList.add('open'); play('click'); });
$('#btnShelf').addEventListener('click', () => { renderStore(); $('#modalStore').classList.add('open'); play('click'); });
$('#btnCloseStore').addEventListener('click', () => $('#modalStore').classList.remove('open'));

/* ============================================================
   ③ 画画
   ============================================================ */
const paintCanvas = $('#paintCanvas');
const painter = initPaint(paintCanvas, { onStart: () => play('click') });
let currentColor = COLORS[0];

function renderPalette() {
  const pal = $('#palette');
  pal.innerHTML = '';
  COLORS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'swatch' + (i === 0 ? ' active' : '');
    b.style.setProperty('--c', c);
    b.addEventListener('click', () => {
      currentColor = c;
      painter.setColor(c);
      $$('.swatch').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      $('#brushPreview').style.background = c;
      $('#toolPen').classList.add('active');
      $('#toolEraser').classList.remove('active');
      play('click');
    });
    pal.appendChild(b);
  });
  $('#brushPreview').style.background = COLORS[0];
}

$('#brushSize').addEventListener('input', e => {
  const v = +e.target.value;
  painter.setBrush(v);
  $('#brushPreview').style.transform = `scale(${Math.max(0.32, v / 34)})`;
});
$('#toolPen').addEventListener('click', () => {
  painter.setTool('pen');
  painter.setColor(currentColor);
  $('#toolPen').classList.add('active');
  $('#toolEraser').classList.remove('active');
});
$('#toolEraser').addEventListener('click', () => {
  painter.setTool('eraser');
  $('#toolEraser').classList.add('active');
  $('#toolPen').classList.remove('active');
});
$('#btnClearCanvas').addEventListener('click', () => { painter.clear(); play('pop'); });
$$('.swatch-bg').forEach(b => b.addEventListener('click', () => {
  painter.setBg(b.dataset.bg);
  $$('.swatch-bg').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
}));

$('#btnHangUp').addEventListener('click', () => {
  const artCount = state.placed.filter(p => p.id === 'artwork').length;
  if (artCount >= 8) { toast('墙上挂满啦，长按旧画可以收起来'); return; }

  const url = painter.exportDataUrl();
  const slot = nextArtSlot();
  world.placeArtwork(url, slot);
  state.placed.push({ id: 'artwork', slot });
  state.artworks.push(url);
  addStars(1);
  toast('画好咯！挂到墙上啦 🖼️');
  painter.clear();
  save(state);
});

function nextArtSlot() {
  const used = state.placed.filter(p => p.id === 'artwork').map(p => p.slot);
  const cands = [
    { kind: 'wall', wall: 'back', u: -1.5, y: 1.55 },
    { kind: 'wall', wall: 'back', u: -0.72, y: 1.55 },
    { kind: 'wall', wall: 'back', u: 0, y: 1.55 },
    { kind: 'wall', wall: 'back', u: 0.72, y: 1.55 },
    { kind: 'wall', wall: 'back', u: 1.5, y: 1.55 },
    { kind: 'wall', wall: 'back', u: -1.1, y: 0.85 },
    { kind: 'wall', wall: 'back', u: 0, y: 0.85 },
    { kind: 'wall', wall: 'back', u: 1.1, y: 0.85 },
  ];
  const free = cands.find(c => !used.some(u => u && u.wall === c.wall && Math.abs(u.u - c.u) < 0.5 && Math.abs(u.y - c.y) < 0.45));
  return free || cands[0];
}

/* ============================================================
   解锁家具
   ============================================================ */
function openUnlockPanel(itemId) {
  const item = ITEM_MAP[itemId];
  if (!item) return;
  renderUnlockPanel(item);
  $('#modalUnlock').classList.add('open');
  play('click');
}

function renderUnlockPanel(item) {
  const body = $('#unlockBody');
  const need = item.star || 0;
  const have = state.stars;
  const enough = have >= need;
  body.innerHTML = `
    <div class="unlock-hero"><span class="unlock-emo">${item.emo}</span></div>
    <div class="unlock-name">${item.name}</div>
    <div class="unlock-cost">需要 <b>${need} ⭐</b></div>
    <div class="unlock-have">你现在有 <b>${have} ⭐</b></div>
    <div class="unlock-act">
      ${enough
        ? `<button class="big-btn" id="btnDoUnlock">🔓 解锁（${need}⭐）</button>`
        : `<div class="unlock-tip">还差 ${need - have} ⭐，再去小卖部答对 ${need - have} 道题吧～</div>`}
    </div>
  `;
  const btn = $('#btnDoUnlock');
  if (btn) {
    btn.addEventListener('click', () => {
      if (!spendStars(need)) return;
      if (!state.unlocked.includes(item.id)) state.unlocked.push(item.id);
      save(state);
      play('star');
      toast(`解锁啦！现在可以摆「${item.name}」了 🎉`);
      flyText('🔓', innerWidth / 2, innerHeight * 0.4, '#3aa7e0');
      renderDrawer();
      $('#modalUnlock').classList.remove('open');
    });
  }
}

$('#btnCloseUnlock').addEventListener('click', () => $('#modalUnlock').classList.remove('open'));
$('#modalUnlock').addEventListener('click', e => { if (e.target.id === 'modalUnlock') $('#modalUnlock').classList.remove('open'); });

/* ============================================================
   🏠 升级小屋（花星星把房间变大）
   ============================================================ */
function openLevelPanel() {
  renderLevelPanel();
  $('#modalLevel').classList.add('open');
  play('click');
}

/* 房间缩小/放大时，把跑出墙外的家具拉回屋里，免得看不见 */
function clampPlacedToRoom() {
  let changed = false;
  for (const rec of world.placedRoot.children) {
    const r = rec.userData?.record;
    if (!r || r.slot.kind !== 'floor') continue;
    const limX = ROOM.W / 2 - 0.2;
    const limZ = ROOM.D / 2 - 0.2;
    const nx = Math.max(-limX, Math.min(limX, r.mesh.position.x));
    const nz = Math.max(-limZ, Math.min(limZ, r.mesh.position.z));
    if (Math.abs(nx - r.mesh.position.x) > 1e-4 || Math.abs(nz - r.mesh.position.z) > 1e-4) {
      r.mesh.position.x = nx;
      r.mesh.position.z = nz;
      r.slot.x = nx;
      r.slot.z = nz;
      changed = true;
    }
  }
  if (changed) save(state);
}

function renderLevelPanel() {
  const body = $('#levelBody');
  if (!body) return;
  const info = levelInfo(state.level);
  const have = state.stars;
  const maxed = !info.next;
  const enough = !maxed && have >= info.next.cost;

  body.innerHTML = `
    <div class="lv-hero"><span class="lv-emo">🏠</span><span class="lv-badge">Lv.${info.level}</span></div>
    <div class="lv-name">我的小屋</div>
    <div class="lv-now">
      现在 <b>${info.W} × ${info.D}</b> 米，原来 <b>${info.ratio} 倍</b>大
    </div>
    ${maxed ? `<div class="lv-tip">已经是最大的房子啦，住得下好多好多东西 🎉</div>` : `
      <div class="lv-next">
        <div class="lv-next-row"><span>升到 Lv.${info.next.level}</span><span class="lv-grow">+${Math.round((info.next.W * info.next.D) / (info.W * info.D) * 100 - 100)}% 空间</span></div>
        <div class="lv-bars">
          <div class="lv-bar"><i style="width:${Math.min(100, (info.W / 8) * 100)}%"></i><span>现在 ${info.W} 米宽</span></div>
          <div class="lv-bar"><i style="width:${Math.min(100, (info.next.W / 8) * 100)}%" class="ghost"></i><span>升级后 ${info.next.W} 米宽</span></div>
        </div>
        <div class="lv-cost">需要 <b>${info.next.cost} ⭐</b>　你现在有 <b>${have} ⭐</b></div>
      </div>
      <div class="unlock-act">
        ${enough
          ? `<button class="big-btn" id="btnDoLevel">🏠 升级（${info.next.cost}⭐）</button>`
          : `<div class="unlock-tip">还差 ${info.next.cost - have} ⭐，再去小卖部答对 ${info.next.cost - have} 道题吧～</div>`}
      </div>
    `}
  `;

  const btn = $('#btnDoLevel');
  if (btn) btn.addEventListener('click', () => levelUpNow());
}

function levelUpNow() {
  const r = doLevelUp(state);
  if (!r.ok) {
    if (r.reason === 'max') toast('已经最大的房子啦 🎉');
    else toast(`还差 ${r.need} ⭐ 才能升级～`);
    return;
  }
  const grew = world.setRoomSize(state.level);
  if (grew) clampPlacedToRoom();
  renderHud({ star: true });
  renderLevelPanel();
  renderDrawer();
  play('star');
  toast(`升级啦！小屋变成 Lv.${state.level}，房子变大了 🎉`);
  flyText('🏠 Lv.' + state.level, innerWidth / 2, innerHeight * 0.34, '#3aa7e0');
  $('#modalLevel').classList.remove('open');
  save(state);
}

$('#btnUpgrade').addEventListener('click', openLevelPanel);
$('#btnCloseLevel').addEventListener('click', () => $('#modalLevel').classList.remove('open'));
$('#modalLevel').addEventListener('click', e => { if (e.target.id === 'modalLevel') $('#modalLevel').classList.remove('open'); });

/* ============================================================
   家长设置
   ============================================================ */
function bindParentPanel() {
  // 题型开关
  $$('#modalParent input[data-type]').forEach(cb => {
    cb.addEventListener('change', () => {
      settings.types[cb.dataset.type] = cb.checked;
      const on = Object.keys(settings.types).filter(k => settings.types[k]);
      if (on.length === 0) {
        cb.checked = true;
        settings.types[cb.dataset.type] = true;
        toast('至少要留一种题型哦');
        return;
      }
      saveSettings(settings);
    });
  });

  // 难度
  $$('#modalParent input[name="plevel"]').forEach(rd => {
    rd.addEventListener('change', () => {
      if (!rd.checked) return;
      settings.level = rd.value;
      saveSettings(settings);
    });
  });

  // 题库
  $('#btnPickBank').addEventListener('click', () => $('#bankFile').click());
  $('#bankFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseBankFile(f.name, String(reader.result || ''));
      if (res.items.length) {
        saveBank({ name: f.name, items: res.items, at: Date.now() });
        bank = loadBank();
        settings.customBank = true;
        saveSettings(settings);
        const el = $('#useBank');
        if (el) el.checked = true;
        play('star');
        toast(`题库导入成功：${res.items.length} 道题`);
      } else {
        play('pop');
        toast('没读到题目，检查一下格式吧');
      }
      renderBankInfo(res);
      e.target.value = '';
    };
    reader.readAsText(f, 'utf-8');
  });

  $('#useBank').addEventListener('change', e => {
    if (e.target.checked && !(bank && bank.items && bank.items.length)) {
      e.target.checked = false;
      toast('还没有题库，先选一个文件吧');
      return;
    }
    settings.customBank = e.target.checked;
    saveSettings(settings);
  });

  $('#btnClearBank').addEventListener('click', () => {
    clearBank();
    bank = loadBank();
    settings.customBank = false;
    saveSettings(settings);
    const el = $('#useBank');
    if (el) el.checked = false;
    $('#bankInfo').textContent = '题库已清空，现在用游戏自带的题目。';
    toast('题库已清空');
  });

  // 招牌上的名字
  $('#signName').addEventListener('input', () => {
    const v = $('#signName').value;
    state.sign = v;
    world.setSignText(v.trim());
    save(state);
  });
  $('#signName').addEventListener('blur', () => {
    if (!String(state.sign || '').trim()) {
      state.sign = DEFAULT_SIGN;
      $('#signName').value = DEFAULT_SIGN;
      world.setSignText(DEFAULT_SIGN);
      save(state);
      toast('名字不能空着，先写「' + DEFAULT_SIGN + '」啦');
    }
  });
  $('#btnSignReset').addEventListener('click', () => {
    state.sign = DEFAULT_SIGN;
    $('#signName').value = DEFAULT_SIGN;
    world.setSignText(DEFAULT_SIGN);
    save(state);
    toast('招牌换回来了');
  });

  // 进度
  $('#btnResetProgress').addEventListener('click', () => {
    if (!confirm('要把星星、已解锁的家具和小店进度全部清空吗？这一步不能撤销。')) return;
    resetAll();
    location.reload();
  });

  // 初始化小屋：星星、等级、摆放、画作、货架、题型设置、题库，全部回到刚打开时的样子
  $('#btnFactoryReset').addEventListener('click', () => {
    // 先上锁，避免任何 in-flight 的 260ms 防抖存盘之后又把旧状态写回来
    const ok = confirm('【初始化小屋】\n\n星星、小屋等级、摆好的家具、画作、货架、家长设置、上传的题库——全部清空，回到刚打开游戏的样子。\n\n这一步不能撤销，确定吗？');
    if (!ok) return;
    const sure = confirm('真的确定吗？按「确定」就再也找不回来了。');
    if (!sure) return;

    resetEverything();
    // 重新载入一次，让内存里的 state 作废；hash 加标记防止浏览器用缓存
    toast('正在初始化…');
    setTimeout(() => {
      location.replace(location.pathname + '?fresh=' + Date.now());
    }, 450);
  });

  $('#btnParent').addEventListener('click', () => {
    fillParentPanel();
    $('#modalParent').classList.add('open');
    play('click');
  });
  $('#btnCloseParent').addEventListener('click', () => $('#modalParent').classList.remove('open'));
  $('#modalParent').addEventListener('click', e => {
    if (e.target.id === 'modalParent') $('#modalParent').classList.remove('open');
  });
}

function fillParentPanel() {
  $$('#modalParent input[data-type]').forEach(cb => {
    cb.checked = settings.types[cb.dataset.type] !== false;
  });
  $$('#modalParent input[name="plevel"]').forEach(rd => {
    rd.checked = rd.value === (settings.level || 'auto');
  });
  const el = $('#useBank');
  if (el) el.checked = !!settings.customBank;
  $('#signName').value = state.sign == null ? DEFAULT_SIGN : state.sign;
  renderBankInfo(null);
  renderProgressInfo();
  renderVoiceInfo(null);
}

function renderBankInfo(res) {
  const box = $('#bankInfo');
  if (!box) return;
  if (res) {
    const parts = Object.entries(res.counts || {})
      .map(([k, v]) => `${TYPE_CN[k] || k} ${v}`).join(' / ');
    let html = `✅ 读到 <b>${res.items.length}</b> 道题${parts ? `（${parts}）` : ''}`;
    if (res.errors && res.errors.length) {
      html += `<div class="bank-err">有 ${res.errors.length} 行没读懂：<br>` +
        res.errors.slice(0, 5).map(s => `· ${s}`).join('<br>') + '</div>';
    }
    box.innerHTML = html;
    return;
  }
  if (bank && bank.items && bank.items.length) {
    const counts = {};
    for (const it of bank.items) {
      const k = it.kind || it.type || 'other';
      counts[k] = (counts[k] || 0) + 1;
    }
    const parts = Object.entries(counts).map(([k, v]) => `${TYPE_CN[k] || k} ${v}`).join(' / ');
    box.innerHTML = `当前题库：<b>${bank.items.length}</b> 道（${parts}）<br><span class="bank-file">${bank.name || ''}</span>`;
  } else {
    box.textContent = '还没有上传题库，现在用游戏自带的题目。';
  }
}

function renderProgressInfo() {
  const box = $('#progressInfo');
  if (!box) return;
  const unlockedCount = (state.unlocked || []).length;
  box.innerHTML = `
    答对过 <b>${state.answered || 0}</b> 道题<br>
    现有 <b>${state.stars}</b> ⭐（一共花掉 ${state.starsSpent || 0} ⭐）<br>
    小屋 <b>Lv.${state.level || 1}</b>（最高 Lv.${MAX_LEVEL}）<br>
    已解锁 <b>${unlockedCount}</b> 件家具<br>
    小卖部卖出过 <b>${state.sold || 0}</b> 单
  `;
}
/* ---------- 朗读自检 ---------- */
function renderVoiceInfo(note) {
  const box = $('#voiceInfo');
  if (!box) return;
  const r = voiceReport();
  const lines = [];
  if (!r.supported) {
    lines.push('这个浏览器不支持朗读，换 Chrome 或 Edge 试试。');
  } else {
    const enNames = r.list.filter(v => /^en([-_]|$)/i.test(v.lang)).map(v => v.name);
    const zhNames = r.list.filter(v => /^zh([-_]|$)/i.test(v.lang)).map(v => v.name);
    const zhPick = describeVoice('zh');
    const enPick = describeVoice('en');
    lines.push(zhPick
      ? `中文用：<b>${escapeHtml(zhPick.name)}</b>${zhPick.local ? '（本机）' : '（在线）'}，共 ${zhNames.length} 个可选`
      : '<b style="color:#c0553f">没找到中文语音</b>');
    lines.push(enPick
      ? `英文用：<b>${escapeHtml(enPick.name)}</b>${enPick.local ? '（本机）' : '（在线）'}，共 ${enNames.length} 个可选`
      : '<b style="color:#c0553f">没找到英文语音</b>（电脑里只装了中文语音，英文词念不出来）');
    if (r.list.length === 0) lines.push('浏览器还没加载出语音列表，点「试中文」会重新读一次。');
    // 英文走本地音频文件，不走系统语音，这里明确告诉家长
    const sample = 'balloon';
    if (hasWordAudio(sample)) {
      const st = lastWordPlayback();
      const stCn = { 'audio-ok': '本地音频播放正常', 'audio-fail': '本地音频播放失败，已改用系统语音', 'tts': '正在用系统语音（联网语音，可能没声音）', 'idle': '还没试过' }[st] || st;
      lines.push(`英文单词用的是本地音频（共 24 个词），状态：<b>${escapeHtml(stCn)}</b>`);
    } else {
      lines.push('英文单词没有本地音频，只能靠系统语音（Chrome 里是联网语音，可能没声音）。');
    }
  }
  if (note) lines.push(`<span style="color:#b07a2e">${escapeHtml(note)}</span>`);
  box.innerHTML = lines.join('<br>');
}

$('#btnTestZh').addEventListener('click', () => {
  const ok = testSpeak('zh');
  renderVoiceInfo(ok ? '已发出中文测试音，听到了吗？' : '这个浏览器不支持朗读。');
});
$('#btnTestEn').addEventListener('click', () => {
  const ok = testSpeak('en');
  const r = voiceReport();
  renderVoiceInfo(ok
    ? (r.hasEn ? '已发出英文测试音（Hello, this is a test.），听到了吗？' : '没有英文语音，这次是硬念的，可能听不到。')
    : '这个浏览器不支持朗读。');
});

$('#btnHelp').addEventListener('click', () => { $('#modalHelp').classList.add('open'); play('click'); });
$('#btnCloseHelp').addEventListener('click', () => $('#modalHelp').classList.remove('open'));
$('#modalHelp').addEventListener('click', e => { if (e.target.id === 'modalHelp') $('#modalHelp').classList.remove('open'); });
$('#modalStore').addEventListener('click', e => { if (e.target.id === 'modalStore') $('#modalStore').classList.remove('open'); });

$('#btnSound').addEventListener('click', () => {
  const on = !isSoundOn();
  setSound(on);
  setVoiceOn(on);
  if (!on) stopSpeak();
  state.sound = on;
  $('#soundIco').textContent = on ? '🔊' : '🔇';
  save(state);
  if (on) play('click');
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    cancelGhost();
    $$('.modal').forEach(m => m.classList.remove('open'));
  }
});

/* ============================================================
   还原存档
   ============================================================ */
function restoreRoom() {
  world.clearAll();
  const art = state.artworks || [];
  let artIdx = 0;
  const kept = [];
  const seen = new Set();
  const seenArt = new Set();
  for (const p of state.placed) {
    if (p.id === 'artwork') {
      const key = slotKey(p.slot);
      if (seenArt.has(key)) continue;
      seenArt.add(key);
      if (art[artIdx]) { world.placeArtwork(art[artIdx], p.slot); artIdx++; kept.push(p); }
      continue;
    }
    if (!ITEM_MAP[p.id]) continue;
    if (seen.has(p.id + '|' + slotKey(p.slot))) continue;   // 坏存档里的重复记录只摆一次
    if (world.placeItem(p.id, p.slot)) {
      seen.add(p.id + '|' + slotKey(p.slot));
      kept.push(p);   // 放不下的（越界/坏数据）直接丢掉
    }
  }
  if (kept.length !== state.placed.length) {
    /* 必须原地改（先清空再 push），不能整体赋值 state.placed = kept：
       存档数组是 state 模块的持久引用，整体换掉会让外面拿到的旧引用失效。 */
    state.placed.length = 0;
    state.placed.push(...kept);
    save(state);
  }
}

/* 槽位指纹：用来判断两条存档记录是不是同一件同一处 */
function slotKey(s) {
  if (!s) return 'none';
  if (s.kind === 'wall') return `wall/${s.wall}/${r3(s.u)}/${r3(s.y)}`;
  return `floor/${r3(s.x)}/${r3(s.z)}`;
}
const r3 = n => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 'NaN');

/* ============================================================
   每日一题
   - 一天一道，答对给 3 ⭐（比小卖部一单 1⭐ 高，鼓励她每天来）
   - 连续来答每天多送 1 ⭐，最多 5 ⭐ 封顶
   - 同一天刷新页面题目不变（用日期做种子）
   ============================================================ */
function todayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dayDiff(a, b) {
  const parse = s => {
    const [y, m, d] = String(s).split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  };
  return Math.round((parse(b) - parse(a)) / 86400000);
}

/* 同一天固定题目：用小整数哈希当 rng */
function seededRng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function dailyState() {
  if (!state.daily || typeof state.daily !== 'object') {
    state.daily = { day: '', done: false, streak: 0, lastDay: '', question: null, picked: null };
  }
  return state.daily;
}

function isDailyAvailable() {
  const d = dailyState();
  return d.day !== todayKey() || !d.done;
}

function dailyQuestion() {
  const d = dailyState();
  const today = todayKey();
  if (d.day === today && d.question) return d.question;

  const q = nextQuestion({ rng: seededRng('daily-' + today) });
  d.day = today;
  d.question = q;
  d.done = false;
  d.picked = null;
  d.lockedPick = null;
  save(state);
  return q;
}

function dailyReward() {
  const d = dailyState();
  const streak = d.streak || 0;
  return Math.min(3 + streak, 5);   // 3 → 4 → 5，封顶 5
}

function refreshDailyDot() {
  const dot = $('#dailyDot');
  if (!dot) return;
  dot.style.display = isDailyAvailable() ? 'block' : 'none';
}

function bindDaily() {
  $('#btnDaily').addEventListener('click', () => {
    openDaily();
    play('click');
  });
  $('#btnCloseDaily').addEventListener('click', closeDaily);
  $('#modalDaily').addEventListener('click', e => {
    if (e.target.id === 'modalDaily') closeDaily();
  });
  // 点一下飘着的提示就收掉它（今天也不再冒出来）
  const tEl = $('#toast');
  if (tEl) tEl.addEventListener('click', () => { dismissDailyTip(); });
}

function closeDaily() {
  $('#modalDaily').classList.remove('open');
  stopSpeak();
  refreshDailyDot();
}

/* 她点掉了「今天的每日一题在等你」：今天不再提醒（不然每次 F5 又冒出来） */
let dailyTipTimer = null;
function dismissDailyTip() {
  if (dailyTipTimer) { clearTimeout(dailyTipTimer); dailyTipTimer = null; }
  state.dailyTip = todayKey();
  save(state);
  hideToast();
}

/* 今天还没提醒过、也还没答今天的题 → 提醒一次 */
function maybeDailyTip() {
  if (!isDailyAvailable()) return;
  if (state.dailyTip === todayKey()) return;
  state.dailyTip = todayKey();
  save(state);
  toast('今天的每日一题在等你 📅 答对能拿 3 ⭐');
}

function openDaily() {
  renderDaily();
  $('#modalDaily').classList.add('open');
}

function renderDaily() {
  const box = $('#dailyBody');
  const d = dailyState();
  const q = dailyQuestion();
  const streak = d.streak || 0;

  const streakHtml = streak > 0
    ? `<div class="daily-streak">🔥 连续 ${streak} 天</div>`
    : `<div class="daily-streak dim">今天是第 1 天，加油！</div>`;

  if (d.done) {
    const got = d.got || 0;
    if (got > 0) {
      box.innerHTML = `
        <div class="daily-hero">🎉</div>
        <div class="daily-title">今天的题已经答对啦</div>
        <div class="daily-sub">你拿到了 <b>+${got} ⭐</b></div>
        ${streakHtml}
        <p class="daily-tip">明天再来，连续答对能拿更多星星～</p>
        <button class="big-btn" id="btnDailyClose2">好，去玩啦</button>
      `;
    } else {
      // 今天答错了：一次机会用完了，明天再来
      box.innerHTML = `
        <div class="daily-hero">💪</div>
        <div class="daily-title">今天答错啦，明天再来</div>
        <div class="daily-sub">正确答案是 <b>${escapeHtml(q.correct)}</b></div>
        ${streakHtml}
        <p class="daily-tip">一天只有一次机会，想清楚再点哦～</p>
        <button class="big-btn" id="btnDailyClose2">好，知道了</button>
      `;
    }
    $('#btnDailyClose2').addEventListener('click', closeDaily);
    return;
  }

  // 还没答：出题
  const speakBtnHtml = (q.kind === 'pinyin') ? `<button class="speak-btn" id="btnDailySpeak">🔊 听一听</button>`
    : (q.kind === 'word' && q.speak && q.speak.byEmo ? `<button class="speak-btn" id="btnDailySpeak">🔊 这是什么</button>` : '');

  box.innerHTML = `
    <div class="daily-title">今天的题目</div>
    ${streakHtml}
    <div class="q-title">${escapeHtml(q.text)}</div>
    ${speakBtnHtml ? `<div class="q-speak-row">${speakBtnHtml}</div>` : ''}
    <div class="q-options" id="dailyOptions"></div>
    <p class="daily-tip">答对拿 <b>${dailyReward()} ⭐</b>，比小卖部一单多哦</p>
  `;

  const opts = $('#dailyOptions');
  for (const opt of q.options) {
    const b = document.createElement('button');
    b.className = 'answer-btn';
    b.textContent = opt;
    // 只点一次：今天已经点过了，就直接锁死（防止刷新页面重新点）
    if (q.answered || d.lockedPick) {
      b.disabled = true;
      b.classList.add('locked');
      if (opt === q.correct) b.classList.add('is-right');
      else if (opt === d.lockedPick) b.classList.add('is-wrong');
    } else {
      b.addEventListener('click', () => answerDaily(opt));
    }
    if (q.kind === 'word') {
      const ico = buildSpeakIcon(opt);
      if (ico) {
        if (q.answered || d.lockedPick) ico.disabled = true;
        b.classList.add('has-ico');
        const cw = document.createElement('span');
        cw.className = 'answer-cell';
        cw.appendChild(ico);
        cw.appendChild(b);
        opts.appendChild(cw);
        continue;
      }
    }
    opts.appendChild(b);
  }

  const sp = $('#btnDailySpeak');
  if (sp) {
    sp.addEventListener('click', () => {
      // 英语题只念中文（帮孩子认出图是什么），绝不念英文答案
      const isEn = q.kind === 'word';
      const ok = isEn
        ? (q.speak && q.speak.cn ? speakHan(q.speak.cn) : false)
        : speakHan(q.speak && q.speak.han, q.speak && q.speak.py);
      if (!ok) {
        toast('这台电脑还没有中文语音，装一个就能听啦');
        return;
      }
      sp.classList.add('speaking');
      setTimeout(() => sp.classList.remove('speaking'), 620);
    });
  }
}

function answerDaily(opt) {
  const d = dailyState();
  const q = dailyQuestion();
  if (d.done || q.answered) return;

  // 只点一次：点了就定论，答错今天这道题就作废（不给逐个试的机会）
  q.answered = true;
  d.lockedPick = opt;
  lockDailyOptions(opt);

  if (opt !== q.correct) {
    play('pop');
    flashWarn();
    d.done = true;
    d.picked = opt;
    d.got = 0;
    d.lastDay = todayKey();
    save(state);
    // 答错也把正确答案念一遍，让她记住
    if (q.kind === 'word' && q.speak && q.speak.en) speakEn(q.speak.en, q.speak.cn);
    else if (q.kind === 'pinyin' && q.speak && q.speak.han) speakHan(q.speak.han, q.speak.py);
    toast(`答对的是「${q.correct}」，明天再来～`);
    // 留 1.4 秒让她看清哪个是正确答案，再切换到「今天答错了」卡片
    setTimeout(() => {
      renderDaily();
      refreshDailyDot();
    }, 1400);
    return;
  }

  // 答对：算连击
  const today = todayKey();
  let streak = 1;
  if (d.lastDay && dayDiff(d.lastDay, today) === 1) streak = (d.streak || 0) + 1;
  else if (d.lastDay === today) streak = d.streak || 1;

  d.done = true;
  d.streak = streak;
  d.lastDay = today;
  d.got = Math.min(3 + (streak - 1), 5);
  d.picked = opt;
  save(state);

  addStars(d.got);
  play('star');
  // 答对了，把正确答案念一遍（英文题念「单词。中文」，拼音题念汉字）
  if (q.kind === 'word' && q.speak && q.speak.en) speakEn(q.speak.en, q.speak.cn);
  else if (q.kind === 'pinyin' && q.speak && q.speak.han) speakHan(q.speak.han, q.speak.py);
  state.answered = (state.answered || 0) + 1;
  save(state);
  renderDaily();
  refreshDailyDot();
}

/* 每日一题：点完锁死选项，错的标红、对的标绿 */
function lockDailyOptions(picked) {
  const q = dailyQuestion();
  const box = $('#dailyOptions');
  if (!box) return;
  box.querySelectorAll('.answer-btn').forEach(b => {
    b.disabled = true;
    b.classList.add('locked');
    if (b.textContent === q.correct) b.classList.add('is-right');
    else if (b.textContent === picked) b.classList.add('is-wrong');
  });
  box.querySelectorAll('.speak-ico').forEach(i => { i.disabled = true; });
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ============================================================
   启动
   ============================================================ */
function boot() {
  // 先按存档里的等级把房间做成对应大小，再摆家具
  world.setRoomSize(state.level || 1);
  // 后墙招牌：写着她的名字
  world.setSignText(state.sign == null ? DEFAULT_SIGN : state.sign);
  renderHud();
  renderDrawer();
  renderPalette();
  renderStore();
  bindParentPanel();
  bindDaily();
  restoreRoom();
  fullChecked = state.placed.length >= 14;
  $('#soundIco').textContent = isSoundOn() ? '🔊' : '🔇';

  /* 开局三件套（床/地毯/窗户）只在「第一次打开游戏」时发一次。
     以前这里判断的是「屋里有没有东西」，结果把房间清空后再刷新，
     就会被当成新玩家又发一遍 —— 删了的东西"刷新又回来"就是这么来的。
     现在用存档里的 seeded 标记，删光了就是删光了。 */
  if (!state.seeded) {
    state.seeded = true;
    if (world.placedRoot.children.length === 0) {
      /* 初始摆位按房间尺寸按比例算，不写死数字 ——
         房间从 4.4×3.6 放大到 8.8×7.2 后，写死的 (-1.32,-1.1) 会把床摆到屋子中间。 */
      const RW = ROOM.W;
      const RD = ROOM.D;
      const init = [
        ['bed', { kind: 'floor', x: -RW * 0.30, z: -RD * 0.36 }],
        ['rug', { kind: 'floor', x: RW * 0.10, z: RD * 0.02 }],
        ['window', { kind: 'wall', wall: 'back', u: RW * 0.25, y: 1.5 }],
      ];
      for (const [id, slot] of init) {
        const rec = world.placeItem(id, slot);
        if (rec) state.placed.push({ id, slot });   // rec 已登记进 world 的清单
      }
      setTimeout(() => toast('欢迎来我的小屋！点下面的物件布置它 🏠'), 700);
    }
    save(state);
  }

  animate();

  // 每天第一次打开，提醒她来做今天的题
  refreshDailyDot();
  dailyTipTimer = setTimeout(maybeDailyTip, 2600);
}

let lastT = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const t = now || performance.now();
  const dt = Math.min(0.08, (t - lastT) / 1000);
  lastT = t;
  girlRoam.update(dt);
  updateGirlBubble();
  world.render();
}
requestAnimationFrame(animate);

addEventListener('resize', () => world.resize());
addEventListener('orientationchange', () => setTimeout(() => world.resize(), 120));
if (window.visualViewport) {
  visualViewport.addEventListener('resize', () => world.resize());
}

boot();

window.__game = { world, state, addStars, spendStars, toast, THREE, removeRec, save, resetAll, settings: () => settings, openUnlockPanel, openDaily, dailyState, todayKey, isDailyAvailable, openLevelPanel, levelUpNow, levelInfo };

/* 调试用：?stars=50 直接给星星（只在本地测试用，正常玩不受影响） */
{
  const q = new URLSearchParams(location.search);
  if (q.has('stars')) {
    const n = Math.max(0, parseInt(q.get('stars'), 10) || 0);
    state.stars = n;
    renderHud({ star: true });
    save(state);
  }
  if (q.has('level')) {
    const n = Math.max(1, Math.min(MAX_LEVEL, parseInt(q.get('level'), 10) || 1));
    state.level = n;
    world.setRoomSize(n);
    clampPlacedToRoom();
    renderHud();
    save(state);
  }
}
