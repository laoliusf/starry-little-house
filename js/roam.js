/* ============================================================
   roam.js —— 小女孩的行为大脑
   ------------------------------------------------------------
   她自己决定去哪、干什么：
     · 在屋里屋外几米范围内随机闲逛
     · 走到墙边/家具边会停下看看
     · 累了坐下休息，开心了蹦两下、拍手、转圈跳舞
     · 隔一会儿跑到镜头前打招呼（挥手 + 说话气泡）
     · 点她一下，她会立刻回应（打招呼 / 跳 / 转圈）
   ------------------------------------------------------------
   用法：
     const roam = createRoam({ girl, THREE, bounds: () => ({...}) });
     roam.update(dt);
     roam.greet();            // 外部触发一次打招呼
     roam.pet();              // 被点了一下
   ============================================================ */

/* ---------- 打招呼说的话（会随机挑一句） ---------- */
const GREETINGS = [
  '你好呀～',
  '嗨！欢迎来我的小屋 🎀',
  '你来啦！',
  '欢迎来我家～',
  '今天想玩什么？',
  '我在这里！',
  '哇，你回来啦！',
  '要不要一起玩？',
];

const REACTIONS = ['嘻嘻～', '诶嘿！', '好开心！', '哇哦！', '被你发现了～', '再来一次！'];

const IDLE_TALK = ['嗯…要放哪里呢？', '这个真好看！', '我喜欢我的小屋～', '接下来做什么呢…', '星星还不够呀…'];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function rnd(a, b) { return a + Math.random() * (b - a); }

/* ============================================================ */
export function createRoam(opts) {
  const {
    girl,
    camera,           // () => THREE.Camera   相机（用它算「看向镜头」的方位角）
    bounds,           // () => ({ minX, maxX, minZ, maxZ, insideMinX, ... })
    blocked,          // (x, z) => boolean  这个点被家具占着吗（可选）
    onSpeak,          // (text) => void   说话时回调（UI 出气泡、播音效）
    onGreet,          // () => void       打招呼时回调（可以做别的事）
  } = opts;

  const pos = girl.group.position;
  const isBlocked = typeof blocked === 'function' ? blocked : () => false;
  const cameraPos = typeof camera === 'function'
    ? () => camera().position
    : () => ({ x: 0, y: 6, z: 9 });

  /* ---------- 当前任务 ---------- */
  let task = null;         // { type, target:{x,z}, until, walkUntil, speed, ... }
  let busy = 0;            // 身体动作剩余时间（这段时间不移动）
  let cooldown = 0;        // 距离下次挑任务还有多久
  let speakCd = 0;         // 说话冷却
  let greetCd = 0;         // 主动打招呼冷却
  let stuckT = 0;          // 卡住计时


  /* ============================================================
     找一个真能站人的点
     ------------------------------------------------------------
     不能靠"随机 + 重试几次"，Lv.1 的房间只有 4.4×3.6 米，床一个就占
     1.1×1.55，桌子椅子再一摆，随机点大概率全落在家具里；重试 14 次
     全失败时旧代码仍然把那个点当目标，于是她走进床内部看不见了。
     这里改成网格扫描：把活动区切成 0.22 米的格子，把所有不被家具占
     的点收集起来再随机挑。一个都没有才退回房间中心。
     ============================================================ */
  function freeSpots() {
    const b = bounds();
    const STEP = 0.22;
    const out = [];
    for (let x = b.inMinX; x <= b.inMaxX + 0.001; x += STEP) {
      for (let z = b.inMinZ; z <= b.inMaxZ + 0.001; z += STEP) {
        if (!isBlocked(x, z)) out.push({ x, z });
      }
    }
    return out;
  }

  /* 从空地列表里挑一个随机点；一个都没有就返回房间中心（宁可居中也不进墙） */
  function anyFreeSpot() {
    const spots = freeSpots();
    if (spots.length) return pick(spots);
    const b = bounds();
    return {
      x: (b.inMinX + b.inMaxX) / 2,
      z: (b.inMinZ + b.inMaxZ) / 2,
    };
  }

  /* 挑离当前位置最近的一批空地（用于"走过去看看"） */
  function nearestFreeSpots(n = 6) {
    const spots = freeSpots();
    if (!spots.length) return [anyFreeSpot()];
    spots.sort((a, b2) => {
      const da = (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2;
      const db = (b2.x - pos.x) ** 2 + (b2.z - pos.z) ** 2;
      return da - db;
    });
    return spots.slice(0, n);
  }

  /* ============================================================
     挑一个新任务
     ============================================================ */
  function chooseTask() {
    const roll = Math.random();

    if (roll < 0.42) {
      /* 散步：从真正的空地网格里挑一个点 */
      const t = anyFreeSpot();
      task = { type: 'walk', tx: t.x, tz: t.z };
    } else if (roll < 0.58) {
      /* 走到附近某处去看看 */
      const t = pick(nearestFreeSpots(6));
      task = { type: 'peek', tx: t.x, tz: t.z, speed: 0.62 };
    } else if (roll < 0.72) {
      /* 原地做动作 */
      const acts = ['jump', 'clap', 'dance', 'look'];
      task = { type: 'act', act: pick(acts) };
    } else if (roll < 0.86) {
      /* 跑去打招呼 */
      task = { type: 'greet' };
    } else {
      /* 站着发呆一会儿 */
      task = { type: 'idle', until: rnd(1.6, 3.2) };
    }
  }

  /* ============================================================
     开始一个任务
     ============================================================ */
  function startTask() {
    if (!task) return;

    if (task.type === 'walk') {
      runTo(task.tx, task.tz);
      return;
    }

    if (task.type === 'peek') {
      girl.play('walk', 999);
      return;
    }

    if (task.type === 'act') {
      const a = task.act;
      if (a === 'jump') { girl.jump(); busy = 0.75; }
      else if (a === 'clap') { girl.clap(1.2); busy = 1.2; }
      else if (a === 'dance') { girl.dance(2.2); busy = 2.2; }
      else { girl.look(1.5); busy = 1.5; }
      // 偶尔一边做一边自言自语
      if (Math.random() < 0.35 && speakCd <= 0) speak(pick(IDLE_TALK), 1.8);
      return;
    }

    if (task.type === 'greet') {
      doGreet();
      return;
    }

    if (task.type === 'idle') {
      busy = task.until;
      return;
    }
  }

  /* ============================================================
     说话
     ============================================================ */
  function speak(text, dur = 2.0) {
    girl.talk(Math.max(1.0, text.length * 0.16));
    speakCd = 2.6;
    if (onSpeak) onSpeak(text);
  }

  /* ============================================================
     打招呼：跑到离镜头近一点的空地上，转身挥手
     ============================================================ */
  function doGreet() {
    const b = bounds();
    /* 别死盯着 b.inMaxZ - 0.35（那儿可能正好是床），
       改成在"靠镜头这一侧"的空地里挑最近的一个 */
    const spots = freeSpots().filter(p => p.z > b.inMinZ + 0.3);
    const target = spots.length
      ? spots.sort((a, c) => (c.z - a.z)).slice(0, Math.max(1, Math.ceil(spots.length * 0.3)))[0]
      : anyFreeSpot();
    goTo(target.x, target.z, 0.72, () => {
      faceCamera();
      girl.wave(2.0, 1);
      busy = 2.0;
      speak(pick(GREETINGS), 2.4);
      if (onGreet) onGreet();
    });
  }

  /* ============================================================
     走到某点，到了执行回调
     ============================================================ */
  let arriveCb = null;
  function goTo(tx, tz, speed, cb) {
    task = { type: 'goto', tx, tz, speed };
    arriveCb = cb || null;
    girl.play('walk', 999);
  }

  // 从脚下向外搜索连通的空地。点在家具边缘时，停在最近能走到的位置。
  function runTo(x, z) {
    const b = bounds();
    const tx = Math.max(b.minX, Math.min(b.maxX, x));
    const tz = Math.max(b.minZ, Math.min(b.maxZ, z));
    function clearLine(a, destX, destZ) {
      const dx = destX - a.x, dz = destZ - a.z;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
      for (let i = 1; i <= steps; i++) {
        if (isBlocked(a.x + dx * i / steps, a.z + dz * i / steps)) return false;
      }
      return true;
    }
    const start = { x: pos.x, z: pos.z, ix: 0, iz: 0, parent: null };
    const queue = [start], seen = new Set(['0,0']);
    let best = start;
    for (let head = 0; head < queue.length; head++) {
      const node = queue[head];
      if (clearLine(node, tx, tz)) {
        best = { x: tx, z: tz, parent: node };
        break;
      }
      if (Math.hypot(node.x - tx, node.z - tz) < Math.hypot(best.x - tx, best.z - tz)) best = node;
      for (const [dx, dz] of [[1,0], [-1,0], [0,1], [0,-1]]) {
        const ix = node.ix + dx, iz = node.iz + dz;
        const key = ix + ',' + iz;
        const nx = start.x + ix * 0.2, nz = start.z + iz * 0.2;
        if (seen.has(key) || nx < b.minX || nx > b.maxX || nz < b.minZ || nz > b.maxZ) continue;
        if (!clearLine(node, nx, nz)) continue;
        seen.add(key);
        queue.push({ x: nx, z: nz, ix, iz, parent: node });
      }
    }
    const route = [];
    for (let node = best; node.parent; node = node.parent) route.push(node);
    busy = 0;
    function next() {
      const point = route.pop();
      if (point) goTo(point.x, point.z, 1.65, next);
      else {
        task = null;
        arriveCb = null;
        girl.play('idle', 0);
        faceCamera();
        cooldown = 1.8;
      }
    }
    next();
  }

  /* 硬性拴住：不管任务怎么算目标，人始终留在镜头看得见的范围里 */
  function clampPos() {
    const b = bounds();
    if (pos.x < b.minX) pos.x = b.minX;
    else if (pos.x > b.maxX) pos.x = b.maxX;
    if (pos.z < b.minZ) pos.z = b.minZ;
    else if (pos.z > b.maxZ) pos.z = b.maxZ;
  }

  /* 转过来面向镜头：用真正的相机位置算方位角，不要拿 (pos.x, pos.z+5) 凑 */
  function faceCamera() {
    const cam = cameraPos();
    girl.faceToNow(cam.x, cam.z);
  }

  /* 出生点：房间里一块真正的空地。
     ① 必须放在 clampPos / faceCamera 之后 —— 它们都是函数声明，提升整块函数体内，
        所以这里调用是安全的；但初始位置那段代码历史上一度写在它们前面（暂时性死区，
        一执行就 ReferenceError，整个模块起不来，女孩彻底消失）。
     ② 不能写死坐标：家具可能是任意摆的，写死 (0,0.6) 一旦被床压住，
        她一出生就在床里看不见。
     ③ 朝向一律由 faceToNow 算 —— 历史上手写过两次旋转常量，两次都反了。
     ④ 优先挑靠房间中间的空地：网格是从 -x/-z 角开始扫的，直接取第一个会把她
        扔到左后墙角，离镜头最远也最容易被墙脚线挡住。 */
  {
    const b0 = bounds();
    const cx = (b0.inMinX + b0.inMaxX) / 2;
    const cz = (b0.inMinZ + b0.inMaxZ) / 2;
    let best = null;
    let bestD = Infinity;
    for (let x = b0.inMinX; x <= b0.inMaxX + 0.001; x += 0.22) {
      for (let z = b0.inMinZ; z <= b0.inMaxZ + 0.001; z += 0.22) {
        if (isBlocked(x, z)) continue;
        const dd = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dd < bestD) { bestD = dd; best = { x, z }; }
      }
    }
    if (best) pos.set(best.x, 0, best.z);
    else pos.set(cx, 0, cz);
    clampPos();
    faceCamera();
  }

  /* ============================================================
     每帧
     ============================================================ */
  function update(dt) {
    const d = Math.min(dt, 0.05);
    clampPos();
    busy = Math.max(0, busy - d);
    cooldown = Math.max(0, cooldown - d);
    speakCd = Math.max(0, speakCd - d);
    greetCd = Math.max(0, greetCd - d);

    girl.update(d);

    const moving = task && (task.type === 'walk' || task.type === 'goto' || task.type === 'peek') && busy <= 0;

    if (moving) {
      const tx = task.tx;
      const tz = task.tz;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.001) {
        // 到了
        if (task.type === 'goto' && arriveCb) {
          const cb = arriveCb;
          arriveCb = null;
          task = null;
          cb();
        } else {
          task = null;
          cooldown = rnd(0.5, 1.5);
          girl.play('idle', 0);
          // 走完一段路就转过来朝镜头站，别老让人看背影
          faceCamera();
        }
        return;
      }

      const speed = task.speed || 0.62;
      const step = Math.min(dist, speed * d);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      clampPos();
      girl.faceTo(tx, tz, d);
      stuckT = 0;
      return;
    }

    if (busy > 0) return;

    if (task && task.type === 'idle') {
      if (!task.until) task.until = rnd(1.5, 3);
      task.until -= d;
      if (task.until <= 0) { task = null; cooldown = rnd(0.3, 1.0); }
      return;
    }

    if (task) { task = null; cooldown = rnd(0.3, 1.0); }

    if (cooldown > 0) return;

    chooseTask();
    startTask();
    cooldown = rnd(0.2, 0.5);
    if (!task) cooldown = rnd(0.8, 2.0);
  }

  /* ============================================================
     外部触发
     ============================================================ */
  function greet() {
    if (greetCd > 0) return;
    greetCd = 6;
    task = null;
    arriveCb = null;
    doGreet();
  }

  /* 被点了一下：转过来做个动作 + 说句话 */
  function pet() {
    task = null;
    arriveCb = null;
    faceCamera();
    const roll = Math.random();
    if (roll < 0.4) {
      girl.jump(); busy = 0.75;
      speak(pick(REACTIONS), 1.4);
    } else if (roll < 0.7) {
      girl.wave(1.6, 1); busy = 1.6;
      speak(pick(REACTIONS), 1.4);
    } else {
      girl.dance(1.8); busy = 1.8;
      speak(pick(REACTIONS), 1.4);
    }
    cooldown = 1.2;
  }

  return {
    update, greet, pet, speak, goTo, runTo,
    get task() { return task; },
    get position() { return pos; },
  };
}