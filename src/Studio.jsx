import { useState } from 'react';
import { put, del, uid, blobURL } from './db';
import { FORMALITY, catOne, categoriesFor, styleOf } from './suggest';
import { Chips, Sheet, Thumb, OutfitBoard, Empty } from './components';


export default function Studio({ items, outfits, settings, reload, draft, setDraft, onWear }) {
  const mine = items.filter((i) => i.owner === settings.activePerson);
  const CATS = categoriesFor(styleOf(settings, settings.activePerson));
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const [picking, setPicking] = useState(null);
  const [saving, setSaving] = useState(false);
  const [openLook, setOpenLook] = useState(null);

  const current = (draft?.itemIds || []).map((id) => byId[id]).filter(Boolean);

  // Pieces that can't be worn together: a dress replaces top/bottom/suit; a suit replaces trousers and a blazer.
  const CLASH = {
    dress: ['top', 'bottom', 'suit', 'tie'],
    suit: ['bottom', 'dress', 'blazer'],
    top: ['dress'],
    bottom: ['dress', 'suit'],
    blazer: ['suit'],
    tie: ['dress'],
  };
  function choose(cat, item) {
    const drop = new Set([cat, ...(item ? CLASH[cat] || [] : [])]);
    const ids = current.filter((i) => !drop.has(i.category)).map((i) => i.id);
    if (item) ids.push(item.id);
    setDraft({ ...draft, itemIds: ids });
    setPicking(null);
  }

  const looks = outfits.filter((o) => o.owner === settings.activePerson).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <section>
      <header className="screen-head">
        <h1>Studio</h1>
        {current.length > 0 && (
          <button className="btn ghost" onClick={() => setDraft({ itemIds: [] })}>
            Clear
          </button>
        )}
      </header>
      {mine.length === 0 ? (
        <Empty>Add a few pieces in the Closet first, then build outfits here.</Empty>
      ) : (
        <>
          <OutfitBoard items={current} onSlot={setPicking} />
          <div className="slotbar">
            {CATS.map((c) => {
              const it = current.find((i) => i.category === c.id);
              return (
                <button key={c.id} className={'slot' + (it ? ' filled' : '')} onClick={() => setPicking(c.id)}>
                  {it ? <img src={blobURL(it.image)} alt="" /> : <span>+</span>}
                  <small>{{ dress: 'Dress', accessory: 'Extra', outerwear: 'Coat', blazer: 'Blazer', shoes: 'Shoes' }[c.id] || c.label.replace(/s$/, '')}</small>
                </button>
              );
            })}
          </div>
          <div className="row">
            <button className="btn grow" disabled={!current.length} onClick={() => onWear(current.map((i) => i.id))}>
              ✓ Wear today
            </button>
            <button className="btn primary grow" disabled={!current.length} onClick={() => setSaving(true)}>
              {draft?.id ? 'Update look' : 'Save look'}
            </button>
          </div>
        </>
      )}

      <h2 className="section-title">Saved looks {looks.length ? `(${looks.length})` : ''}</h2>
      {looks.length ? (
        <div className="looks">
          {looks.map((o) => (
            <button key={o.id} className="look-card" onClick={() => setOpenLook(o)}>
              <OutfitBoard small items={o.itemIds.map((id) => byId[id]).filter(Boolean)} />
              <span>{o.name || 'Untitled'}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted">Looks you save show up here and can be attached to plans.</p>
      )}

      {picking && (
        <Sheet title={`Pick ${catOne[picking].toLowerCase()}`} onClose={() => setPicking(null)}>
          {current.some((i) => i.category === picking) && (
            <button className="btn wide" onClick={() => choose(picking, null)}>
              Remove {catOne[picking].toLowerCase()}
            </button>
          )}
          <div className="grid">
            {mine
              .filter((i) => i.category === picking)
              .map((i) => (
                <Thumb key={i.id} item={i} selected={current.some((c) => c.id === i.id)} onClick={() => choose(picking, i)} />
              ))}
          </div>
          {!mine.some((i) => i.category === picking) && <p className="muted">No {catOne[picking].toLowerCase()} in the closet yet.</p>}
        </Sheet>
      )}
      {saving && (
        <SaveLook
          draft={draft}
          settings={settings}
          onClose={() => setSaving(false)}
          onSaved={(o) => {
            setDraft(o);
            reload();
          }}
        />
      )}
      {openLook && (
        <Sheet title={openLook.name || 'Look'} onClose={() => setOpenLook(null)}>
          <OutfitBoard items={openLook.itemIds.map((id) => byId[id]).filter(Boolean)} />
          {openLook.occasion && <p className="muted">For: {openLook.occasion} · {openLook.formality}</p>}
          <div className="row">
            <button
              className="btn danger"
              onClick={async () => {
                if (!confirm('Delete this look?')) return;
                await del('outfits', openLook.id);
                setOpenLook(null);
                reload();
              }}
            >
              Delete
            </button>
            <button className="btn grow" onClick={() => { setDraft({ ...openLook }); setOpenLook(null); window.scrollTo(0, 0); }}>
              Edit
            </button>
            <button className="btn primary grow" onClick={() => { onWear(openLook.itemIds, openLook.id); setOpenLook(null); }}>
              Wear today
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

function SaveLook({ draft, settings, onClose, onSaved }) {
  const [name, setName] = useState(draft.name || '');
  const [occasion, setOccasion] = useState(draft.occasion || '');
  const [formality, setFormality] = useState(draft.formality || 'casual');
  async function save() {
    const o = {
      id: draft.id || uid(),
      itemIds: draft.itemIds,
      name: name.trim(),
      occasion: occasion.trim(),
      formality,
      owner: draft.owner || settings.activePerson,
      createdAt: draft.createdAt || Date.now(),
    };
    await put('outfits', o);
    onSaved(o);
    onClose();
  }
  return (
    <Sheet title="Save look" onClose={onClose}>
      <label className="field-label">Name</label>
      <input className="input" placeholder="e.g. Game-day casual" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="field-label">Occasion (optional)</label>
      <input className="input" placeholder="e.g. Work, dinner, church, tournament" value={occasion} onChange={(e) => setOccasion(e.target.value)} />
      <label className="field-label">Dressiness</label>
      <Chips options={FORMALITY} value={formality} onChange={setFormality} />
      <button className="btn primary wide" onClick={save}>Save</button>
    </Sheet>
  );
}
