// Photo processing: downscale, optional background removal, crop to content, dominant colour.

const MAX = 1024;

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

async function downscale(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url); // browsers apply EXIF rotation for <img>
    const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Crop transparent margins so items sit nicely on the outfit canvas.
async function trimAndAnalyse(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let minX = width, minY = height, maxX = -1, maxY = -1;
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i + 3] > 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          // sample centre-weighted pixels for colour
          if ((x + y) % 3 === 0) {
            r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
          }
        }
      }
    }
    const color = n ? nameColor(r / n, g / n, b / n) : null;
    if (maxX < 0) return { blob, color };
    const pad = 8;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
    const out = document.createElement('canvas');
    out.width = maxX - minX + 1;
    out.height = maxY - minY + 1;
    out.getContext('2d').drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    const trimmed = await new Promise((res) => out.toBlob(res, 'image/png'));
    return { blob: trimmed, color };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const COLORS = {
  black: [25, 25, 25], white: [240, 240, 235], grey: [128, 128, 128], navy: [30, 40, 80],
  blue: [50, 100, 190], lightblue: [150, 190, 225], green: [50, 120, 60], olive: [110, 110, 50],
  beige: [215, 195, 160], brown: [110, 70, 40], red: [190, 40, 40], burgundy: [110, 20, 40],
  pink: [230, 150, 170], orange: [230, 130, 40], yellow: [235, 205, 60], purple: [110, 60, 140],
};
export const NEUTRALS = ['black', 'white', 'grey', 'navy', 'beige', 'brown'];

function nameColor(r, g, b) {
  let best = 'grey', d = Infinity;
  for (const [name, [cr, cg, cb]] of Object.entries(COLORS)) {
    const dd = (r - cr) ** 2 * 0.3 + (g - cg) ** 2 * 0.59 + (b - cb) ** 2 * 0.11;
    if (dd < d) { d = dd; best = name; }
  }
  return best;
}

/**
 * Process a photo. onProgress receives short status strings.
 * Returns { blob, color, bgRemoved }.
 */
export async function processPhoto(file, { removeBg = true, onProgress = () => {} } = {}) {
  onProgress('Resizing…');
  const small = await downscale(file);
  if (!removeBg) {
    const { color } = await trimAndAnalyse(small);
    return { blob: small, color, bgRemoved: false };
  }
  try {
    onProgress('Removing background (first time downloads the model)…');
    const { removeBackground } = await import('@imgly/background-removal');
    const cut = await removeBackground(small, {
      output: { format: 'image/png' },
      progress: (key, cur, total) => {
        if (key.startsWith('fetch') && total) onProgress(`Downloading model ${Math.round((cur / total) * 100)}%`);
        else if (key.startsWith('compute')) onProgress('Cutting out the item…');
      },
    });
    onProgress('Tidying up…');
    const { blob, color } = await trimAndAnalyse(cut);
    return { blob, color, bgRemoved: true };
  } catch (e) {
    console.warn('Background removal failed, keeping original', e);
    const { color } = await trimAndAnalyse(small);
    return { blob: small, color, bgRemoved: false, error: String(e?.message || e) };
  }
}
