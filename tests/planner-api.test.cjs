const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/plan-preferences.js');
const P = require('../planner-preferences.js');
const originalFetch = global.fetch;
const envKeys = ['OPENAI_API_KEY', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'OPENAI_PLANNER_MODEL', 'OPENAI_TIMETABLE_MODEL', 'AI_PLANNER_ENABLED'];
const originalEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
afterEach(() => { global.fetch = originalFetch; for (const key of envKeys) { if (originalEnv[key] === undefined) delete process.env[key]; else process.env[key] = originalEnv[key]; } });
const answer = () => ({ preferences: P.defaults(), clarifications: ['Same-week means Monday–Sunday.'], unsupported: [] });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
function setup({ auth, quota, ai, authStatus = 200, quotaStatus = 200, aiStatus = 200 } = {}) {
  Object.assign(process.env, { OPENAI_API_KEY: 'test-key-not-real', SUPABASE_URL: 'https://test.invalid', SUPABASE_PUBLISHABLE_KEY: 'test-publishable', OPENAI_TIMETABLE_MODEL: 'gpt-5.6-luna', AI_PLANNER_ENABLED: 'true' });
  delete process.env.OPENAI_PLANNER_MODEL;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/v1/user')) return json(auth ?? { id: 'account-1', app_metadata: { providers: ['google'] } }, authStatus);
    if (url.endsWith('/consume_ai_timetable_quota')) return json(quota ?? [{ allowed: true, remaining_today: 1, remaining_month: 9, bonus_credits: 0, used_bonus: false }], quotaStatus);
    if (url === 'https://api.openai.com/v1/responses') return json(ai ?? { status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(answer()) }] }] }, aiStatus);
    throw Error('Unexpected network request');
  };
  return calls;
}
async function invoke(overrides = {}) {
  const req = { method: 'POST', headers: { authorization: 'Bearer test-session' }, body: { text: 'Keep Tuesday free.' }, ...overrides };
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; return this; }, status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } };
  await handler(req, res); return res;
}
test('uses server key and existing model, validates user, consumes shared quota before one AI request', async () => {
  const calls = setup();
  const result = await invoke();
  assert.equal(result.statusCode, 200); assert.equal(result.body.remainingToday, 1);
  assert.equal(calls.length, 3);
  assert.match(calls[1].url, /consume_ai_timetable_quota$/);
  const payload = JSON.parse(calls[2].options.body);
  assert.equal(payload.model, 'gpt-5.6-luna'); assert.equal(payload.store, false);
  assert.equal(payload.text.format.strict, true); assert.equal(payload.max_output_tokens, 5000);
  assert.equal(calls[2].options.headers.Authorization, 'Bearer test-key-not-real');
  assert.equal(JSON.parse(payload.input[0].content[0].text).request, 'Keep Tuesday free.'); assert.equal(payload.reasoning.effort, 'medium');
  assert.equal(JSON.stringify(result.body).includes('test-key'), false);
  assert.equal(result.headers['Cache-Control'], 'no-store');
});
test('rejects bad input, unauthenticated requests and disabled AI before spending', async () => {
  const calls = setup();
  assert.equal((await invoke({ method: 'GET' })).statusCode, 405);
  assert.equal((await invoke({ headers: {} })).statusCode, 401);
  for (const body of ['{', { text: 'x'.repeat(2001) }, { text: '' }, { text: 'hi', model: 'expensive-model' }]) assert.equal((await invoke({ body })).statusCode, 400);
  process.env.AI_PLANNER_ENABLED = 'false'; assert.equal((await invoke()).statusCode, 503);
  assert.equal(calls.length, 0);
});
test('does not trust user-editable provider claims or expired sessions', async () => {
  let calls = setup({ auth: { id: 'a', user_metadata: { provider: 'google' }, app_metadata: { provider: 'email' } } });
  assert.equal((await invoke()).statusCode, 403); assert.equal(calls.length, 1);
  calls = setup({ authStatus: 401 }); assert.equal((await invoke()).statusCode, 401); assert.equal(calls.length, 1);
});
test('quota denied or unavailable never reaches OpenAI', async () => {
  let calls = setup({ quota: [{ allowed: false }] });
  assert.equal((await invoke()).statusCode, 429); assert.equal(calls.length, 2);
  calls = setup({ quota: { code: 'unavailable' }, quotaStatus: 503 });
  assert.equal((await invoke()).statusCode, 503); assert.equal(calls.length, 2);
});
test('rejects incomplete, refused, malformed and invalid output without retrying or leaking errors', async () => {
  const replies = [
    { status: 'incomplete' },
    { status: 'completed', output: [{ content: [{ type: 'refusal', refusal: 'No' }] }] },
    { status: 'completed', output: [{ content: [{ type: 'output_text', text: 'not json' }] }] },
    { status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ ...answer(), preferences: { ...P.defaults(), allowedDays: ['Funday'] } }) }] }] }
  ];
  for (const ai of replies) {
    const calls = setup({ ai }); const res = await invoke();
    assert.equal(res.statusCode, 502); assert.equal(res.body.allowanceUsed, true); assert.equal(calls.length, 3);
  }
  const calls = setup({ ai: { error: { message: 'private provider details' } }, aiStatus: 429 });
  const res = await invoke(); assert.equal(res.statusCode, 502); assert.equal(calls.length, 3);
  assert.equal(JSON.stringify(res.body).includes('private provider details'), false);
});
test('handles network failures and missing configuration without revealing credentials', async () => {
  setup(); global.fetch = async () => { throw Error('secret internal detail'); };
  const res = await invoke(); assert.equal(res.statusCode, 503); assert.equal(JSON.stringify(res.body).includes('secret'), false);
  delete process.env.OPENAI_API_KEY; assert.equal((await invoke()).statusCode, 503);
});


test('refinement sends only validated previous rules and preserves quota boundary',async()=>{const calls=setup();const previous=P.defaults({priority:'fewer-days'});const res=await invoke({body:{text:'Except Fridays after lunch',previous}});assert.equal(res.statusCode,200);assert.deepEqual(JSON.parse(JSON.parse(calls[2].options.body).input[0].content[0].text).previousRules,previous);assert.equal((await invoke({body:{text:'hello',previous:{bad:true}}})).statusCode,400);});
