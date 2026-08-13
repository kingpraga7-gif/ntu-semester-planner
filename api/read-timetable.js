const crypto = require('crypto');

const MODEL = process.env.OPENAI_TIMETABLE_MODEL || 'gpt-5.6-luna';
const MAX_IMAGE_LENGTH = 1_400_000;
const MAX_TOTAL_IMAGE_LENGTH = 4_100_000;

function send(response, status, body) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  return response.status(status).json(body);
}

function safeEqual(left = '', right = '') {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function responseText(result) {
  for (const item of result.output || []) {
    for (const content of item.content || []) {
      if (content.type === 'output_text' && content.text) return content.text;
    }
  }
  return '';
}

const timetableSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['isWishTimetable', 'message', 'classes'],
  properties: {
    isWishTimetable: { type: 'boolean' },
    message: { type: 'string' },
    classes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'module', 'courseTitle', 'sessionType', 'day', 'startTime',
          'endTime', 'location', 'weeks', 'weekRulePrinted',
          'sourcePhoto', 'confidence', 'notes'
        ],
        properties: {
          module: { type: 'string' },
          courseTitle: { type: 'string' },
          sessionType: { type: 'string' },
          day: {
            type: 'string',
            enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
          },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          location: { type: 'string' },
          weeks: { type: 'array', items: { type: 'integer' } },
          weekRulePrinted: { type: 'boolean' },
          sourcePhoto: { type: 'integer' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          notes: { type: 'string' }
        }
      }
    }
  }
};

const instructions = `You extract class sessions only from NTU WISH weekly timetable screenshots.

Read all supplied photos together. They may overlap or show different portions of one timetable. Accept only the WISH weekly grid containing TIME/DAY and weekday columns. If the photos are not that format, set isWishTimetable=false and return no classes.

Accuracy rules:
1. Inspect every non-empty class box in every weekday column. Do not omit a box merely because one field is unclear; include it with an empty unclear field and confidence=low.
2. One class box is one session. The weekday comes from that box's column. Read the exact start and end time printed inside the box and return 24-hour HH:mm values.
3. A Wk/Week line applies ONLY to the same class box and only when it appears after that box's timing. Expand ranges exactly: Wk2-6,8-12 becomes [2,3,4,5,6,8,9,10,11,12].
4. If a class box has no Wk/Week line, weekRulePrinted=false and weeks=[]; this means every teaching week. Never copy a neighbouring box's week rule.
5. Preserve the module code, class type, group if visible, venue, and course title. sessionType should include the class type and group when visible, for example "Tutorial 9" or "Lecture / Studio LE1".
6. Deduplicate exact overlapping copies across photos, but keep different sessions of the same module when their day or time differs.
7. Do not invent classes, assignments, examinations, or week rules. Ignore the course-summary table below the weekly grid except when it clearly supplies a course title for an already detected module.
8. sourcePhoto is the 1-based number of the clearest photo containing that class. notes briefly describe uncertainty; otherwise use an empty string.`;

module.exports = async function readTimetable(request, response) {
  if (request.method !== 'POST') return send(response, 405, { code: 'METHOD_NOT_ALLOWED', error: 'Use POST' });

  const apiKey = process.env.OPENAI_API_KEY;
  const expectedCode = process.env.PLANNER_ACCESS_CODE;
  if (!apiKey || !expectedCode) {
    return send(response, 503, {
      code: 'NOT_CONFIGURED',
      error: 'The secure AI reader has not been configured on the server yet'
    });
  }

  if (!safeEqual(request.headers['x-planner-access-code'], expectedCode)) {
    return send(response, 401, { code: 'ACCESS_DENIED', error: 'The private planner access code was not accepted' });
  }

  let body = request.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return send(response, 400, { code: 'BAD_JSON', error: 'Invalid request' }); }
  }
  const images = body?.images;
  if (!Array.isArray(images) || images.length < 1 || images.length > 3) {
    return send(response, 400, { code: 'BAD_IMAGES', error: 'Choose between one and three timetable photos' });
  }
  if (images.some(image => typeof image !== 'string' || !/^data:image\/jpeg;base64,/i.test(image) || image.length > MAX_IMAGE_LENGTH)) {
    return send(response, 413, { code: 'BAD_IMAGE', error: 'A prepared timetable photo is invalid or too large' });
  }
  if (images.reduce((total, image) => total + image.length, 0) > MAX_TOTAL_IMAGE_LENGTH) {
    return send(response, 413, { code: 'IMAGES_TOO_LARGE', error: 'The selected timetable photos are too large together' });
  }

  const content = [{ type: 'input_text', text: instructions }];
  images.forEach((image, index) => {
    content.push({ type: 'input_text', text: `Photo ${index + 1}` });
    content.push({ type: 'input_image', image_url: image, detail: 'high' });
  });

  try {
    const openAIResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: MODEL,
        store: false,
        reasoning: { effort: 'low' },
        max_output_tokens: 6000,
        input: [{ role: 'user', content }],
        text: {
          format: {
            type: 'json_schema',
            name: 'wish_timetable',
            strict: true,
            schema: timetableSchema
          }
        }
      })
    });

    const result = await openAIResponse.json();
    if (!openAIResponse.ok) {
      console.error('OpenAI timetable request failed', openAIResponse.status, result?.error?.code, openAIResponse.headers.get('x-request-id'));
      return send(response, 502, { code: 'OPENAI_ERROR', error: 'The AI photo reader could not complete this request' });
    }
    if (result.status === 'incomplete') {
      return send(response, 502, { code: 'INCOMPLETE', error: 'The AI reader stopped before finishing the timetable' });
    }

    const text = responseText(result);
    if (!text) return send(response, 502, { code: 'EMPTY_RESULT', error: 'The AI reader returned no timetable data' });
    let parsed;
    try { parsed = JSON.parse(text); } catch { return send(response, 502, { code: 'BAD_RESULT', error: 'The AI reader returned an unreadable result' }); }

    return send(response, 200, {
      ...parsed,
      reader: MODEL,
      usage: result.usage ? {
        inputTokens: result.usage.input_tokens,
        outputTokens: result.usage.output_tokens
      } : undefined
    });
  } catch (error) {
    console.error('AI timetable reader network failure', error?.message);
    return send(response, 502, { code: 'NETWORK_ERROR', error: 'The secure AI reader could not connect' });
  }
};
