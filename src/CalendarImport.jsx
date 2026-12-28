import { useEffect, useState } from 'react';
import { put, uid } from './db';
import { fetchCalendar } from './ai';
import { Sheet } from './components';

// "Gilman School, 5407 Roland Ave, Baltimore" → name "Gilman School", address = full string.
export function splitLocation(loc = '') {
  const s = loc.trim();
  if (!s) return { name: '', address: '' };
  const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length === 1) return /^\d/.test(s) ? { name: '', address: s } : { name: s, address: '' };
  if (/^\d/.test(parts[0])) return { name: '', address: s };
  return { name: parts[0], address: s };
}

const dayLabel = (iso) =>
  new Date(iso + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** Keep plans that came from the calendar in step with it (date, time, title, place). Returns number updated. */
async function syncLinked(events, plans) {
  const byId = Object.fromEntries(events.map((e) => [e.id, e]));
  let n = 0;
  for (const p of plans) {
    const e = p.calId && byId[p.calId];
    if (!e) continue;
    const loc = splitLocation(e.location);
    const changed =
      p.date !== e.date || (p.time || null) !== e.time || p.title !== e.title || (p.location?.address || '') !== loc.address;
    if (!changed) continue;
    const moved = (p.location?.address || '') !== loc.address;
    await put('plans', {
      ...p,
      date: e.date,
      time: e.time,
      title: e.title,
      location: { ...p.location, ...loc },
      ...(moved ? { placePhoto: null, sceneCheck: null } : {}),
    });
    n++;
  }
  return n;
}

export default function CalendarImport({ settings, setSettings, plans, reload, onClose }) {
  const [url, setUrl] = useState(settings.icsUrl || '');
  const [editing, setEditing] = useState(!settings.icsUrl);
  const [state, setState] = useState({ loading: false, error: '', events: null, synced: 0 });
  const [withPlace, setWithPlace] = useState(true);
  const [filter, setFilter] = useState('');

  async function load(link = settings.icsUrl) {
    if (!link) return;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const { events } = await fetchCalendar(link);
      const synced = await syncLinked(events, plans);
      if (synced) reload();
      setState({ loading: false, error: '', events, synced });
    } catch (e) {
      setState({ loading: false, error: e.message, events: null, synced: 0 });
    }
  }
  useEffect(() => {
    if (settings.icsUrl) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function saveLink() {
    const link = url.trim();
    setSettings({ ...settings, icsUrl: link });
    setEditing(false);
    load(link);
  }

  async function addPlan(e) {
    await put('plans', {
      id: uid(),
      calId: e.id,
      date: e.date,
      time: e.time,
      title: e.title,
      formality: 'casual',
      location: { ...splitLocation(e.location), setting: '', lat: null, lng: null },
      outfitId: null,
      notes: '',
      person: settings.activePerson,
    });
    reload();
  }

  const linked = new Set(plans.map((p) => p.calId).filter(Boolean));
  const q = filter.trim().toLowerCase();
  const shown = (state.events || []).filter(
    (e) => (!withPlace || e.location) && (!q || `${e.title} ${e.location}`.toLowerCase().includes(q))
  );
  const groups = [];
  for (const e of shown) {
    if (!groups.length || groups.at(-1).date !== e.date) groups.push({ date: e.date, events: [] });
    groups.at(-1).events.push(e);
  }

  return (
    <Sheet title="Import from calendar" onClose={onClose}>
      {editing ? (
        <>
          <p className="muted">Paste your Google Calendar's private iCal link. It's saved only on this phone.</p>
          <ol className="steps">
            <li>On a computer, open <b>calendar.google.com</b> → ⚙ <b>Settings</b>.</li>
            <li>Under <b>Settings for my calendars</b>, pick your calendar → <b>Integrate calendar</b>.</li>
            <li>Copy <b>Secret address in iCal format</b> (ends in <code>basic.ics</code>) and paste it here — AirDrop or Notes is the easy way to get it to your phone.</li>
          </ol>
          <input className="input" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
          <p className="tiny muted">Treat this link like a password — anyone with it can read that calendar.</p>
          <button className="btn primary wide" disabled={!url.trim()} onClick={saveLink}>Connect calendar</button>
          {settings.icsUrl && <button className="btn ghost wide" onClick={() => setEditing(false)}>Cancel</button>}
        </>
      ) : (
        <>
          <div className="row">
            <input className="input grow" placeholder="Search events" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <button className="btn" onClick={() => load()} disabled={state.loading} aria-label="Refresh">↻</button>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={withPlace} onChange={(e) => setWithPlace(e.target.checked)} />
            Only events with a location
          </label>
          {state.loading && <p className="muted">Reading your calendar…</p>}
          {state.error && <p className="status">{state.error}</p>}
          {state.synced > 0 && <p className="status">Updated {state.synced} plan{state.synced > 1 ? 's' : ''} to match calendar changes.</p>}
          {state.events && !shown.length && <p className="muted">No upcoming events{withPlace ? ' with a location' : ''} in the next 3 weeks.</p>}
          {groups.map((g) => (
            <div key={g.date}>
              <p className="eyebrow cal-day">{dayLabel(g.date)}</p>
              {g.events.map((e) => (
                <div key={e.id} className="cal-row">
                  <div className="cal-time">{e.time || 'All day'}</div>
                  <div className="cal-info">
                    <b>{e.title}</b>
                    {e.location && <span className="muted">📍 {e.location}</span>}
                  </div>
                  {linked.has(e.id) ? (
                    <span className="ok cal-added">Added ✓</span>
                  ) : (
                    <button className="btn" onClick={() => addPlan(e)}>Add</button>
                  )}
                </div>
              ))}
            </div>
          ))}
          <button className="btn ghost wide" onClick={() => setEditing(true)}>Change calendar link</button>
        </>
      )}
    </Sheet>
  );
}
