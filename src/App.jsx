import { useCallback, useEffect, useState } from 'react';
import { all, put, uid, loadSettings, saveSettings } from './db';
import { getPosition, getWeather } from './weather';
import { getHealth } from './ai';
import Today from './Today';
import Closet from './Closet';
import Studio from './Studio';
import Plans from './Plans';
import More from './More';

const TABS = [
  { id: 'today', label: 'Today', icon: '☀︎' },
  { id: 'closet', label: 'Closet', icon: '👕' },
  { id: 'studio', label: 'Studio', icon: '✦' },
  { id: 'plans', label: 'Plans', icon: '📅' },
  { id: 'more', label: 'More', icon: '⋯' },
];

export default function App() {
  const [tab, setTab] = useState('today');
  const [items, setItems] = useState([]);
  const [outfits, setOutfits] = useState([]);
  const [plans, setPlans] = useState([]);
  const [wears, setWears] = useState([]);
  const [settings, setSettingsState] = useState(loadSettings);
  const [weather, setWeather] = useState(null);
  const [weatherErr, setWeatherErr] = useState('');
  const [draft, setDraft] = useState({ itemIds: [] });
  const [toast, setToast] = useState('');
  const [health, setHealth] = useState({ claude: false, maps: false });

  const reload = useCallback(async (resetSettings) => {
    const [i, o, p, w] = await Promise.all([all('items'), all('outfits'), all('plans'), all('wears')]);
    setItems(i);
    setOutfits(o);
    setPlans(p);
    setWears(w);
    if (resetSettings) setSettingsState(loadSettings());
  }, []);

  useEffect(() => {
    reload();
    navigator.storage?.persist?.();
    getHealth().then(setHealth);
    getPosition()
      .then(getWeather)
      .then(setWeather)
      .catch((e) => setWeatherErr(e.message));
  }, [reload]);

  async function setSettings(s) {
    if (s.renamed) {
      const { from, to } = s.renamed;
      for (const it of items) if (it.owner === from) await put('items', { ...it, owner: to });
      for (const o of outfits) if (o.owner === from) await put('outfits', { ...o, owner: to });
      for (const p of plans) if (p.person === from) await put('plans', { ...p, person: to });
      delete s.renamed;
      reload();
    }
    setSettingsState(s);
    saveSettings(s);
  }

  function flash(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  }

  async function onWear(itemIds, outfitId = null) {
    const now = Date.now();
    await put('wears', { id: uid(), date: now, itemIds, outfitId, person: settings.activePerson });
    for (const id of itemIds) {
      const it = items.find((i) => i.id === id);
      if (it) await put('items', { ...it, lastWorn: now, wearCount: (it.wearCount || 0) + 1 });
    }
    await reload();
    flash('Logged as worn today ✓');
  }

  const common = { items, outfits, plans, wears, settings, reload, weather, health };

  return (
    <div className="app">
      <div className="topbar">
        <span className="brand">Closet</span>
        {settings.people.length > 1 ? (
          <select
            className="person"
            value={settings.activePerson}
            onChange={(e) => setSettings({ ...settings, activePerson: e.target.value })}
            aria-label="Whose closet"
          >
            {settings.people.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        ) : (
          <span className="person-static">{settings.activePerson}</span>
        )}
      </div>
      <main>
        {tab === 'today' && (
          <Today
            {...common}
            weatherErr={weatherErr}
            onWear={onWear}
            goCloset={() => setTab('closet')}
            onEditInStudio={(ids) => {
              setDraft({ itemIds: ids });
              setTab('studio');
            }}
          />
        )}
        {tab === 'closet' && <Closet {...common} />}
        {tab === 'studio' && <Studio {...common} draft={draft} setDraft={setDraft} onWear={onWear} />}
        {tab === 'plans' && <Plans {...common} setSettings={setSettings} />}
        {tab === 'more' && <More {...common} setSettings={setSettings} />}
      </main>
      {toast && <div className="toast">{toast}</div>}
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }}>
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
