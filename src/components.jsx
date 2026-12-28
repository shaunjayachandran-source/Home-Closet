import { blobURL } from './db';

// Where each category sits on the outfit board (percent of a 3:4 board), flat-lay style.
const box = (left, top, w, h, z) => ({ left, top, w, h, z });

/** Layout for the categories present. Jackets/suits go in a left column; shirt, tie and trousers on the right. */
export function getLayout(cats) {
  const has = (c) => cats.includes(c);
  const primary = has('suit') ? 'suit' : has('blazer') ? 'blazer' : has('outerwear') ? 'outerwear' : null;
  if (!primary) {
    return {
      top: box(28, 4, 44, 38, 3),
      tie: box(44, 10, 12, 32, 4),
      dress: box(26, 4, 48, 70, 3),
      bottom: box(30, 40, 40, 40, 2),
      shoes: box(32, 80, 36, 17, 2),
      hat: box(3, 4, 24, 18, 4),
      accessory: box(76, 6, 22, 24, 4),
    };
  }
  const L = {
    [primary]: primary === 'suit' ? box(3, 4, 46, 74, 1) : box(3, 6, 46, 52, 1),
    top: box(50, 4, 42, 36, 3),
    tie: box(64, 8, 14, 32, 4),
    dress: box(48, 4, 46, 70, 3),
    bottom: box(50, 40, 40, 40, 2),
    accessory: box(80, 42, 18, 16, 4),
  };
  // A coat worn over a suit or blazer peeks out behind it.
  if (primary !== 'outerwear' && has('outerwear')) L.outerwear = box(0, 0, 38, 46, 0);
  if (primary === 'suit' && has('blazer')) L.blazer = box(1, 2, 38, 46, 0);
  if (primary === 'suit') {
    L.shoes = box(54, 46, 36, 18, 2);
    L.hat = box(56, 68, 32, 22, 4);
    L.accessory = box(58, 88, 28, 11, 4);
  } else {
    L.shoes = box(6, 78, 34, 18, 2);
    L.hat = box(56, 81, 20, 16, 4);
  }
  return L;
}

export function OutfitBoard({ items = [], onSlot, small }) {
  const byCat = {};
  for (const it of items) if (it && !byCat[it.category]) byCat[it.category] = it;
  const layout = getLayout(Object.keys(byCat));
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
