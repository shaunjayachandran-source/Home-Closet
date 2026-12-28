import { useRef, useState } from 'react';
import { blobURL } from './db';
import { callStyle, fetchStreetView, outfitImage, shrink, addFeedback, loadFeedback, closetForAI, dataURLToBlob } from './ai';
import { OutfitBoard, Sheet } from './components';

const pct = (n) => Math.max(0, Math.min(100, (Number(n) || 0) * 10)) + '%';

/** Claude-built outfit ideas with reasons and thumbs up/down. */
export function AiIdeas({ items, cond, formality, occasion, style, onWear, onTweak }) {
  const [state, setState] = useState({ loading: false, error: '', outfits: [] });
  const [voted, setVoted] = useState({});
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));

  async function ask() {
    setState({ loading: true, error: '', outfits: [] });
    setVoted({});
    try {
      const r = await callStyle({
        mode: 'ideas',
        items: closetForAI(items),
        weather: cond,
        formality,
        occasion,
        style,
        feedback: loadFeedback(),
      });
      setState({ loading: false, error: '', outfits: r.outfits || [] });
    } catch (e) {
      setState({ loading: false, error: e.message, outfits: [] });
    }
  }
  function vote(i, liked) {
    const o = state.outfits[i];
    addFeedback({ liked, names: o.itemIds.map((id) => byId[id]?.name || `${byId[id]?.color} ${byId[id]?.category}`) });
    setVoted((v) => ({ ...v, [i]: liked ? 'up' : 'down' }));
  }

  return (
    <div className="ai-block">
      <button className="btn ai wide" onClick={ask} disabled={state.loading}>
        {state.loading ? 'Claude is styling…' : state.outfits.length ? '✨ Ask Claude again' : '✨ Ask Claude for ideas'}
      </button>
      {state.error && <p className="status">{state.error}</p>}
      {state.outfits.map((o, i) => (
        <div key={i} className="suggestion ai-card">
          <OutfitBoard items={o.itemIds.map((id) => byId[id]).filter(Boolean)} />
          <h3 className="ai-title">{o.title}</h3>
          <p className="muted">{o.why}</p>
          <div className="row">
            <button className={'btn vote' + (voted[i] === 'up' ? ' on' : '')} onClick={() => vote(i, true)} aria-label="Like">👍</button>
            <button className={'btn vote' + (voted[i] === 'down' ? ' on' : '')} onClick={() => vote(i, false)} aria-label="Dislike">👎</button>
            <button className="btn grow" onClick={() => onTweak(o.itemIds)}>Tweak</button>
            <button className="btn primary grow" onClick={() => onWear(o.itemIds)}>✓ Wear</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Selfie → style scores and tips. */
export function RateLook({ cond, onClose }) {
  const input = useRef();
  const [photo, setPhoto] = useState('');
  const [occasion, setOccasion] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pick(f) {
    if (!f) return;
    setRes(null);
    setErr('');
    setPhoto(await shrink(f, 1024));
  }
  async function rate() {
    setBusy(true);
    setErr('');
    try {
      setRes(await callStyle({ mode: 'rate', photo, weather: cond, occasion }));
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  }

  return (
    <Sheet title="Rate my look" onClose={onClose}>
      <input ref={input} type="file" accept="image/*" capture="user" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />
      {photo ? (
        <div className="item-preview tall"><img src={photo} alt="Your outfit" /></div>
      ) : (
        <p className="muted">Take a mirror selfie or a full-length photo. It goes to Claude for scoring and isn't stored.</p>
      )}
      <button className="btn wide" onClick={() => input.current.click()}>{photo ? 'Retake photo' : '📸 Take a photo'}</button>
      {photo && (
        <>
          <input className="input" placeholder="Where are you headed? (optional)" value={occasion} onChange={(e) => setOccasion(e.target.value)} />
          <button className="btn ai wide" onClick={rate} disabled={busy}>{busy ? 'Looking…' : '✨ Rate it'}</button>
        </>
      )}
      {err && <p className="status">{err}</p>}
      {res && (
        <div className="rating">
          <div className="score-big">{res.overall}<span>/10</span></div>
          <p>{res.summary}</p>
          {['style', 'colour', 'texture', 'fit'].map((k) => (
            <div key={k} className="bar-row">
              <span>{k}</span>
              <div className="bar"><i style={{ width: pct(res[k]) }} /></div>
              <b>{res[k]}</b>
            </div>
          ))}
          {res.tips?.length > 0 && (
            <ul className="tips">{res.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Plan scene: Street View (or your own photo) with the outfit on top, plus Claude's fit-for-the-space check. */
export function ScenePanel({ plan, setField, look, byId, cond, health }) {
  const [sceneURL, setSceneURL] = useState(plan.placePhoto ? blobURL(plan.placePhoto) : '');
  const [sceneBlob, setSceneBlob] = useState(plan.placePhoto || null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const own = useRef();
  const lookItems = look ? look.itemIds.map((id) => byId[id]).filter(Boolean) : [];
  const address = plan.location?.address?.trim();

  async function loadStreet() {
    setBusy('street');
    setErr('');
    try {
      const b = await fetchStreetView(address);
      setSceneBlob(b);
      setSceneURL(URL.createObjectURL(b));
      setField('placePhoto', b);
    } catch (e) {
      setErr(e.message);
    }
    setBusy('');
  }
  async function ownPhoto(f) {
    if (!f) return;
    const b = await dataURLToBlob(await shrink(f, 1024));
    setSceneBlob(b);
    setSceneURL(URL.createObjectURL(b));
    setField('placePhoto', b);
  }
  async function check() {
    setBusy('check');
    setErr('');
    try {
      const outfit = await outfitImage(lookItems);
      const scene = sceneBlob ? await shrink(sceneBlob, 800) : null;
      const r = await callStyle({ mode: 'scene', outfit, scene, place: plan.location, occasion: plan.title, formality: plan.formality, weather: cond });
      setField('sceneCheck', { ...r, at: Date.now() });
    } catch (e) {
      setErr(e.message);
    }
    setBusy('');
  }

  const result = plan.sceneCheck;
  return (
    <div className="scene-block">
      {sceneURL ? (
        <div className="scene">
          <img className="scene-bg" src={sceneURL} alt="The place" />
          {lookItems.length > 0 && (
            <div className="scene-outfit"><OutfitBoard small items={lookItems} /></div>
          )}
        </div>
      ) : (
        <p className="tiny muted">See the outfit against the place you'll wear it.</p>
      )}
      <div className="row wrap">
        {health.maps && address && (
          <button className="btn grow" onClick={loadStreet} disabled={!!busy}>{busy === 'street' ? 'Loading…' : sceneURL ? '↻ Street View' : '🗺 Street View'}</button>
        )}
        <button className="btn grow" onClick={() => own.current.click()}>📷 My photo of the place</button>
        <input ref={own} type="file" accept="image/*" hidden onChange={(e) => { ownPhoto(e.target.files[0]); e.target.value = ''; }} />
      </div>
      {!health.maps && <p className="tiny muted">Street View turns on once a Google Maps key is added (see More).</p>}
      {health.maps && !address && <p className="tiny muted">Add an address above to pull up Street View.</p>}
      {health.claude && lookItems.length > 0 && (
        <button className="btn ai wide" onClick={check} disabled={!!busy}>{busy === 'check' ? 'Checking…' : '✨ Check fit for the space'}</button>
      )}
      {err && <p className="status">{err}</p>}
      {result && (
        <div className="rating">
          <div className="verdict">
            <span className={'pill ' + (result.verdict || '').toLowerCase().replace(/\s/g, '')}>{result.verdict}</span>
            <b>{result.score}/10</b>
          </div>
          <p>{result.summary}</p>
          {result.notes?.length > 0 && <ul className="tips">{result.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}
