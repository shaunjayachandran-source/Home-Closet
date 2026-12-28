// Draws the PNG app icons (a hanger on green) into public/ at build time — no image files in the repo.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [47, 74, 58], FG = [246, 243, 238];

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function shapeDist(x, y) {
  // Coordinates in 0..1 space.
  const cx = 0.5;
  // Hook: arc of circle centre (0.5, 0.30) r 0.08, from left (180°) over the top to below-right.
  const hx = x - cx, hy = y - 0.3;
  const ang = Math.atan2(hy, hx); // -PI..PI, y down
  // open in the lower-left quadrant so it reads as a hook
  const hook = ang > Math.PI / 2 && ang < Math.PI ? Infinity : Math.abs(Math.hypot(hx, hy) - 0.08);
  const d = Math.min(
    hook,
    segDist(x, y, cx, 0.38, cx, 0.44),
    segDist(x, y, cx, 0.44, 0.2, 0.68),
    segDist(x, y, 0.2, 0.68, 0.8, 0.68),
    segDist(x, y, 0.8, 0.68, cx, 0.44)
  );
  return d - 0.03; // stroke half-width
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const d = shapeDist((x + 0.5) / size, (y + 0.5) / size) * size; // in pixels
      const a = Math.max(0, Math.min(1, 0.5 - d)); // 1px antialias
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(BG[i] + (FG[i] - BG[i]) * a);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png(size));
}
