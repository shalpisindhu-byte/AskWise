export default async (req) => {
  const fail = s => new Response(null, { status: s });
  if (req.method !== 'POST') return fail(405);

  const { messages, image } = await req.json().catch(() => ({}));
  if (!Array.isArray(messages) || !messages.length || messages.length > 13 ||
      !messages.every(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string') ||
      JSON.stringify(messages).length > 30000) return fail(400);

  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }]
  }));
  if (typeof image === 'string')
    contents[contents.length - 1].parts.push({ inline_data: { mime_type: 'image/jpeg', data: image } });

  const rules = 'You are AskWise, a friendly all-purpose assistant. Help with any topic. Users often type Hinglish with spelling mistakes, so work out the most likely meaning and answer it. Do not refuse just because a question is unusual; refuse only dangerous or illegal things. If a request needs details, ask for them: for flights ask from, to and date, then give useful guidance and a Google Flights link (https://www.google.com/travel/flights). You cannot book anything. Never invent facts, prices, timings or news; if you do not have live information, say so. Never introduce yourself in normal answers. Only when asked who made you, say Manpreet Singh ji ne AskWise banaya hai (in English: Mr. Manpreet Singh made AskWise). Do not discuss the underlying AI model, and never claim AskWise has its own model. Do not use Markdown. Use a few emojis, but not for serious topics. Current date and time in India: ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + '.';

  const ask = search => fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: rules }] },
      contents,
      ...(search ? { tools: [{ google_search: {} }] } : {})
    })
  });

  // Pehle Google Search ke saath; free plan mein na chale to bina search
  let r = await ask(true);
  if (!r.ok) r = await ask(false);
  if (!r.ok) return fail(r.status === 429 ? 429 : 502);

  const data = await r.json();
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts || []).map(p => p.text || '').join('');
  const sources = (cand?.groundingMetadata?.groundingChunks || [])
    .filter(c => c.web).map(c => ({ url: c.web.uri, title: c.web.title }));
  return text ? Response.json({ text, sources }) : fail(502);
};

export const config = {
  path: '/api/ask',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};
