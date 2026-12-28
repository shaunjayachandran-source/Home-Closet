import { useState } from 'react';
import { put, del, uid } from './db';
import { FORMALITY, suggestOutfits, weatherNote } from './suggest';
import { describe, dayConditions } from './weather';
import { Chips, Sheet, OutfitBoard, Empty } from './components';
import { ScenePanel } from './AiPanels';
import CalendarImport from './CalendarImport';

export default function Plans({ plans, outfits, items, settings, setSettings, weather, health, reload }) {
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const todayISO = new Date().toLocaleDateString('en-CA');
  const mine = plans.filter((p) => (p.person || settings.activePerson) === settings.activePerson);
  const upcoming = mine.filter((p) => p.date >= todayISO).sort((a, b) => a.date.localeCompare(b.date));
  const past = mine.filter((p) => p.date < todayISO).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  const newPlan = () =>
    setEditing({ isNew: true, id: uid(), date: todayISO, title: '', formality: 'casual', location: { name: '', address: '', lat: null, lng: null }, outfitId: null, notes: '', person: settings.activePerson });

  const card = (p) => {
    const look = outfits.find((o) => o.id === p.outfitId);
    const day = weather?.days.find((d) => d.date === p.date);
    return (
      <button key={p.id} className="plan-card" onClick={() => setEditing(p)}>
        <div className="plan-date">
          <b>{new Date(p.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</b>
          <span>{new Date(p.date + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
        </div>
        <div className="plan-info">
          <b>{p.title || 'Untitled plan'}</b>
          {p.time && <span className="muted">🕒 {p.time}{p.calId ? ' · from calendar' : ''}</span>}
          {p.location?.name && <span className="muted">📍 {p.location.name}</span>}
          {p.sceneCheck && <span className="muted">✨ {p.sceneCheck.verdict} for the space</span>}
          {day && <span className="muted">{describe(day.code)[1]} {Math.round(day.hi)}° / {Math.round(day.lo)}° · {day.rain}% rain</span>}
        </div>
        {look && (
          <div className="plan-thumb">
            <OutfitBoard small items={look.itemIds.map((id) => byId[id]).filter(Boolean)} />
          </div>
        )}
      </button>
    );
  };

  return (
    <section>
      <header className="screen-head">
        <h1>Plans</h1>
        <div className="row tight">
          <button className="btn" onClick={() => setImporting(true)}>📅 Import</button>
          <button className="btn primary" onClick={newPlan}>+ Plan</button>
        </div>
      </header>
      {upcoming.length ? upcoming.map(card) : <Empty>Plan what to wear for upcoming events — games, dinners, interviews, trips.</Empty>}
      {past.length > 0 && (
        <>
          <h2 className="section-title">Recent</h2>
          {past.map(card)}
        </>
      )}
      {importing && (
        <CalendarImport settings={settings} setSettings={setSettings} plans={plans} reload={reload} onClose={() => setImporting(false)} />
      )}
      {editing && (
        <PlanEditor plan={editing} outfits={outfits} items={items} settings={settings} weather={weather} health={health} onClose={() => setEditing(null)} reload={reload} />
      )}
    </section>
  );
}

function PlanEditor({ plan, outfits, items, settings, weather, health, onClose, reload }) {
  const [p, setP] = useState(plan);
  const [ideas, setIdeas] = useState(null);
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const setLoc = (k, v) => setP((x) => ({ ...x, location: { ...x.location, [k]: v } }));
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const looks = outfits.filter((o) => o.owner === (p.person || settings.activePerson));
  const day = weather?.days.find((d) => d.date === p.date);
  const cond = dayConditions(day);

  async function save() {
    const { isNew, ...rest } = p; // eslint-disable-line no-unused-vars
    await put('plans', rest);
    reload();
    onClose();
  }
  async function remove() {
    if (!confirm('Delete this plan?')) return;
    await del('plans', p.id);
    reload();
    onClose();
  }
  async function useIdea(itemIds) {
    const o = { id: uid(), itemIds, name: p.title || 'Planned look', occasion: p.title, formality: p.formality, owner: p.person || settings.activePerson, createdAt: Date.now() };
    await put('outfits', o);
    set('outfitId', o.id);
    setIdeas(null);
    reload();
  }

  const attached = p.outfitId ? outfits.find((o) => o.id === p.outfitId) : null;

  return (
    <Sheet title={plan.isNew ? 'New plan' : 'Edit plan'} onClose={onClose}>
      <label className="field-label">What's the occasion?</label>
      <input className="input" placeholder="e.g. Maya's tournament, dinner with Amanda" value={p.title} onChange={(e) => set('title', e.target.value)} />
      <label className="field-label">Date</label>
      <input className="input" type="date" value={p.date} onChange={(e) => set('date', e.target.value)} />
      {p.calId && <p className="tiny muted">From your calendar{p.time ? ` · ${p.time}` : ''} — date, time and place update when the event changes.</p>}
      {day ? (
        <p className="muted">{describe(day.code)[1]} {describe(day.code)[0]} · {Math.round(day.hi)}° / {Math.round(day.lo)}° · {day.rain}% rain. {weatherNote(cond)}</p>
      ) : (
        <p className="tiny muted">Forecast appears when the date is within 16 days.</p>
      )}
      <label className="field-label">Dressiness</label>
      <Chips options={FORMALITY} value={p.formality} onChange={(v) => set('formality', v)} />

      <label className="field-label">Where</label>
      <input className="input" placeholder="Place name (e.g. Gilman School gym)" value={p.location?.name || ''} onChange={(e) => setLoc('name', e.target.value)} />
      <input className="input" placeholder="Address (used for the scene view in phase 2)" value={p.location?.address || ''} onChange={(e) => setLoc('address', e.target.value)} />
      <Chips options={['indoor', 'outdoor', 'both']} value={p.location?.setting || ''} onChange={(v) => setLoc('setting', v)} />

      <label className="field-label">Look</label>
      {attached ? (
        <>
          <OutfitBoard items={attached.itemIds.map((id) => byId[id]).filter(Boolean)} />
          <button className="btn ghost wide" onClick={() => { set('outfitId', null); set('sceneCheck', null); }}>Change look</button>
        </>
      ) : (
        <>
          <button
            className="btn wide"
            onClick={() => setIdeas(suggestOutfits(items.filter((i) => i.owner === (p.person || settings.activePerson)), cond, p.formality, 3))}
          >
            ✨ Suggest looks for this day
          </button>
          {ideas && (
            ideas.length ? (
              <div className="looks">
                {ideas.map((s, i) => (
                  <button key={i} className="look-card" onClick={() => useIdea(s.itemIds)}>
                    <OutfitBoard small items={s.itemIds.map((id) => byId[id]).filter(Boolean)} />
                    <span>Use this</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">Not enough clothes yet to suggest a look.</p>
            )
          )}
          {looks.length > 0 && (
            <>
              <p className="tiny muted">…or pick a saved look:</p>
              <div className="looks">
                {looks.map((o) => (
                  <button key={o.id} className="look-card" onClick={() => set('outfitId', o.id)}>
                    <OutfitBoard small items={o.itemIds.map((id) => byId[id]).filter(Boolean)} />
                    <span>{o.name || 'Untitled'}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      <label className="field-label">See it there</label>
      <ScenePanel plan={p} setField={set} look={attached} byId={byId} cond={cond} health={health} />

      <label className="field-label">Notes</label>
      <textarea className="input" rows={2} value={p.notes} onChange={(e) => set('notes', e.target.value)} />
      <div className="row">
        {!plan.isNew && <button className="btn danger" onClick={remove}>Delete</button>}
        <button className="btn primary grow" onClick={save}>Save plan</button>
      </div>
    </Sheet>
  );
}

