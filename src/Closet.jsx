import { useRef, useState } from 'react';
import { put, del, uid, blobURL } from './db';
import { processPhoto, COLORS } from './image';
import { FORMALITY, WARMTH, catOne, catLabel, categoriesFor, styleOf } from './suggest';
import { Chips, Sheet, Thumb, Empty } from './components';


export default function Closet({ items, settings, reload }) {
  const [cat, setCat] = useState('all');
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const mine = items.filter((i) => i.owner === settings.activePerson);
  const CATS = categoriesFor(styleOf(settings, settings.activePerson));
  const shown = cat === 'all' ? mine : mine.filter((i) => i.category === cat);
  const counts = Object.fromEntries(CATS.map((c) => [c.id, mine.filter((i) => i.category === c.id).length]));

  return (
    <section>
      <header className="screen-head">
        <h1>Closet</h1>
        <button className="btn primary" onClick={() => setAdding(true)}>
          + Add
        </button>
      </header>
      <Chips
        options={['all', ...CATS.map((c) => c.id)]}
        value={cat}
        onChange={setCat}
        labels={{ all: `All ${mine.length}`, ...Object.fromEntries(CATS.map((c) => [c.id, `${c.label} ${counts[c.id]}`])) }}
      />
      {shown.length ? (
        <div className="grid">
          {shown
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((it) => (
              <Thumb key={it.id} item={it} onClick={() => setEditing(it)} />
            ))}
        </div>
      ) : (
        <Empty>
          <p>Nothing here yet.</p>
          <p>Tap <b>+ Add</b>, choose a category, then photograph each piece flat or on a hanger against a plain background.</p>
        </Empty>
      )}
      {adding && <AddItems settings={settings} onClose={() => setAdding(false)} reload={reload} defaultCat={cat === 'all' ? 'top' : cat} />}
      {editing && <ItemEditor item={editing} settings={settings} onClose={() => setEditing(null)} reload={reload} />}
    </section>
  );
}

function AddItems({ settings, onClose, reload, defaultCat }) {
  const CATS = categoriesFor(styleOf(settings, settings.activePerson));
  const [category, setCategory] = useState(defaultCat);
  const [removeBg, setRemoveBg] = useState(true);
  const [status, setStatus] = useState('');
  const [done, setDone] = useState([]);
  const [busy, setBusy] = useState(false);
  const input = useRef();

  async function handleFiles(files) {
    if (!files?.length) return;
    setBusy(true);
    const list = Array.from(files);
    for (let i = 0; i < list.length; i++) {
      const prefix = list.length > 1 ? `Photo ${i + 1} of ${list.length}: ` : '';
      const res = await processPhoto(list[i], { removeBg, onProgress: (s) => setStatus(prefix + s) });
      const item = {
        id: uid(),
        name: '',
        category,
        color: res.color || 'grey',
        warmth: category === 'outerwear' ? 3 : 2,
        formality: { suit: 'formal', tie: 'formal', blazer: 'smart' }[category] || 'casual',
        owner: settings.activePerson,
        image: res.blob,
        bgRemoved: res.bgRemoved,
        favorite: false,
        createdAt: Date.now(),
        lastWorn: null,
        wearCount: 0,
      };
      await put('items', item);
      setDone((d) => [...d, item]);
      if (res.error) setStatus('Background removal unavailable — saved the photo as-is.');
    }
    setStatus('');
    setBusy(false);
    reload();
  }

  return (
    <Sheet title="Add clothes" onClose={busy ? () => {} : onClose}>
      <label className="field-label">What are you adding?</label>
      <Chips options={CATS.map((c) => c.id)} value={category} onChange={setCategory} labels={catOne} />
      <label className="toggle">
        <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
        Cut out the background automatically
      </label>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
      <button className="btn primary wide" disabled={busy} onClick={() => input.current.click()}>
        {busy ? 'Working…' : '📷 Take or choose photos'}
      </button>
      {status && <p className="status">{status}</p>}
      {done.length > 0 && (
        <>
          <p className="muted">Added {done.length}. Tap any later in the closet to set name, warmth and dressiness.</p>
          <div className="grid">
            {done.map((it) => (
              <div key={it.id} className="thumb">
                <img src={blobURL(it.image)} alt="" />
              </div>
            ))}
          </div>
        </>
      )}
      <p className="hint">Tip: you can pick several photos at once from your camera roll — they'll all go in as {catLabel[category]?.toLowerCase()}.</p>
    </Sheet>
  );
}

function ItemEditor({ item, settings, onClose, reload }) {
  const catIds = categoriesFor(styleOf(settings, item.owner)).map((c) => c.id);
  if (!catIds.includes(item.category)) catIds.push(item.category);
  const [it, setIt] = useState(item);
  const set = (k, v) => setIt((x) => ({ ...x, [k]: v }));
  async function save() {
    await put('items', it);
    reload();
    onClose();
  }
  async function remove() {
    if (!confirm('Delete this item?')) return;
    await del('items', it.id);
    reload();
    onClose();
  }
  return (
    <Sheet title={it.name || catOne[it.category]} onClose={onClose}>
      <div className="item-preview">
        <img src={blobURL(it.image)} alt="" />
      </div>
      <label className="field-label">Name</label>
      <input className="input" placeholder="e.g. Navy quarter-zip" value={it.name} onChange={(e) => set('name', e.target.value)} />
      <label className="field-label">Category</label>
      <Chips options={catIds} value={it.category} onChange={(v) => set('category', v)} labels={catOne} />
      <label className="field-label">Main colour</label>
      <div className="swatches">
        {Object.entries(COLORS).map(([name, [r, g, b]]) => (
          <button
            key={name}
            title={name}
            aria-label={name}
            className={'swatch' + (it.color === name ? ' on' : '')}
            style={{ background: `rgb(${r},${g},${b})` }}
            onClick={() => set('color', name)}
          />
        ))}
      </div>
      <label className="field-label">Warmth</label>
      <Chips options={['1', '2', '3']} value={String(it.warmth)} onChange={(v) => set('warmth', Number(v))} labels={WARMTH} />
      <label className="field-label">Dressiness</label>
      <Chips options={FORMALITY} value={it.formality} onChange={(v) => set('formality', v)} />
      {settings.people.length > 1 && (
        <>
          <label className="field-label">Belongs to</label>
          <Chips options={settings.people} value={it.owner} onChange={(v) => set('owner', v)} />
        </>
      )}
      <label className="toggle">
        <input type="checkbox" checked={!!it.favorite} onChange={(e) => set('favorite', e.target.checked)} />
        Favourite (shows up more often)
      </label>
      <p className="muted">Worn {it.wearCount || 0} times{it.lastWorn ? `, last on ${new Date(it.lastWorn).toLocaleDateString()}` : ''}.</p>
      <div className="row">
        <button className="btn danger" onClick={remove}>Delete</button>
        <button className="btn primary grow" onClick={save}>Save</button>
      </div>
    </Sheet>
  );
}
