/* ============================================================
   catalog.js —— 所有小屋物件 & 商品的定义
   每个物件都用 three.js 基础几何体程序化拼出来，零外部模型依赖。
   ============================================================ */

import * as THREE from 'three';

const PI = Math.PI;

export function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.02,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

/* ============================================================
   基础零件拼装助手
   ============================================================ */
function box(w, h, d, color, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, color, seg = 20, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function sph(r, color, seg = 20, opts) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2)), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cone(r, h, color, seg = 16, opts) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function put(parent, child, x = 0, y = 0, z = 0) {
  child.position.set(x, y, z);
  parent.add(child);
  return child;
}

/* ============================================================
   物件建造器
   ============================================================ */
const B = {};

/* ---- 家具 ---- */
B.bed = () => {
  const g = new THREE.Group();
  put(g, box(1.06, 0.18, 1.5, '#e9c49a'), 0, 0.26, 0);
  put(g, box(0.96, 0.2, 1.38, '#ffd0e2'), 0, 0.42, 0);
  put(g, box(0.96, 0.08, 0.58, '#fff3f8'), 0, 0.53, -0.4);
  put(g, box(0.98, 0.07, 0.78, '#ff9ec7'), 0, 0.55, 0.34);
  put(g, box(1.06, 0.34, 0.1, '#e9c49a'), 0, 0.56, -0.72);
  put(g, box(1.06, 0.26, 0.1, '#e9c49a'), 0, 0.42, 0.72);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) put(g, cyl(0.045, 0.045, 0.2, '#c99a6b'), s * 0.46, 0.1, t * 0.66);
  }
  return g;
};

B.nightstand = () => {
  const g = new THREE.Group();
  put(g, box(0.56, 0.5, 0.5, '#f7d9b5'), 0, 0.36, 0);
  put(g, box(0.5, 0.16, 0.04, '#ffe9cf'), 0, 0.46, 0.26);
  put(g, sph(0.035, '#f2a213'), 0, 0.46, 0.28);
  put(g, cyl(0.07, 0.09, 0.16, '#8ecae6'), 0, 0.68, 0);
  put(g, cone(0.16, 0.2, '#fff3c4', 18), 0, 0.82, 0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) put(g, cyl(0.035, 0.035, 0.12, '#c99a6b'), s * 0.23, 0.06, t * 0.2);
  return g;
};

B.bookshelf = () => {
  const g = new THREE.Group();
  const W = 0.98, H = 1.42, D = 0.32;
  const wood = '#f7e3c6', wood2 = '#efd8b6';
  // 背板（薄，靠后）
  put(g, box(W, H, 0.04, wood2), 0, H / 2, -D / 2 + 0.02);
  // 左右侧板
  for (const s of [-1, 1]) put(g, box(0.06, H, D, wood), s * (W / 2 - 0.03), H / 2, 0);
  // 顶板与底板
  put(g, box(W, 0.06, D, wood), 0, H - 0.03, 0);
  put(g, box(W, 0.06, D, wood), 0, 0.03, 0);

  const colors = ['#ff9ec7', '#8ecae6', '#ffd76b', '#8ee0b8', '#c3a6ff', '#ffab7b', '#ff8fa3', '#9ad0f5'];
  const rows = 3;
  const innerH = (H - 0.12) / rows;
  for (let row = 0; row < rows; row++) {
    const baseY = 0.06 + row * innerH;
    // 隔板
    if (row > 0) put(g, box(W - 0.12, 0.035, D - 0.02, wood), 0, baseY, 0);
    // 一层书：竖着站，靠背板立在隔板上
    let x = -W / 2 + 0.09;
    const zFront = D / 2 - 0.05;
    let k = 0;
    while (x < W / 2 - 0.12) {
      const w = 0.055 + Math.random() * 0.045;
      const h = innerH * (0.66 + Math.random() * 0.2);
      const c = colors[(row * 5 + k) % colors.length];
      const wobble = (Math.random() - 0.5) * 0.03;
      put(g, box(w, h, 0.16, c), x + w / 2, baseY + 0.018 + h / 2, zFront - 0.09 + wobble);
      x += w + 0.012;
      k++;
      if (Math.random() < 0.12) x += 0.05;   // 偶尔留个空
    }
    // 一层里再斜靠一本，看起来更活泼
    const lean = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, innerH * 0.62, 0.16),
      new THREE.MeshLambertMaterial({ color: colors[(row * 3 + 2) % colors.length] })
    );
    lean.position.set(W / 2 - 0.16, baseY + 0.018 + innerH * 0.31, zFront - 0.09);
    lean.rotation.z = 0.28;
    lean.castShadow = true;
    lean.receiveShadow = true;
    g.add(lean);
  }
  // 最上层搁一本书平躺
  put(g, box(0.3, 0.035, 0.2, '#c3a6ff'), 0.1, H + 0.02, 0);
  return g;
};

B.table = () => {
  const g = new THREE.Group();
  put(g, cyl(0.42, 0.42, 0.08, '#ffe9c9', 20), 0, 0.62, 0);
  put(g, cyl(0.32, 0.32, 0.03, '#fff6e6', 20), 0, 0.67, 0);
  put(g, cyl(0.07, 0.09, 0.56, '#e0b98b'), 0, 0.3, 0);
  put(g, cyl(0.28, 0.3, 0.05, '#e0b98b'), 0, 0.03, 0);
  put(g, cyl(0.06, 0.08, 0.16, '#a8dadc'), 0.2, 0.76, 0.05);
  put(g, sph(0.08, '#ff9ec7'), 0.2, 0.87, 0.05);
  return g;
};

B.chair = () => {
  const g = new THREE.Group();
  put(g, box(0.42, 0.07, 0.42, '#ffd6e8'), 0, 0.4, 0);
  put(g, box(0.42, 0.42, 0.06, '#ffd6e8'), 0, 0.62, -0.18);
  for (const s of [-1, 1]) for (const t of [-1, 1]) put(g, cyl(0.03, 0.03, 0.4, '#e0b98b'), s * 0.16, 0.2, t * 0.16);
  return g;
};

B.rug = () => {
  const g = new THREE.Group();
  put(g, box(1.4, 0.03, 1.0, '#ffd0e2'), 0, 0.015, 0);
  put(g, box(1.2, 0.035, 0.82, '#ffe9f3'), 0, 0.02, 0);
  put(g, box(0.8, 0.04, 0.5, '#c3e8ff'), 0, 0.025, 0);
  return g;
};

B.toybox = () => {
  const g = new THREE.Group();
  put(g, box(0.66, 0.42, 0.46, '#8ecae6'), 0, 0.21, 0);
  put(g, box(0.7, 0.06, 0.5, '#6fb6d6'), 0, 0.44, 0);
  put(g, sph(0.1, '#ff9ec7'), -0.16, 0.5, 0.02);
  put(g, sph(0.08, '#ffd76b'), 0.12, 0.49, 0.06);
  put(g, cyl(0.05, 0.05, 0.18, '#8ee0b8'), 0, 0.52, -0.06);
  return g;
};

B.lamp = () => {
  const g = new THREE.Group();
  put(g, cyl(0.18, 0.22, 0.05, '#e0b98b'), 0, 0.03, 0);
  put(g, cyl(0.028, 0.028, 1.1, '#f2d5a8'), 0, 0.58, 0);
  put(g, cone(0.3, 0.32, '#fff3c4', 20), 0, 1.24, 0);
  put(g, sph(0.07, '#ffe9a8', 12, { emissive: '#ffe9a8', emissiveIntensity: 0.9 }), 0, 1.14, 0);
  return g;
};

B.plant = () => {
  const g = new THREE.Group();
  put(g, cyl(0.15, 0.19, 0.28, '#e88a5a', 16), 0, 0.14, 0);
  put(g, cyl(0.16, 0.16, 0.03, '#7a4a2a'), 0, 0.28, 0);
  const leafC = ['#7fd18d', '#5cbb76', '#9fe0a6'];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    const leaf = sph(0.11, leafC[i % 3], 12);
    leaf.scale.set(1, 0.5, 1.5);
    put(g, leaf, Math.cos(a) * 0.11, 0.42, Math.sin(a) * 0.11);
    leaf.rotation.set(0.4 * Math.cos(a), -a, 0.4 * Math.sin(a));
  }
  return g;
};

B.mirror = () => {
  const g = new THREE.Group();
  put(g, box(0.62, 1.02, 0.05, '#ffe0b8'), 0, 0.55, 0);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.9),
    new THREE.MeshStandardMaterial({ color: '#cfe9f5', roughness: 0.12, metalness: 0.75 })
  );
  put(g, glass, 0, 0.55, 0.032);
  put(g, sph(0.07, '#ff9ec7'), 0, 1.12, 0);
  return g;
};

B.window = () => {
  const g = new THREE.Group();
  put(g, box(0.92, 0.92, 0.07, '#fff4e2'), 0, 0.9, 0);
  put(g, box(0.74, 0.74, 0.05, '#bfe9ff', { emissive: '#cdefff', emissiveIntensity: 0.35, roughness: 0.2 }), 0, 0.9, 0.01);
  put(g, box(0.06, 0.74, 0.07, '#fff4e2'), 0, 0.9, 0.03);
  put(g, box(0.74, 0.06, 0.07, '#fff4e2'), 0, 0.9, 0.03);
  put(g, box(0.56, 0.05, 0.14, '#ffe0b8'), 0, 0.4, 0.07);
  return g;
};

B.picture = () => {
  const g = new THREE.Group();
  put(g, box(0.52, 0.62, 0.05, '#ffe0b8'), 0, 1.0, 0);
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.52),
    new THREE.MeshStandardMaterial({ color: '#ffd0e2', roughness: 0.9 })
  );
  put(g, art, 0, 1.0, 0.03);
  return g;
};

B.balloon = () => {
  const g = new THREE.Group();
  put(g, cyl(0.006, 0.006, 0.55, '#c9b8a5'), 0, 0.28, 0);
  const b = sph(0.19, '#ff9ec7', 18);
  b.scale.set(1, 1.18, 1);
  put(g, b, 0, 0.78, 0);
  put(g, cone(0.05, 0.08, '#f56ba4', 8), 0, 0.58, 0);
  return g;
};

B.clock = () => {
  const g = new THREE.Group();
  const body = cyl(0.2, 0.2, 0.07, '#ffd0e2', 24);
  body.rotation.x = PI / 2;
  put(g, body, 0, 1.6, 0);
  const face = cyl(0.16, 0.16, 0.02, '#fffdf6', 24);
  face.rotation.x = PI / 2;
  put(g, face, 0, 1.6, 0.045);
  put(g, box(0.02, 0.09, 0.01, '#5a4636'), 0, 1.64, 0.06);
  put(g, box(0.06, 0.02, 0.01, '#5a4636'), 0.03, 1.6, 0.06);
  return g;
};

B.sofa = () => {
  const g = new THREE.Group();
  put(g, box(0.94, 0.28, 0.5, '#b8a4ff'), 0, 0.28, 0);
  put(g, box(0.94, 0.44, 0.14, '#a58cf0'), 0, 0.6, -0.18);
  put(g, box(0.12, 0.34, 0.5, '#a58cf0'), -0.41, 0.5, 0);
  put(g, box(0.12, 0.34, 0.5, '#a58cf0'), 0.41, 0.5, 0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) put(g, cyl(0.035, 0.035, 0.14, '#c9b8a5'), s * 0.38, 0.07, t * 0.19);
  put(g, box(0.3, 0.3, 0.1, '#ffd76b'), -0.14, 0.58, -0.1);
  return g;
};

B.shelf = () => {
  const g = new THREE.Group();
  put(g, box(0.72, 0.06, 0.26, '#fff0d8'), 0, 1.4, 0);
  for (const t of [-1, 1]) put(g, box(0.06, 0.3, 0.26, '#ffe0b8'), t * 0.33, 1.25, 0);
  const items = ['#ff9ec7', '#8ecae6', '#ffd76b', '#8ee0b8', '#c3a6ff'];
  items.forEach((c, i) => put(g, cyl(0.05, 0.05, 0.16, c, 12), -0.22 + i * 0.11, 1.51, 0));
  return g;
};

B.banner = () => {
  const g = new THREE.Group();
  put(g, cyl(0.02, 0.02, 1.1, '#e0b98b'), -0.35, 1.1, 0);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.4),
    new THREE.MeshStandardMaterial({ color: '#ff9ec7', side: THREE.DoubleSide, roughness: 0.85 })
  );
  put(g, flag, 0, 1.5, 0);
  put(g, cyl(0.02, 0.02, 1.1, '#e0b98b'), 0.35, 1.1, 0);
  return g;
};

B.starMobile = () => {
  const g = new THREE.Group();
  put(g, cyl(0.005, 0.005, 0.6, '#c9b8a5'), 0, 1.55, 0);
  const starShape = new THREE.Shape();
  const spikes = 5, outer = 0.12, inner = 0.052;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (spikes * 2)) * PI * 2 - PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y); else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const geo = new THREE.ExtrudeGeometry(starShape, { depth: 0.04, bevelEnabled: false });
  const colors = ['#ffd76b', '#ff9ec7', '#8ecae6'];
  colors.forEach((c, i) => {
    const m = new THREE.Mesh(geo, mat(c, { emissive: c, emissiveIntensity: 0.25 }));
    m.position.set((i - 1) * 0.22, 1.24 + (i % 2) * 0.08, 0);
    m.rotation.z = i * 0.6;
    m.castShadow = true;
    g.add(m);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12), mat('#c9b8a5'));
    str.position.set((i - 1) * 0.22, 1.36 + (i % 2) * 0.04, 0);
    g.add(str);
  });
  return g;
};

/* ---- 公主 / 魔法 ---- */
B.magicWand = () => {
  const g = new THREE.Group();
  put(g, cyl(0.022, 0.028, 0.5, '#ffd0e2'), 0, 0.25, 0);
  put(g, sph(0.1, '#ffe9a8', 12, { emissive: '#ffe9a8', emissiveIntensity: 0.7 }), 0, 0.56, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    const s = cone(0.03, 0.1, '#fff3c4', 6, { emissive: '#fff3c4', emissiveIntensity: 0.6 });
    put(g, s, Math.cos(a) * 0.12, 0.56 + Math.sin(a) * 0.12, 0);
    s.rotation.z = a - PI / 2;
  }
  return g;
};

B.throne = () => {
  const g = new THREE.Group();
  put(g, box(0.6, 0.3, 0.5, '#c99ae8'), 0, 0.3, 0);
  put(g, box(0.6, 0.7, 0.12, '#b183d6'), 0, 0.75, -0.19);
  put(g, box(0.16, 0.5, 0.5, '#b183d6'), -0.28, 0.55, 0);
  put(g, box(0.16, 0.5, 0.5, '#b183d6'), 0.28, 0.55, 0);
  put(g, box(0.44, 0.08, 0.44, '#ffd0e2'), 0, 0.46, 0);
  put(g, cyl(0.09, 0.1, 0.06, '#ffd76b', 12), 0, 1.14, -0.15);
  return g;
};

B.tent = () => {
  const g = new THREE.Group();
  const canvas = cone(0.62, 0.85, '#ffb3d1', 5, { roughness: 0.9 });
  canvas.rotation.y = PI / 5;
  put(g, canvas, 0, 0.44, 0);
  const door = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.5, 3),
    new THREE.MeshStandardMaterial({ color: '#ffe9f3', side: THREE.DoubleSide, roughness: 1 })
  );
  put(g, door, 0, 0.27, 0.3);
  door.rotation.y = PI;
  put(g, cyl(0.012, 0.012, 1.0, '#e0b98b'), 0, 1.02, 0);
  put(g, sph(0.06, '#ffd76b'), 0, 1.06, 0);
  return g;
};

B.castle = () => {
  const g = new THREE.Group();
  put(g, box(1.1, 0.7, 1.1, '#cfe4ff'), 0, 0.35, 0);
  put(g, box(1.16, 0.08, 1.16, '#bdd8f5'), 0, 0.72, 0);
  const towers = [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]];
  for (const [x, z] of towers) {
    put(g, cyl(0.17, 0.19, 0.95, '#cfe4ff', 14), x, 0.47, z);
    put(g, cone(0.24, 0.36, '#ff9ec7', 14), x, 1.12, z);
    put(g, cyl(0.006, 0.006, 0.18, '#e0b98b'), x, 1.38, z);
    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ffd76b', side: THREE.DoubleSide })
    );
    put(g, fl, x + 0.08, 1.42, z);
  }
  put(g, box(0.3, 0.42, 0.06, '#a9825e'), 0, 0.21, 0.56);
  put(g, sph(0.03, '#ffd76b'), 0.09, 0.22, 0.6);
  return g;
};

/* ---- 零食 / 玩具 ---- */
B.candyJar = () => {
  const g = new THREE.Group();
  put(g, cyl(0.16, 0.14, 0.34, '#dff3ff', 18, { transparent: true, opacity: 0.55, roughness: 0.1 }), 0, 0.17, 0);
  const colors = ['#ff9ec7', '#ffd76b', '#8ee0b8', '#ffab7b', '#c3a6ff'];
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * PI * 2, r = Math.random() * 0.09;
    put(g, sph(0.045, colors[i % 5], 8), Math.cos(a) * r, 0.06 + Math.random() * 0.2, Math.sin(a) * r);
  }
  put(g, cyl(0.17, 0.17, 0.05, '#ff9ec7', 18), 0, 0.36, 0);
  put(g, sph(0.04, '#ff9ec7'), 0, 0.4, 0);
  return g;
};

B.cake = () => {
  const g = new THREE.Group();
  put(g, cyl(0.22, 0.22, 0.16, '#ffe0b8', 20), 0, 0.08, 0);
  put(g, cyl(0.23, 0.23, 0.06, '#ffb3d1', 20), 0, 0.18, 0);
  put(g, cyl(0.15, 0.15, 0.14, '#ffe9cf', 20), 0, 0.28, 0);
  put(g, cyl(0.16, 0.16, 0.05, '#ff9ec7', 20), 0, 0.37, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    put(g, cyl(0.012, 0.012, 0.1, '#fff3c4'), Math.cos(a) * 0.07, 0.45, Math.sin(a) * 0.07);
    put(g, sph(0.018, '#ffd76b', 6, { emissive: '#ffd76b', emissiveIntensity: 1 }), Math.cos(a) * 0.07, 0.51, Math.sin(a) * 0.07);
  }
  return g;
};

B.rubik = () => {
  const g = new THREE.Group();
  const s = 0.3;
  const faceColors = ['#ff6b6b', '#ffd76b', '#6bcb77', '#4d96ff', '#ffffff', '#ff9e3d'];
  const cube = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat('#f5f5f5', { roughness: 0.55 }));
  cube.castShadow = cube.receiveShadow = true;
  put(g, cube, 0, 0.18, 0);
  const off = s / 2 + 0.002;
  const dirs = [
    [0, 0, off, 0, 0, 0], [0, 0, -off, 0, PI, 0],
    [off, 0, 0, 0, PI / 2, 0], [-off, 0, 0, 0, -PI / 2, 0],
    [0, off, 0, -PI / 2, 0, 0], [0, -off, 0, PI / 2, 0, 0],
  ];
  dirs.forEach((d, i) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.82, s * 0.82), mat(faceColors[i], { roughness: 0.5 }));
    p.position.set(d[0], 0.18 + d[1], d[2]);
    p.rotation.set(d[3], d[4], d[5]);
    g.add(p);
  });
  put(g, cyl(0.14, 0.16, 0.03, '#e0b98b'), 0, 0.015, 0);
  return g;
};

B.bear = () => {
  const g = new THREE.Group();
  put(g, sph(0.2, '#d9a86c'), 0, 0.22, 0);
  put(g, sph(0.16, '#d9a86c'), 0, 0.46, 0);
  for (const s of [-1, 1]) {
    put(g, sph(0.065, '#c98f52'), s * 0.12, 0.58, 0);
    put(g, sph(0.05, '#ffe9cf'), s * 0.05, 0.47, 0.14);
  }
  put(g, sph(0.06, '#ffe9cf'), 0, 0.43, 0.15);
  put(g, sph(0.025, '#5a4636'), 0, 0.45, 0.2);
  for (const s of [-1, 1]) {
    put(g, sph(0.075, '#d9a86c'), s * 0.19, 0.25, 0.03);
    put(g, sph(0.08, '#d9a86c'), s * 0.1, 0.08, 0.02);
  }
  return g;
};

B.balloons = () => {
  const g = new THREE.Group();
  const cs = ['#ff9ec7', '#ffd76b', '#8ecae6', '#8ee0b8'];
  cs.forEach((c, i) => {
    const a = (i / cs.length) * PI * 2;
    const x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16;
    const b = sph(0.14, c, 16);
    b.scale.set(1, 1.2, 1);
    put(g, b, x, 1.0 + (i % 2) * 0.1, z);
    put(g, cyl(0.004, 0.004, 1.0, '#c9b8a5'), x, 0.5, z);
  });
  put(g, box(0.1, 0.06, 0.1, '#ffd76b'), 0, 0.03, 0);
  return g;
};

B.telescope = () => {
  const g = new THREE.Group();
  put(g, cyl(0.16, 0.2, 0.05, '#a9825e'), 0, 0.03, 0);
  put(g, cyl(0.03, 0.03, 0.5, '#c99a6b'), 0, 0.3, 0);
  const tube = cyl(0.09, 0.11, 0.55, '#8ecae6', 16);
  put(g, tube, 0, 0.62, 0.12);
  tube.rotation.x = -0.5;
  const ring = cyl(0.1, 0.1, 0.04, '#ffd76b', 16);
  put(g, ring, 0, 0.75, 0.28);
  ring.rotation.x = -0.5;
  return g;
};

B.skateboard = () => {
  const g = new THREE.Group();
  put(g, box(0.28, 0.04, 0.78, '#ff9ec7'), 0, 0.1, 0);
  put(g, box(0.3, 0.02, 0.78, '#ffd76b'), 0, 0.125, 0);
  for (const t of [-1, 1]) {
    const w = cyl(0.035, 0.035, 0.18, '#8ecae6', 10);
    put(g, w, 0, 0.06, t * 0.26);
    w.rotation.z = PI / 2;
  }
  return g;
};

B.rockinghorse = () => {
  const g = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 24, PI), mat('#e0b98b'));
  arc.castShadow = true;
  put(g, arc, 0, 0.09, 0);
  put(g, box(0.9, 0.05, 0.08, '#e0b98b'), 0, 0.09, 0);
  put(g, sph(0.16, '#fff3e0'), 0, 0.32, 0);
  put(g, sph(0.1, '#fff3e0'), 0.3, 0.44, 0);
  put(g, cyl(0.04, 0.05, 0.18, '#e8c9a0'), 0.36, 0.55, 0);
  put(g, box(0.06, 0.12, 0.06, '#c98f52'), 0.3, 0.56, 0);
  for (const t of [-1, 1]) {
    put(g, cyl(0.025, 0.025, 0.24, '#e0b98b'), -0.1, 0.2, t * 0.1);
    put(g, cyl(0.025, 0.025, 0.24, '#e0b98b'), 0.16, 0.2, t * 0.1);
  }
  put(g, box(0.2, 0.06, 0.2, '#ff9ec7'), 0, 0.44, 0);
  return g;
};

/* ---- 院子 ---- */
B.lantern = () => {
  const g = new THREE.Group();
  put(g, cyl(0.012, 0.012, 0.9, '#c99a6b'), 0, 0.45, 0);
  put(g, box(0.16, 0.05, 0.16, '#c99a6b'), 0, 0.9, 0.1);
  put(g, sph(0.09, '#ffe9a8', 12, { emissive: '#ffd76b', emissiveIntensity: 1.4 }), 0, 0.8, 0.1);
  put(g, cyl(0.1, 0.1, 0.03, '#c99a6b', 12), 0, 0.92, 0.1);
  return g;
};

B.tree = () => {
  const g = new THREE.Group();
  put(g, cyl(0.07, 0.1, 0.6, '#a9825e'), 0, 0.3, 0);
  const greens = ['#7fd18d', '#5cbb76', '#93dda1'];
  for (let i = 0; i < 3; i++) {
    const s = 0.34 - i * 0.06;
    put(g, sph(s, greens[i], 14), (Math.random() - 0.5) * 0.14, 0.7 + i * 0.16, (Math.random() - 0.5) * 0.14);
  }
  return g;
};

B.flowers = () => {
  const g = new THREE.Group();
  const cs = ['#ff9ec7', '#ffd76b', '#c3a6ff', '#ffffff', '#ff8fa3'];
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * PI * 2, r = 0.08 + Math.random() * 0.24;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(g, cyl(0.008, 0.008, 0.16, '#5cbb76'), x, 0.08, z);
    const c = cs[i % 5];
    for (let k = 0; k < 5; k++) {
      const aa = (k / 5) * PI * 2;
      put(g, sph(0.035, c, 8), x + Math.cos(aa) * 0.035, 0.18, z + Math.sin(aa) * 0.035);
    }
    put(g, sph(0.025, '#ffd76b', 8), x, 0.185, z);
  }
  return g;
};

B.fence = () => {
  const g = new THREE.Group();
  put(g, box(0.06, 0.5, 0.06, '#fff0d8'), -0.3, 0.25, 0);
  put(g, box(0.06, 0.5, 0.06, '#fff0d8'), 0.3, 0.25, 0);
  put(g, box(0.06, 0.5, 0.06, '#fff0d8'), 0, 0.25, 0);
  put(g, box(0.66, 0.07, 0.04, '#ffe0b8'), 0, 0.36, 0);
  put(g, box(0.66, 0.07, 0.04, '#ffe0b8'), 0, 0.16, 0);
  return g;
};

B.mailbox = () => {
  const g = new THREE.Group();
  put(g, cyl(0.035, 0.035, 0.55, '#c99a6b'), 0, 0.28, 0);
  put(g, box(0.24, 0.18, 0.34, '#ff9ec7'), 0, 0.62, 0);
  const roof = cyl(0.12, 0.12, 0.34, '#ff9ec7', 14);
  put(g, roof, 0, 0.71, 0);
  roof.rotation.z = PI / 2;
  put(g, box(0.02, 0.14, 0.03, '#ffd76b'), 0.14, 0.72, 0.05);
  return g;
};

B.swings = () => {
  const g = new THREE.Group();
  for (const t of [-1, 1]) put(g, cyl(0.03, 0.04, 1.0, '#c99a6b'), t * 0.4, 0.5, 0);
  const bar = cyl(0.03, 0.03, 0.86, '#c99a6b');
  put(g, bar, 0, 0.98, 0);
  bar.rotation.z = PI / 2;
  for (const t of [-1, 1]) put(g, cyl(0.008, 0.008, 0.5, '#8b7663'), t * 0.12, 0.72, 0);
  put(g, box(0.3, 0.04, 0.14, '#ff9ec7'), 0, 0.45, 0);
  return g;
};

B.slide = () => {
  const g = new THREE.Group();
  put(g, box(0.4, 0.5, 0.4, '#8ecae6'), 0, 0.25, 0);
  const ramp = box(0.44, 0.05, 0.9, '#ffd76b');
  put(g, ramp, 0, 0.3, 0.55);
  ramp.rotation.x = 0.62;
  put(g, box(0.06, 0.4, 0.06, '#c99a6b'), -0.22, 0.55, -0.22);
  put(g, box(0.06, 0.4, 0.06, '#c99a6b'), 0.22, 0.55, -0.22);
  put(g, cone(0.26, 0.24, '#ff9ec7', 4), 0, 0.62, 0);
  return g;
};

/* ============================================================
   物件目录
   ============================================================ */
export const ITEMS = [
  { id: 'bed', name: '小床', emo: '🛏', build: B.bed, size: [1.1, 1.55], wall: true, star: 0 },
  { id: 'nightstand', name: '床头柜', emo: '🗄', build: B.nightstand, size: [0.6, 0.55], wall: true, star: 0 },
  { id: 'bookshelf', name: '书架', emo: '📚', build: B.bookshelf, size: [1.0, 0.36], wall: true, star: 4 },
  { id: 'chair', name: '小椅子', emo: '🪑', build: B.chair, size: [0.45, 0.45], star: 0 },
  { id: 'table', name: '圆桌', emo: '🍵', build: B.table, size: [0.9, 0.9], star: 0 },
  { id: 'rug', name: '地毯', emo: '🌈', build: B.rug, size: [1.45, 1.05], flat: true, star: 0 },
  { id: 'toybox', name: '玩具箱', emo: '🧸', build: B.toybox, size: [0.7, 0.5], star: 0 },
  { id: 'lamp', name: '落地灯', emo: '💡', build: B.lamp, size: [0.5, 0.5], star: 5 },
  { id: 'sofa', name: '小沙发', emo: '💺', build: B.sofa, size: [1.0, 0.55], wall: true, star: 16 },
  { id: 'plant', name: '小盆栽', emo: '🌱', build: B.plant, size: [0.45, 0.45], star: 0 },
  { id: 'window', name: '窗户', emo: '🌤', build: B.window, size: [0.95, 0.3], mount: 'wall', star: 0 },
  { id: 'mirror', name: '小镜子', emo: '🔎', build: B.mirror, size: [0.65, 0.3], mount: 'wall', star: 4 },
  { id: 'picture', name: '相框', emo: '🖼', build: B.picture, size: [0.55, 0.3], mount: 'wall', star: 0 },
  { id: 'clock', name: '挂钟', emo: '🕐', build: B.clock, size: [0.45, 0.3], mount: 'wall', star: 6 },
  { id: 'shelf', name: '小搁板', emo: '📦', build: B.shelf, size: [0.75, 0.3], mount: 'wall', star: 5 },
  { id: 'banner', name: '彩旗', emo: '🎏', build: B.banner, size: [0.75, 0.3], mount: 'wall', star: 6 },
  { id: 'starMobile', name: '星星挂饰', emo: '✨', build: B.starMobile, size: [0.7, 0.4], mount: 'wall', star: 18 },
  { id: 'throne', name: '公主椅', emo: '👑', build: B.throne, size: [0.65, 0.55], wall: true, star: 34 },
  { id: 'tent', name: '小帐篷', emo: '⛺', build: B.tent, size: [1.25, 1.25], star: 30 },
  { id: 'castle', name: '小城堡', emo: '🏰', build: B.castle, size: [1.2, 1.2], star: 40 },
  { id: 'magicWand', name: '魔法棒', emo: '🪄', build: B.magicWand, size: [0.3, 0.3], star: 22 },
  { id: 'candyJar', name: '糖果罐', emo: '🍬', build: B.candyJar, size: [0.35, 0.35], star: 4 },
  { id: 'cake', name: '小蛋糕', emo: '🎂', build: B.cake, size: [0.45, 0.45], star: 14 },
  { id: 'rubik', name: '魔方', emo: '🎲', build: B.rubik, size: [0.35, 0.35], star: 15 },
  { id: 'bear', name: '小熊', emo: '🐻', build: B.bear, size: [0.45, 0.45], star: 12 },
  { id: 'balloons', name: '气球', emo: '🎈', build: B.balloons, size: [0.5, 0.5], star: 6 },
  { id: 'telescope', name: '望远镜', emo: '🔭', build: B.telescope, size: [0.45, 0.45], star: 20 },
  { id: 'skateboard', name: '滑板', emo: '🛴', build: B.skateboard, size: [0.4, 0.85], star: 18 },
  { id: 'rockinghorse', name: '摇摇马', emo: '🐴', build: B.rockinghorse, size: [1.0, 0.5], star: 32 },
  { id: 'lantern', name: '小路灯', emo: '🏮', build: B.lantern, size: [0.4, 0.4], outdoor: true, star: 13 },
  { id: 'tree', name: '小树', emo: '🌳', build: B.tree, size: [0.7, 0.7], outdoor: true, star: 4 },
  { id: 'flowers', name: '花丛', emo: '🌷', build: B.flowers, size: [0.8, 0.8], outdoor: true, flat: true, star: 3 },
  { id: 'fence', name: '矮栅栏', emo: '🚧', build: B.fence, size: [0.7, 0.2], outdoor: true, star: 3 },
  { id: 'mailbox', name: '信箱', emo: '📮', build: B.mailbox, size: [0.4, 0.4], outdoor: true, star: 5 },
  { id: 'swings', name: '秋千', emo: '🎠', build: B.swings, size: [0.9, 0.4], outdoor: true, star: 36 },
  { id: 'slide', name: '小滑梯', emo: '🎢', build: B.slide, size: [0.6, 1.2], outdoor: true, star: 20 },
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map(i => [i.id, i]));

/* ============================================================
   商品定义
   ============================================================ */
export const GOODS = [
  { id: 'candy', name: '糖果', emo: '🍬', price: 1, color: '#ff9ec7', unlock: 0 },
  { id: 'cookie', name: '饼干', emo: '🍪', price: 2, color: '#e8b878', unlock: 0 },
  { id: 'cupcake', name: '纸杯蛋糕', emo: '🧁', price: 3, color: '#ffc2d8', unlock: 3 },
  { id: 'icecream', name: '冰淇淋', emo: '🍦', price: 4, color: '#bfe6ff', unlock: 6 },
  { id: 'juice', name: '果汁', emo: '🧃', price: 5, color: '#ffd76b', unlock: 10 },
  { id: 'star', name: '星星糖', emo: '⭐', price: 6, color: '#ffe066', unlock: 15 },
];

/* 顾客形象 */
export const GUESTS = [
  { name: '兔兔客人', face: '🐰', lines: ['你好呀～', '我今天好开心！', '你的小店真好看～'] },
  { name: '小熊客人', face: '🐻', lines: ['我想吃一点点甜的～', '走过来有点饿啦', '谢谢老板！'] },
  { name: '小猫客人', face: '🐱', lines: ['喵～', '我要给妹妹带一个', '你算得真快！'] },
  { name: '小狐狸', face: '🦊', lines: ['今天天气真好', '我最喜欢吃零食了', '嘿嘿，谢谢你～'] },
  { name: '小熊猫', face: '🐼', lines: ['你好！', '我来买东西啦', '下次还来！'] },
  { name: '小鸭子', face: '🐤', lines: ['嘎嘎～', '我可以自己拿钱哦', '好香呀！'] },
];

export { B as BUILDERS };