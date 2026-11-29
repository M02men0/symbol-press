import { getVercelOidcToken } from '@vercel/oidc';
import { z } from 'zod';
import { drawingSchema, drawingSource, resultSchema } from '../lib/ai-drawing.js';

const promptSchema = z.string().trim().min(1).max(1500);
const requestSchema = z.object({
  prompt: promptSchema,
  current: drawingSchema.nullable(),
  recentRequests: z.array(promptSchema).max(4),
});
const instructions = `You create drawings for Symbol Press. Return one complete drawing and a short, plain-language description.
For a follow-up, modify the supplied current drawing. Preserve its math, data, labels, colors, axis limits, axisLayout, grid and legend except for requested changes. For a new drawing, follow the new subject.
Use equation for mathematical symbols, notation and formulas. Write bare MathJax TeX without dollar delimiters, document wrappers, HTML, hyperlinks or package imports.
Use graph for function plots and data charts. Expressions use x, explicit multiplication, ^ for powers, radians, and ordinary PGF math such as sin, cos, sqrt, abs, exp or ln. Use finite axis limits that show the data. Use numeric positions and xTicks for category labels. Leave xTicks empty for automatic numeric ticks.
Use axisLayout="box" by default, "middle" for axes that cross at zero, "left" for bottom and left, "right" for top and right, and "none" to hide the axes.
Use legend="auto" by default so labeled series appear below the plot. Use "below" or "right" to explicitly show a legend there, and "none" if the user asks to hide it.
Treat short graph names such as "sine wave" and "Gibbs phenomenon" as requests to plot them. For a sine wave, use the function expression sin(x). For a Gibbs demonstration, plot two square-wave series with the same amplitude and period. Use terms=0 for the ideal square wave and terms=8 for its Fourier partial sum unless the user specifies a different number of terms. Each series has type, amplitude, period, terms, label, color, and stroke. Terms counts odd sine harmonics and must be an integer from 0 to 32. Use amplitude=1, period=6.283185307179586, and y limits around -1.4 to 1.4 by default so the overshoot is visible.
Use the square-wave series for square waves and their Fourier approximations instead of long expressions or lists of sampled points. Use plain text such as "pi" in labels when needed.
Use diagram for electrical symbols. Place circuit parts with coordinates in cm. Use separate wires when needed.
Graph and circuit labels are plain text. Use empty strings for unneeded labels. Use black ink unless color helps distinguish series or the user requests it.`;

const responseFormat = {
  type: 'json_schema',
  json_schema: {
    name: 'symbol_press_drawing', strict: true,
    schema: z.toJSONSchema(resultSchema, {
      target: 'draft-7',
      // Keep size checks server-side across providers with different schema keyword support.
      override({ jsonSchema }) {
        for (const key of ['default', 'minLength', 'maxLength', 'minItems', 'maxItems', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum']) {
          delete jsonSchema[key];
        }
      },
    }),
  },
};

// Limit bursts per function instance before contacting the metered provider.
const bursts = new Map();
let resetAt = 0;
function allowRequest(req) {
  const now = Date.now();
  if (now >= resetAt) {
    bursts.clear();
    resetAt = now + 60000;
  }
  const ip = (process.env.VERCEL && req.headers['x-vercel-forwarded-for']) || req.socket?.remoteAddress;
  const count = bursts.get(ip) ?? 0;
  if (count >= 12) return false;
  bursts.set(ip, count + 1);
  return true;
}

export default async function draw(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST to request a drawing.' });
  }
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return res.status(415).json({ error: 'Send the drawing request as JSON.' });
  }
  let input;
  try {
    const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (body && Buffer.byteLength(body) > 32768) {
      return res.status(413).json({ error: 'This drawing request is too large.' });
    }
    input = requestSchema.parse(JSON.parse(body));
  } catch {
    return res.status(400).json({ error: 'Enter a request of up to 1,500 characters with a valid drawing.' });
  }
  let token = process.env.AI_GATEWAY_API_KEY;
  if (!token) {
    try {
      token = await getVercelOidcToken();
    } catch {
      return res.status(503).json({ error: 'AI mode needs a Vercel AI Gateway connection. The site owner can enable OIDC or set AI_GATEWAY_API_KEY on the server.' });
    }
  }
  if (!allowRequest(req)) {
    res.setHeader('Retry-After', String(Math.ceil((resetAt - Date.now()) / 1000)));
    return res.status(429).json({ error: 'Several drawings were requested in a row. Try again in a minute.' });
  }

  try {
    const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        model: 'openai/gpt-4.1-mini',
        messages: [
          { role: 'system', content: instructions },
          { role: 'user', content: JSON.stringify(input) },
        ],
        response_format: responseFormat,
        max_tokens: 2400,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      if (response.status === 429) return res.status(429).json({ error: 'The AI service is busy. Try again in a moment.' });
      if ([401, 402, 403].includes(response.status)) {
        return res.status(503).json({ error: 'AI generation is unavailable. The site owner can check AI Gateway access and credits in Vercel.' });
      }
      return res.status(502).json({ error: 'The AI service could not complete this request. Try again.' });
    }
    const completion = (await response.json()).choices?.[0];
    if (completion?.finish_reason !== 'stop' || !completion.message?.content) {
      return res.status(422).json({ error: 'The AI could not finish this drawing. Try a simpler description.' });
    }
    let result;
    try {
      result = resultSchema.parse(JSON.parse(completion.message.content));
    } catch {
      return res.status(422).json({ error: 'The AI returned an incomplete or unsupported drawing. Try rephrasing the request.' });
    }
    return res.status(200).json({ ...result, source: drawingSource(result.drawing) });
  } catch (error) {
    if (error.name === 'TimeoutError') return res.status(504).json({ error: 'The AI took too long to respond. Try again.' });
    return res.status(502).json({ error: 'The AI service could not be reached. Try again.' });
  }
}
