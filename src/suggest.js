import { NEUTRALS } from './image';

export const CATEGORIES = [
  { id: 'top', label: 'Tops', one: 'Top' },
  { id: 'bottom', label: 'Bottoms', one: 'Bottom' },
  { id: 'dress', label: 'Dresses', one: 'Dress / one-piece' },
  { id: 'outerwear', label: 'Outerwear', one: 'Outerwear' },
  { id: 'shoes', label: 'Shoes', one: 'Shoes' },
  { id: 'accessory', label: 'Accessories', one: 'Accessory' },
];
export const FORMALITY = ['casual', 'smart', 'formal'];
export const WARMTH = { 1: 'Light', 2: 'Medium', 3: 'Warm' };

export function targetWarmth(feels) {
  if (feels == null) return 2;
  if (feels < 45) return 3;
  if (feels < 65) return 2;
  return 1;
}
export const needsOuterwear = (c) => c && (c.feels < 60 || c.rain >= 50);

const DAY = 86400000;

function itemScore(item, { warmth, formality }) {
  let s = 0;
  s -= Math.abs((item.warmth || 2) - warmth) * 2;
  const fi = FORMALITY.indexOf(item.formality || 'casual');
  const ft = FORMALITY.indexOf(formality);
  s -= Math.abs(fi - ft) * 2.5;
  if (item.lastWorn) {
    const days = (Date.now() - item.lastWorn) / DAY;
    if (days < 2) s -= 4;
    else if (days < 5) s -= 1.5;
  }
  if (item.favorite) s += 1;
  return s;
}

function colorPenalty(items) {
  const bold = new Set(items.map((i) => i.color).filter((c) => c && !NEUTRALS.includes(c)));
  return bold.size > 2 ? (bold.size - 2) * 3 : 0;
}

const top = (list, ctx, n) =>
  list
    .map((it) => ({ it, s: itemScore(it, ctx) + Math.random() * 1.5 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n);

/**
 * Build up to `count` outfit suggestions from the closet.
 * cond: { feels, rain } ; formality: casual|smart|formal
 */
export function suggestOutfits(items, cond, formality = 'casual', count = 3) {
  const ctx = { warmth: targetWarmth(cond?.feels), formality };
  const by = (cat) => items.filter((i) => i.category === cat);
  const tops = top(by('top'), ctx, 5);
  const bottoms = top(by('bottom'), ctx, 4);
  const dresses = top(by('dress'), ctx, 3);
  const shoes = top(by('shoes'), ctx, 3);
  const outer = top(by('outerwear'), { ...ctx, warmth: Math.max(2, ctx.warmth) }, 3);
  const acc = top(by('accessory'), ctx, 3);
  const wantOuter = needsOuterwear(cond);

  const bases = [];
  for (const t of tops) for (const b of bottoms) bases.push({ parts: [t, b] });
  for (const d of dresses) bases.push({ parts: [d] });

  const combos = [];
  for (const base of bases) {
    const parts = [...base.parts];
    if (shoes.length) parts.push(shoes[Math.floor(Math.random() * Math.min(2, shoes.length))]);
    if (wantOuter && outer.length) parts.push(outer[Math.floor(Math.random() * Math.min(2, outer.length))]);
    if (acc.length && Math.random() < 0.4) parts.push(acc[0]);
    const list = parts.map((p) => p.it);
    const score = parts.reduce((a, p) => a + p.s, 0) / parts.length - colorPenalty(list);
    combos.push({ items: list, score });
  }
  combos.sort((a, b) => b.score - a.score);

  // Pick distinct outfits (don't reuse the same main piece twice).
  const picked = [];
  const usedMain = new Set();
  for (const c of combos) {
    const main = c.items[0].id;
    if (usedMain.has(main)) continue;
    usedMain.add(main);
    picked.push(c);
    if (picked.length >= count) break;
  }
  return picked.map((c) => ({ itemIds: c.items.map((i) => i.id) }));
}

export function weatherNote(cond) {
  if (!cond) return '';
  const notes = [];
  if (cond.feels < 35) notes.push('Bundle up — hat and gloves weather.');
  else if (cond.feels < 50) notes.push('Cold — warm layers and a real jacket.');
  else if (cond.feels < 62) notes.push('Cool — bring a layer.');
  else if (cond.feels > 85) notes.push('Hot — keep it light and breathable.');
  if (cond.rain >= 60) notes.push('Rain likely — waterproof shoes and a shell.');
  else if (cond.rain >= 35) notes.push(`${cond.rain}% chance of rain.`);
  return notes.join(' ');
}
