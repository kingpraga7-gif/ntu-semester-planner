// Browser integration uses simulated AI responses; no external APIs or real user accounts.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const P = require('../planner-preferences.js');
const root = path.resolve(__dirname, '..');
const output = process.env.TEST_OUTPUT || root;
const seed = {
  semester: { name: 'AY 2026/27 · Sem 2', start: '2027-01-11', end: '2027-05-07', recessStart: '2027-03-01', recessEnd: '2027-03-05' },
  items: [{ id: 'keep-task', type: 'todo', title: 'Keep this task', date: '2027-01-20', completed: false, reminder: 0 }, { id: 'replace-class', type: 'class', title: 'Old class', module: 'OLD', day: 'Friday', startTime: '08:30', endTime: '09:20', reminder: 0 }],
  appMeta: { dataVersion: 31, installation: 'legacy' },
  academic: { onboarding: { status: 'complete', completed: true }, catalogueId: '2026-s2-ntumods', catalogueSelections: { '2026-s2-ntumods': ['SC1001'] }, preferences: P.defaults() }
};
const server = http.createServer(async (req, res) => {
  try {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) && file !== root) throw Error();
    const target = file === root ? path.join(root, 'index.html') : file;
    const bytes = await fs.readFile(target);
    res.setHeader('Content-Type', target.endsWith('.js') ? 'text/javascript' : target.endsWith('.css') ? 'text/css' : target.endsWith('.json') ? 'application/json' : 'text/html');
    res.end(bytes);
  } catch { res.statusCode = 404; res.end('Not found'); }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(state => { localStorage.setItem('ntu-planner-v1', JSON.stringify(state)); localStorage.setItem('ntu-planner-guided-tour-v1', 'tested'); }, seed);
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2027-01-12T12:00:00+08:00'));
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => document.querySelector('#catalogueSelect').options.length === 5);
    await page.locator('[data-view="planner"]').click();
    await page.locator('#plannerPrompt').fill('Keep Tuesday free. Tutorials after lectures.');
    await page.locator('#interpretPreferences').click();
    assert.match(await page.locator('#plannerAiStatus').innerText(), /Sign in with Google/);
    // Stub only the authentication bridge, never the actual planner engine or rendering.
    await page.evaluate(() => {
      window.plannerBridge.hasGoogleIdentity = () => true;
      window.plannerBridge.getUser = () => ({ id: 'test-user' });
      window.plannerBridge.getClient = () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'test-only-token' } } }) }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) });
    });
    let requests = 0, responseMode = 'ok', release;
    const interpreted = { preferences: { ...P.defaults(), allowedDays: P.days.filter(day => day !== 'Tuesday'), daysRequired: true, tutorialOrder: 'same-week', tutorialRequired: true }, clarifications: ['Tutorials will follow all lectures in the same Monday–Sunday week.'], unsupported: ['Exact walking travel time cannot be enforced.'], remainingToday: 1, remainingMonth: 9 };
    await context.route('**/api/plan-preferences', async route => {
      requests++;
      assert.equal(route.request().headers().authorization, 'Bearer test-only-token');
      assert.ok(Object.keys(route.request().postDataJSON()).every(key=>['text','previous'].includes(key)));
      if (responseMode === 'wait') await new Promise(resolve => { release = resolve; });
      const body = responseMode === 'quota' ? { error: 'Your shared AI allowance is used up.' } : interpreted;
      try { await route.fulfill({ status: responseMode === 'quota' ? 429 : 200, contentType: 'application/json', body: JSON.stringify(body) }); } catch {}
    });
    await page.locator('#interpretPreferences').click();
    await page.waitForFunction(() => document.querySelector('#plannerAiStatus').textContent.includes('ready to review')).catch(async error => { console.error({ status: await page.locator('#plannerAiStatus').innerText(), requests, errors }); throw error; });
    assert.equal(await page.locator('#plannerPreferences [name="allowedDays"][value="Tuesday"]').isChecked(), false);
    assert.equal(await page.locator('#plannerPreferences [name="tutorialOrder"]').inputValue(), 'same-week');
    assert.match(await page.locator('#plannerAiNotes').innerText(), /walking travel time/);
    await page.locator('#generatePlans').click();
    assert.equal(await page.locator('.plan-card').count(), 0);
    assert.match(await page.locator('#plannerAiStatus').innerText(), /confirm/);
    await page.locator('#confirmPlannerPreferences').check();
    await page.locator('#generatePlans').click();
    await page.locator('.plan-card').first().waitFor();
    assert.equal(requests, 1);
    assert.match(await page.locator('#planResults').innerText(), /10009/);
    assert.doesNotMatch(await page.locator('#planResults').innerText(), /10006|10007|10008/);
    assert.deepEqual(await page.evaluate(() => window.plannerBridge.getState().items), seed.items);
    await page.locator('#plannerView').screenshot({ path: path.join(output, 'planner-desktop.png') });
    // Changing an editable preference invalidates the options and confirmation.
    await page.locator('#plannerPreferences [name="earliest"]').fill('10:00');
    assert.equal(await page.locator('.plan-card').count(), 0);
    assert.equal(await page.locator('#confirmPlannerPreferences').isChecked(), false);
    await page.locator('#confirmPlannerPreferences').check();
    await page.locator('#generatePlans').click();
    await page.locator('.plan-card').first().waitFor();
    page.once('dialog', dialog => dialog.accept());
    await page.locator('[data-apply-ai-plan]').first().click();
    const state = await page.evaluate(() => window.plannerBridge.getState());
    assert.ok(state.items.some(item => item.id === 'keep-task'));
    assert.ok(!state.items.some(item => item.id === 'replace-class'));
    assert.equal(state.items.filter(item => item.type === 'class').length, 4);
    assert.ok(state.items.filter(item => item.type === 'class').every(item => item.index === '10009' && item.catalogueId === '2026-s2-full-time'));
    // Required impossible time is explained, then flexible time returns actual trade-offs.
    await page.locator('#useManualPreferences').click();
    await page.locator('#plannerPreferences [name="earliest"]').fill('19:00');
    await page.locator('#plannerPreferences [name="hoursRequired"]').check();
    await page.locator('#generatePlans').click();
    await page.waitForFunction(() => document.querySelector('#planSummary').textContent.includes('no published index'));
    assert.equal(await page.locator('.plan-card').count(), 0);
    await page.locator('#plannerPreferences [name="hoursRequired"]').uncheck();
    await page.locator('#generatePlans').click(); await page.locator('.plan-card').first().waitFor();
    assert.match(await page.locator('.planner-tradeoffs').innerText(), /outside your preferred hours/);
    assert.equal(requests, 1);
    // Quota errors preserve rules and still permit manual generation.
    responseMode = 'quota';
    await page.locator('#interpretPreferences').click();
    await page.waitForFunction(() => document.querySelector('#plannerAiStatus').textContent.includes('allowance is used up'));
    assert.equal(await page.locator('#plannerPreferences [name="earliest"]').inputValue(), '19:00');
    // A stale AI response cannot overwrite text or preferences edited while it was pending.
    responseMode = 'wait';
    await page.locator('#interpretPreferences').click();
    await page.waitForFunction(() => document.querySelector('#interpretPreferences').disabled);
    while (!release) await new Promise(resolve => setTimeout(resolve, 10));
    await page.locator('#plannerPrompt').fill('No classes before noon.');
    release();
    await page.waitForFunction(() => !document.querySelector('#interpretPreferences').disabled);
    assert.equal(await page.locator('#plannerPreferences [name="earliest"]').inputValue(), '19:00');
    // XSS is rendered as text, including model-generated notes.
    responseMode = 'ok';
    interpreted.clarifications = ['<img src=x onerror="window.injected=true">'];
    await page.locator('#interpretPreferences').click();
    await page.waitForFunction(() => document.querySelector('#plannerAiStatus').textContent.includes('ready to review'));
    assert.equal(await page.locator('#plannerAiNotes img').count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    interpreted.clarifications = ['Tutorials will follow lectures in the same week.'];
    await page.locator('#interpretPreferences').click();
    await page.waitForFunction(() => document.querySelector('#plannerAiStatus').textContent.includes('ready to review'));
    await page.locator('#confirmPlannerPreferences').check();
    await page.locator('#generatePlans').click(); await page.locator('.plan-card').first().waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#plannerAiHeading').scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(output, 'planner-mobile.png') });
    await page.locator('#plannerPreferences [name="tutorialOrder"]').focus(); await page.keyboard.press('Home'); await page.keyboard.press('Enter');
    assert.equal(await page.locator('#plannerPreferences [name="tutorialOrder"]').inputValue(), 'none');
    assert.equal(await page.locator('.plan-card').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: AI sign-in, interpretation, review gate, real timetable rules, credit-free generation, stale response handling, quota fallback, escaped notes, apply with data preservation, desktop/mobile and keyboard. AI responses were simulated.');
  } finally { await browser?.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

