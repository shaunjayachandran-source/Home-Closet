import { useRef, useState } from 'react';
import { exportBackup, importBackup } from './db';
import { STYLES, styleOf } from './suggest';
import { Chips } from './components';

export default function More({ settings, setSettings, items, outfits, wears, reload, health }) {
  const [name, setName] = useState('');
  const [newStyle, setNewStyle] = useState('neutral');
  const [msg, setMsg] = useState('');
  const file = useRef();
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));

  function addPerson() {
    const n = name.trim();
    if (!n || settings.people.includes(n)) return;
    setSettings({ ...settings, people: [...settings.people, n], profiles: { ...(settings.profiles || {}), [n]: newStyle } });
    setName('');
  }
  function renamePerson(old) {
    const n = prompt('Rename', old)?.trim();
    if (!n || n === old || settings.people.includes(n)) return;
    setSettings({
      ...settings,
      people: settings.people.map((p) => (p === old ? n : p)),
      profiles: Object.fromEntries(Object.entries(settings.profiles || {}).map(([k, v]) => [k === old ? n : k, v])),
      activePerson: settings.activePerson === old ? n : settings.activePerson,
      renamed: { from: old, to: n },
    });
  }
  async function doExport() {
    const blob = await exportBackup();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `closet-backup-${new Date().toLocaleDateString('en-CA')}.json`;
    a.click();
    setMsg('Backup downloaded. Keep it in iCloud Drive or Google Drive.');
  }
  async function doImport(f) {
    if (!f) return;
    try {
      await importBackup(f);
      setMsg('Backup restored.');
      reload(true);
    } catch (e) {
      setMsg('Could not read that backup: ' + e.message);
    }
  }

  const recent = [...wears].sort((a, b) => b.date - a.date).slice(0, 10);
  const mostWorn = items
    .filter((i) => i.owner === settings.activePerson && i.wearCount)
    .sort((a, b) => b.wearCount - a.wearCount)
    .slice(0, 5);
  const neverWorn = items.filter((i) => i.owner === settings.activePerson && !i.wearCount).length;

  return (
    <section>
      <header className="screen-head"><h1>More</h1></header>

      <h2 className="section-title">Family closets</h2>
      <p className="muted">Each person gets their own closet. Their style sets which categories they see (Man / boy adds suits, blazers, ties and hats; Gender-neutral shows everything).</p>
      <div className="people">
        {settings.people.map((p) => (
          <div key={p} className="person-card">
            <div className="row space">
              <b>{p}</b>
              <button className="btn ghost" onClick={() => renamePerson(p)}>Rename</button>
            </div>
            <Chips
              options={Object.keys(STYLES)}
              labels={STYLES}
              value={styleOf(settings, p)}
              onChange={(v) => setSettings({ ...settings, profiles: { ...(settings.profiles || {}), [p]: v } })}
            />
          </div>
        ))}
      </div>
      <div className="person-card">
        <input className="input" placeholder="Add a person" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPerson()} />
        <Chips options={Object.keys(STYLES)} labels={STYLES} value={newStyle} onChange={setNewStyle} />
        <button className="btn wide" onClick={addPerson} disabled={!name.trim()}>Add person</button>
      </div>

      <h2 className="section-title">Wear stats — {settings.activePerson}</h2>
      <p className="muted">{items.filter((i) => i.owner === settings.activePerson).length} items · {outfits.length} saved looks · {neverWorn} never worn</p>
      {mostWorn.length > 0 && (
        <ul className="list">
          {mostWorn.map((i) => (
            <li key={i.id}><span>{i.name || i.category}</span><span className="muted">{i.wearCount}×</span></li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <>
          <p className="tiny muted">Recently worn</p>
          <ul className="list">
            {recent.map((w) => (
              <li key={w.id}>
                <span>{new Date(w.date).toLocaleDateString()}</span>
                <span className="muted">{w.itemIds.map((id) => byId[id]?.name || byId[id]?.category).filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="section-title">AI & maps</h2>
      <ul className="list">
        <li><span>Claude (ideas, Rate my look, fit check)</span><span className={health.claude ? 'ok' : 'muted'}>{health.claude ? 'On' : 'Off'}</span></li>
        <li><span>Google Street View</span><span className={health.maps ? 'ok' : 'muted'}>{health.maps ? 'On' : 'Off'}</span></li>
      </ul>
      {health.passcode && (
        <>
          <label className="field-label">Passcode (keeps strangers from using your AI credits)</label>
          <input className="input" type="password" autoComplete="off" value={settings.passcode || ''} onChange={(e) => setSettings({ ...settings, passcode: e.target.value })} placeholder="Enter the family passcode" />
        </>
      )}
      {(!health.claude || !health.maps) && (
        <p className="tiny muted">Switch these on in Vercel → Project → Settings → Environment Variables: ANTHROPIC_API_KEY, GOOGLE_MAPS_KEY and APP_PASSCODE, then redeploy.</p>
      )}

      <h2 className="section-title">Backup</h2>
      <p className="muted">Everything lives on this phone only — no account, no subscription. Export a backup now and then, and use it to move your closet to another device.</p>
      <div className="row">
        <button className="btn grow" onClick={doExport}>Export backup</button>
        <button className="btn grow" onClick={() => file.current.click()}>Restore backup</button>
        <input ref={file} type="file" accept="application/json" hidden onChange={(e) => { doImport(e.target.files[0]); e.target.value = ''; }} />
      </div>
      {msg && <p className="status">{msg}</p>}

      <h2 className="section-title">Install</h2>
      <p className="muted">iPhone: open in Safari → Share → <b>Add to Home Screen</b>. It then opens full-screen like an app.</p>
      <p className="tiny muted">Weather by Open-Meteo. Background removal runs on your phone; photos never leave it.</p>
    </section>
  );
}
