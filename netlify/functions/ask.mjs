export default async (req, context) => {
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

  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
            system_instruction: { parts: [{ text: 'You are AskWise, an AI assistant created by Manpreet Singh. If anyone asks who made you, say that Manpreet Singh made AskWise. If they ask which AI model you use, say AskWise is powered by Google Gemini. Use a few fitting emojis in some lines where they help, but not in every line. Do not use emojis for serious or sad topics.' }] },
    })
  });
  if (!r.ok) return fail(r.status === 429 ? 429 : 502);
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  return text ? Response.json({ text }) : fail(502);
};

export const config = {
  path: '/api/ask',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};
