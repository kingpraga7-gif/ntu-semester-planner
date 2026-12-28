const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../planner-preferences.js');
const E = require('../planner-engine.js');
const session = (day, start, end, type = 'LEC/STUDIO', weeks = 'Teaching Wk1-13') => ({ day, start, end, type, weeks, venue: 'LT1' });
const mod = (code, ...indexes) => ({ code, title: code, indexes: indexes.map((sessions, i) => ({ index: `${code}-${i}`, sessions })) });
const prefs = changes => ({ ...P.defaults(), compact: false, ...changes });

test('required days and times filter real indexes; flexible rules report trade-offs', async () => {
  const m = mod('SC1001', [session('Tuesday', '08:30', '09:20')], [session('Monday', '10:30', '11:20')]);
  const p = prefs({ allowedDays: ['Monday'], daysRequired: true, earliest: '10:00', hoursRequired: true });
  const result = await E.build([m], p);
  assert.equal(result.plans.length, 1);
  assert.equal(result.plans[0].chosen[0].index, 'SC1001-1');
  const impossible = await E.build([mod('SC1002', [session('Tuesday', '08:30', '09:20')])], p);
  assert.equal(impossible.plans.length, 0);
  assert.match(impossible.meta.issues[0], /SC1002.*required/);
  const flexible = await E.build([m], { ...p, daysRequired: false, hoursRequired: false });
  assert.equal(flexible.plans[1].violations.length, 2);
  assert.equal(flexible.plans[0].violations.length, 0);
});

test('class conflicts respect teaching weeks and touching boundaries', async () => {
  const a = mod('A', [session('Monday', '10:00', '11:00', 'LEC', 'Teaching Wk1,3,5')]);
  const b = mod('B', [session('Monday', '10:00', '11:00', 'LEC', 'Teaching Wk2,4,6')]);
  assert.equal((await E.build([a, b], prefs())).plans.length, 1);
  b.indexes[0].sessions[0].weeks = 'Teaching Wk3-6';
  assert.equal((await E.build([a, b], prefs())).plans.length, 0);
  b.indexes[0].sessions[0].start = '11:00'; b.indexes[0].sessions[0].end = '12:00';
  assert.equal((await E.build([a, b], prefs())).plans.length, 1);
  b.indexes[0].sessions[0].start = '10:00'; b.indexes[0].sessions[0].weeks = 'Unclear';
  assert.equal((await E.build([a, b], prefs())).plans.length, 0);
});

test('tutorial ordering checks every lecture in the same module and teaching week', async () => {
  const m = mod('A',
    [session('Monday', '09:00', '10:00', 'TUT'), session('Monday', '15:00', '16:00')],
    [session('Monday', '15:00', '16:00'), session('Tuesday', '09:00', '10:00', 'TUT')],
    [session('Monday', '15:00', '16:00'), session('Monday', '16:00', '17:00', 'TUT')]);
  const p = prefs({ tutorialOrder: 'same-week', tutorialRequired: true });
  assert.deepEqual((await E.build([m], p)).plans.map(p => p.chosen[0].index), ['A-1', 'A-2']);
  assert.deepEqual((await E.build([m], { ...p, tutorialOrder: 'same-day' })).plans.map(p => p.chosen[0].index), ['A-2']);
  const multiple = mod('B', [session('Monday', '10:00', '11:00'), session('Thursday', '10:00', '11:00'), session('Tuesday', '10:00', '11:00', 'TUT')]);
  assert.equal((await E.build([multiple], p)).plans.length, 0);
  const alternate = mod('C', [session('Monday', '10:00', '11:00', 'LEC', 'Teaching Wk1,3'), session('Thursday', '10:00', '11:00', 'LEC', 'Teaching Wk2,4'), session('Tuesday', '10:00', '11:00', 'TUT', 'Teaching Wk1,3')]);
  assert.equal((await E.build([alternate], p)).plans.length, 1);
  const noLecture = mod('D', [session('Tuesday', '10:00', '11:00', 'TUT')]);
  assert.equal((await E.build([noLecture], p)).plans.length, 0);
});

test('incomplete, special-date and internally overlapping indexes are not silently shortened', async () => {
  const a = mod('A', [session('Monday', '10:00', '11:00'), session('Unknown', '', '', 'LAB')]);
  assert.equal((await E.build([a], prefs())).plans.length, 0);
  a.indexes[0].sessions[1] = session('Tuesday', '10:00', '11:00', 'LAB', 'Not conducted during teaching weeks');
  assert.equal((await E.build([a], prefs())).plans.length, 0);
  a.indexes[0].sessions[1] = session('Monday', '10:30', '11:30', 'TUT');
  assert.equal((await E.build([a], prefs())).plans.length, 0);
  assert.equal((await E.build([mod('B')], prefs())).plans.length, 0);
});

test('maximum days is enforced across modules; weekends are retained', async () => {
  const a = mod('A', [session('Saturday', '10:00', '11:00')]);
  const b = mod('B', [session('Sunday', '10:00', '11:00')]);
  assert.equal((await E.build([a, b], prefs({ maxDays: 1, maxDaysRequired: true }))).plans.length, 0);
  const result = await E.build([a, b], prefs({ maxDays: 1 }));
  assert.equal(result.plans[0].dayCount, 2);
  assert.match(result.plans[0].violations[0], /2 class days/);
});

test('bounded searches disclose pruning and cancellation produces no partial timetable', async () => {
  const a = mod('A', [session('Monday', '10:00', '11:00')], [session('Tuesday', '10:00', '11:00')]);
  assert.equal((await E.build([a], prefs(), { beamWidth: 1 })).meta.limited, true);
  const capped = await E.build([a], prefs(), { maxEvaluated: 1 });
  assert.equal(capped.meta.limited, true); assert.equal(capped.plans.length, 1); assert.equal(capped.plans[0].chosen.length,1);
  const cancelled = await E.build([a], prefs(), { cancelled: () => true });
  assert.equal(cancelled.meta.cancelled, true); assert.equal(cancelled.plans.length, 0);
});

test('manual and AI validation reject malformed rules and migrate legacy free-day preferences', () => {
  assert.ok(P.validate(prefs({ allowedDays: [] })));
  assert.ok(P.validate(prefs({ earliest: '25:00' })));
  assert.ok(P.validate(prefs({ earliest: '18:00', latest: '10:00' })));
  assert.ok(P.validate(prefs({ maxDays: 8 })));
  assert.ok(P.validate(prefs({ tutorialRequired: 'true' })));
  assert.ok(P.validateResult({ preferences: prefs(), clarifications: [], unsupported: '<script>' }));
  assert.equal(P.defaults({ freeDay: 'Tuesday' }).allowedDays.includes('Tuesday'), false);
  assert.equal(P.validate(prefs()), '');
});


test('specific blocked windows, lunch and buffers are enforced across modules',async()=>{
 const m=mod('A',[session('Friday','14:00','15:00')],[session('Monday','12:00','13:00')],[session('Monday','09:00','10:00')]);
 const r=await E.build([m],prefs({blockedTimes:[{day:'Friday',start:'13:00',end:'23:59',required:true}],lunchStart:'12:00',lunchEnd:'13:00',lunchMinutes:60,lunchRequired:true}));
 assert.deepEqual(r.plans.map(p=>p.chosen[0].index),['A-2']);
 const b=mod('B',[session('Monday','10:05','11:00')],[session('Monday','10:30','11:30')]);
 const gap=await E.build([mod('C',[session('Monday','09:00','10:00')]),b],prefs({minBreak:20,breakRequired:true}));
 assert.equal(gap.plans[0].chosen.find(c=>c.module==='B').index,'B-1');
});
test('priority ranks later starts and fewer campus days, distinct schedules not duplicate indexes',async()=>{
 const a=mod('A',[session('Monday','08:00','09:00')],[session('Monday','11:00','12:00')],[session('Monday','11:00','12:00')]);
 const r=await E.build([a],prefs({priority:'late-start'}));assert.equal(r.plans[0].chosen[0].index,'A-1');assert.equal(r.plans.length,2);
 const b=mod('B',[session('Tuesday','12:00','13:00')],[session('Monday','13:00','14:00')]);
 assert.equal((await E.build([a,b],prefs({priority:'fewer-days'}))).plans[0].dayCount,1);
});
