// Phase 2 client helpers: talk to /api, render outfits to images, remember thumbs up/down.
import { loadSettings, blobURL } from './db';
import { getLayout } from './components';

const headers = () => ({ 'content-type': 'application/json', 'x-closet-pass': loadSettings().passcode || '' });

export async function getHealth() {
  try {
    const r = await fetch('/api/health');
    if (!r.ok) throw new Error();
    return await r.json();
  } catch {
    return { claude: false, maps: false, passcode: false, offline: true };
  }
}

export async function callStyle(payload) {
  const r = await fetch('/api/style', { method: 'POST', headers: headers(), body: JSON.stringify(payload) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

export async function fetchCalendar(url) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  const r = await fetch('/api/calendar', { method: 'POST', headers: headers(), body: JSON.stringify({ url, days: 21, tz }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Calendar request failed (${r.status})`);
  return data;
}

export async function fetchStreetView(address) {
  const r = await fetch('/api/streetview?address=' + encodeURIComponent(address), { headers: headers() });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw new Error(d.error || 'Street View unavailable');
  }
  return r.blob();
}

const loadImg = (src) =>
  new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

const toDataURL = (c, q = 0.82) => c.toDataURL('image/jpeg', q);

/** Draw an outfit as one flat-lay JPEG (for sending to Claude). */
export async function outfitImage(items, w = 480) {
  const h = Math.round((w * 4) / 3);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  const byCat = {};
  for (const it of items) if (it && !byCat[it.category]) byCat[it.category] = it;
  const layout = getLayout(Object.keys(byCat));
  const order = Object.keys(byCat).sort((a, b) => (layout[a]?.z || 0) - (layout[b]?.z || 0));
  for (const cat of order) {
    const L = layout[cat];
    if (!L) continue;
    const im = await loadImg(blobURL(byCat[cat].image));
    const bw = (L.w / 100) * w, bh = (L.h / 100) * h;
    const s = Math.min(bw / im.naturalWidth, bh / im.naturalHeight);
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    ctx.drawImage(im, (L.left / 100) * w + (bw - dw) / 2, (L.top / 100) * h + (bh - dh) / 2, dw, dh);
  }
  return toDataURL(c);
}

/** Shrink any photo/blob to a JPEG data URL no larger than max px. */
export async function shrink(fileOrBlob, max = 1024) {
  const url = URL.createObjectURL(fileOrBlob);
  try {
    const im = await loadImg(url);
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s);
    c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return toDataURL(c);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const dataURLToBlob = async (d) => (await fetch(d)).blob();

// ---- thumbs up/down memory (sent back to Claude so ideas improve) ----
const FB_KEY = 'home-closet-feedback';
export function loadFeedback() {
  try {
    return JSON.parse(localStorage.getItem(FB_KEY) || '[]');
  } catch {
    return [];
  }
}
export function addFeedback(entry) {
  const list = [...loadFeedback(), { ...entry, at: Date.now() }].slice(-60);
  try {
    localStorage.setItem(FB_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Compact closet description for the ideas prompt. */
export function closetForAI(items) {
  const now = Date.now();
  return items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    color: i.color,
    warmth: i.warmth,
    formality: i.formality,
    favorite: !!i.favorite,
    daysSinceWorn: i.lastWorn ? Math.floor((now - i.lastWorn) / 86400000) : null,
  }));
}
