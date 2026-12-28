import { checkPass, askClaude, img } from './_shared.js';

const STYLIST =
  'You are a practical, warm personal stylist for a family. Be specific and concrete, refer to items by their names, ' +
  'keep tips short, and never comment on body size or weight. Reply with JSON only — no prose outside the JSON.';

function weatherLine(w) {
  if (!w) return 'Weather: unknown (assume mild).';
  return `Weather: feels like ${w.feels}°F (high ${w.hi ?? '?'}°, low ${w.lo ?? '?'}°), ${w.rain ?? 0}% chance of rain.`;
}
function placeLine(p) {
  if (!p) return '';
  return `Place: ${[p.name, p.address].filter(Boolean).join(', ') || 'unspecified'}${p.setting ? ` (${p.setting})` : ''}.`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!checkPass(req, res)) return;
  const b = req.body || {};
  try {
    let out;
    if (b.mode === 'ideas') {
      const closet = (b.items || []).slice(0, 250)
        .map((i) => `${i.id} | ${i.name || '(unnamed)'} | ${i.category} | ${i.color} | warmth ${i.warmth}/3 | ${i.formality}${i.daysSinceWorn != null ? ` | worn ${i.daysSinceWorn}d ago` : ''}${i.favorite ? ' | favourite' : ''}`)
        .join('\n');
      const fb = (b.feedback || []).slice(-20).map((f) => `${f.liked ? 'LIKED' : 'DISLIKED'}: ${f.names.join(' + ')}`).join('\n');
      out = await askClaude({
        system: STYLIST,
        content: [{
          type: 'text',
          text:
            `Build 3 different outfits from ONLY these closet items (id | name | category | colour | warmth | dressiness):\n${closet}\n\n` +
            `${weatherLine(b.weather)}\nOccasion: ${b.occasion || 'everyday'}; dressiness: ${b.formality || 'casual'}.${b.style ? ` Style: ${String(b.style).slice(0, 40)}.` : ''}\n${placeLine(b.place)}\n` +
            (fb ? `Past reactions to learn from:\n${fb}\n` : '') +
            'Each outfit = top+bottom, a dress, or a suit worn over a shirt (a top); plus shoes if available. ' +
            'Use blazers and ties for smart or formal looks, outerwear when cool or wet, a hat when cold or it suits a casual look, an accessory only if it helps. ' +
            'Prefer items not worn recently. Avoid repeating the same main piece across outfits.\n' +
            'Return: {"outfits":[{"itemIds":["..."],"title":"2-4 words","why":"one sentence"}]}',
        }],
      });
      const valid = new Set((b.items || []).map((i) => i.id));
      out.outfits = (out.outfits || []).map((o) => ({ ...o, itemIds: (o.itemIds || []).filter((id) => valid.has(id)) })).filter((o) => o.itemIds.length >= 2);
    } else if (b.mode === 'rate') {
      if (!b.photo) return res.status(400).json({ error: 'No photo' });
      out = await askClaude({
        system: STYLIST,
        content: [
          img(b.photo),
          {
            type: 'text',
            text:
              `Rate the outfit this person is wearing. ${weatherLine(b.weather)} Occasion: ${b.occasion || 'everyday'}.\n` +
              'Score each 1-10 and be honest but kind. Return: {"overall":n,"style":n,"colour":n,"texture":n,"fit":n,' +
              '"summary":"one sentence","tips":["up to 3 short, specific tips"],"pieces":["short names of the visible clothing pieces"]}',
          },
        ],
      });
    } else if (b.mode === 'scene') {
      if (!b.outfit) return res.status(400).json({ error: 'No outfit image' });
      const content = [img(b.outfit), { type: 'text', text: 'Above: the planned outfit laid flat.' }];
      if (b.scene) content.push(img(b.scene), { type: 'text', text: 'Above: a photo of the place it will be worn (often a street view of the outside).' });
      content.push({
        type: 'text',
        text:
          `${placeLine(b.place)} Event: ${b.occasion || 'unspecified'}; intended dressiness: ${b.formality || 'casual'}. ${weatherLine(b.weather)}\n` +
          'Judge how well the outfit suits this setting: formality vs the venue, practicality (walking surfaces, stairs, grass, gym floors, ' +
          'indoor heat vs outdoor cold, rain), and how the colours read against the surroundings. ' +
          'If the photo only shows the outside of an indoor venue, say what you can infer and what you cannot.\n' +
          'Return: {"score":1-10,"verdict":"Great fit | Works | Rethink","summary":"one sentence","notes":["up to 4 short observations or swaps"]}',
      });
      out = await askClaude({ system: STYLIST, content, maxTokens: 900 });
    } else {
      return res.status(400).json({ error: 'Unknown mode' });
    }
    res.status(200).json(out);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
}

export const config = { maxDuration: 60 };
