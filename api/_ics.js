// Minimal iCalendar (.ics) reader: enough for Google / Apple / Outlook calendar feeds.
// Handles folded lines, all-day + timed events, TZID / UTC times, simple RRULEs, EXDATE, moved/cancelled instances.

const DAY = 86400000;

function unfold(text) {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
}

const unescape = (v) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

function parseLine(line) {
  const i = line.indexOf(':');
  if (i < 0) return null;
  const left = line.slice(0, i);
  const value = line.slice(i + 1);
  const [name, ...paramParts] = left.split(';');
  const params = {};
  for (const p of paramParts) {
    const [k, v] = p.split('=');
    if (k) params[k.toUpperCase()] = (v || '').replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value };
}

// Offset (ms) of a time zone at a given UTC instant.
function tzOffset(utcMs, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - utcMs;
}

// Wall-clock time in tz -> UTC ms.
function zonedToUTC(y, mo, d, h, mi, s, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let off;
  try {
    off = tzOffset(guess, tz);
  } catch {
    return guess; // unknown TZID: treat as UTC
  }
  const first = guess - off;
  const off2 = tzOffset(first, tz);
  return guess - off2;
}

/** Returns { allDay, ms } where ms is UTC ms (timed) or UTC midnight of the date (all-day). */
function parseDate(prop, fallbackTz) {
  const v = prop.value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (prop.params.VALUE === 'DATE' || h === undefined) return { allDay: true, ms: Date.UTC(+y, +mo - 1, +d) };
  if (z) return { allDay: false, ms: Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s || 0)) };
  return { allDay: false, ms: zonedToUTC(+y, +mo, +d, +h, +mi, +(s || 0), prop.params.TZID || fallbackTz) };
}

const WEEKDAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// Expand a recurring event into start times within [from, to]. Works in "wall-clock" space for the event's zone.
function expand(ev, from, to, tz) {
  const r = Object.fromEntries(ev.rrule.split(';').map((p) => p.split('=')));
  const freq = r.FREQ;
  const interval = Math.max(1, parseInt(r.INTERVAL || '1', 10));
  const count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
  const until = r.UNTIL ? parseDate({ value: r.UNTIL, params: {} }, tz)?.ms ?? Infinity : Infinity;
  const zone = ev.allDay ? 'UTC' : ev.tzid || tz;
  // Wall-clock components of the first occurrence.
  const off = ev.allDay ? 0 : tzOffset(ev.start, zone);
  const wall = new Date(ev.start + off);
  const wallToUTC = (dt) =>
    ev.allDay
      ? Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())
      : zonedToUTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), dt.getUTCHours(), dt.getUTCMinutes(), 0, zone);

  const out = [];
  let n = 0;
  const push = (utc) => {
    n++;
    if (n > count || utc > until) return false;
    if (utc >= from && utc <= to) out.push(utc);
    return utc <= to;
  };
  const MAX = 3000;
  if (freq === 'WEEKLY') {
    const days = (r.BYDAY ? r.BYDAY.split(',').map((d) => WEEKDAYS[d.slice(-2)]) : [wall.getUTCDay()]).sort();
    const weekStart = new Date(wall.getTime() - wall.getUTCDay() * DAY);
    for (let w = 0; w < MAX; w++) {
      let cont = true;
      for (const wd of days) {
        const dt = new Date(weekStart.getTime() + (w * interval * 7 + wd) * DAY);
        if (dt < wall) continue;
        if (!push(wallToUTC(dt))) { cont = false; break; }
      }
      if (!cont) break;
    }
  } else if (freq === 'DAILY') {
    for (let i = 0; i < MAX; i++) if (!push(wallToUTC(new Date(wall.getTime() + i * interval * DAY)))) break;
  } else if (freq === 'MONTHLY' || freq === 'YEARLY') {
    for (let i = 0; i < MAX; i++) {
      const dt = new Date(wall);
      if (freq === 'MONTHLY') dt.setUTCMonth(wall.getUTCMonth() + i * interval);
      else dt.setUTCFullYear(wall.getUTCFullYear() + i * interval);
      if (dt.getUTCDate() !== wall.getUTCDate()) continue; // e.g. the 31st in a short month
      if (!push(wallToUTC(dt))) break;
    }
  } else if (ev.start >= from && ev.start <= to) {
    out.push(ev.start);
  }
  return out;
}

/**
 * Parse an .ics feed and return events starting in [fromMs, toMs], formatted in the viewer's time zone.
 */
export function eventsInRange(text, { fromMs, toMs, tz = 'America/New_York' }) {
  const lines = unfold(text).split('\n');
  const calTz = (lines.find((l) => l.startsWith('X-WR-TIMEZONE:')) || '').split(':')[1]?.trim() || tz;
  const masters = [];
  const overrides = new Map(); // uid -> Map(recurrenceMs -> event|null)
  let cur = null;
  for (const raw of lines) {
    if (raw === 'BEGIN:VEVENT') { cur = { exdates: new Set() }; continue; }
    if (raw === 'END:VEVENT') {
      if (cur && cur.start != null && cur.status !== 'CANCELLED' || (cur && cur.recurrenceId != null)) {
        if (cur.recurrenceId != null) {
          if (!overrides.has(cur.uid)) overrides.set(cur.uid, new Map());
          overrides.get(cur.uid).set(cur.recurrenceId, cur.status === 'CANCELLED' ? null : cur);
        } else masters.push(cur);
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const p = parseLine(raw);
    if (!p) continue;
    switch (p.name) {
      case 'UID': cur.uid = p.value.trim(); break;
      case 'SUMMARY': cur.title = unescape(p.value); break;
      case 'LOCATION': cur.location = unescape(p.value); break;
      case 'STATUS': cur.status = p.value.trim().toUpperCase(); break;
      case 'RRULE': cur.rrule = p.value.trim(); break;
      case 'DTSTART': {
        const d = parseDate(p, calTz);
        if (d) { cur.start = d.ms; cur.allDay = d.allDay; cur.tzid = p.params.TZID; }
        break;
      }
      case 'RECURRENCE-ID': {
        const d = parseDate(p, calTz);
        if (d) cur.recurrenceId = d.ms;
        break;
      }
      case 'EXDATE':
        for (const v of p.value.split(',')) {
          const d = parseDate({ value: v, params: p.params }, calTz);
          if (d) cur.exdates.add(d.ms);
        }
        break;
    }
  }

  const out = [];
  const add = (ev, startMs, key) => out.push({ ...format(startMs, ev.allDay, tz), id: key, uid: ev.uid, title: ev.title || '(No title)', location: ev.location || '' });

  for (const ev of masters) {
    const ovr = overrides.get(ev.uid);
    if (!ev.rrule) {
      if (ev.start >= fromMs && ev.start <= toMs) add(ev, ev.start, ev.uid);
      continue;
    }
    // look back a day so moved instances near the edge are caught
    for (const t of expand(ev, fromMs - DAY, toMs, calTz)) {
      if (ev.exdates.has(t)) continue;
      if (ovr?.has(t)) continue; // handled by its override below
      if (t >= fromMs) add(ev, t, `${ev.uid}@${t}`);
    }
    if (ovr) {
      for (const [rid, o] of ovr) {
        if (!o || o.start == null || o.start < fromMs || o.start > toMs) continue;
        add({ ...ev, ...o, allDay: o.allDay }, o.start, `${ev.uid}@${rid}`);
      }
    }
  }
  return out.sort((a, b) => a.sortKey - b.sortKey).map(({ sortKey, ...e }) => e); // eslint-disable-line no-unused-vars
}

function format(ms, allDay, tz) {
  if (allDay) {
    const d = new Date(ms);
    return { date: d.toISOString().slice(0, 10), time: null, sortKey: ms };
  }
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value])
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute} ${p.dayPeriod}`, sortKey: ms };
}
