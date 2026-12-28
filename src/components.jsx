import { blobURL } from './db';

// Where each category sits on the outfit board (percent of a 3:4 board), flat-lay style.
const BASE = {
  top: { left: 28, top: 4, w: 44, h: 38, z: 3 },
  dress: { left: 26, top: 4, w: 48, h: 70, z: 3 },
  bottom: { left: 30, top: 40, w: 40, h: 40, z: 2 },
  shoes: { left: 32, top: 80, w: 36, h: 17, z: 2 },
  accessory: { left: 76, top: 6, w: 22, h: 24, z: 4 },
};
const WITH_OUTER = {
  outerwear: { left: 3, top: 5, w: 46, h: 52, z: 1 },
  top: { left: 46, top: 4, w: 44, h: 38, z: 3 },
  dress: { left: 44, top: 4, w: 48, h: 70, z: 3 },
  bottom: { left: 46, top: 40, w: 40, h: 40, z: 2 },
  shoes: { left: 8, top: 78, w: 34, h: 18, z: 2 },
  accessory: { left: 8, top: 59, w: 26, h: 18, z: 4 },
};

export function OutfitBoard({ items = [], onSlot, small }) {
  const byCat = {};
  for (const it of items) if (it && !byCat[it.category]) byCat[it.category] = it;
  const layout = byCat.outerwear ? WITH_OUTER : BASE;
  return (
    <div className={'board' + (small ? ' board-small' : '')}>
      {Object.entries(byCat).map(([c, it]) => {
        const L = layout[c];
        if (!L) return null;
        const style = { left: L.left + '%', top: L.top + '%', width: L.w + '%', height: L.h + '%', zIndex: L.z };
        return (
          <button key={c} className="board-item" style={style} onClick={onSlot ? () => onSlot(c) : undefined} tabIndex={onSlot ? 0 : -1}>
            <img src={blobURL(it.image)} alt={it.name || c} />
          </button>
        );
      })}
      {!items.length && !small && <div className="board-empty">Tap a slot below to start an outfit</div>}
    </div>
  );
}

export function Sheet({ title, onClose, children }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Chips({ options, value, onChange, labels = {} }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o} className={'chip' + (value === o ? ' on' : '')} onClick={() => onChange(o)}>
          {labels[o] || o}
        </button>
      ))}
    </div>
  );
}

export function Thumb({ item, onClick, selected }) {
  return (
    <button className={'thumb' + (selected ? ' selected' : '')} onClick={onClick}>
      <img src={blobURL(item.image)} alt={item.name || item.category} loading="lazy" />
      {item.favorite && <span className="fav">★</span>}
    </button>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
