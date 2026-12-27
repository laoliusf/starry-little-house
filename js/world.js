/* ============================================================
   world.js —— 场景 / 房间 / 相机 / 光照 / 拖放摆放
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ITEM_MAP, BUILDERS } from './catalog.js';
import { createGirl } from './girl.js';

/* 房间参数（内部单位 = 米）。W/D 会在升级时被 setRoomSize() 改写 */
export const ROOM = {
  W: 8.8,          // x 方向宽
  D: 7.2,          // z 方向深
  H: 2.7,          // 墙高
  WALL: 0.12,      // 墙厚
  GRID: 0.22,      // 摆放吸附格
};

/* 升级系数：每升一级，宽和深各乘 1 倍的这个值（面积约 ×1.24） */
export const LEVEL_GROW = 1.12;
/* 一级房间的底面积。4.4×3.6 = 15.84 ㎡ 太小，女儿摆张床就转不开身，
   所以开局直接给两倍：8.8×7.2 = 63.36 ㎡（细长的房间不好摆，等比放大最省事）。
   注意相机是按房间的"最长边 / 一级最长边"等比后退的（见 refreshCamera），
   所以放大底面积不影响"整间屋子刚好填满画面"这个效果。 */
export const BASE_ROOM = { W: 8.8, D: 7.2 };

/* 第 lv 级的房间尺寸 */
export function roomSizeFor(level) {
  const lv = Math.max(1, Math.min(10, Math.floor(level) || 1));
  const k = Math.pow(LEVEL_GROW, lv - 1);
  const round = v => Math.round(v / 0.02) * 0.02;   // 对齐到 2cm，避免出现 4.3120001 这种数字
  return { W: round(BASE_ROOM.W * k), D: round(BASE_ROOM.D * k) };
}

/* 墙面定义：法线朝向房间内（每次取用时现算，因为 W/D 会变） */
export const WALLS = {
  back:  { axis: 'z', normal: new THREE.Vector3(0, 0, 1) },
  left:  { axis: 'x', normal: new THREE.Vector3(1, 0, 0) },
  right: { axis: 'x', normal: new THREE.Vector3(-1, 0, 0) },
};

/* ============================================================
   场景初始化
   ============================================================ */
export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#dff2ff', 32, 80);

  /* ---------- 相机 ---------- */
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 120);
  camera.position.set(6.6, 13.2, 16.4);
  camera.lookAt(0, -0.3, 0);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.3, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = false;
  controls.minDistance = 8.0;
  controls.maxDistance = 28.0;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = Math.PI / 2.9;   // 不允许看到地面以下
  controls.minAzimuthAngle = -Math.PI / 3.4;
  controls.maxAzimuthAngle =  Math.PI / 3.4;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.8;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: null };
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.update();

  /* ---------- 光照 ---------- */
  const hemi = new THREE.HemisphereLight('#e9f7ff', '#ffe6c9', 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff3d6', 2.15);
  sun.position.set(11, 20, 13);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  /* 房间底面积翻倍了，阴影相机也要跟着放大，否则只有屋子中间一块有影子 */
  c.left = -13; c.right = 13; c.top = 13; c.bottom = -13; c.near = 0.5; c.far = 60;
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.022;
  sun.shadow.radius = 3;
  scene.add(sun);

  const fill = new THREE.DirectionalLight('#d8ecff', 0.55);
  fill.position.set(-12, 9, -7);
  scene.add(fill);

  const warm = new THREE.PointLight('#ffd9a0', 1.1, 26, 2);
  warm.position.set(0, 3.0, 0);
  scene.add(warm);

  /* ---------- 地面 / 草坪 ---------- */
  const groundMat = new THREE.MeshStandardMaterial({ color: '#a8e6a1', roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.position.y = -0.02;
  scene.add(ground);

  // 装饰小雏菊（撒在草地上，带随机旋转）
  const daisy = new THREE.Group();
  const dGeo = new THREE.SphereGeometry(0.035, 6, 4);
  const dMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
  const dCenterMat = new THREE.MeshStandardMaterial({ color: '#ffd76b', roughness: 0.9 });
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 5.5 + Math.random() * 20;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < ROOM.W / 2 + 0.8 && Math.abs(z) < ROOM.D / 2 + 0.8) continue;
    const fl = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const kk = (k / 5) * Math.PI * 2;
      const p = new THREE.Mesh(dGeo, dMat);
      p.position.set(Math.cos(kk) * 0.032, 0, Math.sin(kk) * 0.032);
      p.scale.set(1, 0.45, 1.4);
      fl.add(p);
    }
    const ce = new THREE.Mesh(dGeo, dCenterMat);
    ce.scale.setScalar(0.7);
    fl.add(ce);
    fl.position.set(x, 0.05, z);
    fl.rotation.y = Math.random() * Math.PI;
    daisy.add(fl);
  }
  scene.add(daisy);

  /* ---------- 房间 ---------- */
  let room = buildRoom();
  scene.add(room);
  let roomLevel = 1;

  /* ---------- 放置层 ---------- */
  const placedRoot = new THREE.Group();
  scene.add(placedRoot);

  /* ---------- 小女孩 ---------- */
  const girl = createGirl();
  girl.group.position.set(0, 0, 0.6);
  girl.group.rotation.y = Math.atan2(6.6 - 0, 16.4 - 0.6);   // local +Z 指向相机
  /* 缩小一倍：她变矮之后屋里看着就宽敞了。
     注意 scale 会一起缩"点击热区"，所以热区尺寸要按 1/scale 反着放大，
     否则她只剩一个点，手指点不中。 */
  const GIRL_SCALE = 0.65;
  girl.group.scale.setScalar(GIRL_SCALE);
  girl.group.userData.isGirl = true;
  const girlHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34 / GIRL_SCALE, 0.34 / GIRL_SCALE, 1.5 / GIRL_SCALE, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  girlHit.position.y = 0.75 / GIRL_SCALE;
  girlHit.userData.hitFor = 'girl';
  girl.group.add(girlHit);
  scene.add(girl.group);

  const ghostRoot = new THREE.Group();
  scene.add(ghostRoot);

  /* ---------- 摆放高亮贴片 ---------- */
  const highlight = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: '#6fe08a', transparent: true, opacity: 0.5, depthWrite: false })
  );
  highlight.rotation.x = -Math.PI / 2;
  highlight.position.y = 0.012;
  highlight.visible = false;
  scene.add(highlight);

  /* ---------- 拾取平面 ---------- */
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();

  /* ---------- 状态 ---------- */
  const state = {
    placed: [],       // { id, item, mesh, slot:{kind:'floor'|'wall', wall?, x, z} }
    ghost: null,      // { item, mesh, valid, slot }
    outdoor: false,
    lastGood: null,   // { x, y, slot } 最近一次有效的放置点
  };

  /* ============================================================
     房间几何
     ============================================================ */
  function buildRoom() {
    const g = new THREE.Group();
    const { W, D, H, WALL } = ROOM;

    // 地板
    const floorMat = new THREE.MeshStandardMaterial({ color: '#f5dcbd', roughness: 0.86 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, D), floorMat);
    floor.position.y = -0.07;
    floor.receiveShadow = true;
    g.add(floor);

    // 地板拼缝（细木纹）
    const seamMat = new THREE.MeshStandardMaterial({ color: '#e6c8a4', roughness: 0.9 });
    for (let i = 1; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(W, 0.004, 0.012), seamMat);
      s.position.set(0, 0.002, -D / 2 + (D / 6) * i);
      g.add(s);
    }
    for (let i = 1; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, D), seamMat);
      s.position.set(-W / 2 + (W / 4) * i, 0.002, 0);
      g.add(s);
    }

    // 地毯（房间中心的一块淡粉地板垫）
    const mat = new THREE.Mesh(new THREE.CircleGeometry(2.0, 48), new THREE.MeshStandardMaterial({ color: '#ffe4ef', roughness: 0.98 }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.y = 0.006;
    mat.scale.set(1, 1.25, 1);
    mat.receiveShadow = true;
    g.add(mat);

    // 墙（只做后、左、右三面，前面敞开给相机）
    const wallMat = new THREE.MeshStandardMaterial({ color: '#fff4e8', roughness: 0.95 });
    const wallMatSide = new THREE.MeshStandardMaterial({ color: '#f6e3cf', roughness: 0.95 });

    function makeWall(w, h, d, baseColor) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wallMatSide, wallMatSide, wallMatSide, wallMatSide, baseColor, wallMatSide]);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }

    // 后墙
    const backWall = makeWall(W + WALL * 2, H, WALL, wallMat);
    backWall.position.set(0, H / 2, -D / 2 - WALL / 2);
    g.add(backWall);

    // 左右墙（很低，从外面也能看到屋里；旋转视角也不会被墙挡死）
    const SIDE_H = 0.5;
    for (const s of [-1, 1]) {
      const w = makeWall(WALL, SIDE_H, D + WALL * 2, wallMat);
      w.position.set(s * (W / 2 + WALL / 2), SIDE_H / 2, 0);
      w.castShadow = false;
      g.add(w);
    }

    // 墙脚线
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
    const skBack = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, 0.03), skirtMat);
    skBack.position.set(0, 0.06, -D / 2 + 0.015);
    g.add(skBack);
    for (const s of [-1, 1]) {
      const sk = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, D), skirtMat);
      sk.position.set(s * (W / 2 - 0.015), 0.06, 0);
      g.add(sk);
    }

    // 屋顶三角装饰（挂在后墙上方的粉色篷布）
    const awning = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 0.5, 4),
      new THREE.MeshStandardMaterial({ color: '#ffc2d8', roughness: 0.9 })
    );
    awning.position.set(0, H + 0.22, -D / 2 + 0.2);
    awning.rotation.y = Math.PI / 4;
    g.add(awning);

    // 墙面装饰：一排小圆点（数量随墙宽走，房间变大也不会稀疏成一两个）
    const dotGeo = new THREE.CircleGeometry(0.045, 12);
    const dotMat = new THREE.MeshStandardMaterial({ color: '#ffd9e8', roughness: 1 });
    const dotN = Math.max(9, Math.floor(W / 0.55) - 1);
    for (let i = 0; i < dotN; i++) {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.position.set(-W / 2 + 0.5 + i * 0.55, H * 0.78, -D / 2 + 0.005);
      g.add(d);
    }

    return g;
  }

  /* ============================================================
     招牌：后墙上那块写着名字的木板
     文字用 canvas 画成贴图，中文一定显示得出来，不依赖任何字体文件
     ============================================================ */
  let signMesh = null;
  let signText = '';

  function makeSignTexture(text) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 256;
    const c = cv.getContext('2d');

    // 奶油底色 + 一圈虚线花边
    c.fillStyle = '#fff6e2';
    c.fillRect(0, 0, cv.width, cv.height);
    c.strokeStyle = '#ffc2d8';
    c.lineWidth = 10;
    c.setLineDash([26, 18]);
    c.strokeRect(16, 16, cv.width - 32, cv.height - 32);
    c.setLineDash([]);

    // 字：橙色圆体 + 白描边，远看也清楚
    // 先按字数估字号，再实测宽度收紧，名字长也一定不出框
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const MAXW = cv.width - 120;
    const n = Math.max(1, [...String(text)].length);
    let size = Math.min(130, Math.floor(860 / n));
    const fontOf = s => `bold ${s}px "Baloo 2", "Microsoft YaHei", "PingFang SC", sans-serif`;
    c.font = fontOf(size);
    let w = c.measureText(String(text)).width;
    if (w > MAXW) {
      size = Math.max(28, Math.floor(size * (MAXW / w)));
      c.font = fontOf(size);
    }
    c.lineWidth = Math.max(4, Math.round(size * 0.13));
    c.strokeStyle = '#ffffff';
    c.lineJoin = 'round';
    c.strokeText(text, cv.width / 2, cv.height / 2 + 4);
    c.fillStyle = '#e2703a';
    c.fillText(text, cv.width / 2, cv.height / 2 + 4);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /* 把招牌挂到后墙正中偏上。房间变大时跟着重新挂 */
  function buildSign(text) {
    const { W, D, H } = ROOM;
    const g = new THREE.Group();

    const SW = Math.min(1.9, W * 0.44);      // 招牌宽度随房间长，但最宽 1.9 米
    const SH = SW * 0.25;

    // 木框
    const frameMat = new THREE.MeshStandardMaterial({ color: '#d8945c', roughness: 0.8 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.12, SH + 0.12, 0.07), frameMat);
    frame.castShadow = true;
    g.add(frame);

    // 招牌面（贴 canvas 文字）
    const faceMat = new THREE.MeshStandardMaterial({ map: makeSignTexture(text), roughness: 0.85 });
    const face = new THREE.Mesh(new THREE.BoxGeometry(SW, SH, 0.055), faceMat);
    face.position.z = 0.018;
    g.add(face);

    // 两颗挂钉
    const nailMat = new THREE.MeshStandardMaterial({ color: '#f6c453', roughness: 0.5, metalness: 0.3 });
    for (const s of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), nailMat);
      n.position.set(s * (SW / 2 - 0.06), SH / 2 + 0.02, 0.05);
      g.add(n);
    }

    // 挂到后墙顶端：偏左一点，避开默认放在右边的窗户；篷布锥在 H+0.22，招牌压在下面
    g.position.set(-W * 0.10, H - SH / 2 - 0.42, -D / 2 + 0.05);
    return g;
  }

  /* 设置/更换招牌文字；传空字符串就把招牌去掉 */
  function setSignText(text) {
    if (signMesh) {
      scene.remove(signMesh);
      disposeTree(signMesh);
      signMesh = null;
    }
    const t = String(text == null ? '' : text).trim();
    signText = t;
    if (!t) return false;
    signMesh = buildSign(t);
    scene.add(signMesh);
    return true;
  }

  /* ============================================================
     房间尺寸 / 相机适配
     ============================================================ */
  /* 按当前房间大小把相机往后拉，让整间屋子在画面里保持差不多大小。
     房间变大 → 相机按比例远离；同时把 target 往下压，房间仍落在画面上 2/3、不被底部面板挡住。 */
  function refreshCamera(animate = false) {
    const zoom = Math.max(ROOM.W, ROOM.D) / Math.max(BASE_ROOM.W, BASE_ROOM.D);
    // 房间变大 → 相机等比后退：视野正比于房间，屋里东西在屏幕上的大小基本不变
    const dist = zoom;
    const pos = new THREE.Vector3(3.3 * dist, 6.6 * dist, 8.2 * dist);
    // 退得越远，为了把房间继续压在画面上部，target 要跟着往下移
    const ty = -0.3 - (dist - 1) * 3.0;
    controls.maxDistance = 28.0 * dist;
    controls.minDistance = 8.0 * dist;
    if (animate) {
      const t0 = controls.target.clone();
      const p0 = camera.position.clone();
      const dur = 900;
      const start = performance.now();
      (function step() {
        const k = Math.min(1, (performance.now() - start) / dur);
        const e = 1 - Math.pow(1 - k, 3);           // easeOutCubic
        camera.position.lerpVectors(p0, pos, e);
        controls.target.lerpVectors(t0, new THREE.Vector3(0, ty, 0), e);
        controls.update();
        if (k < 1) requestAnimationFrame(step);
      })();
    } else {
      camera.position.copy(pos);
      controls.target.set(0, ty, 0);
      controls.update();
    }
  }

  /* 按等级重建房间。会退回旧尺寸的相机适配，房间几何整体重建，家具不动 */
  function setRoomSize(level) {
    const lv = Math.max(1, Math.min(10, Math.floor(level) || 1));
    if (lv === roomLevel) return false;
    const size = roomSizeFor(lv);
    ROOM.W = size.W;
    ROOM.D = size.D;
    roomLevel = lv;

    scene.remove(room);
    disposeTree(room);
    room = buildRoom();
    scene.add(room);
    // 招牌挂在后墙上，墙重建了要重新挂一次
    if (signMesh) {
      const t = signText;
      setSignText(t);
    }
    refreshCamera(true);
    return true;
  }

  /* ============================================================
     坐标 → 吸附槽位
     ============================================================ */
  function snapFloor(x, z) {
    const g = ROOM.GRID;
    const limX = ROOM.W / 2 - 0.18;
    const limZ = ROOM.D / 2 - 0.18;
    let sx = Math.round(x / g) * g;
    let sz = Math.round(z / g) * g;
    sx = Math.max(-limX, Math.min(limX, sx));
    sz = Math.max(-limZ, Math.min(limZ, sz));
    return { kind: 'floor', x: sx, z: sz };
  }

  function snapWall(point, normal) {
    const g = ROOM.GRID;
    let wall = 'back', u = 0, y = 1.1;
    if (Math.abs(normal.z) > 0.5) {
      wall = 'back';
      u = Math.max(-ROOM.W / 2 + 0.4, Math.min(ROOM.W / 2 - 0.4, Math.round(point.x / g) * g));
      y = Math.max(0.55, Math.min(ROOM.H - 0.5, Math.round(point.y / g) * g));
    } else {
      wall = normal.x > 0 ? 'left' : 'right';
      u = Math.max(-ROOM.D / 2 + 0.4, Math.min(ROOM.D / 2 - 0.4, Math.round(point.z / g) * g));
      y = Math.max(0.55, Math.min(ROOM.H - 0.5, Math.round(point.y / g) * g));
    }
    return { kind: 'wall', wall, u, y };
  }

  function wallSlotToTransform(slot) {
    if (slot.wall === 'back') {
      return { pos: new THREE.Vector3(slot.u, slot.y, -ROOM.D / 2 + 0.02), rotY: 0 };
    }
    if (slot.wall === 'left') {
      return { pos: new THREE.Vector3(-ROOM.W / 2 + 0.02, slot.y, slot.u), rotY: Math.PI / 2 };
    }
    return { pos: new THREE.Vector3(ROOM.W / 2 - 0.02, slot.y, slot.u), rotY: -Math.PI / 2 };
  }

  /* ============================================================
     放置 / 移除
     ============================================================ */
  function placeItem(itemId, slot) {
    const item = ITEM_MAP[itemId];
    if (!item) return null;
    if (!slot) return null;
    // 存档里可能残留调试期的越界坐标，落位前一律夹回房间范围
    if (slot.kind === 'floor') {
      const limX = ROOM.W / 2 + 2.2;
      const limZ = ROOM.D / 2 + 2.2;
      if (!Number.isFinite(slot.x) || !Number.isFinite(slot.z)) return null;
      if (Math.abs(slot.x) > limX || Math.abs(slot.z) > limZ) return null;
    } else if (slot.kind === 'wall') {
      if (!Number.isFinite(slot.u) || !Number.isFinite(slot.y)) return null;
    } else {
      return null;
    }
    const group = BUILDERS[item.id]();
    const rec = { id: item.id, item, mesh: group, slot };
    group.userData.record = rec;

    /* 登记到 state.placed：world 自己维护一份「屋里现在有什么」的清单，
       spotTaken / autoSpot / 拖动吸附都依赖它。注意它的元素是 rec
       （带 item、mesh 引用），而存档里存的是去掉 mesh 的 {id, slot}。 */
    state.placed.push(rec);

    if (slot.kind === 'wall') {
      const t = wallSlotToTransform(slot);
      group.position.copy(t.pos);
      group.rotation.y = t.rotY;
    } else {
      group.position.set(slot.x, 0, slot.z);
      group.rotation.y = slot.rot ?? 0;
    }
    placedRoot.add(group);
    boostAllShadows(group);
    return rec;
  }

  function boostAllShadows(obj) {
    obj.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  function removeRecord(rec) {
    placedRoot.remove(rec.mesh);
    disposeTree(rec.mesh);
    // 先从 world 自己的清单里摘掉
    const j = state.placed.indexOf(rec);
    if (j >= 0) state.placed.splice(j, 1);
    // 再按 id + 槽位兜底（同一件物品的旧记录）
    const i = state.placed.findIndex(p => p && p.id === rec.id && sameSlot(p.slot, rec.slot));
    if (i >= 0) state.placed.splice(i, 1);
  }

  /* 存档记录可能只有 {id, slot}，也可能带 item；统一取 item 定义 */
  const itemOf = r => r.item || ITEM_MAP[r.id] || { size: [0.4, 0.4] };

  function sameSlot(a, b) {
    if (!a || !b) return false;
    if (a.kind !== b.kind) return false;
    if (a.kind === 'wall') return a.wall === b.wall && Math.abs(a.u - b.u) < 1e-3 && Math.abs(a.y - b.y) < 1e-3;
    return Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.z - b.z) < 1e-3;
  }

  /* 旋转一个已放置的物件；deg 为增量（度） */
  function rotateRecord(rec, deg) {
    if (!rec || !rec.mesh || rec.slot.kind !== 'floor') return false;
    const next = (rec.mesh.rotation.y || 0) + (deg * Math.PI) / 180;
    rec.mesh.rotation.y = next;
    rec.slot.rot = next;
    return true;
  }

  /* 设置绝对角度（度，相对初始朝向） */
  function setRecordRotation(rec, deg) {
    if (!rec || !rec.mesh || rec.slot.kind !== 'floor') return false;
    const v = (deg * Math.PI) / 180;
    rec.mesh.rotation.y = v;
    rec.slot.rot = v;
    return true;
  }

  function clearAll() {
    for (const child of [...placedRoot.children]) {
      placedRoot.remove(child);
      disposeTree(child);
    }
    state.placed.length = 0;
  }

  function disposeTree(obj) {
    obj.traverse(o => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose?.());
        else o.material?.dispose?.();
      }
    });
  }

  /* ============================================================
     Ghost（跟随鼠标的预览）
     ============================================================ */
  function startGhost(itemId) {
    endGhost();
    const item = ITEM_MAP[itemId];
    if (!item) return;
    const mesh = BUILDERS[item.id]();
    mesh.traverse(o => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.62;
        o.castShadow = false;
      }
    });
    ghostRoot.add(mesh);
    state.ghost = { item, mesh };
  }

  /* 把房间里已有的物件「拿起来」进入移动状态：
     不会新增/扣钱，松手时只改它自己的位置 */
  function startMoveGhost(rec) {
    endGhost();
    if (!rec) return false;
    placedRoot.remove(rec.mesh);
    const mesh = rec.mesh;
    mesh.traverse(o => {
      if (o.isMesh && o.material) {
        if (Array.isArray(o.material)) o.material = o.material.map(m => m.clone());
        else o.material = o.material.clone();
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { m.transparent = true; m.opacity = 0.72; }
        o.castShadow = false;
      }
    });
    ghostRoot.add(mesh);
    state.ghost = { item: rec.item, mesh, moving: rec };
    return true;
  }

  function endGhost() {
    if (state.ghost) {
      ghostRoot.remove(state.ghost.mesh);
      disposeTree(state.ghost.mesh);
      state.ghost = null;
    }
    highlight.visible = false;
  }

  /* 结束移动：把拿起来的物件放回去（放回原位或新位置） */
  function endMoveGhost(slot) {
    const gh = state.ghost;
    if (!gh || !gh.moving) return null;
    const rec = gh.moving;
    ghostRoot.remove(gh.mesh);
    const mesh = gh.mesh;
    mesh.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (m) m.opacity = 1;
    });
    state.ghost = null;
    highlight.visible = false;
    if (slot) rec.slot = slot;
    placedRoot.add(mesh);
    return rec;
  }

  /* ============================================================
     指针 → 世界点
     ============================================================ */
  function pointerToWorld(clientX, clientY, planeY = 0) {
    ndc.x = (clientX / innerWidth) * 2 - 1;
    ndc.y = -(clientY / innerHeight) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    plane.set(new THREE.Vector3(0, 1, 0), -planeY);
    const ok = ray.ray.intersectPlane(plane, hit);
    return ok ? hit : null;
  }

  function pointerToWall(clientX, clientY) {
    const backPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), ROOM.D / 2);
    const leftPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), ROOM.W / 2);
    const rightPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), ROOM.W / 2);
    ndc.x = (clientX / innerWidth) * 2 - 1;
    ndc.y = -(clientY / innerHeight) * 2 + 1;
    ray.setFromCamera(ndc, camera);

    let best = null;
    for (const [name, pl] of [['back', backPlane], ['left', leftPlane], ['right', rightPlane]]) {
      const p = new THREE.Vector3();
      if (!ray.ray.intersectPlane(pl, p)) continue;
      if (p.y < 0.1 || p.y > ROOM.H + 0.3) continue;
      if (name === 'back' && (Math.abs(p.x) > ROOM.W / 2 + 0.4)) continue;
      if (name !== 'back' && (Math.abs(p.z) > ROOM.D / 2 + 0.4)) continue;
      const dist = camera.position.distanceTo(p);
      if (!best || dist < best.dist) best = { name, p, dist };
    }
    return best;
  }

  /* ============================================================
     占用判断：同一处只能放一件
     - ignore：正在搬动的那件自己（不算占用）
     ============================================================ */
  function spotTaken(item, slot, ignore) {
    if (!item || !slot) return false;
    const occupied = state.placed.filter(r => r !== ignore);
    if (slot.kind === 'wall') {
      return occupied.some(r => r.slot && r.slot.kind === 'wall' && r.slot.wall === slot.wall &&
        Math.abs(r.slot.u - slot.u) < 0.4 && Math.abs(r.slot.y - slot.y) < 0.4);
    }
    return occupied.some(r => {
      if (!r.slot || r.slot.kind !== 'floor') return false;
      const dx = Math.abs(r.slot.x - slot.x), dz = Math.abs(r.slot.z - slot.z);
      if (dx > 1.5 || dz > 1.5) return false;             // 早退，避免每帧算一堆尺寸
      const ri = itemOf(r);
      const a = Math.max(ri.size[0], ri.size[1]) * 0.5;
      const b = Math.max(item.size[0], item.size[1]) * 0.5;
      return dx < (a + b) * 0.52 && dz < (a + b) * 0.52;
    });
  }

  /* ============================================================
     更新 ghost 位置
     ============================================================ */
  function updateGhost(clientX, clientY, direct) {
    const gh = state.ghost;
    if (!gh) return { valid: false, slot: null };
    const item = gh.item;
    const ignore = gh.moving || null;   // 拖动中的物件不算占位

    if (item.mount === 'wall') {
      const dslot = direct;
      if (dslot && dslot.kind === 'wall') {
        gh.mesh.visible = true;
        const dt = wallSlotToTransform(dslot);
        gh.mesh.position.copy(dt.pos);
        gh.mesh.rotation.y = dt.rotY;
        highlight.visible = false;
        const valid = !spotTaken(item, dslot, ignore);
        setGhostTint(gh.mesh, valid);
        return { valid, slot: dslot };
      }
      const wh = pointerToWall(clientX, clientY);
      if (!wh) { gh.mesh.visible = false; highlight.visible = false; return { valid: false, slot: null }; }
      gh.mesh.visible = true;
      const slot = snapWall(wh.p, WALLS[wh.name].normal);
      const t = wallSlotToTransform(slot);
      gh.mesh.position.copy(t.pos);
      gh.mesh.rotation.y = t.rotY;

      const valid = !spotTaken(item, slot, ignore);
      highlight.visible = false;
      setGhostTint(gh.mesh, valid);
      return { valid, slot };
    }

    // 地面物件
    if (direct) {
      const valid = !spotTaken(item, direct, ignore);
      gh.mesh.visible = true;
      gh.mesh.position.set(direct.x, item.flat ? 0.005 : 0, direct.z);
      gh.mesh.rotation.y = 0;
      highlight.visible = true;
      highlight.position.set(direct.x, 0.014, direct.z);
      const s2 = Math.max(item.size[0], item.size[1]) * 0.95;
      highlight.scale.set(s2, s2, 1);
      highlight.material.color.set(valid ? '#6fe08a' : '#ff7a7a');
      setGhostTint(gh.mesh, valid);
      return { valid, slot: direct };
    }
    const p = pointerToWorld(clientX, clientY, 0);
    if (!p) { gh.mesh.visible = false; highlight.visible = false; return { valid: false, slot: null }; }
    gh.mesh.visible = true;

    let slot;
    const outside = Math.abs(p.x) > ROOM.W / 2 || Math.abs(p.z) > ROOM.D / 2;
    if (item.outdoor) {
      slot = { kind: 'floor', x: round2(p.x), z: round2(p.z), outdoor: true };
    } else if (outside) {
      slot = { kind: 'floor', x: round2(p.x), z: round2(p.z), outdoor: true };
    } else {
      slot = snapFloor(p.x, p.z);
    }
    gh.mesh.position.set(slot.x, item.flat ? 0.005 : 0, slot.z);
    gh.mesh.rotation.y = slot.rot ?? 0;

    const valid = !spotTaken(item, slot, ignore);

    highlight.visible = true;
    highlight.position.set(slot.x, 0.014, slot.z);
    const s = Math.max(item.size[0], item.size[1]) * 0.95;
    highlight.scale.set(s, s, 1);
    highlight.material.color.set(valid ? '#6fe08a' : '#ff7a7a');

    setGhostTint(gh.mesh, valid);
    return { valid, slot };
  }

  /* 自动找墙面位置：返回屏幕坐标（clientX/clientY） */
  function autoWallSpot() {
    const walls = ['back', 'left', 'right'];
    const us = [];
    const halfW = ROOM.W / 2 - 0.3;
    const halfD = ROOM.D / 2 - 0.3;
    for (let u = -halfW; u <= halfW + 1e-6; u += ROOM.GRID) us.push(Math.round(u * 100) / 100);
    const ys = [0.66, 1.1, 1.54, 1.98];
    for (const wall of walls) {
      const lim = wall === 'back' ? halfW : halfD;
      for (const y of ys) {
        for (const u of us) {
          if (Math.abs(u) > lim) continue;
          const slot = { kind: 'wall', wall, u, y };
          if (!spotTaken({ mount: 'wall', size: [0.5, 0.5] }, slot, null)) return slot;
        }
      }
    }
    return null;
  }

  /* 自动找位：给「轻点一下」用的智能落点
     从房间中心向外搜索，返回最靠近中心且不重叠的格子 */
  function autoSpot() {
    const item = state.ghost?.item || { size: [0.4, 0.4] };
    const g = ROOM.GRID;
    const halfW = ROOM.W / 2 - g * 1.5;
    const halfD = ROOM.D / 2 - g * 1.5;
    const cx = 0, cz = 0.25;
    let best = null, bestD = 1e9;
    for (let x = -halfW; x <= halfW + 1e-6; x += g) {
      for (let z = -halfD; z <= halfD + 1e-6; z += g) {
        const slot = snapFloor(x, z);
        const hit = state.placed.some(r => {
          if (r.slot.kind !== 'floor') return false;
          const ri = itemOf(r);
          const a = Math.max(ri.size[0], ri.size[1]) * 0.5;
          const b = Math.max(item.size[0], item.size[1]) * 0.5;
          return Math.abs(r.slot.x - slot.x) < (a + b) * 0.52 && Math.abs(r.slot.z - slot.z) < (a + b) * 0.52;
        });
        if (hit) continue;
        if (state.placed.some(r => r.slot.kind === 'floor' && Math.abs(r.slot.x - slot.x) < 0.4 &&
          Math.abs(r.slot.z - slot.z) < 0.4)) continue;
        const d = (slot.x - cx) ** 2 + (slot.z - cz) ** 2;
        if (d < bestD) { bestD = d; best = slot; }
      }
    }
    if (!best) return null;
    return { ...best };
  }

  const round2 = v => Math.round(v * 100) / 100;

  function setGhostTint(mesh, ok) {
    mesh.traverse(o => {
      if (o.isMesh && o.material?.color) {
        if (!o.userData._baseColor) o.userData._baseColor = o.material.color.clone();
        o.material.color.copy(o.userData._baseColor);
        if (!ok) o.material.color.lerp(new THREE.Color('#ff6b6b'), 0.55);
      }
    });
  }

  /* ============================================================
     墙面作品（挂画）
     ============================================================ */
  function placeArtwork(dataUrl, slot = null) {
    const tex = new THREE.TextureLoader().load(dataUrl, t => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
    });
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.62, 0.045),
      new THREE.MeshStandardMaterial({ color: '#ffe0b8', roughness: 0.8 })
    );
    frame.castShadow = true;
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.52),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 })
    );
    pic.position.z = 0.026;
    g.add(frame, pic);

    const s = slot ?? { kind: 'wall', wall: 'back', u: (Math.random() - 0.5) * 2.4, y: 1.55 };
    const t = wallSlotToTransform(s);
    g.position.copy(t.pos);
    g.rotation.y = t.rotY;
    placedRoot.add(g);

    const rec = { id: 'artwork', item: { id: 'artwork', name: '我的画', size: [0.62, 0.62], mount: 'wall' }, mesh: g, slot: s };
    g.userData.record = rec;
    return rec;
  }

  /* ============================================================
     对外 API
     ============================================================ */
  return {
    THREE, scene, camera, renderer, controls, placedRoot, girl, girlHit,
    get room() { return room; },
    get level() { return roomLevel; },
    state, highlight,
    /* 小女孩可以在哪儿走动。
       注意：这里给的不只是"房间范围"，而是"镜头看得见的范围"——
       相机在 (3.3, 6.6, 8.2) 看向原点，房间外侧靠镜头那一角很快就出画了，
       所以屋外只往前 (+z) 放 0.5 米，左右各 0.5 米。 */
    girlBounds() {
      const { W, D } = ROOM;
      /* 0.72：她身体半径约 0.42，贴墙时勉强不会半个身子陷进墙里。
         但 Lv.1 只有 4.4×3.6 米，固定 0.72 会把她困在 2.96×2.16 的小块里，
         还要躲床和桌子 —— 所以按房间尺寸取 min：小房子用 0.72，
         房子大了自动放宽到房间的 14%，最多 1.0 米。 */
      const padX = Math.min(1.0, Math.max(0.72, W * 0.14));
      const padZ = Math.min(1.0, Math.max(0.72, D * 0.14));
      return {
        inMinX: -W / 2 + padX, inMaxX: W / 2 - padX,
        inMinZ: -D / 2 + padZ, inMaxZ: D / 2 - padZ,
        /* 只在屋里活动：出了前墙就会被墙挡住看不见，索性不出去 */
        minX: -W / 2 + padX, maxX: W / 2 - padX,
        minZ: -D / 2 + padZ, maxZ: D / 2 - padZ,
      };
    },
    /* 某个位置是不是被已经摆好的家具占着（她不该站在家具里面） */
    girlBlocked(x, z) {
      /* 0.28：不只是"别站进家具里"，还要留一点余地，
         否则她贴着床头/桌边站，从镜头那边看过去会被家具挡掉半个身子。 */
      const PAD = 0.28;
      for (const rec of state.placed) {
        const s = rec.slot;
        if (!s || s.kind !== 'floor') continue;
        const it = ITEM_MAP[rec.id];
        // 地毯、花丛这类平铺在地上的东西不算障碍：她本来就该踩在上面
        if (it && it.flat) continue;
        if (rec.item && rec.item.flat) continue;
        const size = (it && it.size) || rec.item?.size;
        if (!size) continue;
        // size 可能是 [宽, 深] 数组
        const w = Array.isArray(size) ? size[0] : size;
        const d = Array.isArray(size) ? (size[1] ?? size[0]) : size;
        const rx = w / 2 + PAD;
        const rz = d / 2 + PAD;
        const dx = x - s.x, dz = z - s.z;
        const angle = rec.mesh.rotation.y;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        if (Math.abs(dx * cos - dz * sin) < rx && Math.abs(dx * sin + dz * cos) < rz) return true;
      }
      return false;
    },
    /* 判断某个世界坐标是不是在屋里 */
    isInsideRoom(x, z) {
      return Math.abs(x) < ROOM.W / 2 - 0.05 && Math.abs(z) < ROOM.D / 2 - 0.05;
    },
    placeItem, removeRecord, clearAll, disposeTree, rotateRecord, setRecordRotation,
    startGhost, endGhost, startMoveGhost, endMoveGhost, updateGhost, spotTaken, autoSpot, autoWallSpot, pointerToWorld, pointerToWall,
    snapWall, wallSlotToTransform, placeArtwork,
    setRoomSize, refreshCamera, setSignText,
    render() { controls.update(); renderer.render(scene, camera); },
    resize() {
      const w = Math.max(1, innerWidth);
      const h = Math.max(1, innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, true);
    },
  };
}