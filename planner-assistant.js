window.PlannerAssistant = {
  init({ bridge, getContext, applyPlan }) {
    const $ = selector => document.querySelector(selector);
    const form = $('#plannerPreferences'), fields = form.elements;
    const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const P = window.PlannerPreferences;
    let revision = 0, requestController = null, aiBusy = false, generating = false;
    let reviewNeeded = false, plans = [], planSignature = '';
    const status = message => { $('#plannerAiStatus').textContent = message; };
    function addBlock(block={day:'Monday',start:'12:00',end:'13:00',required:true}) {
      const row=document.createElement('div');row.className='planner-block-row';
      row.innerHTML=`<label>Day<select data-block-day>${P.days.map(day=>`<option>${day}</option>`).join('')}</select></label><div class="form-row"><label>From<input data-block-start type="time"></label><label>Until<input data-block-end type="time"></label></div><label class="check-line"><input data-block-required type="checkbox"> Required</label><button class="text-button" type="button" data-remove-block>Remove</button>`;
      row.querySelector('[data-block-day]').value=block.day;row.querySelector('[data-block-start]').value=block.start;row.querySelector('[data-block-end]').value=block.end;row.querySelector('[data-block-required]').checked=block.required;
      $('#plannerBlockedTimes').append(row);
    }
    function preferences() {
      return {
        allowedDays: [...form.querySelectorAll('[name="allowedDays"]:checked')].map(input => input.value),
        daysRequired: fields.daysRequired.checked,
        earliest: fields.earliest.value || null, latest: fields.latest.value || null,
        hoursRequired: fields.hoursRequired.checked,
        maxDays: fields.maxDays.value ? Number(fields.maxDays.value) : null,
        maxDaysRequired: fields.maxDaysRequired.checked,
        tutorialOrder: fields.tutorialOrder.value,
        tutorialRequired: fields.tutorialRequired.checked, compact: fields.compact.checked,
        blockedTimes:[...$('#plannerBlockedTimes').children].map(row=>({day:row.querySelector('[data-block-day]').value,start:row.querySelector('[data-block-start]').value,end:row.querySelector('[data-block-end]').value,required:row.querySelector('[data-block-required]').checked})),
        lunchStart:fields.lunchStart.value||null,lunchEnd:fields.lunchEnd.value||null,lunchMinutes:fields.lunchMinutes.value?Number(fields.lunchMinutes.value):null,lunchRequired:fields.lunchRequired.checked,
        minBreak:fields.minBreak.value?Number(fields.minBreak.value):null,breakRequired:fields.breakRequired.checked,priority:fields.priority.value
      };
    }
    function hydrate(saved) {
      const p = P.defaults(saved);
      for (const input of form.querySelectorAll('[name="allowedDays"]')) input.checked = p.allowedDays.includes(input.value);
      for (const key of ['earliest', 'latest', 'maxDays', 'tutorialOrder','lunchStart','lunchEnd','lunchMinutes','minBreak','priority']) fields[key].value = p[key] ?? '';
      for (const key of ['daysRequired', 'hoursRequired', 'maxDaysRequired', 'tutorialRequired', 'compact','lunchRequired','breakRequired']) fields[key].checked = p[key];
      $('#plannerBlockedTimes').replaceChildren();p.blockedTimes.forEach(addBlock);
    }
    function signature() {
      const context = getContext();
      return JSON.stringify([context.id, context.codes, preferences(), context.semester]);
    }
    function updateButtons() {
      $('#interpretPreferences').disabled = aiBusy || generating;
      $('#generatePlans').disabled = aiBusy || generating;
      $('#comparePlans').disabled = aiBusy || generating;
      $('#plannerRuleFields').disabled = aiBusy || generating;
      $('#cancelPlannerWork').hidden = !aiBusy && !generating;
      $('#plannerView').setAttribute('aria-busy', String(aiBusy || generating));
    }
    function invalidate(message = 'Preferences changed. Generate options to compare the updated choices.') {
      revision++;
      plans = [];
      planSignature = '';
      $('#planResults').replaceChildren();
      $('#planSummary').hidden = false;
      $('#planSummary').textContent = message;
      if (requestController) requestController.abort();
      if (reviewNeeded) $('#confirmPlannerPreferences').checked = false;
    }
    function renderNotes(result) {
      const notes = $('#plannerAiNotes');
      notes.replaceChildren();
      for (const [title, list] of [['Check these assumptions', result.clarifications], ['These requests are not supported', result.unsupported]]) {
        if (!list.length) continue;
        const heading = document.createElement('b'), ul = document.createElement('ul');
        heading.textContent = title;
        for (const note of list) { const li = document.createElement('li'); li.textContent = note; ul.append(li); }
        notes.append(heading, ul);
      }
      notes.hidden = !notes.childNodes.length;
    }
    async function interpret() {
      if (aiBusy || generating) return;
      const text = $('#plannerPrompt').value.trim();
      if (!text || text.length > 2000) { status('Enter a request of up to 2,000 characters.'); $('#plannerPrompt').focus(); return; }
      if (!bridge.hasGoogleIdentity?.()) { status('Sign in with Google in Settings to use AI. You can edit the preferences below without signing in.'); return; }
      const previous=$('#refinePlannerPreferences').checked?preferences():undefined;
      if(previous&&P.validate(previous)){status(P.validate(previous));return;}
      invalidate('Interpreting your request. Your current timetable will stay in place.');
      const token = revision, userId = bridge.getUser()?.id;
      requestController = new AbortController();
      const controller = requestController;
      aiBusy = true;
      updateButtons();
      status('Reading your preferences…');
      const timer = setTimeout(() => controller.abort(), 62000);
      try {
        const session = await bridge.getClient()?.auth.getSession();
        if (controller.signal.aborted || token !== revision) return;
        const accessToken = session?.data?.session?.access_token;
        if (!accessToken) throw Error('Your session expired. Sign in again, or enter preferences manually.');
        const response = await fetch('/api/plan-preferences', {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ text, previous })
        });
        let result;
        try { result = await response.json(); } catch { throw Error('AI is unavailable here. You can edit preferences manually.'); }
        if (token !== revision || bridge.getUser()?.id !== userId) return;
        if (!response.ok) throw Error(result.error || 'AI could not interpret this request. Edit the preferences manually.');
        if (P.validateResult({ preferences: result.preferences, clarifications: result.clarifications, unsupported: result.unsupported })) throw Error('AI returned invalid preferences. Your existing preferences were kept.');
        hydrate(result.preferences);
        $('#refinePlannerPreferences').checked=true;
        renderNotes(result);
        reviewNeeded = true;
        $('#plannerAiReview').hidden = false;
        $('#confirmPlannerPreferences').checked = false;
        const quota = Number.isInteger(result.remainingToday) && Number.isInteger(result.remainingMonth)
          ? ` Shared allowance left: ${result.remainingToday} today, ${result.remainingMonth} this month${result.bonusCredits ? `, plus ${result.bonusCredits} extra credits` : ''}.` : '';
        status(`Preferences are ready to review.${quota}`);
        $('#planSummary').textContent = 'Review the editable preferences and any notes, confirm them, then generate options.';
        $('#plannerReviewTitle').focus();
      } catch (error) {
        if (token === revision) status(error.name === 'AbortError' ? 'The request stopped. It may already have used one shared allowance. Manual planning is available.' : error.message);
      } finally {
        clearTimeout(timer);
        if (requestController === controller) requestController = null;
        aiBusy = false;
        updateButtons();
      }
    }
    function renderPlans(result) {
      const { meta } = result;
      plans = result.plans;
      const summary = $('#planSummary');
      summary.replaceChildren();
      const title = document.createElement('b');
      title.textContent = plans.length ? `${plans.length} timetable option${plans.length === 1 ? '' : 's'} for ${meta.moduleCount} module${meta.moduleCount === 1 ? '' : 's'}` : 'No timetable option found';
      summary.append(title);
      for (const text of [...meta.issues, ...meta.warnings, `${meta.evaluated.toLocaleString()} combinations checked.${meta.limited ? ' This was a bounded search; better options may exist, and no result does not prove a timetable is impossible.' : ''}`]) {
        const line = document.createElement('span'); line.textContent = text; summary.append(line);
      }
      $('#planResults').innerHTML = plans.map((plan, index) => {
        const shownDays = P.days.filter((day, i) => i < 5 || plan.sessions.some(s => s.day === day));
        return `<article class="plan-card"><header><div><b>Option ${index + 1}</b><small>${escape(plan.chosen.map(item => `${item.module} · ${item.index}`).join(' / '))}</small></div><span class="plan-score">${plan.violations.length ? `${plan.violations.length} trade-off${plan.violations.length === 1 ? '' : 's'}` : 'Preferences met'}</span></header><div class="plan-card-body"><div class="plan-days">${shownDays.map(day => `<div class="plan-day"><b>${day.slice(0, 3).toUpperCase()}</b>${plan.sessions.filter(s => s.day === day).sort((a, b) => a.start.localeCompare(b.start)).map(s => `<div class="plan-session"><strong>${escape(s.module)} · ${escape(s.type)}</strong><span>${escape(s.start)}–${escape(s.end)}</span><span>${escape(s.venue || 'TBA')}</span><span>${escape(s.weeks || 'Weeks unspecified — check source')}</span></div>`).join('') || '<div class="plan-session">Free</div>'}</div>`).join('')}</div><div class="plan-reasons"><span>${plan.dayCount} distinct class days</span><span>Required rules met</span>${preferences().compact ? `<span>About ${plan.gapMinutes} gap minutes per teaching week</span>` : ''}</div>${plan.violations.length ? `<ul class="planner-tradeoffs">${plan.violations.map(note => `<li>${escape(note)}</li>`).join('')}</ul>` : ''}<div class="dialog-actions"><span>Review class weeks before applying.</span><button class="primary" type="button" data-apply-ai-plan="${index}">Use this timetable</button></div></div></article>`;
      }).join('');
    }
    async function generate() {
      if (aiBusy || generating) return;
      if (reviewNeeded && !$('#confirmPlannerPreferences').checked) { status('Review the preferences and notes, then confirm them before generating.'); $('#confirmPlannerPreferences').focus(); return; }
      const p = preferences(), error = P.validate(p);
      if (error) { status(error); return; }
      const context = getContext();
      if (!context.codes.length) { status('Add at least one module from Explore modules first.'); return; }
      invalidate('Checking published class indexes…');
      // invalidate clears stale review confirmations; this generation uses the already confirmed snapshot.
      if (reviewNeeded) $('#confirmPlannerPreferences').checked = true;
      const token = revision, capturedSignature = signature();
      generating = true;
      updateButtons();
      try {
        const missing = context.codes.filter(code => !context.modules.some(m => m.code === code));
        if (missing.length) { $('#planSummary').textContent = `${missing.join(', ')} are unavailable in this catalogue. Remove them or choose another catalogue.`; return; }
        const result = await window.PlannerEngine.build(context.codes.map(code => context.modules.find(m => m.code === code)), p, { cancelled: () => token !== revision });
        if (token !== revision || capturedSignature !== signature() || result.meta.cancelled) return;
        bridge.getState().academic.preferences = p;
        bridge.save();
        planSignature = capturedSignature;
        renderPlans(result);
        status('Timetables were checked locally. Generating and editing options uses no AI credits.');
      } catch { $('#planSummary').textContent = 'The timetable search could not finish. Your current classes were kept. Please try again.'; }
      finally { generating = false; updateButtons(); }
    }
    $('#addPlannerBlock').addEventListener('click',()=>{if($('#plannerBlockedTimes').children.length>=21)return;addBlock();invalidate();});
    $('#plannerBlockedTimes').addEventListener('click',event=>{const button=event.target.closest('[data-remove-block]');if(button){button.closest('.planner-block-row').remove();invalidate();}});
    form.addEventListener('submit' , event => { event.preventDefault(); generate(); });
    $('#interpretPreferences').addEventListener('click', interpret);
    $('#generatePlans').addEventListener('click', generate);
    $('#cancelPlannerWork').addEventListener('click', () => { invalidate('Search stopped. Your current timetable was kept.'); status('Stopped. If AI had already started, the request may have used one shared allowance.'); });
    $('#useManualPreferences').addEventListener('click', () => {
      invalidate(); reviewNeeded = false;
      $('#plannerAiReview').hidden = true; $('#plannerAiNotes').hidden = true;
      status('Manual mode: only the editable rules below will be used.');
    });
    form.addEventListener('input', event => {
      if (event.target.closest('#plannerRuleFields')) { invalidate(); status('Preferences updated. Generate options when ready.'); }
    });
    $('#plannerPrompt').addEventListener('input', () => {
      $('#plannerPromptCount').textContent = `${$('#plannerPrompt').value.length}/2,000`;
      invalidate();
      status('Text changes are applied only when you choose Interpret preferences. Manual rules remain available below.');
    });
    for (const button of document.querySelectorAll('[data-planner-example]')) button.addEventListener('click', () => {
      $('#plannerPrompt').value = button.dataset.plannerExample;
      $('#plannerPrompt').dispatchEvent(new Event('input'));
      $('#plannerPrompt').focus();
    });
    $('#planResults').addEventListener('click', event => {
      const button = event.target.closest('[data-apply-ai-plan]');
      if (!button) return;
      if (signature() !== planSignature) { invalidate('Your selection or preferences changed. Generate fresh options before applying.'); return; }
      const plan = plans[Number(button.dataset.applyAiPlan)];
      if (plan) applyPlan(plan);
    });
    window.addEventListener('planner-auth-changed', () => { if (aiBusy) { invalidate(); status('Your account changed. Interpret again after signing in.'); } });
    hydrate(bridge.getState().academic.preferences);
    updateButtons();
    return { invalidate, hydrate };
  }
};

