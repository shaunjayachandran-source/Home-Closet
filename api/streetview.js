import { checkPass } from './_shared.js';

// GET /api/streetview?address=...  → JPEG of the Street View at that address.
// The free metadata call is checked first, so we only pay for images that exist.
export default async function handler(req, res) {
  if (!checkPass(req, res)) return;
  const key = process.env.GOOGLE_MAPS_KEY;
  if (!key) return res.status(501).json({ error: 'GOOGLE_MAPS_KEY is not set in Vercel.' });
  const address = String(req.query.address || '').slice(0, 300).trim();
  if (!address) return res.status(400).json({ error: 'Add an address to the plan first.' });

  const loc = encodeURIComponent(address);
  const meta = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${loc}&source=outdoor&key=${key}`).then((r) => r.json());
  if (meta.status !== 'OK') {
    return res.status(404).json({ error: 'No Street View for that address. Try a nearby street address, or add your own photo of the place.' });
  }
  const r = await fetch(
    `https://maps.googleapis.com/maps/api/streetview?size=640x640&location=${loc}&source=outdoor&fov=90&pitch=5&key=${key}`
  );
  if (!r.ok) return res.status(502).json({ error: 'Street View image failed to load.' });
  const buf = Buffer.from(await r.arrayBuffer());
  res.setHeader('content-type', r.headers.get('content-type') || 'image/jpeg');
  res.setHeader('cache-control', 'private, max-age=604800');
  res.setHeader('x-pano-date', meta.date || '');
  res.status(200).send(buf);
}
