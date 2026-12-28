import { checkPass } from './_shared.js';
import { eventsInRange } from './_ics.js';

// Only real calendar providers — stops the function being used to fetch arbitrary URLs.
const ALLOWED = [/^calendar\.google\.com$/, /(^|\.)icloud\.com$/, /^outlook\.(office365|live|office)\.com$/];

// POST /api/calendar  { url, days?, tz? }  →  { events: [{ id, uid, title, date, time, location }] }
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!checkPass(req, res)) return;
  const { url, days = 21, tz = 'America/New_York' } = req.body || {};
  let u;
  try {
    u = new URL(String(url || '').trim().replace(/^webcal:/i, 'https:'));
  } catch {
    return res.status(400).json({ error: 'That doesn’t look like a calendar link.' });
  }
  if (u.protocol !== 'https:' || !ALLOWED.some((re) => re.test(u.hostname))) {
    return res.status(400).json({ error: 'Use the “Secret address in iCal format” link from Google Calendar settings.' });
  }
  try {
    const r = await fetch(u, { headers: { accept: 'text/calendar' } });
    if (!r.ok) return res.status(502).json({ error: `Calendar returned ${r.status}. Check the link is the secret iCal address.` });
    const text = await r.text();
    if (!text.includes('BEGIN:VCALENDAR')) return res.status(502).json({ error: 'That link didn’t return a calendar.' });
    const now = Date.now();
    const from = now - 12 * 3600 * 1000; // include today's earlier events
    const to = now + Math.min(60, Math.max(1, Number(days) || 21)) * 86400000;
    const events = eventsInRange(text, { fromMs: from, toMs: to, tz: String(tz) });
    res.setHeader('cache-control', 'no-store');
    res.status(200).json({ events: events.slice(0, 200) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
