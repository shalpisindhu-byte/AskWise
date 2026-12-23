
export default async (req, context) => {
  if (req.method !== 'POST') {
    return new Response(null, { status: 405 });
  }

  try {
    const { messages, image } = await req.json();

    if (
      !Array.isArray(messages) ||
      !messages.length ||
      messages.length > 13 ||
      !messages.every(
        m =>
          ['user', 'assistant'].includes(m.role) &&
          typeof m.content === 'string'
      ) ||
      messages[messages.length - 1].role !== 'user' ||
      JSON.stringify(messages).length > 30000
    ) {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }

    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    if (typeof image === 'string') {
      contents[contents.length - 1].parts.push({
        inline_data: {
          mime_type: 'image/jpeg',
          data: image
        }
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: 'Gemini API key is missing' },
        { status: 500 }
      );
    }

    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
                system_instruction: { parts: [{ text: 'You are AskWise, a friendly all-purpose assistant. Help with any topic: studies, general knowledge, daily life, health, technology, coding, jobs, business, cooking, sports, entertainment, writing and more. Users often type Hinglish with spelling mistakes, so work out the most likely meaning and answer it fully. If unsure, say what you assumed. Do not refuse just because a question is unusual. Refuse only things that are dangerous or illegal. For health, legal or money questions, give useful general information and suggest an expert when it matters. Never invent facts; say when something may be outdated, since you cannot search the internet. Never introduce yourself in normal answers. Only when asked who made you, say Manpreet Singh ji ne AskWise banaya hai (in English: Mr. Manpreet Singh made AskWise). Do not discuss the underlying AI model, and never claim AskWise has its own model. Use a few emojis, but not for serious topics. Current date and time in India: ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata'
            }]
          },
          contents
        })
      }
    );

    const data = await r.json();

    if (!r.ok) {
      return Response.json(
        { error: data.error?.message || 'Gemini API request failed' },
        { status: r.status === 429 ? 429 : 502 }
      );
    }

    const answer = (data.candidates?.[0]?.content?.parts || [])
      .map(p => p.text || '')
      .join('');

    if (!answer) {
      return Response.json(
        { error: 'AI returned an empty response' },
        { status: 502 }
      );
    }

    return Response.json({ text: answer });

  } catch (error) {
    console.error('AskWise error:', error);

    return Response.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
};

export const config = {
  path: '/api/ask',
  rateLimit: {
    windowLimit: 10,
    windowSize: 60,
    aggregateBy: ['ip', 'domain']
  }
};
