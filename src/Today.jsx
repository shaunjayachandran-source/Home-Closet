import { useMemo, useState } from 'react';
import { describe, dayConditions } from './weather';
import { suggestOutfits, weatherNote, FORMALITY, styleOf, STYLE_WORDS } from './suggest';
import { Chips, OutfitBoard, Empty } from './components';
import { AiIdeas, RateLook } from './AiPanels';

export default function Today({ items, plans, outfits, settings, weather, weatherErr, health, onWear, onEditInStudio, goCloset }) {
  const [formality, setFormality] = useState('casual');
  const [rating, setRating] = useState(false);
  const [seed, setSeed] = useState(0);
  const mine = items.filter((i) => i.owner === settings.activePerson);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const todayISO = new Date().toLocaleDateString('en-CA');
  const cond = weather ? { ...dayConditions(weather.days[0]), feels: Math.round(weather.now.feels * 0.4 + dayConditions(weather.days[0]).feels * 0.6) } : null;

  const suggestions = useMemo(
    () => suggestOutfits(mine, cond, formality, 3),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mine.length, formality, seed, weather]
  );
  const todaysPlans = plans.filter((p) => p.date === todayISO && (p.person || settings.activePerson) === settings.activePerson);
  const [w, icon] = weather ? describe(weather.now.code) : ['', ''];

  return (
    <section>
      <header className="screen-head">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>Today</h1>
        </div>
        {health.claude && <button className="btn" onClick={() => setRating(true)}>📸 Rate my look</button>}
      </header>
      {rating && <RateLook cond={cond} onClose={() => setRating(false)} />}

      <div className="weather-card">
        {weather ? (
          <>
            <div className="wx-main">
              <span className="wx-icon">{icon}</span>
              <div>
                <div className="wx-temp">{Math.round(weather.now.temp)}°</div>
                <div className="muted">
                  {w} · feels {Math.round(weather.now.feels)}° · H {Math.round(weather.days[0].hi)}° L {Math.round(weather.days[0].lo)}°
                </div>
              </div>
            </div>
            <p className="wx-note">{weatherNote(cond) || 'Comfortable day — dress for the occasion.'}</p>
            <p className="tiny muted">{weather.label}</p>
          </>
        ) : (
          <p className="muted">{weatherErr ? 'Weather is unavailable right now — ideas below assume a mild day.' : 'Getting the weather…'}</p>
        )}
      </div>

      {todaysPlans.map((p) => {
        const look = outfits.find((o) => o.id === p.outfitId);
        return (
          <div key={p.id} className="plan-today">
            <p className="eyebrow">Planned for today</p>
            <h3>{p.title || 'Plan'}{p.location?.name ? ` · ${p.location.name}` : ''}</h3>
            {look ? (
              <>
                <OutfitBoard items={look.itemIds.map((id) => byId[id]).filter(Boolean)} />
                <button className="btn primary wide" onClick={() => onWear(look.itemIds, look.id)}>✓ Wear this</button>
              </>
            ) : (
              <p className="muted">No look attached — pick one below or in Plans.</p>
            )}
          </div>
        );
      })}

      <div className="row space">
        <h2 className="section-title">Ideas for today</h2>
        <button className="btn ghost" onClick={() => setSeed((s) => s + 1)}>↻ Shuffle</button>
      </div>
      <Chips options={FORMALITY} value={formality} onChange={setFormality} />
      {health.claude && mine.length >= 3 && (
        <AiIdeas
          items={mine}
          cond={cond}
          formality={formality}
          occasion={todaysPlans[0]?.title}
          style={STYLE_WORDS[styleOf(settings, settings.activePerson)]}
          onWear={onWear}
          onTweak={onEditInStudio}
        />
      )}
      {health.claude && mine.length >= 3 && <p className="tiny muted">Quick picks (no AI):</p>}

      {mine.length < 3 ? (
        <Empty>
          <p>Add at least a few tops, bottoms and shoes to get daily ideas.</p>
          <button className="btn primary" onClick={goCloset}>Go to Closet</button>
        </Empty>
      ) : suggestions.length === 0 ? (
        <Empty>Need at least one top + bottom (or a dress) to suggest an outfit.</Empty>
      ) : (
        <div className="suggestions">
          {suggestions.map((s, i) => {
            const its = s.itemIds.map((id) => byId[id]).filter(Boolean);
            return (
              <div key={i + '-' + seed} className="suggestion">
                <OutfitBoard items={its} />
                <div className="row">
                  <button className="btn grow" onClick={() => onEditInStudio(s.itemIds)}>Tweak</button>
                  <button className="btn primary grow" onClick={() => onWear(s.itemIds)}>✓ Wear</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
