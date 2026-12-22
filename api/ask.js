// API key sirf server par rehti hai (GEMINI_API_KEY)
const hits = new Map(); // simple limit: 20 sawaal / ghanta / IP (best effort)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 3600000);
  if (recent.length >= 20) return res.status(429).end();
  hits.set(ip, [...recent, now]);

  const { messages, image } = req.body || {};
  if (!Array.isArray(messages) || !messages.length || messages.length > 13 ||
      !messages.every(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string') ||
      JSON.stringify(messages).length > 30000) return res.status(400).end();

  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }]
  }));
  if (typeof image === 'string')
    contents[contents.length - 1].parts.push({ inline_data: { mime_type: 'image/jpeg', data: image } });

  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents })
  });
  if (!r.ok) return res.status(r.status === 429 ? 429 : 502).end();
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) return res.status(502).end();
  res.json({ text });
}
