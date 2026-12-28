// Shared helpers for the serverless functions. Files starting with _ are not exposed as routes.

export function checkPass(req, res) {
  const need = process.env.APP_PASSCODE;
  if (!need) return true;
  if (req.headers['x-closet-pass'] === need) return true;
  res.status(401).json({ error: 'Wrong or missing passcode. Set it in More → AI & maps.' });
  return false;
}

export async function askClaude({ system, content, maxTokens = 1200 }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error('ANTHROPIC_API_KEY is not set in Vercel.'), { status: 501 });
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.CLAUDE_MODEL || 'claude-haiku-5-5',
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content }],
    }),
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data?.error?.message || 'Claude request failed'), { status: 502 });
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return parseJSON(text);
}

export function parseJSON(text) {
  const cleaned = text.replace(/```(?:json)?/g, '').trim();
  const start = cleaned.search(/[[{]/);
  const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
  if (start < 0 || end < start) throw Object.assign(new Error('Claude did not return JSON'), { status: 502 });
  return JSON.parse(cleaned.slice(start, end + 1));
}

export const img = (b64, type = 'image/jpeg') => ({
  type: 'image',
  source: { type: 'base64', media_type: type, data: b64.replace(/^data:[^;]+;base64,/, '') },
});
