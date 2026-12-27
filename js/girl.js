/* ============================================================
   girl.js —— 屋子里那个会走会跳会打招呼的小女孩
   全部用 three.js 基础几何体拼出来，没有任何外部模型文件。
   ------------------------------------------------------------
   用法：
     const girl = createGirl();            // 造一个
     girl.group.position.set(0, 0, 1);     // 摆位置
     girl.update(dt);                      // 每帧调用，自己算走路/动作
     girl.say();       // 打个招呼（说话气泡 + 挥手 + 音效由外部处理）
     girl.cheer();     // 开心地蹦一下
     girl.lookAt(x, z); // 转身面向某点
   ============================================================ */

import * as THREE from 'three';

/* ---------- 配色 ---------- */
const SKIN = '#ffd9bd';
const SKIN_DARK = '#f3c3a1';
const HAIR = '#6b4a34';        // 深棕：别再深了，远看会糊成黑块
const HAIR_HI = '#8a6248';     // 挑染的发束
const DRESS = '#ff9ec7';
const DRESS_DARK = '#f276a9';
const APRON = '#fff5fa';
const SOCK = '#fffdf8';
const SHOE = '#7b5bd6';
const BLUSH = '#ff8fae';
const EYE = '#3a2a22';

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.75,
    metalness: 0.02,
    ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 1 } : {}),
  });
}

function mesh(geo, color, opts) {
  const m = new THREE.Mesh(geo, mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ============================================================
   造一条腿（髋在原点，向下延伸）
   ============================================================ */
function makeLeg(side) {
  const hip = new THREE.Group();        // 旋转轴 = 髋关节

  // 大腿 + 小腿合成一根圆柱（卡通风格不用分节）
  const thigh = mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.34, 14), SKIN);
  thigh.position.y = -0.17;
  hip.add(thigh);

  // 白袜子
  const sock = mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.13, 14), SOCK);
  sock.position.y = -0.4;
  hip.add(sock);

  // 小鞋子
  const shoe = new THREE.Group();
  const shoeBody = mesh(new THREE.SphereGeometry(0.072, 14, 10), SHOE);
  shoeBody.scale.set(1, 0.72, 1.42);
  shoe.add(shoeBody);
  const strap = mesh(new THREE.BoxGeometry(0.1, 0.026, 0.03), '#fff');
  strap.position.set(0, 0.035, 0.012);
  shoe.add(strap);
  shoe.position.set(0, -0.47, 0.022);
  hip.add(shoe);

  hip.position.x = side * 0.072;
  return { hip, shoe };
}

/* ============================================================
   造一条手臂（肩在原点，向下延伸）
   ============================================================ */
function makeArm(side) {
  const shoulder = new THREE.Group();   // 旋转轴 = 肩关节

  // 泡泡袖（露肩款：只包住肩头，胳膊从下面出来）
  const sleeve = mesh(new THREE.SphereGeometry(0.070, 14, 10), DRESS);
  sleeve.scale.set(1, 0.95, 1);
  sleeve.position.y = -0.004;
  shoulder.add(sleeve);

  // 手臂：从袖子里一直长到手，分成上臂+前臂两节，颜色和脸一致（同一个人）
  const upper = mesh(new THREE.CylinderGeometry(0.040, 0.036, 0.115, 12), SKIN);
  upper.position.y = -0.068;
  shoulder.add(upper);

  const fore = mesh(new THREE.CylinderGeometry(0.035, 0.031, 0.110, 12), SKIN);
  fore.position.y = -0.180;
  shoulder.add(fore);

  // 手肘处一点点圆角，别让两节圆柱之间有硬缝
  const elbow = mesh(new THREE.SphereGeometry(0.036, 10, 8), SKIN);
  elbow.position.y = -0.126;
  elbow.scale.set(1, 0.9, 1);
  shoulder.add(elbow);

  // 小手掌（比胳膊略扁一点，看起来像只小手）
  const hand = mesh(new THREE.SphereGeometry(0.043, 12, 10), SKIN);
  hand.scale.set(1, 1.05, 0.82);
  hand.position.y = -0.252;
  shoulder.add(hand);

  /* 肩关节必须挂在领口（下巴下方），不能高过头顶。
     head.y=0.6、头骨半径 0.1785 → 头顶 0.7785、下巴 0.4215。
     取 0.42：手臂垂下时手在 y≈0.17（腰侧），抬满 1.05 弧度时手在 y≈0.29（胸口），
     永远够不到下巴，更不会跑到脸前面。 */
  shoulder.position.set(side * 0.126, 0.42, 0);
  // 手臂自然外张的原因：让手从蓬松裙摆旁露出来（数值与 update() 里一致）
  shoulder.rotation.z = -side * 0.26;
  return { shoulder, hand };
}

/* ============================================================
   主建造函数
   ============================================================ */
export function createGirl() {
  const group = new THREE.Group();
  group.name = 'girl';

  /* ---------- 身体：从脚往上叠 ---------- */
  const bodyRoot = new THREE.Group();    // 整体上下起伏 / 微微摇摆都作用在这里
  bodyRoot.position.y = 0.5;             // 髋关节高度
  group.add(bodyRoot);

  /* --- 两条腿（挂在 bodyRoot 上，髋在 0） --- */
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyRoot.add(legL.hip, legR.hip);

  /* --- 裙子 --- */
  const skirt = mesh(new THREE.ConeGeometry(0.245, 0.34, 18), DRESS);
  skirt.position.y = 0.12;
  skirt.rotation.y = Math.PI / 18;
  bodyRoot.add(skirt);

  // 裙摆一圈蕾丝边
  const hem = mesh(new THREE.TorusGeometry(0.222, 0.017, 6, 22), '#ffe6f1');
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.045;
  bodyRoot.add(hem);

  // 围裙
  const apron = mesh(new THREE.BoxGeometry(0.155, 0.2, 0.022), APRON);
  apron.position.set(0, 0.075, 0.2);
  bodyRoot.add(apron);
  const apronHeart = mesh(new THREE.SphereGeometry(0.026, 10, 8), DRESS_DARK);
  apronHeart.scale.set(1, 0.9, 0.5);
  apronHeart.position.set(0, 0.11, 0.213);
  bodyRoot.add(apronHeart);

  /* --- 上身 --- */
  const torso = mesh(new THREE.CylinderGeometry(0.118, 0.15, 0.26, 16), DRESS_DARK);
  torso.position.y = 0.3;
  bodyRoot.add(torso);

  // 领口 + 蝴蝶结
  const collar = mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 18), '#fff');
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.425;
  bodyRoot.add(collar);
  for (const s of [-1, 1]) {
    const bow = mesh(new THREE.SphereGeometry(0.032, 10, 8), DRESS_DARK);
    bow.scale.set(1.15, 0.85, 0.55);
    bow.position.set(s * 0.032, 0.415, 0.088);
    bow.rotation.z = s * 0.45;
    bodyRoot.add(bow);
  }
  const bowKnot = mesh(new THREE.SphereGeometry(0.019, 10, 8), '#fff');
  bowKnot.position.set(0, 0.415, 0.098);
  bodyRoot.add(bowKnot);

  /* --- 两条手臂 --- */
  const armL = makeArm(-1);
  const armR = makeArm(1);
  bodyRoot.add(armL.shoulder, armR.shoulder);

  /* --- 头 --- */
  const neck = mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.05, 12), SKIN_DARK);
  neck.position.y = 0.445;
  bodyRoot.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.6;                 // 头中心
  bodyRoot.add(head);

  const skull = mesh(new THREE.SphereGeometry(0.175, 28, 22), SKIN);
  skull.scale.set(1, 1.02, 1.0);
  head.add(skull);

  /* 一颗"整圆"的头 —— 头发只当贴片用，绝不参与遮挡。
     头骨半径 0.175、z 向不压缩，所以前表面 z = 0.175。
     所有头发和五官都按这个数排队。 */

  // 耳朵
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.036, 10, 8), SKIN);
    ear.scale.set(0.55, 1, 0.8);
    ear.position.set(s * 0.172, -0.008, 0.006);
    head.add(ear);
  }

  /* --- 五官 ---
     全部贴在头骨表面之外（头骨前表面 z = 0.175）。
     眼睛 y=0.006、嘴 y=-0.055，整块脸占 y ∈ [-0.09, 0.05]，
     所以刘海下缘（球壳 theta 边界）必须比其他部位抬得更高。 */
  const face = new THREE.Group();
  face.position.z = 0.174;
  head.add(face);

  // 眼睛（白 + 黑 + 高光）
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.056, 0.004, 0);
    const white = mesh(new THREE.SphereGeometry(0.028, 14, 12), '#ffffff');
    white.scale.set(1, 1.2, 0.42);
    eye.add(white);
    const iris = mesh(new THREE.SphereGeometry(0.019, 14, 12), EYE);
    iris.scale.set(1, 1.15, 0.5);
    iris.position.z = 0.012;
    eye.add(iris);
    const shine = mesh(new THREE.SphereGeometry(0.0072, 8, 6), '#ffffff');
    shine.scale.z = 0.5;
    shine.position.set(s * 0.006, 0.011, 0.024);
    eye.add(shine);
    // 睫毛
    const lash = mesh(new THREE.BoxGeometry(0.038, 0.008, 0.008), EYE);
    lash.position.set(0, 0.03, 0.006);
    lash.rotation.z = s * 0.12;
    eye.add(lash);
    face.add(eye);
    eyes.push(eye);
  }

  // 腮红
  for (const s of [-1, 1]) {
    const blush = new THREE.Mesh(
      new THREE.CircleGeometry(0.027, 14),
      new THREE.MeshBasicMaterial({ color: BLUSH, transparent: true, opacity: 0.5 })
    );
    blush.scale.set(1, 0.72, 1);
    blush.position.set(s * 0.097, -0.036, 0.004);
    face.add(blush);
  }

  // 嘴（笑）
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.007, 6, 14, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#e05c7a', roughness: 0.6 })
  );
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.046, 0.006);
  face.add(mouth);

  /* --- 头发 ---
     几何约束（前几轮反复踩坑，别再违反）：
       1. 头骨前表面 z = 0.175（半径 0.175、z 不压缩）。
          头发在 z 向必须比它小，否则整颗头被一层深色罩子盖住。
       2. 头发必须连续盖住「头顶 → 后脑 → 两侧」，中间不能有缝。
       3. 正面那块脸要用同一组 phi 切出来，主体和刘海共用，边缘才严丝合缝。
       4. 刘海下缘停在眉毛上方：眼睛 y≈0.006，刘海球壳下缘 y ≈ 0.09 才安全。
      关键：THREE.SphereGeometry 的 phi 从 **-X 轴** 起算（源码 x=-r·cos φ·sin θ，z=r·sin φ·sin θ）：
        phi = 0      -> (-r, 0, 0)   正左
        phi = π/2    -> ( 0, 0, r)   正前（+Z）  ← 脸在这边
        phi = π      -> ( r, 0, 0)   正右
        phi = 3π/2   -> ( 0, 0,-r)   正后
      要在正前方挖一个半角 H 的缺口，必须 phiStart = π/2 + H，扫 2π - 2H。
      之前写成 phiStart = -H，缺口落到后脑勺，整张脸被头发包住 —— 那个 bug 找了很久。 */
  const HAIR_R = 0.186;                    // 比头骨 0.175 厚 11mm（头发要看得见厚度）
  const HOLE = 0.86;                       // 正面缺口半角（rad ≈ 49°），整张脸露出来
  const PHI_START = Math.PI / 2 + HOLE;    // 从缺口右边缘起
  const PHI_LEN = Math.PI * 2 - HOLE * 2;  // 绕过背面,到缺口左边缘

  const hair = new THREE.Group();
  head.add(hair);

  // 1) 主体球壳：theta 从头顶一直包到后颈，正前方切掉一片
  const hairShell = mesh(
    new THREE.SphereGeometry(
      HAIR_R, 48, 28,
      PHI_START, PHI_LEN,
      Math.PI * 0.012,
      Math.PI * 0.845
    ),
    HAIR
  );
  hairShell.scale.set(1.02, 1.02, 0.935);  // z 向 0.1739 < 头骨 0.175，厚但不过界
  hair.add(hairShell);

  // 2) 头顶极区圆盖（同一半径、同一缩放，接缝处不会露头皮）
  const cap = mesh(
    new THREE.SphereGeometry(HAIR_R, 48, 16, 0, Math.PI * 2, 0, Math.PI * 0.016),
    HAIR
  );
  cap.scale.set(1.02, 1.02, 0.935);
  cap.position.y = 0.0004;
  hair.add(cap);

  // 3) 额前刘海：这一环的缺口要比主体窄（只留眼睛以下那条），
//    这样额头被刘海盖住，脸只从眼睛高度往下露出来。
  const BANG_HOLE = HOLE - 0.30;                     // 比主体缺口窄 ~17°
  const bangShell = mesh(
    new THREE.SphereGeometry(
      HAIR_R, 48, 22,
      Math.PI / 2 + BANG_HOLE, Math.PI * 2 - BANG_HOLE * 2,
      Math.PI * 0.012,
      Math.PI * 0.285                                 // 压到眉毛上沿
    ),
    HAIR
  );
  bangShell.scale.set(1.02, 1.02, 0.925);             // z 向 0.1720 < 0.175
  hair.add(bangShell);

  // 4) 刘海下缘：一排小发束，中间最高、两侧渐渐低一点，
  //    形成「中间平、两边顺下来」的弧形刘海，而不是一个尖角。
  //    角度用 SphereGeometry 的 phi 约定：phi=π/2 是正前（+Z）
  for (let i = 0; i < 11; i++) {
    const t = (i / 10 - 0.5) * 2;                        // -1..1
    const phi = Math.PI / 2 + t * (BANG_HOLE - 0.05);
    /* 中间(0)压平、两边(-1/1)顺下去：
       用 t² 让中间一段几乎不变，只让两端下垂，看起来才像刘海不是假发片。 */
    const drop = t * t * 0.026;
    const tuft = mesh(
      new THREE.SphereGeometry(0.030, 12, 8),
      i % 4 === 0 ? HAIR_HI : HAIR
    );
    // 中间的发束更扁更宽（连成一片），两端稍窄（有层次）
    const wide = 1.42 - Math.abs(t) * 0.34;
    tuft.scale.set(wide, 0.34, 0.20);
    tuft.position.set(
      -Math.cos(phi) * HAIR_R * 0.952,
      0.132 - drop,
      Math.sin(phi) * HAIR_R * 0.952 * 0.948
    );
    tuft.rotation.y = -phi + Math.PI / 2;
    tuft.rotation.z = -t * 0.16;
    hair.add(tuft);
  }

  // 5) 两侧鬓发（盖住耳朵上半截，别伸到脸前面去）
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.SphereGeometry(0.050, 12, 10), HAIR);
    side.scale.set(0.40, 1.25, 0.90);
    side.position.set(s * 0.178, -0.020, -0.030);
    hair.add(side);
  }

  // 6) 两个小辫子（会跟着晃，挂在上后脑两侧）
  const pigtails = [];
  for (const s of [-1, 1]) {
    const tail = new THREE.Group();
    tail.position.set(s * 0.150, -0.030, -0.080);
    const a = mesh(new THREE.SphereGeometry(0.055, 12, 10), HAIR);
    a.scale.set(0.92, 1.15, 0.92);
    tail.add(a);
    const b = mesh(new THREE.SphereGeometry(0.046, 12, 10), HAIR_HI);
    b.scale.set(0.92, 1.2, 0.92);
    b.position.y = -0.082;
    tail.add(b);
    // 粉色发绳
    const band = mesh(new THREE.TorusGeometry(0.034, 0.010, 6, 14), DRESS);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.040;
    tail.add(band);
    hair.add(tail);
    pigtails.push(tail);
  }

  // 7) 头顶小发夹（放在发顶侧前方，别贴到脸）
  const clip = mesh(new THREE.SphereGeometry(0.022, 10, 8), '#ffd76b');
  clip.position.set(0.090, 0.148, 0.085);
  hair.add(clip);

  /* ---------- 状态 ---------- */
  const JUMP_TIME = 0.72;
  const state = {
    phase: 0,          // 走路周期
    timer: 0,          // 当前动作剩余时间
    action: 'idle',    // idle | walk | wave | jump | clap | dance | sit | look
    waveArm: 1,        // 挥手用哪只手（1 = 右）
    blinkT: 0,         // 眨眼计时
    blinkHold: 0,      // 闭眼剩余
    speakT: 0,         // 说话计时（嘴动）
  };

  /* ---------- 眨眼 ---------- */
  function updateBlink(dt) {
    state.blinkT -= dt;
    if (state.blinkHold > 0) {
      state.blinkHold -= dt;
      const k = state.blinkHold > 0 ? 0.06 : 1;
      for (const e of eyes) {
        e.children[0].scale.y = 1.18 * k;
        e.children[1].scale.y = 1.15 * k;
      }
    } else if (state.blinkT <= 0) {
      state.blinkHold = 0.11;
      state.blinkT = 2.2 + Math.random() * 3.4;
    } else {
      for (const e of eyes) {
        e.children[0].scale.y = 1.18;
        e.children[1].scale.y = 1.15;
      }
    }
  }

  /* ============================================================
     每帧更新
     ============================================================ */
  function update(dt) {
    const d = Math.min(dt, 0.06);     // 掉帧保护
    state.timer = Math.max(0, state.timer - d);
    state.speakT = Math.max(0, state.speakT - d);
    updateBlink(d);

    const a = state.timer > 0 ? state.action : 'idle';
    let bob = 0;

    /* 腿和手的基础姿势 */
    let legSwing = 0;
    let armSwingL = 0;
    let armSwingR = 0;
    let armLiftL = 0;
    let armLiftR = 0;
    let lean = 0;
    let headTilt = 0;

    if (a === 'walk') {
      state.phase += d * 9.2;
      legSwing = Math.sin(state.phase) * 0.72;
      armSwingL = -Math.sin(state.phase) * 0.5;
      armSwingR = Math.sin(state.phase) * 0.5;
      bob = Math.abs(Math.sin(state.phase)) * 0.028;
      lean = 0.055;
      bodyRoot.rotation.z = Math.sin(state.phase) * 0.045;
      // 辫子甩起来
      for (const t of pigtails) t.rotation.x = -Math.sin(state.phase) * 0.28 - 0.1;
    } else if (a === 'wave') {
      // 举起一只手在肩膀外侧左右摇（上限 1.05，别翻到头顶挡住脸）
      const w = state.waveArm;
      const swing = Math.sin(state.timer * 13) * 0.22;
      if (w > 0) {
        armLiftR = 0.95 + swing;
        armSwingR = 0.16;
      } else {
        armLiftL = 0.95 + swing;
        armSwingL = 0.16;
      }
      headTilt = Math.sin(state.timer * 6.5) * 0.08;
      bob = Math.sin(state.timer * 6.5) * 0.008;
      bodyRoot.rotation.z = 0;
      for (const t of pigtails) t.rotation.x = Math.sin(state.timer * 7) * 0.16;
    } else if (a === 'jump') {
      // 一次完整跳跃
      const total = JUMP_TIME;
      const p = 1 - state.timer / total;         // 0..1
      const up = Math.sin(Math.PI * Math.min(1, p * 1.0));
      bob = up * 0.26;
      legSwing = up * 0.5;
      armLiftL = up * 0.95;
      armLiftR = up * 0.95;
      bodyRoot.rotation.z = 0;
      for (const t of pigtails) t.rotation.x = -up * 0.6;
    } else if (a === 'clap') {
      // 拍手
      const c = Math.sin(state.timer * 17);
      armLiftL = 0.86 + c * 0.14;
      armLiftR = 0.86 + c * 0.14;
      bob = Math.abs(c) * 0.014;
      headTilt = Math.sin(state.timer * 8.5) * 0.06;
      bodyRoot.rotation.z = 0;
    } else if (a === 'dance') {
      // 左右摇摆转圈
      state.phase += d * 7.5;
      const s = Math.sin(state.phase);
      bodyRoot.rotation.z = s * 0.13;
      legSwing = s * 0.2;
      armSwingL = -s * 0.8;
      armSwingR = s * 0.8;
      armLiftL = 0.48 + s * 0.30;
      armLiftR = 0.48 - s * 0.30;
      bob = Math.abs(Math.cos(state.phase)) * 0.02;
      headTilt = s * 0.14;
      bodyRoot.rotation.y = s * 0.5;
      for (const t of pigtails) t.rotation.x = -s * 0.35;
    } else if (a === 'look') {
      // 张望
      headTilt = Math.sin(state.timer * 4) * 0.4;
      bob = Math.sin(state.timer * 3) * 0.006;
      bodyRoot.rotation.z = 0;
      for (const t of pigtails) t.rotation.x = 0;
    } else {
      // idle：轻轻呼吸 + 微微摆
      bob = Math.sin(performance.now() / 780) * 0.007;
      bodyRoot.rotation.z *= 0.85;
      bodyRoot.rotation.y *= 0.9;
      legSwing = 0;
      armSwingL = Math.sin(performance.now() / 1100) * 0.05;
      armSwingR = -armSwingL;
      headTilt = Math.sin(performance.now() / 1900) * 0.05;
      for (const t of pigtails) t.rotation.x *= 0.9;
    }

    /* 应用到关节 */
    legL.hip.rotation.x = legSwing;
    legR.hip.rotation.x = -legSwing;
    legL.hip.rotation.z = 0;
    legR.hip.rotation.z = 0;

    armL.shoulder.rotation.x = armSwingL;
    armR.shoulder.rotation.x = armSwingR;
    /* 手臂网格挂在肩组里沿 -Y 垂下（手在 y=-0.3）。
       绕 z 转：左臂（肩在 -x）用负值 = 往外侧张；右臂（肩在 +x）用正值 = 往外侧张。
       两边都必须「往外张」，所以符号相反、绝对值同步。
       抬手角度上限压在 1.05 弧度（60°）——再高泡泡袖就翻到头顶了。 */
    const LIFT_MAX = 1.05;
    const liftL = Math.min(LIFT_MAX, Math.max(0, armLiftL));
    const liftR = Math.min(LIFT_MAX, Math.max(0, armLiftR));
    armL.shoulder.rotation.z = -(0.26 + liftL);
    armR.shoulder.rotation.z = 0.26 + liftR;

    bodyRoot.position.y = 0.5 + bob;
    bodyRoot.rotation.x = lean;
    head.rotation.z = headTilt;
    head.rotation.y = (a === 'dance' ? 0 : head.rotation.y * 0.9);

    /* 说话时嘴巴动 */
    if (state.speakT > 0) {
      const open = 0.75 + Math.abs(Math.sin(performance.now() / 95)) * 1.5;
      mouth.scale.set(1.06, open, 1);
    } else {
      mouth.scale.set(1, 1, 1);
    }
  }

  /* ============================================================
     对外动作
     ============================================================ */
  function play(name, dur) {
    state.action = name;
    state.timer = dur;
    if (name === 'walk') state.phase = 0;
  }

  function wave(dur = 1.8, which = 1) {
    state.waveArm = which;
    play('wave', dur);
  }
  function jump() { play('jump', JUMP_TIME); }
  function clap(dur = 1.2) { play('clap', dur); }
  function dance(dur = 2.4) { play('dance', dur); }
  function look(dur = 1.6) { play('look', dur); }
  function talk(dur = 1.6) { state.speakT = Math.max(state.speakT, dur); }

  /* 转身面向世界坐标某点（平滑）。
     模型的脸朝 local +Z（五官都在 z 正方向），所以 local +Z 指向目标 = atan2(dx, dz)。
     别再随手加 π —— 那会让她背对目标。 */
  function faceTo(x, z, dt = 0.16) {
    const dx = x - group.position.x;
    const dz = z - group.position.z;
    if (Math.abs(dx) < 1e-4 && Math.abs(dz) < 1e-4) return;
    const want = Math.atan2(dx, dz);
    let diff = want - group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    group.rotation.y += diff * Math.min(1, dt * 7);
  }

  /* 立刻面向某点（不插值） */
  function faceToNow(x, z) {
    group.rotation.y = Math.atan2(x - group.position.x, z - group.position.z);
  }

  return {
    group, bodyRoot, head, legL, legR, armL, armR, pigtails, mouth, eyes,
    update, play, wave, jump, clap, dance, look, talk, faceTo, faceToNow,
    get action() { return state.timer > 0 ? state.action : 'idle'; },
    isBusy() { return state.timer > 0; },
  };
}