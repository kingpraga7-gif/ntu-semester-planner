(()=>{
  const TOUR_KEY='ntu-planner-guided-tour-v1';
  const steps=[
    {kicker:'WELCOME',title:'Your NTU day in one place.',copy:'New users begin with Google sign-in for secure sync and premium timetable scanning. Then Today gives you a quick view of classes, deadlines and unfinished tasks.',icon:'⌂',visualTitle:'Today at a glance',visualNote:'Classes · deadlines · tasks',tips:['Use the left menu—or ☰ on your phone—to move around.','The ＋ Add item button is the quickest way to add any plan.'],view:'today'},
    {kicker:'CALENDAR',title:'Tap a day to see the full picture.',copy:'The month view gives you the overall gist. Tap a date to open its day view without entering edit mode.',icon:'▦',visualTitle:'Your whole semester',visualNote:'Colour-coded and easy to scan',tips:['Tap a class itself when you want to edit that class.','Use the separate Edit button inside a day view for personal plans.','Colours separate classes, assignments, study, events and tasks.'],view:'calendar'},
    {kicker:'TASKS & DEADLINES',title:'Turn work into small wins.',copy:'Add quick checklist items in To-do list and tick them off for a satisfying strike-through. Keep graded work and due dates in Assignments.',icon:'☑',visualTitle:'One thing at a time',visualNote:'Check it off and keep moving',tips:['The date automatically determines the day of the week.','Assignments also appear in the calendar and exam timeline.'],view:'todos'},
    {kicker:'TIMETABLE READER',title:'Import classes from the right screenshots.',copy:'Use the official registration-table format. Upload one complete screenshot or up to three consecutive sections in top-to-bottom order—never the weekly WISH grid.',image:'assets/registration-upload-guide-v1.png',tips:['Keep Course, Title, Class Type, Group, Day, Time, Venue and Remark visible.','Choose the Monday of Teaching Week 1, then review every detected row.','Premium scanning requires Google sign-in. Import replaces classes only; personal events, tasks and assignments stay safe.'],view:'schedule',action:'import'},
    {kicker:'DEGREE & MODULES',title:'Plan beyond this week.',copy:'Record completed AUs, browse relevant or all modules, and select several modules for your semester plan.',icon:'◎',visualTitle:'See what is left',visualNote:'AUs · modules · semester options',tips:['AU recommendations are editable planning estimates.','STARS, Degree Audit and official NTU information remain the source of truth.'],view:'degree'},
    {kicker:'AI SCANS',title:'Five scans for your entire planner each month.',copy:'Your five included AI scans are shared across timetable/calendar imports, degree progress results, AI semester planning and other AI-powered features. You may use all five on the same day. The allowance resets each Singapore calendar month.',icon:'✦',visualTitle:'5 scans per month',visualNote:'One shared allowance · no daily limit',tips:['Manual calendar editing, module browsing and local planning do not use AI scans.','Need more? Open Settings and choose Request extra credits. The admin will review your request.','Approved extras are used after the included allowance is exhausted.'],view:'settings',action:'credits'},
    {kicker:'CAMPUS & EXAMS',title:'Know where to go and what is next.',copy:'Search room codes in Campus locations, open directions, and use Exams to separate final exams from assignments and personal assessments.',icon:'⌖',visualTitle:'Arrive with confidence',visualNote:'Rooms · routes · assessments',tips:['Use the exact venue code from your imported class for the best match.','Follow current campus signs if they differ from the guide.'],view:'locations'},
    {kicker:'PHONE CALENDAR',title:'Give important plans an alarm safety copy.',copy:'Open Settings and choose Export with phone-calendar alarms (.ics). The file includes your real class dates, assignments, study blocks, personal events, open tasks and personal assessments—with their reminder times.',icon:'◷',visualTitle:'A calendar-ready safety copy',visualNote:'Google · Apple · Samsung · Outlook',tips:['Import the downloaded file into the calendar you use on your phone.','The file works with Google, Apple, Samsung, Outlook and other calendar apps.','This is a one-time copy; export again after important timetable changes.'],view:'settings'},
    {kicker:'SYNC & REMINDERS',title:'Keep the same planner on every device.',copy:'Continue with the same Google account on your phone and laptop to sync. In Settings, enable reminders and send yourself a test notification before relying on them.',icon:'↻',visualTitle:'Ready wherever you are',visualNote:'Phone · laptop · one planner',tips:['Install the planner on your Home Screen, then allow notifications.','Use Send test to confirm your phone displays an alert.','For anything you cannot miss, also import the phone-calendar alarm safety copy.'],view:'settings'}
  ];
  const $=selector=>document.querySelector(selector);
  let index=0;

  function renderStep(){
    const step=steps[index],visual=$('#appTourVisual');
    $('#appTourStepLabel').textContent=`STEP ${index+1} OF ${steps.length}`;
    $('#appTourKicker').textContent=step.kicker;
    $('#appTourTitle').textContent=step.title;
    $('#appTourCopy').textContent=step.copy;
    $('#appTourTips').innerHTML=step.tips.map(tip=>`<div class="app-tour-tip">${tip}</div>`).join('');
    $('#appTourDots').innerHTML=steps.map((_,dot)=>`<i class="${dot<=index?'active':''}"></i>`).join('');
    visual.classList.toggle('upload',!!step.image);
    visual.innerHTML=step.image?`<img src="${step.image}" alt="" />`:`<div class="app-tour-visual-card"><div><span>${step.icon}</span><b>${step.visualTitle}</b><small>${step.visualNote}</small></div></div>`;
    $('#appTourBack').disabled=index===0;
    $('#appTourNext').textContent=index===steps.length-1?'Finish tutorial':'Next';
    $('#appTourOpenArea').textContent=step.action==='import'?'Open timetable importer →':step.action==='credits'?'Open AI scan settings →':`Open ${step.kicker.toLowerCase()} →`;
  }

  function openTour(start=0){
    const dialog=$('#appTourDialog');
    if(!dialog)return;
    index=Math.max(0,Math.min(steps.length-1,start));
    renderStep();
    if(!dialog.open)dialog.showModal();
  }
  function finishTour(){
    localStorage.setItem(TOUR_KEY,new Date().toISOString());
    if($('#appTourDialog')?.open)$('#appTourDialog').close();
  }
  function openArea(){
    const step=steps[index],nav=document.querySelector(`[data-view="${step.view}"]`);
    finishTour();
    nav?.click();
    if(step.action==='import')setTimeout(()=>$('#photoImportButton')?.click(),220);
    if(step.action==='credits')setTimeout(()=>$('#creditRequestSettings')?.scrollIntoView({block:'center'}),220);
  }
  function scheduleFirstTour(){
    if(localStorage.getItem(TOUR_KEY))return;
    setTimeout(()=>{
      const onboarding=$('#onboardingDialog');
      if(onboarding?.open)onboarding.addEventListener('close',()=>{if(!localStorage.getItem(TOUR_KEY))openTour(0)},{once:true});
      else openTour(0);
    },1100);
  }

  $('#openAppGuide')?.addEventListener('click',()=>openTour(0));
  $('#replayAppGuide')?.addEventListener('click',()=>openTour(0));
  $('#closeAppTour')?.addEventListener('click',finishTour);
  $('#appTourSkip')?.addEventListener('click',finishTour);
  $('#appTourBack')?.addEventListener('click',()=>{if(index>0){index--;renderStep()}});
  $('#appTourNext')?.addEventListener('click',()=>{if(index<steps.length-1){index++;renderStep()}else finishTour()});
  $('#appTourOpenArea')?.addEventListener('click',openArea);
  $('#appTourDialog')?.addEventListener('click',event=>{if(event.target===$('#appTourDialog'))finishTour()});
  $('#appTourDialog')?.addEventListener('cancel',event=>{event.preventDefault();finishTour()});
  document.addEventListener('keydown',event=>{if(!$('#appTourDialog')?.open)return;if(event.key==='ArrowRight')$('#appTourNext')?.click();if(event.key==='ArrowLeft'&&index>0){index--;renderStep()}});
  scheduleFirstTour();
})();