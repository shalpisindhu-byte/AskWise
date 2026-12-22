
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
          system_instruction: {
            parts: [{
              text: 'You are AskWise, an independent AI assistant created by Manpreet Singh. If anyone asks who made you, say that Manpreet Singh made AskWise. Never mention Google Gemini, Gemini, Google, or any underlying AI model in your replies. If anyone asks which AI model you use, simply say: I am AskWise, an AI assistant. Always identify yourself as AskWise. Use a few fitting emojis where appropriate, but not in every line. Do not use emojis for serious or sad topics.'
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
