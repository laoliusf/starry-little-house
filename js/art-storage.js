// 画作图像按 ID 独立保存。小屋进度只记录挂画的位置与 ID。
const images = new Map();
let database;
function openDatabase() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('starry-house-art', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => { database = null; throw error; });
  }
  return database;
}

async function transact(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', mode);
    const request = operation(tx.objectStore('images'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || new Error('画作事务已取消'));
  });
}

export function imageFor(ref) {
  return ref?.startsWith('data:') ? ref : images.get(ref);
}

export async function storeImage(url, id = crypto.randomUUID()) {
  await transact('readwrite', store => store.put(url, id));
  images.set(id, url);
  return id;
}

export async function forgetImage(id) {
  if (!id || id.startsWith('data:')) return;
  await transact('readwrite', store => store.delete(id));
  images.delete(id);
}

export async function clearImages() {
  await transact('readwrite', store => store.clear());
  images.clear();
}

export async function prepareImages(state) {
  // 新存档的挂画自带 ID；旧存档按挂画顺序关联图片。
  const legacy = Array.isArray(state.artworks) ? state.artworks : [];
  const placed = state.placed.filter(p => p.id === 'artwork');
  if (legacy.length) {
    // 全部写入完成才切换引用，中途关闭页面时仍可从旧存档重试。
    const refs = [];
    for (let i = 0; i < legacy.length; i++) {
      refs.push(await storeImage(legacy[i], 'legacy-' + i));
    }
    placed.forEach((p, i) => { if (!p.artId && refs[i]) p.artId = refs[i]; });
    // 保存旧版本已从墙上移除但仍在存档里的原图，避免迁移时丢失。
    state.archivedArt = refs.slice(placed.length);
    delete state.artworks;
  }
  for (const p of placed) {
    if (!p.artId || images.has(p.artId)) continue;
    const url = await transact('readonly', store => store.get(p.artId));
    if (!url) throw new Error('画作图像未找到');
    images.set(p.artId, url);
  }
}
