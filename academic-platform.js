(()=>{
  const bridge=window.plannerBridge,R=window.AcademicRecords;
  if(!bridge)return;
  const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
  const safe=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  const dayOrder=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const facultyPrefixes={NBS:['AB','AC','BC','BU'],CCDS:['SC','CE','CZ','MH'],COE:['AE','BG','CB','CE','CH','CV','EE','EN','IE','MA','ME','MS','MT'],COS:['BS','CM','CY','MH','PH','SP'],CASS:['HA','HC','HE','HH','HL','HP','HS','HG'],NIE:['AA','AC','AD','AED','AG','AL','AM','AP','AS','AT'],LKC:['MED','LK']};
  let catalogue={meta:{moduleCount:0,warnings:['Catalogue has not loaded']},modules:[]},auCatalogue={meta:{},requirements:[]},moduleScope='relevant',plannerAssistant=null,adminRole='',adminProfiles=[],adminAudit=[],checkedAdminUser='',onboardingStep=0;

  let catalogueManifest={catalogues:[]},catalogues=new Map(),activeCatalogueId='',moduleLimit=90,catalogueError='';
  const LEGACY_CATALOGUE='2026-s1-full-time';
  function semesterSelection(){
    const area=academic();
    area.catalogueSelections??={[LEGACY_CATALOGUE]:[...area.semesterSelection]};
    return area.catalogueSelections[activeCatalogueId||LEGACY_CATALOGUE]??=[];
  }
  function catalogueLabel(){return catalogueManifest.catalogues.find(entry=>entry.id===activeCatalogueId)?.label||'Catalogue unavailable'}
  function selectCatalogue(id,persist=true){
    activeCatalogueId=id;catalogue=catalogues.get(id)||{meta:{moduleCount:0,warnings:[]},modules:[]};
    catalogueError=catalogues.has(id)?'':'This catalogue could not load. Reconnect and reload the page; your saved selections are kept.';
    moduleLimit=90;plannerAssistant?.invalidate();$('#planResults').innerHTML='';$('#planSummary').hidden=false;
    $('#planSummary').innerHTML='<b>Choose modules and generate options for this catalogue.</b><span>Your existing classes stay in your planner.</span>';
    if(persist){academic().catalogueId=id;save()}else render();
  }
  function catalogueMatchesSemester(){
    const entry=catalogueManifest.catalogues.find(item=>item.id===activeCatalogueId),start=bridge.getState().semester?.start;
    if(!entry||!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return false;
    const [year,month]=start.split('-').map(Number);
    return entry.semester==='1'?year===entry.academicYearStart&&month>=7:year===entry.academicYearStart+1&&month<=6;
  }
  function validateCatalogue(data,entry){
    if(!Array.isArray(data?.modules)||data.modules.length!==entry.moduleCount||data.modules.length<(entry.studyMode==='part-time'?10:100)
       ||data.meta?.academicYearStart!==entry.academicYearStart||String(data.meta?.semester)!==entry.semester||data.meta?.studyMode!==entry.studyMode
       ||data.modules.some(module=>!module.code||!module.title||!Array.isArray(module.indexes)))throw Error('Catalogue validation failed');
    return data;
  }
  async function loadCatalogues(){
    try{
      const response=await fetch('data/catalogues.json',{cache:'no-store'});if(!response.ok)throw Error('Catalogue index unavailable');
      catalogueManifest=await response.json();if(!catalogueManifest.catalogues?.length)throw Error('Catalogue index is empty');
      await Promise.all(catalogueManifest.catalogues.map(async entry=>{
        try{const result=await fetch(entry.path,{cache:'no-store'});if(!result.ok)throw Error('Source unavailable');catalogues.set(entry.id,validateCatalogue(await result.json(),entry))}catch(error){console.warn(entry.id,error.message)}
      }));
      window.NTU_PUBLIC_VENUES=[...new Set([...catalogues.values()].flatMap(c=>c.modules.flatMap(m=>m.indexes.flatMap(i=>i.sessions.map(s=>s.venue)))).filter(Boolean))];window.renderLocations?.();
      // Preserve the old NTUMods snapshot as history; move its saved selection to the current WISH catalogue.
      if(academic().catalogueId==='2026-s2-ntumods'&&!academic().catalogueMigrated49&&catalogues.has('2026-s2-full-time')){
        const area=academic();area.catalogueSelections??={};area.catalogueSelections['2026-s2-full-time']=[...new Set([...(area.catalogueSelections['2026-s2-full-time']||[]),...(area.catalogueSelections['2026-s2-ntumods']||[])])];area.catalogueId='2026-s2-full-time';area.catalogueMigrated49=true;save();
      }
      const requested=academic().catalogueId||catalogueManifest.catalogues.find(entry=>entry.academicYearStart+'-s'+entry.semester===R.termKey(bridge.getState().semester.start))?.id||catalogueManifest.defaultCatalogue;
      selectCatalogue(catalogueManifest.catalogues.some(entry=>entry.id===requested)?requested:catalogueManifest.defaultCatalogue,false);
    }catch(error){catalogueError='Module catalogues could not load. Reconnect and reload the page; your planner is kept.';render();notify(catalogueError)}
  }

  function academic(){
    const state=bridge.getState();
    state.academic??={};
    state.academic.profile??={contactEmail:'',preferredName:'',faculty:'NBS',programme:'Business and Computing',intakeYear:'2026',studyYear:'1',pathway:'double',additionalPathway:'',totalRequiredAu:132};
    if(state.academic.profile.totalAuOverridden===undefined)state.academic.profile.totalAuOverridden=state.appMeta?.installation!=='new';
    state.academic.profile.totalAuSource??=null;
    state.academic.completedTerms??=[];
    state.academic.shortlist??=[];
    state.academic.semesterSelection??=[...state.academic.shortlist];
    state.academic.personalExams??=[];
    state.academic.preferences??={};
    state.academic.onboarding??={status:state.appMeta?.installation==='new'?'new':'legacy-pending',completed:false};
    return state.academic;
  }

  function save(){bridge.save()}
  function notify(message){const toast=$('#toast');if(!toast)return;toast.textContent=message;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),2600)}
  function totalCompleted(){return academic().completedTerms.reduce((sum,term)=>sum+(Number(term.au)||0),0)}
  function currentTermKey(){return R.termKey(bridge.getState().semester.start)}
  function registrationRecord(create=false){
    const area=academic(),key=currentTermKey();
    if(create){area.registrations??={};area.registrations[key]??={modules:[],total:null};}
    return area.registrations?.[key]||{modules:[],total:null};
  }
  function currentRegistration(){
    const matching=catalogueManifest.catalogues.filter(entry=>entry.academicYearStart+'-s'+entry.semester===currentTermKey());
    // Never fall back to an old semester's course weight. Search all current-term datasets.
    const preferred=academic().catalogueId||activeCatalogueId;
    matching.sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
    const lookup=code=>{for(const entry of matching){const found=catalogues.get(entry.id)?.modules.find(m=>m.code===code);if(found&&R.validAu(found.au))return found}return null};
    return R.registrationSummary(bridge.getState().items,registrationRecord(),lookup);
  }
  function registrationCompleted(){return academic().completedTerms.some(t=>t.termKey===currentTermKey()&&t.modules?.length)}
  function renderRegistration(summary){
    const panel=$('#registeredAuPanel'),record=registrationRecord(),closed=registrationCompleted();
    if(!panel)return;$('#registrationTerm').textContent=bridge.getState().semester.name;
    $('#registeredAuTotal').textContent=(closed?0:summary.total)+' AU';
    $('#registeredAuTotalInput').value=record.total??'';
    const details=summary.unknown?` · ${summary.unknown} module(s) need AU values`:'';
    const diff=summary.declared===null?'':summary.difference===0?' · matches confirmed total':summary.difference>0?` · ${summary.difference} AU not yet allocated to modules`:` · module breakdown exceeds confirmed total by ${-summary.difference} AU`;
    $('#registeredAuStatus').textContent=closed?'Results already recorded for this semester; these AUs are not counted twice.':`${summary.detailed} AU accounted for by module${details}${diff}.`;
    $('#registeredModuleRows').innerHTML=summary.modules.map(m=>{
      const labels={confirmed:'Your confirmed AU',registration:'Registration screenshot',catalogue:'Current catalogue',conflict:'Conflicting imported AU — review',unknown:'No AU found — enter from registration'};
      const manual=record.modules?.find(entry=>R.moduleCode(entry.module)===m.module);
      return `<tr><td><b>${safe(m.module)}</b><small>${safe(m.title)}${!m.scheduled?' · No class schedule':''}</small></td><td><strong>${m.au===null?'Missing':m.au}</strong><small>${safe(labels[m.source])}</small></td><td><button type="button" class="secondary" data-edit-registered="${safe(m.module)}">${m.au===null?'Set AU':'Edit'}</button>${manual?` <button type="button" class="text-button" data-remove-registered="${safe(m.module)}">${m.scheduled?'Reset':'Remove'}</button>`:''}</td></tr>`;
    }).join('')||'<tr><td colspan="3">No registered modules yet. Import a timetable or add a module below.</td></tr>';
  }
  function moduleByCode(code){return catalogue.modules.find(module=>module.code===code)}
  function codePrefix(code){return String(code).match(/^[A-Z]+/)?.[0]||''}
  function isRelevant(module){
    const profile=academic().profile,prefixes=facultyPrefixes[profile.faculty]||[];
    if(prefixes.some(prefix=>codePrefix(module.code).startsWith(prefix)))return true;
    const terms=String(profile.programme||'').toLowerCase();
    if(terms.includes('comput')&&['SC','CE','CZ','MH'].some(prefix=>module.code.startsWith(prefix)))return true;
    if(terms.includes('business')&&module.code.startsWith('AB'))return true;
    return module.code.startsWith('CC')||module.code.startsWith('ML');
  }

  const normaliseProgramme=value=>String(value||'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,' ').trim();
  function programmeMatchScore(profile,requirement){
    if(!requirement.intakeYears?.includes(String(profile.intakeYear||''))||!requirement.pathways?.includes(String(profile.pathway||'')))return 0;
    const inputs=[profile.programme,`${profile.programme||''} ${profile.additionalPathway||''}`].map(normaliseProgramme).filter(Boolean),names=[requirement.programme,...(requirement.aliases||[])].map(normaliseProgramme);
    let score=0;for(const input of inputs)for(const name of names){if(input===name)score=Math.max(score,100);else if(input.length>=6&&name.length>=6&&(input.includes(name)||name.includes(input)))score=Math.max(score,70+Math.min(20,Math.min(input.length,name.length)/3))}return score
  }
  function findAuSuggestion(profile){return auCatalogue.requirements.map(requirement=>({requirement,score:programmeMatchScore(profile,requirement)})).filter(match=>match.score>=72).sort((a,b)=>b.score-a.score)[0]?.requirement||null}
  function formAcademicProfile(form){return{programme:form.elements.programme?.value||'',additionalPathway:form.elements.additionalPathway?.value||'',intakeYear:form.elements.intakeYear?.value||'',pathway:form.elements.pathway?.value||''}}
  function renderAuRecommendation(form,targetId){
    const target=$('#'+targetId);if(!form||!target)return;const profile=formAcademicProfile(form),suggestion=findAuSuggestion(profile),total=form.elements.totalRequiredAu;if(!profile.programme){target.hidden=true;return}target.hidden=false;
    if(!suggestion){target.innerHTML='<b>Enter your official total AU</b><span>No exact verified match is loaded for this intake and pathway yet. Your number stays fully editable.</span>';form.dataset.auSuggestion='';return}
    const manual=form.dataset.auManual==='true';if(!manual&&total)total.value=suggestion.totalAu;const matches=Number(total?.value)===Number(suggestion.totalAu);form.dataset.auSuggestion=suggestion.id;
    target.innerHTML=`<div><b>${matches?'Official suggestion applied':'Official suggestion available'} · ${suggestion.totalAu} AU</b><span>${safe(suggestion.programme)} · intake ${safe(profile.intakeYear)}${suggestion.note?` · ${safe(suggestion.note)}`:''}</span></div><div class="au-recommendation-actions">${matches?'':`<button class="secondary" type="button" data-apply-au="${safe(suggestion.id)}" data-au-form="${safe(form.id)}">Use ${suggestion.totalAu} AU</button>`}<a href="${safe(suggestion.sourceUrl)}" target="_blank" rel="noopener">Official source ↗</a></div>`
  }
  function wireAuForm(form,targetId){if(!form)return;['programme','additionalPathway','intakeYear','pathway'].forEach(name=>form.elements[name]?.addEventListener('input',()=>renderAuRecommendation(form,targetId)));form.elements.totalRequiredAu?.addEventListener('input',()=>{form.dataset.auManual='true';renderAuRecommendation(form,targetId)})}
  function renderProgrammeOptions(){const list=$('#programmeOptions');if(list)list.innerHTML=[...new Set(auCatalogue.requirements.map(item=>item.programme))].sort().map(name=>`<option value="${safe(name)}"></option>`).join('')}
  function auProfileMetadata(form){const suggestion=findAuSuggestion(formAcademicProfile(form)),total=Number(form.elements.totalRequiredAu.value);return{totalRequiredAu:total,totalAuOverridden:!suggestion||total!==Number(suggestion.totalAu),totalAuSource:suggestion&&total===Number(suggestion.totalAu)?{id:suggestion.id,url:suggestion.sourceUrl,checkedAt:new Date().toISOString()}:null}}
  const formatGpa=value=>value==null?'—':Number(value).toFixed(2);
  const scopeLabel=(scope,names)=>({first:names[0],second:names[1],both:'Both degrees',neither:'Neither CGPA',unassigned:'Assign degree'})[scope]||'Assign degree';
  function syncDegreeNames(form){
    if(!form)return;
    const fields=$('#doubleDegreeNames'),double=form.elements.pathway.value==='double',profile=academic().profile;
    fields.hidden=!double;
    const names=R.degreeNames({...profile,programme:form.elements.programme.value,firstDegreeName:'',secondDegreeName:''});
    ['firstDegreeName','secondDegreeName'].forEach((name,index)=>{const input=form.elements[name];input.placeholder=names[index];if(!double)input.disabled=true;else input.disabled=false;});
  }
  function renderDegree(){
    const profile=academic().profile,total=Number(profile.totalRequiredAu)||0,completed=totalCompleted(),registration=currentRegistration(),taking=registrationCompleted()?0:registration.total,remaining=Math.max(0,total-completed-taking),percent=total?Math.min(100,Math.round(completed/total*100)):0;
    $('#degreeSummary').innerHTML=`<article class="degree-stat hero"><small>DEGREE COMPLETION</small><strong>${percent}%</strong><div class="au-progress"><i style="width:${percent}%"></i></div><span>${safe(profile.programme||'Add your programme')}</span></article><article class="degree-stat"><small>COMPLETED</small><strong>${completed} AU</strong><span>Student-confirmed passes</span></article><article class="degree-stat"><small>IN PROGRESS</small><strong>${taking} AU</strong><span>${registrationCompleted()?'Results recorded':registration.declared!==null?'Confirmed registration total':registration.unknown?'Incomplete · review missing AUs':'From registered module AUs'}</span></article><article class="degree-stat"><small>ESTIMATED LEFT</small><strong>${remaining} AU</strong><span>Verify by requirement category</span></article>`;
    renderRegistration(registration);
    const form=$('#academicProfileForm');
    Object.entries(profile).forEach(([name,value])=>{if(form?.elements[name])form.elements[name].value=value??''});
    if(form){form.dataset.auManual=profile.totalAuOverridden?'true':'false';renderAuRecommendation(form,'profileAuRecommendation')}
    $('#profileStatus').textContent=bridge.isCloudReady()?'Cloud synced':'Local only';
    for(const field of ['firstDegreeName','secondDegreeName'])form.elements[field].value=profile[field]||'';
    syncDegreeNames(form);
    const terms=academic().completedTerms,cgpa=R.cumulative(terms),fmt=formatGpa,double=profile.pathway==='double',names=R.degreeNames(profile);
    $('#gpaSummary').classList.toggle('dual-gpa-summary',double);
    if(double){
      $('#gpaSummary').innerHTML=['first','second'].map((degree,index)=>{
        const summary=R.degreeCumulative(terms,degree),reported=summary.reported!==null;
        return `<article class="degree-stat hero"><small>${safe(names[index])} · CGPA</small><strong>${fmt(reported?summary.reported:summary.gpa)} / 5.00</strong><span>${reported?'Official value entered · '+safe(summary.reportedTerm):summary.partial?'Partial calculation · review degree allocations':'Calculated from reviewed degree courses'}</span><span>${summary.gradedAu} graded AU${summary.unassigned?' · '+summary.unassigned+' graded course(s) unassigned':''}${reported?' · Calculated: '+fmt(summary.gpa):''}</span></article>`;
      }).join('');
    }else{
      $('#gpaSummary').innerHTML=`<article class="degree-stat hero"><small>CUMULATIVE GPA</small><strong>${fmt(cgpa.gpa)} / 5.00</strong><span>${cgpa.partial?'Partial estimate · some semesters have AU totals only':'Calculated from reviewed letter-graded courses'}</span></article><article class="degree-stat"><small>GPA-BEARING AUs</small><strong>${cgpa.gradedAu}</strong><span>Includes failed letter-graded courses</span></article>`;
    }
    $('#completedTerms').innerHTML=[...terms].sort((a,b)=>(a.termKey||'').localeCompare(b.termKey||'')).map(term=>{
      const modules=term.modules||[],stats=R.stats(modules);
      const termGpas=double?['first','second'].map((degree,index)=>{
        const value=R.degreeStats(modules,degree),reported=term.reported?.[degree];
        return `<div class="degree-term-score"><small>${safe(names[index])}</small><strong>GPA ${fmt(R.validGpa(reported?.gpa)?Number(reported.gpa):value.gpa)}</strong><small>${value.gradedAu} graded AU${value.partial?' · partial':''}${R.validGpa(reported?.gpa)?' · reported (calculated '+fmt(value.gpa)+')':''}${R.validGpa(reported?.cgpa)?' · reported CGPA '+fmt(Number(reported.cgpa)):''}</small></div>`;
      }).join(''):'';
      return `<article class="result-term"><div class="term-row"><div><b>${safe(term.label)}</b><small>${modules.length?modules.length+' modules'+(double?'':' · GPA '+fmt(stats.gpa)):'Student-entered AU total'}</small></div><strong>${Number(term.au)||0} AU</strong><button type="button" data-remove-term="${safe(term.id)}" aria-label="Remove ${safe(term.label)}">×</button></div>${double?`<div class="degree-term-scores">${termGpas}</div>`:''}${modules.length?`<div class="result-table"><table><thead><tr><th>Module</th><th>AU</th><th>Grade</th>${double?'<th>Degree</th>':''}</tr></thead><tbody>${modules.map(m=>`<tr><td><b>${safe(m.module)}</b><small>${safe(m.title)}</small></td><td>${m.au}</td><td><b>${safe(m.grade)}</b></td>${double?`<td class="degree-scope ${R.scopeOf(m)==='unassigned'?'unassigned':''}">${safe(scopeLabel(R.scopeOf(m),names))}</td>`:''}</tr>`).join('')}</tbody></table></div>`:''}${modules.length||term.termKey?`<button type="button" class="text-button" data-edit-results="${safe(term.id)}">Edit results${double?' / degree allocation':''}</button>`:''}</article>`;
    }).join('')||'<div class="empty">No previous semesters recorded yet.</div>';

  }

  function exploreModules(){
    const personal=R.personalModules(academic(),bridge.getState().items,currentTermKey()),byCode=new Map(personal.map(m=>[m.code,m]));
    return [...personal.filter(m=>!moduleByCode(m.code)),...catalogue.modules.map(m=>byCode.has(m.code)?{...m,registered:true,au:R.validAu(m.au)?m.au:byCode.get(m.code).au}:m)];
  }
  function visibleModules(){
    const query=$('#moduleSearch')?.value.trim().toLowerCase()||'',selected=new Set(semesterSelection());
    return exploreModules().filter(module=>{
      if(moduleScope==='relevant'&&!module.personal&&!module.registered&&!isRelevant(module))return false;
      if(moduleScope==='personal'&&!module.personal&&!module.registered)return false;
      if(moduleScope==='selected'&&!selected.has(module.code))return false;
      return !query||`${module.code} ${module.title}`.toLowerCase().includes(query);
    });
  }
  function renderModules(){
    const date=catalogue.meta.retrievedAt?new Date(catalogue.meta.retrievedAt).toLocaleString('en-SG',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Singapore'}):'Unavailable';
    const stale=!!catalogue.meta.retrievedAt&&Date.now()-Date.parse(catalogue.meta.retrievedAt)>14*86400000;
    $('#moduleDataFreshness').textContent=catalogueError?'Source unavailable':`${catalogue.meta.moduleCount||0} modules · ${date} SGT`;
    $('#moduleDataFreshness').classList.toggle('warning',stale||!!catalogueError);
    for(const id of ['catalogueSelect','plannerCatalogueSelect']){const select=$('#'+id);select.innerHTML=catalogueManifest.catalogues.map(entry=>`<option value="${safe(entry.id)}">${safe(entry.label)}</option>`).join('');select.value=activeCatalogueId;select.disabled=!catalogueManifest.catalogues.length}
    const missing=semesterSelection().filter(code=>!moduleByCode(code));
    $('#catalogueStatus').textContent=catalogueError||`${catalogueLabel()}. ${stale?'This snapshot is over 14 days old; check NTU for changes. ':`Loaded from ${catalogue.meta.source||'the published source'}. `}${catalogue.meta.notices?.length?catalogue.meta.notices.join(' · ')+'. ':''}${missing.length?`${missing.join(', ')} are no longer listed in this catalogue; saved selections have been kept.`:''}`;
    $('#plannerCatalogueStatus').textContent=`Planning with ${catalogueLabel()}. ${catalogueMatchesSemester()?'Semester dates match this catalogue.':'Update your semester dates in Settings before applying a timetable from this term.'}`;
    const results=visibleModules(),selected=new Set(semesterSelection()),shown=results.slice(0,moduleLimit);
    $('#moduleResults').innerHTML=shown.map(module=>`<article class="module-card" data-module-card="${safe(module.code)}"><div class="module-card-head"><span class="module-code">${safe(module.code)}</span><span class="module-au">${module.au??'—'} AU</span></div><h3>${safe(module.title)}</h3><p>${safe(module.prerequisites?`Prerequisite: ${module.prerequisites}`:(module.personal?'From your degree progress; no published indexes in this catalogue.':module.notes?.[0]||'Published class schedule available.'))}</p><div class="module-meta"><span>${module.indexes.length} index${module.indexes.length===1?'':'es'}</span><span>${module.personal?'Your degree record':module.registered?'In your degree record':isRelevant(module)?'Suggested for profile':'Explore option'}</span></div><footer><button class="details-button" type="button" data-module-detail="${safe(module.code)}">View details</button>${module.personal?'<span class="fine-print">No published indexes</span>':`<button class="shortlist-button ${selected.has(module.code)?'selected':''}" type="button" data-semester-module="${safe(module.code)}">${selected.has(module.code)?'✓ In semester':'＋ Add to semester'}</button>`}</footer></article>`).join('')||'<div class="empty panel">No modules match this view. <button type="button" class="secondary" data-go="degree" id="addMissingRegistration">Record a missing registered module</button></div>';
    $('#moduleResultCount').textContent=`Showing ${shown.length} of ${results.length} matching modules`;
    $('#showMoreModules').hidden=shown.length>=results.length;
    renderPlannerModuleOptions();
  }
  function renderPlannerModuleOptions(){
    const picker=$('#plannerModules');if(!picker)return;const codes=semesterSelection(),modules=codes.map(moduleByCode).filter(Boolean),totalAu=modules.reduce((sum,module)=>sum+(Number(module.au)||0),0);
    $('#plannerSelectionCount').textContent=`${modules.length} module${modules.length===1?'':'s'} selected`;
    $('#plannerSelectionAu').textContent=`${totalAu} AU`;
    picker.innerHTML=codes.filter(code=>!moduleByCode(code)).map(code=>`<button class="planner-module-toggle" type="button" data-semester-module="${safe(code)}"><i>×</i><span><strong>${safe(code)}</strong><small>No longer published in this catalogue · click to remove</small></span></button>`).join('')+modules.map(module=>`<button class="planner-module-toggle selected" type="button" data-semester-module="${safe(module.code)}" aria-pressed="true"><i>✓</i><span><strong>${safe(module.code)}</strong><small>${safe(module.title)}</small></span><span>${module.au??'—'} AU</span></button>`).join('')||'<div class="empty">No modules selected yet. Add them from Explore modules.</div>';
  }

  function toggleSemesterModule(code){
    const selection=semesterSelection(),index=selection.indexOf(code);
    if(index>=0)selection.splice(index,1);else if(moduleByCode(code))selection.push(code);else return;
    if(!academic().shortlist.includes(code))academic().shortlist.push(code);
    plannerAssistant?.invalidate('Module selection changed. Generate fresh options.');
    save();notify(index>=0?`${code} removed from this semester`:`${code} added to this semester`);
  }

  function openModule(code){
    const module=moduleByCode(code)||exploreModules().find(m=>m.code===code);if(!module)return;
    if(module.personal){$('#moduleDialogContent').innerHTML=`<div class="module-detail"><div class="dialog-head"><div><p class="kicker">${safe(module.code)} · ${module.au??'—'} AU</p><h2>${safe(module.title)}</h2></div><button class="close" type="button" data-close-module>×</button></div><p class="notice">From your own degree progress. No class indexes are published in this catalogue, so this module cannot be automatically scheduled.</p><p>Recorded in: ${safe(module.terms.join(', ')||'Current semester')}</p></div>`;$('#moduleDialog').showModal();return;}
    const selected=semesterSelection().includes(code);$('#moduleDialog').dataset.sourceUrl=module.sourceUrl||catalogue.meta.sourceUrl;
    $('#moduleDialogContent').innerHTML=`<div class="module-detail"><div class="dialog-head"><div><p class="kicker">${safe(module.code)} · ${module.au??'—'} AU</p><h2>${safe(module.title)}</h2></div><button class="close" type="button" data-close-module aria-label="Close">×</button></div><div class="module-detail-grid"><div class="detail-box"><small>Prerequisites</small><b>${safe(module.prerequisites||'Not stated in the public schedule')}</b></div><div class="detail-box"><small>Profile match</small><b>${isRelevant(module)?'Suggested by pilot faculty rules':'Available in Explore all'}</b></div></div>${module.notes?.length?`<div class="catalogue-note"><b>Published remarks</b><span>${safe(module.notes.join(' · '))}</span></div>`:''}<h3>Published indexes · ${safe(catalogueLabel())}</h3>${!module.indexes.length?'<p class="notice">NTU has not published class indexes for this module yet. It cannot be scheduled until they are available.</p>':''}<div class="index-list">${module.indexes.slice(0,30).map(index=>`<article class="index-card"><header><span>Index ${safe(index.index)}${index.studyModes?` · ${safe(index.studyModes.join(' / '))}`:''}</span><span>${index.sessions.length} session${index.sessions.length===1?'':'s'}</span></header>${index.sessions.map(session=>`<div class="session-line"><b>${safe(session.type)}</b><span>${safe(session.day)} ${safe(session.start)}–${safe(session.end)} · ${safe(session.venue||'TBA')}</span><span>${safe(session.weeks||'Every teaching week')}</span></div>`).join('')}</article>`).join('')}${module.indexes.length>30?`<p class="fine-print">Showing 30 of ${module.indexes.length} published indexes.</p>`:''}</div><div class="dialog-actions"><button class="secondary" type="button" data-source-link>Open data source</button><span></span><button class="primary" type="button" data-semester-module="${safe(code)}">${selected?'Remove from semester':'Add to semester'}</button></div></div>`;
    $('#moduleDialog').showModal();
  }

  function applyGeneratedPlan(plan){
    if(!catalogueMatchesSemester()){notify('Set semester dates in Settings to match this catalogue before applying a timetable');return}
    if(!confirm('Replace current classes with this generated option? Assignments, tasks and personal events will stay. Review exam times, class weeks and registration availability separately.'))return;
    const state=bridge.getState(),kept=state.items.filter(item=>item.type!=='class');
    const classes=plan.sessions.map(session=>({id:crypto.randomUUID(),type:'class',title:`${session.title} · ${session.type}`,module:session.module,day:session.day,startTime:session.start,endTime:session.end,location:session.venue,weeks:session.weeks,reminder:30,index:session.index,catalogueId:activeCatalogueId}));
    state.items=[...kept,...classes];save();notify(`${classes.length} class sessions added; your other plans were kept`)
  }

  function renderExams(){
    const state=bridge.getState(),personal=academic().personalExams.map(exam=>({...exam,kind:'personal'})),assignments=state.items.filter(item=>item.type==='assignment').map(item=>({id:item.id,title:item.title,module:item.module,date:item.date,startTime:item.endTime,venue:'',kind:'assignment'}));
    const official=semesterSelection().map(moduleByCode).filter(module=>module?.exam?.date).map(module=>({id:`official-${module.code}`,title:module.title,module:module.code,...module.exam,kind:'official'}));
    const rows=[...official,...personal,...assignments].filter(row=>row.date).sort((a,b)=>a.date.localeCompare(b.date)||(a.startTime||'').localeCompare(b.startTime||''));
    $('#examTimeline').innerHTML=rows.map(row=>`<article class="exam-row ${row.kind}"><time>${new Date(`${row.date}T12:00:00`).toLocaleDateString('en-SG',{day:'numeric',month:'short'})}<small>${safe(row.startTime||'Time not set')}</small></time><i class="exam-dot"></i><div><b>${safe(row.title)}</b><small>${safe(row.module||'General')} · ${safe(row.venue||({official:'Official venue to verify',assignment:'Assignment deadline'}[row.kind]||'Venue not set'))}</small></div>${row.kind==='personal'?`<button type="button" data-remove-exam="${safe(row.id)}">Remove</button>`:'<span></span>'}</article>`).join('')||'<div class="empty panel">No exams or assessments added yet.</div>';
  }

  function adminPreviewEnabled(){return adminRole==='owner'}
  function renderAdminVenues(){
    const venues=(window.NTU_VENUES||[]).filter(venue=>venue.area!=='Online'),verified=venues.filter(venue=>venue.verified).length,pending=venues.length-verified;
    const classLocations=[...new Set((bridge.getState().items||[]).filter(item=>item.type==='class'&&item.location).map(item=>item.location))],matched=classLocations.filter(location=>window.findVenue?.(location)).length;
    const coverage=$('#adminVenueCoverage');
    coverage.textContent=classLocations.length?matched+' of '+classLocations.length+' current class locations matched':venues.length+' room guides available';
    coverage.classList.toggle('warning',classLocations.length>0&&matched<classLocations.length);
    $('#adminVenueMetrics').innerHTML=[[venues.length,'Room guides','Available in the student location search'],[verified,'NTU verified','Matched to an exact published room record'],[pending,'Needs verification','Building-level or supplied-guide matches'],[new Set(venues.map(venue=>venue.area)).size,'Campus areas','Schools and teaching zones covered']].map(([value,label,note])=>'<article class="admin-venue-stat"><b>'+Number(value).toLocaleString('en-SG')+'</b><strong>'+label+'</strong><span>'+note+'</span></article>').join('');
    const areaCounts=[...venues.reduce((counts,venue)=>counts.set(venue.area,(counts.get(venue.area)||0)+1),new Map())].sort((left,right)=>right[1]-left[1]||left[0].localeCompare(right[0]));
    $('#adminVenueAreas').innerHTML=areaCounts.map(([area,count])=>'<span><b>'+safe(area)+'</b>'+count+' guide'+(count===1?'':'s')+'</span>').join('');
  }
  function renderAdmin(){
    const enabled=adminPreviewEnabled();$('#adminNav').hidden=!enabled;if(!enabled){if($('#adminView').classList.contains('active'))document.querySelector('[data-view="today"]')?.click();return}
    const accounts=adminProfiles,consented=accounts.filter(account=>account.consent_version==='1.0').length;
    const badge=$('#adminView .source-badge');badge.textContent='Owner access';badge.classList.remove('warning');
    $('#adminMetrics').innerHTML=[[String(accounts.length),'Accounts visible'],[String(consented),'Consent records'],[String(catalogue.meta.moduleCount||0),'Public modules'],[String(catalogue.meta.warnings?.length||0),'Open data alerts']].map(([value,label])=>`<article class="admin-metric"><b>${value}</b><span>${label}</span></article>`).join('');
    renderAdminVenues();
    $('#adminAccountLabels').innerHTML=accounts.filter(account=>account.username).map(account=>`<option value="@${safe(account.username)}"></option>`).join('');
    $('#adminAccounts').innerHTML=accounts.length?`<table class="admin-table"><thead><tr><th>Account label</th><th>Programme</th><th>Consent</th><th>Last activity</th></tr></thead><tbody>${accounts.map(account=>{const label=account.username?'@'+account.username:(account.preferred_name||'Unnamed account');return`<tr><td>${account.username?`<button type="button" class="account-label-button" data-credit-account="${safe(label)}" title="Select ${safe(label)} for extra scans">${safe(label)}</button>`:safe(label)}</td><td>${safe(account.programme||'Not provided')}</td><td>${safe(account.consent_version||'Not recorded')}</td><td>${new Date(account.last_seen_at).toLocaleString('en-SG')}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No account metadata is available yet.</div>';
    $('#adminImportHealth').innerHTML=`<div class="health-row"><b>Source</b><span>${safe(catalogue.meta.source||'Unavailable')}</span></div><div class="health-row"><b>Retrieved</b><span>${catalogue.meta.retrievedAt?new Date(catalogue.meta.retrievedAt).toLocaleString('en-SG'):'Never'}</span></div><div class="health-row"><b>Validation</b><span>${catalogue.meta.warnings?.length?`${catalogue.meta.warnings.length} warning(s)`:'Passed'}</span></div><div class="health-row"><b>Scope</b><span>Public data only</span></div>`;
    $('#adminAuditLog').innerHTML=adminAudit.length?adminAudit.map(entry=>`<div class="audit-entry"><b>${new Date(entry.created_at).toLocaleString('en-SG')}</b> ${safe(entry.action)}${entry.reason?` · ${safe(entry.reason)}`:''}</div>`).join(''):'<div class="audit-entry"><b>No owner activity recorded yet</b></div>';
  }

  async function detectAdmin(){
    const client=bridge.getClient(),user=bridge.getUser();
    if(!client||!user){adminRole='';adminProfiles=[];adminAudit=[];checkedAdminUser='';renderAdmin();return}
    if(checkedAdminUser===user.id)return;checkedAdminUser=user.id;
    const {data:roleRow}=await client.from('app_admins').select('role').eq('user_id',user.id).maybeSingle();
    if(roleRow?.role!=='owner'){adminRole='';adminProfiles=[];adminAudit=[];renderAdmin();return}
    adminRole='owner';
    const [{data:profiles},{data:audit}]=await Promise.all([client.from('user_profiles').select('username,preferred_name,faculty,programme,intake_year,pathway,consent_version,consented_at,optional_analytics,created_at,last_seen_at').order('last_seen_at',{ascending:false}).limit(250),client.from('admin_audit_log').select('action,reason,created_at').order('created_at',{ascending:false}).limit(20)]);
    adminProfiles=profiles||[];adminAudit=audit||[];await client.rpc('record_admin_action',{action_name:'admin_overview_opened',action_reason:'Account metadata only',target_user:null});renderAdmin();
  }
  async function grantAiCredits(event){
    event.preventDefault();
    const form=event.currentTarget,status=$('#aiCreditGrantStatus'),client=bridge.getClient();
    if(!adminPreviewEnabled()||!client){status.textContent='Owner access is required.';return}
    const enteredLabel=form.elements.accountLabel.value.trim(),normalizedLabel=enteredLabel.replace(/^@+/, '').toLowerCase(),credits=Number(form.elements.credits.value);
    if(!/^[a-z0-9_]{3,24}$/.test(normalizedLabel)||!Number.isInteger(credits)||credits<1||credits>100){status.textContent='Enter a valid account label and between 1 and 100 extra scans.';return}
    const accountLabel='@'+normalizedLabel,button=form.querySelector('button[type="submit"]');button.disabled=true;status.textContent='Granting credits…';
    try{
      const {data,error}=await client.rpc('grant_ai_timetable_credits',{account_label:accountLabel,credits_to_add:credits});
      if(error)throw error;
      const row=Array.isArray(data)?data[0]:data;
      status.textContent=`Granted ${credits} extra scan${credits===1?'':'s'} to ${row?.recipient_label||accountLabel}. Their extra-credit balance is ${row?.bonus_balance??credits}.`;
      form.elements.accountLabel.value='';
      const {data:audit}=await client.from('admin_audit_log').select('action,reason,created_at').order('created_at',{ascending:false}).limit(20);
      adminAudit=audit||adminAudit;
      renderAdmin();
    }catch(error){status.textContent=error.message?.toLowerCase().includes('not found')?'No planner account uses that label yet. Ask the user to sign in once first.':`Credits were not granted: ${error.message||'Please try again.'}`}
    finally{button.disabled=false}
  }

  function mountPrivacyControls(){
    const panel=$('#settingsView .settings-grid > .form-panel:last-child');
    if(!panel||$('#privacyControls'))return;
    panel.insertAdjacentHTML('beforeend','<div id="privacyControls"><hr/><h3>Privacy & consent</h3><p id="consentStatus" class="fine-print"></p><div class="button-row"><button id="reviewConsent" class="secondary" type="button">Review consent choices</button><button id="withdrawConsent" class="danger" type="button">Withdraw cloud consent</button></div><p class="fine-print">Withdrawal removes this account’s synced planner and operational profile from the app database, signs out, and keeps the local copy on this device. The login account itself remains until an authorised account-deletion process is added.</p></div>');
    $('#reviewConsent').onclick=()=>openConsentDialog(true);
    $('#withdrawConsent').onclick=withdrawCloudConsent;
  }

  function renderPrivacyControls(){
    const consent=bridge.getState().consent,status=$('#consentStatus'),withdraw=$('#withdrawConsent');
    if(status)status.textContent=consent?.version==='1.0'&&consent.acceptedAt?`Consent 1.0 accepted ${new Date(consent.acceptedAt).toLocaleDateString('en-SG')} · Optional analytics ${consent.optionalAnalytics?'allowed':'off'}.`:'No cloud-storage consent is recorded on this device.';
    if(withdraw)withdraw.hidden=!(consent?.version==='1.0'&&consent.acceptedAt);
  }

  async function withdrawCloudConsent(){
    if(!confirm('Withdraw cloud consent and remove this account’s synced planner/profile data? Your local planner on this device will be kept.'))return;
    const client=bridge.getClient(),user=bridge.getUser();let cloudWarning='';
    if(client&&user){
      const plannerResult=await client.from('planner_state').delete().eq('user_id',user.id);
      const profileResult=await client.from('user_profiles').delete().eq('user_id',user.id);
      if(plannerResult.error)cloudWarning=plannerResult.error.message;
      if(profileResult.error&&!/does not exist/i.test(profileResult.error.message))cloudWarning=cloudWarning||profileResult.error.message;
      await client.auth.signOut();
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    bridge.getState().consent=null;save();
    notify(cloudWarning?'Consent cleared locally; cloud removal needs support review':'Cloud consent withdrawn; local planner kept');
  }

  const onboardingCopy=[['GOOGLE ACCOUNT','Continue with Google to get started.'],['YOUR DETAILS','Let’s make the app feel like yours.'],['YOUR DEGREE','Track the AUs that matter to you.'],['YOUR WEEK','Tell the planner what a good timetable means.'],['READY','Your planner is ready.']];

  function newAccountNeedsGoogle(){return bridge.getState().appMeta?.installation==='new'&&!bridge.hasGoogleIdentity?.()}
  function saveOnboardingStartConsent(){
    const form=$('#onboardingForm'),data=new FormData(form),now=new Date().toISOString(),previous=bridge.getState().consent||{},email=bridge.getUser()?.email||form.elements.contactEmail.value||'';
    bridge.getState().consent={...previous,version:'1.0',acceptedAt:previous.acceptedAt||now,updatedAt:now,contactEmail:String(email).trim().toLowerCase(),cloudStorage:true,planningDisclaimer:true,privacyNotice:true,optionalAnalytics:!!previous.optionalAnalytics};
    save();
  }
  function mountOnboarding(){
    const today=$('#todayView');
    if(today&&!$('#profileSetupBanner'))today.insertAdjacentHTML('afterbegin','<div id="profileSetupBanner" class="profile-setup-banner" hidden><div><b>Finish your student setup</b><span>Add your course, total AUs and timetable preferences. Your existing classes and personal plans will stay exactly as they are.</span></div><button id="openProfileSetup" class="secondary" type="button">Finish setup</button></div>');
    $('#openProfileSetup')?.addEventListener('click',()=>openOnboarding(0));
    $('#onboardingNext')?.addEventListener('click',async()=>{if(!validateOnboardingStep())return;if(onboardingStep===0&&newAccountNeedsGoogle()){saveOnboardingStartConsent();await bridge.signInWithGoogle?.();return}setOnboardingStep(onboardingStep+1)});
    $('#onboardingBack')?.addEventListener('click',()=>setOnboardingStep(onboardingStep-1));
    const onboardingLater=$('#onboardingLater');if(onboardingLater)onboardingLater.hidden=bridge.getState().appMeta?.installation==='new'&&!academic().onboarding.completed;
    $('#onboardingLater')?.addEventListener('click',()=>{academic().onboarding={...academic().onboarding,status:'pending',completed:false,dismissedAt:new Date().toISOString()};save();if($('#onboardingDialog').open)$('#onboardingDialog').close();notify('No problem—finish setup whenever you are ready')});
    $('#onboardingForm')?.addEventListener('submit',finishOnboarding);
    $('#onboardingDialog')?.addEventListener('cancel',event=>{if(bridge.getState().appMeta?.installation==='new'&&!academic().onboarding.completed)event.preventDefault()});
  }

  function renderOnboardingBanner(){const banner=$('#profileSetupBanner');if(banner)banner.hidden=!!academic().onboarding.completed}
  function fillOnboarding(){
    const form=$('#onboardingForm'),profile=academic().profile,preferences=academic().preferences,state=bridge.getState(),existingConsent=state.consent||{};if(!form)return;
    ['preferredName','intakeYear','faculty','programme','studyYear','pathway','additionalPathway','totalRequiredAu'].forEach(name=>{if(form.elements[name])form.elements[name].value=profile[name]??''});
    form.elements.contactEmail.value=profile.contactEmail||existingConsent.contactEmail||bridge.getUser()?.email||'';
    form.elements.privacyAccepted.checked=!!existingConsent.acceptedAt;
    form.elements.accuracyAccepted.checked=!!existingConsent.planningDisclaimer;
    form.dataset.auManual=profile.totalAuOverridden?'true':'false';
    renderAuRecommendation(form,'onboardingAuRecommendation');
    form.elements.completedAu.value=totalCompleted();form.elements.earliest.value=preferences.earliest||'09:30';form.elements.latest.value=preferences.latest||'18:30';form.elements.freeDay.value=preferences.freeDay||'';form.elements.compact.checked=preferences.compact!==false;
  }
  function setOnboardingStep(step){
    onboardingStep=Math.max(0,Math.min(4,step));const [label,title]=onboardingCopy[onboardingStep];
    $$('.onboarding-step').forEach(section=>section.hidden=Number(section.dataset.onboardingStep)!==onboardingStep);
    $$('.onboarding-progress i').forEach((bar,index)=>bar.classList.toggle('active',index<=onboardingStep));
    $('#onboardingStepLabel').textContent=`${label} · STEP ${onboardingStep+1} OF 5`;$('#onboardingTitle').textContent=title;
    const googleReady=!!bridge.hasGoogleIdentity?.(),googleIssue=bridge.getGoogleAuthIssue?.()||'',googleGate=$('.onboarding-google-gate'),googleHelp=$('#onboardingGoogleHelp');if(googleGate){googleGate.classList.toggle('connected',googleReady);googleGate.classList.toggle('needs-attention',!!googleIssue);googleGate.querySelector('b').textContent=googleReady?'Google account connected':googleIssue?'Google sign-in needs another try':'Google sign-in unlocks your account';googleGate.querySelector(':scope > div > span').textContent=googleReady?'Your account is ready for cloud sync and premium AI timetable scanning.':googleIssue||'New users continue with Google immediately. This enables secure cloud sync and the premium AI timetable reader; the planner never receives your Google password.'}if(googleHelp){googleHelp.hidden=googleReady;googleHelp.textContent=googleIssue?'Your planner data is safe. Use a normal Chrome or Samsung Internet tab, reopen this page, and tap Continue with Google again.':'On a phone, finish signing in inside the secure Google browser window. The planner will bring you back automatically.'}
    if(onboardingStep===4){$('#onboardingAccountReady').innerHTML=googleReady?'<b>Google account connected</b><span>Your planner can sync securely between your phone and laptop.</span>':'<b>Local setup ready</b><span>Your existing planner stays safely on this device.</span>';$('#onboardingPremiumReady').innerHTML=googleReady?'<b>Premium timetable reader unlocked</b><span>Your Google-linked account receives the included monthly timetable scans.</span>':'<b>Premium reader needs Google</b><span>Continue with Google in Settings whenever you want premium timetable scanning and cloud sync.</span>'}
    $('#onboardingBack').hidden=onboardingStep===0;$('#onboardingNext').hidden=onboardingStep===4;$('#onboardingFinish').hidden=onboardingStep!==4;$('#onboardingNext').textContent=onboardingStep===0?(newAccountNeedsGoogle()?'Continue with Google':'Continue setup'):'Continue';
  }
  function openOnboarding(step=0){const dialog=$('#onboardingDialog');if(!dialog)return;fillOnboarding();setOnboardingStep(step);if(!dialog.open)dialog.showModal()}
  function validateOnboardingStep(){
    const section=$(`.onboarding-step[data-onboarding-step="${onboardingStep}"]`);for(const input of section?.querySelectorAll('[required]')||[]){if(!input.checkValidity()){input.reportValidity();return false}}return true;
  }
  function applyPlannerPreferences(){
    plannerAssistant?.hydrate(academic().preferences);
    plannerAssistant?.invalidate();
  }
  function finishOnboarding(event){
    event.preventDefault();if(newAccountNeedsGoogle()){setOnboardingStep(0);notify('Continue with Google before finishing your new account');return}const form=event.currentTarget,data=new FormData(form),values=Object.fromEntries(data),area=academic(),completedTarget=Math.max(0,Number(values.completedAu)||0);
    const contactEmail=String(values.contactEmail||area.profile.contactEmail||'').trim().toLowerCase(),now=new Date().toISOString();
    area.profile={...area.profile,contactEmail,preferredName:values.preferredName.trim(),intakeYear:values.intakeYear,faculty:values.faculty,programme:values.programme.trim(),studyYear:values.studyYear,pathway:values.pathway,additionalPathway:values.additionalPathway.trim(),...auProfileMetadata(form)};
    if(contactEmail&&data.has('privacyAccepted')&&data.has('accuracyAccepted')){const previous=bridge.getState().consent||{};bridge.getState().consent={...previous,version:'1.0',acceptedAt:previous.acceptedAt||now,updatedAt:now,contactEmail,cloudStorage:true,planningDisclaimer:true,privacyNotice:true,optionalAnalytics:!!previous.optionalAnalytics}}
    area.preferences={...area.preferences,earliest:values.earliest||'09:30',latest:values.latest||'18:30',freeDay:values.freeDay||'',compact:data.has('compact')};
    const retained=area.completedTerms.filter(term=>term.id!=='onboarding-history'),recorded=retained.reduce((sum,term)=>sum+(Number(term.au)||0),0),difference=Math.max(0,completedTarget-recorded);area.completedTerms=difference?[...retained,{id:'onboarding-history',label:'Completed before app setup',au:difference}]:retained;
    area.onboarding={status:'complete',completed:true,completedAt:new Date().toISOString()};applyPlannerPreferences();save();if($('#onboardingDialog').open)$('#onboardingDialog').close();notify('Welcome—your NTU planner is ready')
  }
  function render(){const requested=academic().catalogueId;if(requested&&requested!==activeCatalogueId&&catalogueManifest.catalogues.some(e=>e.id===requested)){selectCatalogue(requested,false);return}renderDegree();renderModules();renderExams();renderAdmin();renderPrivacyControls();renderOnboardingBanner()}
  window.renderAcademic=render;

  function openConsentDialog(force=false){return new Promise(resolve=>{
    const current=bridge.getState().consent;if(!force&&current?.version==='1.0'&&current.acceptedAt)return resolve(true);
    const dialog=$('#consentDialog'),form=$('#consentForm');dialog.showModal();
    $('#consentDialog h2').textContent=force?'Privacy & consent':'Your data, your choice';
    form.elements.privacy.checked=!!current?.cloudStorage;form.elements.accuracy.checked=!!current?.planningDisclaimer;form.elements.analytics.checked=!!current?.optionalAnalytics;
    form.querySelector('button[type="submit"]').textContent=force?'Save consent choices':'Agree and continue';
    $('#declineConsent').textContent=force?'Close':'Continue locally';
    const cleanup=result=>{form.onsubmit=null;$('#declineConsent').onclick=null;if(dialog.open)dialog.close();resolve(result)};
    form.onsubmit=event=>{event.preventDefault();const data=new FormData(form),now=new Date().toISOString();bridge.getState().consent={version:'1.0',acceptedAt:current?.acceptedAt||now,updatedAt:now,cloudStorage:true,planningDisclaimer:true,optionalAnalytics:data.has('analytics')};save();if(!force)document.querySelector('[data-view="degree"]')?.click();cleanup(true)};
    $('#declineConsent').onclick=()=>cleanup(force);
  })}
  window.ensureAccountConsent=()=>openConsentDialog(false);
  window.manageAccountConsent=()=>openConsentDialog(true);

  let editingResultId='', resultReadToken=0,reviewTermKey='',resultsDouble=false,resultsNames=['Degree 1','Degree 2'];
  function resultRow(row={}){
    const div=document.createElement('div');div.className='result-edit-row'+(resultsDouble?' double-result-row':'');
    div.innerHTML=`<label>Module<input name="module" required value="${safe(row.module)}" placeholder="AB1201" maxlength="15"></label><label>Course title<input name="title" value="${safe(row.title)}" maxlength="140"></label><label>AU<input name="au" type="number" min="0" max="30" step=".5" required value="${safe(row.au??'')}"></label><label>Grade<select name="grade" required><option value="">Select</option>${R.grades.map(g=>`<option value="${g}" ${g===row.grade?'selected':''}>${g}</option>`).join('')}</select></label>${resultsDouble?`<label class="degree-scope-field">CGPA allocation<select name="degreeScope">${['unassigned','first','second','both','neither'].map(scope=>`<option value="${scope}" ${R.scopeOf(row)===scope?'selected':''}>${safe(scopeLabel(scope,resultsNames))}</option>`).join('')}</select></label>`:row.degreeScope!==undefined?`<input type="hidden" name="degreeScope" value="${safe(R.scopeOf(row))}">`:''}<button type="button" class="secondary remove-result" aria-label="Remove module">×</button>`;
    $('#resultRows').append(div);
  }
  function resultRows(){return $$('.result-edit-row').map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(input=>[input.name,input.value])))}
  function readReported(){
    const reported={};
    if(!resultsDouble)return reported;
    for(const degree of ['first','second']){
      const entry={};
      for(const metric of ['gpa','cgpa']){const raw=$(`#reported-${degree}-${metric}`).value;if(raw!==''){if(!R.validGpa(raw))throw Error('Reported GPA values must be between 0 and 5.');entry[metric]=Number(raw)}}
      if(Object.keys(entry).length)reported[degree]=entry;
    }
    return reported;
  }
  function previewResults(){try{
    const rows=R.validateRows(resultRows()),stats=R.stats(rows);
    $('#resultsPreview').textContent=resultsDouble?`${stats.au} earned AU · ${resultsNames.map((name,index)=>{const score=R.degreeStats(rows,index===0?'first':'second');return name+' GPA '+formatGpa(score.gpa)+(score.partial?' (partial)':'')}).join(' · ')}${R.degreeStats(rows,'first').unassigned?' · '+R.degreeStats(rows,'first').unassigned+' graded course(s) need allocation':''}`:`${stats.au} earned AU · ${stats.gradedAu} graded AU · GPA ${formatGpa(stats.gpa)}`;
    }catch{$('#resultsPreview').textContent='Complete each module, AU and grade to calculate GPA.'}}
  function loadResultsTerm(key){
    const term=academic().completedTerms.find(t=>t.termKey===key);
    reviewTermKey=key;editingResultId=term?.id||'';$('#resultRows').innerHTML='';
    (term?.modules?.length?term.modules:[{}]).forEach(resultRow);
    $('#reportedDegreeGpaInputs').innerHTML=resultsDouble?['first','second'].map((degree,index)=>`<div class="reported-degree-fields"><b>${safe(resultsNames[index])}</b><label>Semester GPA<input id="reported-${degree}-gpa" type="number" min="0" max="5" step=".01" value="${safe(term?.reported?.[degree]?.gpa??'')}" placeholder="Optional"></label><label>Cumulative GPA<input id="reported-${degree}-cgpa" type="number" min="0" max="5" step=".01" value="${safe(term?.reported?.[degree]?.cgpa??'')}" placeholder="Optional"></label></div>`).join(''):'';
    $('#reportedDegreeGpas').open=!!(resultsDouble&&term?.reported&&Object.keys(term.reported).length);
    $('#resultsStatus').textContent=term?.modules?.length?'Existing results loaded. Edit them or import another report for this semester.':'Upload your report or enter results manually.';
    previewResults();
  }
  function openResults(term){
    resultReadToken++;const form=$('#resultsForm');form.reset();$('#resultRows').innerHTML='';
    const profile=academic().profile,active=R.termKey(bridge.getState().semester.start),[year]=active.split('-').map(Number),intake=Math.min(year,Number(profile.intakeYear)||year),options=[];
    resultsDouble=profile.pathway==='double';resultsNames=R.degreeNames(profile);
    $('#degreeReportOptions').hidden=!resultsDouble;$('#reportedDegreeGpas').hidden=!resultsDouble;
    $('#resultsReportDegree').innerHTML=['unassigned','first','second','both'].map(scope=>`<option value="${scope}">${safe(scope==='unassigned'?'Mixed report / not sure — assign individually':scope==='both'?'Explicitly counts for both degrees':resultsNames[scope==='first'?0:1]+' report')}</option>`).join('');
    for(let y=intake;y<=year;y++)for(const sem of [1,2]){const key=y+'-s'+sem;if(key<=active)options.push({key,label:R.termLabel(R.termDates(y,sem).start,intake)})}
    const selected=term?.termKey||options.at(-2)?.key||active;
    if(term?.termKey&&!options.some(o=>o.key===term.termKey))options.push({key:term.termKey,label:term.label});
    $('#resultsTerm').innerHTML=options.reverse().map(o=>`<option value="${o.key}">${safe(o.label)}</option>`).join('');$('#resultsTerm').value=selected;
    $('#resultsReplace').innerHTML='<option value="">Do not replace</option>'+academic().completedTerms.filter(t=>!t.modules?.length&&!t.termKey).map(t=>`<option value="${safe(t.id)}">${safe(t.label)} · ${Number(t.au)||0} AU</option>`).join('');
    loadResultsTerm(selected);$('#readResults').disabled=false;$('#readResultsAI').disabled=false;$('#resultsDialog').showModal();
  }
  async function readResults(useAI){
    const files=[...$('#resultsPhotos').files];if(!files.length||files.length>3||files.some(f=>!f.type.startsWith('image/'))){$('#resultsStatus').textContent='Choose 1–3 image screenshots.';return}
    if(useAI&&!bridge.hasGoogleIdentity()){$('#resultsStatus').textContent='Continue with Google to use AI, or use the on-device reader.';return}
    if(useAI&&!confirm('Send the selected screenshots to the AI reader using one scan credit? Crop out identifying information first.'))return;
    if(!resultsDouble&&resultRows().some(r=>r.module)&&!confirm('Replace the current review rows with the screenshot extraction? Nothing is saved until you confirm results.'))return;
    const reportScope=resultsDouble?$('#resultsReportDegree').value:'unassigned';
    const token=++resultReadToken,status=$('#resultsStatus');$('#readResults').disabled=$('#readResultsAI').disabled=true;$('#resultsTerm').disabled=true;status.textContent='Reading screenshots…';let worker;
    try{
      let modules,warnings=[],reportedGpa=null,reportedCgpa=null;
      if(useAI){
        const {data}=await bridge.getClient().auth.getSession(),accessToken=data.session?.access_token;if(!accessToken)throw Error('Sign in again to use AI.');
        const images=await Promise.all(files.map(prepareAIImage));
        const response=await fetch('/api/read-timetable',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({mode:'results',images})});
        const result=await response.json();if(!response.ok)throw Error(result.error||'AI reading failed');if(!result.isResultsReport)throw Error('Use screenshots from one NTU results semester.');modules=result.modules;warnings=result.warnings||[];reportedGpa=result.reportedGpa;reportedCgpa=result.reportedCgpa;
      }else{
        await loadTesseract();worker=await Tesseract.createWorker('eng');const results=[];for(const file of files){const recognition=await worker.recognize(file);results.push(recognition.data.text)}modules=R.parseReport(results.join('\n'));
      }
      if(token!==resultReadToken||!$('#resultsDialog').open)return;
      if(!modules?.length)throw Error('No complete course rows detected. Try the AI reader or enter modules manually.');
      let reviewed=modules,conflicts=[];
      if(resultsDouble){
        const merged=R.mergeDegreeResults(resultRows(),modules,reportScope);reviewed=merged.modules;conflicts=merged.conflicts;
        if(['first','second'].includes(reportScope)){
          for(const [metric,value] of [['gpa',reportedGpa],['cgpa',reportedCgpa]])if(R.validGpa(value)){const input=$(`#reported-${reportScope}-${metric}`);if(input.value===''||Number(input.value)===Number(value)){input.value=Number(value);$('#reportedDegreeGpas').open=true}else warnings.push('A different reported '+metric.toUpperCase()+' already exists; verify it manually.');}
        }
      }
      $('#resultRows').innerHTML='';reviewed.forEach(resultRow);previewResults();status.textContent=`Found ${modules.length} module(s)${resultsDouble?' · '+reviewed.length+' unique review rows':''}. Verify the semester, grade, AU${resultsDouble?' and degree allocation':''}, and add any missing rows. ${conflicts.length?'Conflicting rows kept for manual review: '+conflicts.join(', ')+'. ':''}${warnings.join(' ')}`;
    }catch(error){if(token===resultReadToken)status.textContent=error.message+' You can still enter or correct rows manually.'}
    finally{if(worker)await worker.terminate().catch(()=>{});if(token===resultReadToken){$('#readResults').disabled=$('#readResultsAI').disabled=false;$('#resultsTerm').disabled=false;}}
  }
  $('#openResults').onclick=()=>openResults();
  $('#closeResults').onclick=()=>$('#resultsDialog').close();
  $('#resultsDialog').addEventListener('close',()=>{resultReadToken++;$('#resultsTerm').disabled=false});
  $('#resultsTerm').onchange=()=>{const key=$('#resultsTerm').value;if(key===reviewTermKey)return;if(resultRows().some(row=>row.module)&&!confirm('Switch semester and discard unsaved review changes?')){$('#resultsTerm').value=reviewTermKey;return}loadResultsTerm(key)};
  $('#readResults').onclick=()=>readResults(false);
  $('#readResultsAI').onclick=()=>readResults(true);
  $('#addResultRow').onclick=()=>{resultRow();previewResults()};
  $('#resultRows').addEventListener('input',previewResults);
  $('#resultRows').addEventListener('click',event=>{if(event.target.closest('.remove-result')){event.target.closest('.result-edit-row').remove();previewResults()}});
  $('#resultsForm').onsubmit=event=>{
    event.preventDefault();
    try{
      if($('#readResults').disabled)throw Error('Wait for the screenshot reading to finish.');
      const modules=R.validateRows(resultRows()),key=$('#resultsTerm').value,label=$('#resultsTerm').selectedOptions[0]?.textContent,stats=R.stats(modules),terms=academic().completedTerms,reported=readReported();
      if(!key||!label)throw Error('Choose a semester.');
      const existing=terms.find(t=>t.termKey===key),replaceId=$('#resultsReplace').value;
      if(existing&&existing.id!==editingResultId&&!confirm('Results already exist for this semester. Replace them with the reviewed rows?'))return;
      if(resultsDouble&&R.degreeStats(modules,'first').unassigned&&!confirm('Some letter-graded courses are not assigned to a degree. Save partial CGPAs and review these courses later?'))return;
      if(!confirm(`Save ${modules.length} reviewed modules for ${label}? Confirm every row matches your official results.`))return;
      academic().completedTerms=terms.filter(t=>t.id!==editingResultId&&t.id!==replaceId&&t.termKey!==key);
      academic().completedTerms.push({id:existing?.id||editingResultId||crypto.randomUUID(),label,termKey:key,au:stats.au,modules,...(resultsDouble?{reported}:existing?.reported?{reported:existing.reported}:{})});
      $('#resultsDialog').close();save();notify('Semester results saved; GPA and CGPA updated');
    }catch(error){$('#resultsStatus').textContent=error.message;}
  };
  $('#registeredAuTotalForm').onsubmit=event=>{
    event.preventDefault();const raw=$('#registeredAuTotalInput').value;
    if(raw!==''&&(!Number.isFinite(Number(raw))||Number(raw)<0||Number(raw)>60))return notify('Enter a valid registration total (0–60 AU)');
    registrationRecord(true).total=raw===''?null:Number(raw);save();notify(raw===''?'Using calculated module total':'Confirmed semester AU total saved');
  };
  $('#clearRegisteredTotal').onclick=()=>{registrationRecord(true).total=null;save();notify('Using calculated module total')};
  $('#registeredModuleForm').onsubmit=event=>{
    event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form)),module=R.moduleCode(data.module);
    if(!/^[A-Z]{2,5}\d{3,5}[A-Z]?$/.test(module)||!R.validAu(data.au))return notify('Enter a module code and valid AU value');
    const record=registrationRecord(true),existing=currentRegistration().modules.find(row=>row.module===module);
    record.modules=(record.modules||[]).filter(row=>R.moduleCode(row.module)!==module);
    record.modules.push({module,title:data.title.trim()||existing?.title||'',au:Number(data.au)});
    form.reset();save();notify(module+' AU saved');
  };
  $('#registeredModuleRows').addEventListener('click',event=>{
    const edit=event.target.closest('[data-edit-registered]'),remove=event.target.closest('[data-remove-registered]');
    if(edit){const row=currentRegistration().modules.find(m=>m.module===edit.dataset.editRegistered),form=$('#registeredModuleForm');if(!row)return;form.elements.module.value=row.module;form.elements.title.value=row.title===row.module?'':row.title;form.elements.au.value=row.au??'';form.elements.au.focus();form.scrollIntoView({block:'nearest'});}
    if(remove){const record=registrationRecord(true);record.modules=(record.modules||[]).filter(m=>R.moduleCode(m.module)!==remove.dataset.removeRegistered);save();notify('Module AU override removed')}
  });
  for(const field of ['pathway','programme'])$('#academicProfileForm').elements[field].addEventListener('input',()=>syncDegreeNames($('#academicProfileForm')));
  $('#academicProfileForm').addEventListener('submit',event=>{event.preventDefault();academic().profile={...academic().profile,...Object.fromEntries(new FormData(event.currentTarget)),...auProfileMetadata(event.currentTarget)};academic().onboarding={status:'complete',completed:true,completedAt:new Date().toISOString()};save();notify('Academic profile saved')});
  $('#completedTermForm').addEventListener('submit',event=>{event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget));academic().completedTerms.push({id:crypto.randomUUID(),label:values.label.trim(),au:Number(values.au)});event.currentTarget.reset();save();notify('Completed semester added')});
  $('#moduleSearch').addEventListener('input',()=>{moduleLimit=90;renderModules()});
  for(const id of ['catalogueSelect','plannerCatalogueSelect'])$('#'+id).addEventListener('change',event=>selectCatalogue(event.target.value));
  $('#showMoreModules').addEventListener('click',()=>{moduleLimit+=90;renderModules()});
  $('#addPersonalExam').addEventListener('click',()=>{$('#examForm').reset();$('#examForm').elements.date.value=new Date().toISOString().slice(0,10);$('#examDialog').showModal()});
  $('#examForm').addEventListener('submit',event=>{event.preventDefault();const exam=Object.fromEntries(new FormData(event.currentTarget));academic().personalExams.push({id:crypto.randomUUID(),...exam});save();$('#examDialog').close();notify('Assessment added')});
  $('#aiCreditGrantForm').addEventListener('submit',grantAiCredits);

  document.addEventListener('click',event=>{
    if(event.target.closest('#addMissingRegistration')){const form=$('#registeredModuleForm'),code=R.moduleCode($('#moduleSearch').value);if(/^[A-Z]{2,5}\d{3,5}[A-Z]?$/.test(code))form.elements.module.value=code;form.elements.au.focus();form.scrollIntoView({block:'center'});return}
    const creditAccount=event.target.closest('[data-credit-account]');if(creditAccount){const form=$('#aiCreditGrantForm'),input=form?.elements.accountLabel;if(input){input.value=creditAccount.dataset.creditAccount;input.focus();form.scrollIntoView({behavior:'smooth',block:'center'});$('#aiCreditGrantStatus').textContent=creditAccount.dataset.creditAccount+' selected. Choose the number of extra scans.'}return}
    const applyAu=event.target.closest('[data-apply-au]');if(applyAu){const form=$('#'+applyAu.dataset.auForm),suggestion=auCatalogue.requirements.find(item=>item.id===applyAu.dataset.applyAu);if(form&&suggestion){form.elements.totalRequiredAu.value=suggestion.totalAu;form.dataset.auManual='false';renderAuRecommendation(form,form.id==='onboardingForm'?'onboardingAuRecommendation':'profileAuRecommendation')}return}
    const scope=event.target.closest('[data-module-scope]');if(scope){moduleLimit=90;moduleScope=scope.dataset.moduleScope;$$('[data-module-scope]').forEach(button=>button.classList.toggle('active',button===scope));renderModules();return}
    const semesterModule=event.target.closest('[data-semester-module]');if(semesterModule){const code=semesterModule.dataset.semesterModule;toggleSemesterModule(code);if($('#moduleDialog').open)openModule(code);return}
    const shortlist=event.target.closest('[data-shortlist]');if(shortlist){toggleSemesterModule(shortlist.dataset.shortlist);return}
    const detail=event.target.closest('[data-module-detail]');if(detail){openModule(detail.dataset.moduleDetail);return}
    if(event.target.closest('[data-close-module]')){$('#moduleDialog').close();return}
    if(event.target.closest('[data-source-link]')){window.open($('#moduleDialog').dataset.sourceUrl||catalogue.meta.sourceUrl,'_blank','noopener');return}
    const edit=event.target.closest('[data-edit-results]');if(edit){openResults(academic().completedTerms.find(t=>t.id===edit.dataset.editResults));return}
    const term=event.target.closest('[data-remove-term]');if(term){if(!confirm('Remove this semester record?'))return;academic().completedTerms=academic().completedTerms.filter(item=>item.id!==term.dataset.removeTerm);save();return}
    const exam=event.target.closest('[data-remove-exam]');if(exam){academic().personalExams=academic().personalExams.filter(item=>item.id!==exam.dataset.removeExam);save();return}
    if(event.target.closest('[data-close-exam]')){$('#examDialog').close();return}
  });
  $('#moduleDialog').addEventListener('click',event=>{if(event.target===$('#moduleDialog'))$('#moduleDialog').close()});
  $('#examDialog').addEventListener('click',event=>{if(event.target===$('#examDialog'))$('#examDialog').close()});

  academic();
  plannerAssistant=window.PlannerAssistant.init({
    bridge,
    getContext:()=>({id:activeCatalogueId,codes:[...semesterSelection()],modules:catalogue.modules,semester:bridge.getState().semester}),
    applyPlan:applyGeneratedPlan
  });
  mountOnboarding();
  wireAuForm($('#academicProfileForm'),'profileAuRecommendation');
  wireAuForm($('#onboardingForm'),'onboardingAuRecommendation');
  mountPrivacyControls();
  applyPlannerPreferences();
  window.addEventListener('planner-auth-changed',()=>{checkedAdminUser='';detectAdmin();if($('#onboardingDialog')?.open){fillOnboarding();setOnboardingStep(onboardingStep)}});
  fetch('data/programme-au-requirements.json',{cache:'no-store'}).then(response=>{if(!response.ok)throw Error(`AU source returned ${response.status}`);return response.json()}).then(data=>{if(!Array.isArray(data.requirements))throw Error('AU source validation failed');auCatalogue=data;renderProgrammeOptions();render()}).catch(()=>{auCatalogue={meta:{},requirements:[]};render()});
  loadCatalogues();
  setTimeout(detectAdmin,1200);
  render();
  if(academic().onboarding.status==='new'&&!academic().onboarding.completed)setTimeout(()=>openOnboarding(0),350);
})();

