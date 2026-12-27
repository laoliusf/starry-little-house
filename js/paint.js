/* ============================================================
   paint.js —— 画画（画板 + 调色盘）
   作品会返回 dataURL，交给 world.js 挂到墙上
   ============================================================ */
const COLORS = [
  '#ff5d8f', '#ff8fab', '#ffb3c6',   // 粉
  '#ff9e3d', '#ffd166', '#f9f871',   // 橙黄
  '#6bcB77', '#2ec4b6', '#3aa7e0',   // 绿蓝
  '#7b6cf6', '#b892ff', '#8a5cf6',   // 紫
  '#111111', '#5a4636', '#a08c7a',   // 黑棕
  '#ffffff', '#c5f5e0', '#cdefff',   // 白/浅
];

export function initPaint(canvas, opts) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const size = canvas.width;   // 正方形
  let color = COLORS[0];
  let brush = 14;
  let tool = 'pen';
  let drawing = false;
  let last = null;

  function fillBg(c) {
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, size, size);
  }
  fillBg('#fffdf6');

  /* ---------- 绘制 ---------- */
  function pos(e) {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * size;
    const y = ((e.clientY - r.top) / r.height) * size;
    return { x, y };
  }

  function strokeTo(p0, p1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brush;
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = color;
    }
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.restore();
  }

  function dot(p) {
    ctx.save();
    ctx.beginPath();
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.fillStyle = color;
    }
    ctx.arc(p.x, p.y, brush / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    last = pos(e);
    dot(last);
    opts?.onStart?.();
  });
  canvas.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = pos(e);
    strokeTo(last, p);
    last = p;
  });
  const end = () => { drawing = false; last = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);

  /* ---------- 对外 ---------- */
  return {
    COLORS,
    setColor(c) { color = c; tool = 'pen'; },
    setBrush(n) { brush = n; },
    setTool(t) { tool = t; },
    setBg(c) {
      // 保留已经画的内容：先存像素，再填底色，再贴回
      const snap = ctx.getImageData(0, 0, size, size);
      fillBg(c);
      // 把原来非透明内容叠回去（橡皮擦出的透明区域会露出新底色）
      const tmp = document.createElement('canvas');
      tmp.width = tmp.height = size;
      tmp.getContext('2d').putImageData(snap, 0, 0);
      ctx.drawImage(tmp, 0, 0);
    },
    clear() { ctx.clearRect(0, 0, size, size); fillBg('#fffdf6'); },
    exportDataUrl() { return canvas.toDataURL('image/png'); },
    hasContent() {
      const d = ctx.getImageData(0, 0, size, size).data;
      for (let i = 0; i < d.length; i += 4 * 97) {
        if (d[i + 3] > 0) return true;
      }
      return false;
    },
  };
}

export { COLORS };