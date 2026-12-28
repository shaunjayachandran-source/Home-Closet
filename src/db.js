import { openDB } from 'idb';

const dbPromise = openDB('home-closet', 1, {
  upgrade(db) {
    db.createObjectStore('items', { keyPath: 'id' });
    db.createObjectStore('outfits', { keyPath: 'id' });
    db.createObjectStore('plans', { keyPath: 'id' });
    db.createObjectStore('wears', { keyPath: 'id' });
  },
});

export const STORES = ['items', 'outfits', 'plans', 'wears'];

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export async function all(store) {
  return (await dbPromise).getAll(store);
}
export async function put(store, value) {
  return (await dbPromise).put(store, value);
}
export async function del(store, id) {
  return (await dbPromise).delete(store, id);
}

// ---------- Settings (small, so localStorage is fine) ----------
const SETTINGS_KEY = 'home-closet-settings';
export const defaultSettings = { people: ['Me'], activePerson: 'Me', home: null, passcode: '', icsUrl: '' };
export function loadSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...defaultSettings };
  }
}
export function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

// ---------- Backup ----------
const blobToDataURL = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });

export async function exportBackup() {
  const data = { version: 1, exportedAt: new Date().toISOString(), settings: loadSettings() };
  for (const s of STORES) data[s] = await all(s);
  data.items = await Promise.all(
    data.items.map(async (it) => ({ ...it, image: it.image ? await blobToDataURL(it.image) : null }))
  );
  data.plans = await Promise.all(
    data.plans.map(async (p) => ({ ...p, placePhoto: p.placePhoto ? await blobToDataURL(p.placePhoto) : null }))
  );
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  for (const s of STORES) {
    for (const row of data[s] || []) {
      if (s === 'items' && typeof row.image === 'string') {
        row.image = await (await fetch(row.image)).blob();
      }
      if (s === 'plans' && typeof row.placePhoto === 'string') {
        row.placePhoto = await (await fetch(row.placePhoto)).blob();
      }
      await put(s, row);
    }
  }
  if (data.settings) saveSettings({ ...loadSettings(), ...data.settings });
}

// ---------- Blob -> object URL cache ----------
const urlCache = new WeakMap();
export function blobURL(blob) {
  if (!blob) return '';
  let u = urlCache.get(blob);
  if (!u) {
    u = URL.createObjectURL(blob);
    urlCache.set(blob, u);
  }
  return u;
}
