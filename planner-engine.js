(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./planner-preferences.js') : root.PlannerPreferences);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Preferences) {
  'use strict';
  const days = Preferences.days;
  const minutes = value => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };
  const ALL_WEEKS = (1 << 30) - 1;
  function weeksMask(text) {
    if (typeof text !== 'string' || !text.trim()) return ALL_WEEKS;
    const match = text.match(/(?:Teaching\s+)?(?:Wk|Week|Wks)\s*[:.]?\s*([\d,\-–—\s]+)$/i);
    if (!match) return ALL_WEEKS; // Unknown recurrence must never hide a possible clash.
    let mask = 0;
    for (const part of match[1].replace(/[–—]/g, '-').split(',')) {
      const range = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!range) return ALL_WEEKS;
      const first = Number(range[1]), last = Number(range[2] || first);
      if (first < 1 || last > 30 || last < first) return ALL_WEEKS;
      for (let week = first; week <= last; week++) mask |= 1 << (week - 1);
    }
    return mask || ALL_WEEKS;
  }
  function prepareSession(session, module, index) {
    if (!days.includes(session.day) || !Preferences.timePattern.test(session.start || '') || !Preferences.timePattern.test(session.end || '') || session.start >= session.end || /not conducted during teaching weeks/i.test(session.weeks || '')) return null;
    return { ...session, module: module.code, title: module.title, index,
      startMinute: minutes(session.start), endMinute: minutes(session.end), weekMask: weeksMask(session.weeks), dayNumber: days.indexOf(session.day) };
  }
  function clash(a, b) { return a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute && (a.weekMask & b.weekMask) !== 0; }
  function tutorialProblems(sessions, order) {
    if (order === 'none') return [];
    const lectures = sessions.filter(s => /^(LEC|LECTURE)/i.test(s.type || ''));
    const tutorials = sessions.filter(s => /^(TUT|TUTORIAL)/i.test(s.type || ''));
    const problems = [];
    for (const tutorial of tutorials) {
      const relevant = lectures.filter(s => s.module === tutorial.module && (s.weekMask & tutorial.weekMask));
      if (!relevant.length) { problems.push(`${tutorial.module}: lecture order cannot be verified for a tutorial.`); continue; }
      let violation = false;
      for (let week = 0; week < 30; week++) {
        const mask = 1 << week;
        if (!(tutorial.weekMask & mask)) continue;
        const inWeek = relevant.filter(s => s.weekMask & mask);
        if (!inWeek.length) continue;
        const compare = order === 'same-day' ? inWeek.filter(s => s.day === tutorial.day) : inWeek;
        const tutorialTime = tutorial.dayNumber * 1440 + tutorial.startMinute;
        if (!compare.length || compare.some(s => s.dayNumber * 1440 + s.endMinute > tutorialTime)) violation = true;
      }
      if (violation) problems.push(`${tutorial.module}: a tutorial is not after its lectures ${order === 'same-day' ? 'on the same day' : 'in the same week'}.`);
    }
    return [...new Set(problems)];
  }
  function inspect(sessions, p) {
    const violations = [], required = []; let severity = 0;
    const outsideDays = [...new Set(sessions.filter(s => !p.allowedDays.includes(s.day)).map(s => s.day))];
    const outsideHours = sessions.some(s => (p.earliest && s.startMinute < minutes(p.earliest)) || (p.latest && s.endMinute > minutes(p.latest)));
    const dayCount = new Set(sessions.map(s => s.day)).size;
    const add = (message, hard, amount=60) => { violations.push(message); severity += 100 + amount; if (hard) required.push(message); };
    if (outsideDays.length) add(`Classes fall on ${outsideDays.join(', ')} outside your chosen days.`, p.daysRequired, outsideDays.length*240);
    if (outsideHours) add('Some classes fall outside your preferred hours.', p.hoursRequired, sessions.reduce((sum,s)=>sum+(p.earliest?Math.max(0,minutes(p.earliest)-s.startMinute):0)+(p.latest?Math.max(0,s.endMinute-minutes(p.latest)):0),0));
    if (p.maxDays && dayCount > p.maxDays) add(`Uses ${dayCount} class days, above your target of ${p.maxDays}.`, p.maxDaysRequired, (dayCount-p.maxDays)*240);
    for (const problem of tutorialProblems(sessions, p.tutorialOrder)) add(problem, p.tutorialRequired);
    for (const block of p.blockedTimes) {
      const overlap=sessions.filter(s=>s.day===block.day).reduce((total,s)=>total+Math.max(0,Math.min(s.endMinute,minutes(block.end))-Math.max(s.startMinute,minutes(block.start))),0);
      if(overlap) add(`Classes overlap your blocked ${block.day} ${block.start}–${block.end} (${overlap} minutes across sessions).`,block.required,overlap);
    }
    let missedLunch=0, shortBreak=0;
    if(p.lunchMinutes || p.minBreak) for(let week=0;week<30;week++) for(const day of days) {
      const sorted=sessions.filter(s=>s.day===day&&(s.weekMask&(1<<week))).sort((a,b)=>a.startMinute-b.startMinute);
      if(!sorted.length) continue;
      if(p.lunchMinutes) {
        const start=minutes(p.lunchStart),end=minutes(p.lunchEnd); let cursor=start, longest=0;
        for(const s of sorted) { if(s.endMinute<=start||s.startMinute>=end)continue; longest=Math.max(longest,Math.min(s.startMinute,end)-cursor);cursor=Math.max(cursor,Math.min(s.endMinute,end)); }
        longest=Math.max(longest,end-cursor); if(longest<p.lunchMinutes) missedLunch+=p.lunchMinutes-longest;
      }
      if(p.minBreak) for(let i=1;i<sorted.length;i++) shortBreak+=Math.max(0,p.minBreak-(sorted[i].startMinute-sorted[i-1].endMinute));
    }
    if(missedLunch) add('Some teaching days lack your requested uninterrupted lunch break.',p.lunchRequired,missedLunch/13);
    if(shortBreak) add('Some consecutive classes have less than your requested minimum break.',p.breakRequired,shortBreak/13);
    return { violations, required, dayCount, severity };
  }
  function gapMinutes(sessions) {
    // Average gaps across active teaching weeks, rather than treating alternate weeks as simultaneous.
    let total = 0, active = 0;
    for (let week = 0; week < 30; week++) {
      const weekly = sessions.filter(s => s.weekMask & (1 << week));
      if (!weekly.length) continue;
      active++;
      for (const day of days) {
        const sorted = weekly.filter(s => s.day === day).sort((a, b) => a.startMinute - b.startMinute);
        for (let i = 1; i < sorted.length; i++) total += Math.max(0, sorted[i].startMinute - sorted[i - 1].endMinute);
      }
    }
    return active ? Math.round(total / active) : 0;
  }
  function score(sessions, p) {
    const fit = inspect(sessions, p), gaps = gapMinutes(sessions);
    const daily = days.map(day=>sessions.filter(s=>s.day===day)).filter(x=>x.length);
    const avgStart = daily.length?daily.reduce((sum,x)=>sum+Math.min(...x.map(s=>s.startMinute)),0)/daily.length:0;
    const avgEnd = daily.length?daily.reduce((sum,x)=>sum+Math.max(...x.map(s=>s.endMinute)),0)/daily.length:0;
    const focus = {'fewer-days':fit.dayCount*400,'late-start':1440-avgStart,'early-finish':avgEnd,compact:gaps*2,balanced:0}[p.priority];
    return { ...fit, gapMinutes: gaps, penalty: fit.severity * 10 + (p.compact ? gaps : 0) + focus };
  }
  const rank = (a, b) => a.penalty - b.penalty || a.gapMinutes - b.gapMinutes;
  async function build(modules, p, options = {}) {
    const meta = { evaluated: 0, limited: false, cancelled: false, issues: [], warnings: [], moduleCount: modules.length };
    const result = plans => ({ plans, meta });
    const invalid = Preferences.validate(p);
    if (invalid) { meta.issues.push(invalid); return result([]); }
    if (!modules.length || modules.length > 12 || modules.some(m => !m?.code) || new Set(modules.map(m => m.code)).size !== modules.length) { meta.issues.push('Choose between 1 and 12 distinct, available modules.'); return result([]); }
    // Exams are not inferred from class schedules, including when the source has no exam data.
    meta.warnings.push('Exam clashes, seat availability, actual travel routes and personal calendar events are not checked.');
    const ordered = modules.map(module => {
      let incomplete = 0, internalClashes = 0;
      const usable = (module.indexes || []).flatMap(index => {
        const sessions = (index.sessions || []).map(session => prepareSession(session, module, index.index));
        if (!index.index || !sessions.length || sessions.some(s => !s)) { incomplete++; return []; }
        if (sessions.some((s, i) => sessions.slice(0, i).some(other => clash(s, other)))) { internalClashes++; return []; }
        return [{ module: module.code, index: index.index, sessions }];
      });
      const candidates = usable.filter(c => !inspect(c.sessions, p).required.length);
      if (incomplete) meta.warnings.push(`${module.code}: ${incomplete} index(es) excluded because session times or special dates need verification.`);
      if (internalClashes) meta.warnings.push(`${module.code}: ${internalClashes} index(es) contain overlapping sessions and were excluded.`);
      if (!candidates.length) meta.issues.push(usable.length ? `${module.code} has no published index meeting all your required preferences. Try making a day, time or tutorial rule flexible.` : `${module.code} has no complete, clash-free published index available for automatic planning.`);
      return { module, candidates };
    }).sort((a, b) => a.candidates.length - b.candidates.length);
    if (meta.issues.length) return result([]);
    const maxEvaluated = options.maxEvaluated || 300000, beamWidth = options.beamWidth || 600;
    let beam = [{ chosen: [], sessions: [], penalty: 0, violations: [] }];
    for (const [level,entry] of ordered.entries()) {
      let next = [];
      // Reserve work for every remaining module instead of spending the entire budget on an early layer.
      const budget=Math.max(1,Math.floor((maxEvaluated-meta.evaluated)/(ordered.length-level)));
      const partialLimit=Math.max(1,Math.floor(budget/entry.candidates.length));
      if(beam.length>partialLimit)meta.limited=true;
      search: for (const partial of beam.slice(0,partialLimit)) {
        for (const candidate of entry.candidates) {
          if (options.cancelled?.()) { meta.cancelled = true; return result([]); }
          if (meta.evaluated >= maxEvaluated) { meta.limited = true; break search; }
          meta.evaluated++;
          if (meta.evaluated % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
          if (candidate.sessions.some(s => partial.sessions.some(other => clash(s, other)))) continue;
          const sessions = [...partial.sessions, ...candidate.sessions];
          const fit = score(sessions, p);
          if (fit.required.length) continue;
          next.push({ chosen: [...partial.chosen, { module: candidate.module, index: candidate.index }], sessions, ...fit });
          if (next.length >= beamWidth * 4) { next.sort(rank); next = next.slice(0, beamWidth); meta.limited = true; }
        }
      }
      if (!next.length) { meta.issues.push(`No compatible combination was found when adding ${entry.module.code}. Review required preferences or your module selection.`); return result([]); }
      next.sort(rank);
      if (next.length > beamWidth) meta.limited = true;
      beam = next.slice(0, beamWidth);
    }
    // Keep distinct index combinations. Labels describe observed matches, never a fabricated confidence score.
    const ranked=beam.sort(rank), distinct=[], seen=new Set();
    for(const plan of ranked){const key=plan.sessions.map(s=>[s.day,s.start,s.end,s.weeks].join('|')).sort().join(';');if(!seen.has(key)){seen.add(key);distinct.push(plan);}if(distinct.length===3)break;}
    return result(distinct);
  }
  return { build, weeksMask, prepareSession, clash, inspect, tutorialProblems };
});

