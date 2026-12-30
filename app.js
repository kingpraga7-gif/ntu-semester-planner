const DAY_NAMES=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const localISODate=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const todayISO=()=>localISODate(new Date());
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36);
const sample={semester:{name:'AY 2026/27 · Sem 1',start:'2026-08-10',end:'2026-12-04',recessStart:'2026-09-28',recessEnd:'2026-10-02'},items:[
 {id:'c1',type:'class',title:'Introduction to Computational Thinking',module:'SC1003',day:'Tuesday',startTime:'09:30',endTime:'11:30',location:'The Arc, TR+19',reminder:30},
 {id:'c2',type:'class',title:'Financial Management',module:'AB1201',day:'Tuesday',startTime:'13:30',endTime:'15:30',location:'The Hive, LHS-TR+14',reminder:30},
 {id:'c3',type:'class',title:'Digital Society',module:'CC0002',day:'Wednesday',startTime:'10:30',endTime:'12:30',location:'North Spine, LT1',reminder:20},
 {id:'c4',type:'class',title:'Data Structures & Algorithms',module:'SC2001',day:'Thursday',startTime:'14:30',endTime:'16:30',location:'Nanyang Auditorium, LT19A',reminder:30},
 {id:'a1',type:'assignment',title:'Problem Set 1',module:'SC1003',date:'2026-08-18',endTime:'23:59',reminder:1440},
 {id:'a2',type:'assignment',title:'Case Analysis',module:'AB1201',date:'2026-08-21',endTime:'17:00',reminder:1440},
 {id:'s1',type:'study',title:'Review lecture notes',module:'SC1003',date:'2026-08-11',startTime:'17:00',endTime:'18:30',location:'Lee Wee Nam Library',reminder:10}
]};
const DATA_VERSION=33;
const PRE_UPDATE_BACKUP_KEY='ntu-planner-backup-before-v33';
// The publishable client key is safe to use in a browser. Production still reads it from /api/sync-config.
const LOCAL_PREVIEW_SYNC_CONFIG=Object.freeze({url:'https://lsbzjsyvoysrggiwwfiw.supabase.co',key:'sb_publishable_Nu_lnPeVILLQq7yw7pIhVA_3gvKZ5Rr'});
const isLocalPreview=()=>['localhost','127.0.0.1'].includes(location.hostname);
const freshPlanner=()=>({semester:AcademicRecords.termDates(2026,1,2026),items:[],appMeta:{dataVersion:DATA_VERSION,installation:'new',createdAt:new Date().toISOString()},academic:{onboarding:{status:'new',completed:false}}});
const storage={
  key:'ntu-planner-v1',
  exists(){return localStorage.getItem(this.key)!==null},
  migrate(data,{existing=true,backup=true}={}){
    const planner=data&&data.semester&&Array.isArray(data.items)?data:freshPlanner(),previousVersion=Number(planner.appMeta?.dataVersion)||1;
    if(existing&&backup&&previousVersion<DATA_VERSION&&!localStorage.getItem(PRE_UPDATE_BACKUP_KEY))localStorage.setItem(PRE_UPDATE_BACKUP_KEY,JSON.stringify(planner));
    planner.appMeta={...(planner.appMeta||{}),dataVersion:DATA_VERSION,installation:planner.appMeta?.installation||(existing?'legacy':'new'),migratedAt:previousVersion<DATA_VERSION?new Date().toISOString():(planner.appMeta?.migratedAt||null)};
    planner.academic??={};
    planner.academic.onboarding??={status:existing?'legacy-pending':'new',completed:false};
    planner.items=Array.isArray(planner.items)?planner.items:[];
    AcademicRecords.rollover(planner);
    return planner;
  },
  load(){
    const raw=localStorage.getItem(this.key);
    if(!raw){const planner=freshPlanner();AcademicRecords.rollover(planner);localStorage.setItem(this.key,JSON.stringify(planner));return planner}
    try{const planner=this.migrate(JSON.parse(raw),{existing:true});localStorage.setItem(this.key,JSON.stringify(planner));return planner}
    catch{localStorage.setItem(`ntu-planner-unreadable-${Date.now()}`,raw);const planner=freshPlanner();AcademicRecords.rollover(planner);localStorage.setItem(this.key,JSON.stringify(planner));return planner}
  },
  save(data,upload=true){data.syncMeta={...(data.syncMeta||{}),modifiedAt:new Date().toISOString()};localStorage.setItem(this.key,JSON.stringify(data));if(upload)syncEngine?.queueUpload()}
};
let state=storage.load(),calendarDate=new Date(),scheduleFocusDate=new Date(),selectedTimetablePhotos=[],extractedTimetableClasses=[],selectedCalendarDay='',dayEditMode=false,todoFilter='open';
function focusTerm(){const focus=localDate(todayISO()<state.semester.start?state.semester.start:todayISO());calendarDate=new Date(focus);scheduleFocusDate=new Date(focus);}
focusTerm();
window.getPlannerState=()=>state;
const DEVICE_ID_STORAGE_KEY='ntu-planner-device-v1';
const deviceId=localStorage.getItem(DEVICE_ID_STORAGE_KEY)||uid();
localStorage.setItem(DEVICE_ID_STORAGE_KEY,deviceId);
const $=(s)=>document.querySelector(s),$$=(s)=>[...document.querySelectorAll(s)];
const validPlanner=data=>!!(data&&data.semester&&typeof data.semester==='object'&&Array.isArray(data.items));
const plannerContents=data=>JSON.stringify({semester:data?.semester||{},items:data?.items||[],academic:data?.academic||{},consent:data?.consent||{}});

const syncEngine={
  client:null,user:null,profileUsername:'',channel:null,ready:false,timer:null,busy:false,lastCloudUpdate:'',initPromise:null,oauthReturnIssue:'',
  async init(){
    try{
      let config=null;
      try{
        const response=await fetch('/api/sync-config',{cache:'no-store'});
        if(response.ok)config=await response.json();
      }catch{}
      if(!config&&isLocalPreview())config=LOCAL_PREVIEW_SYNC_CONFIG;
      if(!config?.url||!config?.key||!window.supabase)throw Error('Cloud sync is not configured');
      this.client=window.supabase.createClient(config.url,config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      const {data}=await this.client.auth.getSession();
      this.user=data.session?.user||null;
      this.client.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{if(event==='PASSWORD_RECOVERY')showPasswordUpdate();this.handleSession(session)},0)});
      const searchParams=new URLSearchParams(location.search),hashParams=new URLSearchParams(location.hash.replace(/^#/,'')),returnedFromGoogle=searchParams.get('auth-return')==='google',oauthError=hashParams.get('error_description')||searchParams.get('error_description');
      if(this.user){
        if(returnedFromGoogle)this.finishGoogleReturn(true);
        await this.connect();
      }else{
        this.ready=true;
        if(returnedFromGoogle){
          this.oauthReturnIssue=oauthError?`Google sign-in did not finish: ${String(oauthError).slice(0,180)}`:'Google returned without completing the login on this phone. Open NTU Planner in Chrome or Samsung Internet (not a private tab), then try again.';
          this.finishGoogleReturn(false);
        }
        renderSyncUI()
      }
    }catch(error){this.ready=true;this.error=error.message;renderSyncUI()}
  },
  finishGoogleReturn(success){
    const url=new URL(location.href);['auth-return','error','error_code','error_description'].forEach(key=>url.searchParams.delete(key));url.hash='';history.replaceState({},'',`${url.pathname}${url.search}`);
    if(success){this.oauthReturnIssue='';toast('Google sign-in complete')}
    window.dispatchEvent(new CustomEvent('planner-auth-changed',{detail:{user:this.user,issue:this.oauthReturnIssue}}));
  },
  async handleSession(session){
    const next=session?.user||null;if(next?.id===this.user?.id){this.user=next;window.dispatchEvent(new CustomEvent('planner-auth-changed',{detail:{user:next}}));return}
    this.user=next;if(this.user){this.oauthReturnIssue='';await this.connect()}else{this.profileUsername='';this.unsubscribe();this.ready=true;renderSyncUI()}
    window.dispatchEvent(new CustomEvent('planner-auth-changed',{detail:{user:next}}));
  },
  async usernameAvailable(username){
    const normalized=String(username||'').trim().toLowerCase();
    if(!/^[a-z0-9_]{3,24}$/.test(normalized))return{available:false,invalid:true};
    const {data,error}=await this.client.rpc('username_available',{candidate:normalized});
    if(error)return{available:false,error:error.message};
    return{available:data===true,normalized}
  },
  async signUp(username,email,password){
    if(!this.client)return toast('Cloud sync is still being configured');
    const check=await this.usernameAvailable(username);
    if(check.invalid)return toast('Username must be 3–24 letters, numbers or underscores');
    if(check.error)return toast('Account setup needs the latest database update');
    if(!check.available)return toast('That username is already taken');
    setSyncBusy(true,'Creating your secure account…');
    const redirectTo=`${location.origin}${location.pathname}`;
    const {data,error}=await this.client.auth.signUp({email,password,options:{emailRedirectTo:redirectTo,data:{username:username.trim(),username_normalized:check.normalized}}});
    setSyncBusy(false);if(error)return toast(error.message);
    if(!data.session){$('#syncStatus').textContent='Account created. Check your email and tap the confirmation link, then return here to sign in.';return toast('Confirmation link sent to your email')}
    toast('Account created. Connecting your planner…')
  },
  async resetPassword(email){
    if(!this.client)return toast('Cloud sync is still being configured');
    const redirectTo=`${location.origin}${location.pathname}?reset-password=1`;
    const {error}=await this.client.auth.resetPasswordForEmail(email,{redirectTo});
    if(error)return toast(error.message);
    closePasswordReset();toast('If that account exists, a reset link has been sent')
  },
  async updatePassword(password){
    if(!this.client)return toast('Cloud sync is still being configured');
    const {error}=await this.client.auth.updateUser({password});
    if(error)return toast(error.message);
    closePasswordReset();history.replaceState({},'',location.pathname);toast('Password updated securely')
  },
  async signIn(email,password){
    if(!this.client)return toast('Cloud sync is still being configured');
    setSyncBusy(true,'Signing in and checking cloud data…');
    const {error}=await this.client.auth.signInWithPassword({email,password});
    if(error){setSyncBusy(false);return toast(error.message)}
  },
  async signInWithGoogle(){
    if(!this.client){
      setSyncBusy(true,'Preparing secure Google sign-in…');
      if(this.initPromise)await this.initPromise;
    }
    if(!this.client){setSyncBusy(false);renderSyncUI();toast(this.error?'Google sign-in is temporarily unavailable. Please refresh and try again.':'Preparing Google sign-in took too long. Please try again.');return false}
    this.oauthReturnIssue='';
    setSyncBusy(true,'Opening Google securely…');
    const redirectUrl=new URL(location.pathname,location.origin);redirectUrl.searchParams.set('auth-return','google');
    const redirectTo=redirectUrl.toString();
    const {error}=await this.client.auth.signInWithOAuth({provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}});
    if(error){setSyncBusy(false);renderSyncUI();toast(/provider.+not enabled/i.test(error.message)?'Google login must be enabled in Supabase first':error.message);return false}
    return true
  },
  async signOut(){if(this.client)await this.client.auth.signOut();this.user=null;this.profileUsername='';this.unsubscribe();renderSyncUI();window.dispatchEvent(new CustomEvent('planner-auth-changed',{detail:{user:null}}));toast('Signed out. Local data stays on this device')},
  async connect(){
    setSyncBusy(false);this.ready=false;clearTimeout(this.timer);this.unsubscribe();renderSyncUI();
    const accountId=this.user.id;
    // An existing cloud-owned planner must never be copied to another account.
    if(state.syncMeta?.owner&&state.syncMeta.owner!==accountId){
      localStorage.setItem('ntu-planner-account-'+state.syncMeta.owner,JSON.stringify(state));
      state=freshPlanner();
      try{const saved=JSON.parse(localStorage.getItem('ntu-planner-account-'+accountId)||'null');if(validPlanner(saved)&&saved.syncMeta?.owner===accountId)state=storage.migrate(saved,{existing:true,backup:false})}catch{}
      storage.save(state,false);focusTerm();render();
    }
    const {data:accountProfile}=await this.client.from('user_profiles').select('username').eq('user_id',this.user.id).maybeSingle();
    if(this.user?.id!==accountId)return;
    this.profileUsername=accountProfile?.username||'';
    const {data,error}=await this.client.from('planner_state').select('data,updated_at,device_id').eq('user_id',this.user.id).maybeSingle();
    if(this.user?.id!==accountId)return;
    if(error){this.ready=true;this.error=error.message;renderSyncUI();return toast('Cloud sync could not connect')}
    if(data?.data&&validPlanner(data.data)){
      const incoming=storage.migrate(structuredClone(data.data),{existing:true,backup:false});
      const contentsDiffer=plannerContents(state)!==plannerContents(incoming);
      let useCloud=true;
      if(contentsDiffer){
        useCloud=confirm('A different planner is already saved in your cloud account.\n\nPress OK to use the cloud planner on this device. This is the normal choice on your phone.\n\nPress Cancel to keep this device\'s planner and replace the cloud copy.');
      }
      if(useCloud){
        if(contentsDiffer)localStorage.setItem(`ntu-planner-before-cloud-${Date.now()}`,JSON.stringify(state));
        state=incoming;state.syncMeta={...(state.syncMeta||{}),owner:this.user.id,cloudUpdatedAt:data.updated_at};
        this.lastCloudUpdate=data.updated_at||'';storage.save(state,false);focusTerm();render();toast('Your cloud planner is now on this device');
      }else{
        state.syncMeta={...(state.syncMeta||{}),owner:this.user.id};storage.save(state,false);await this.upload(true);toast('This device\'s planner replaced the cloud copy')
      }
    }else{
      state.syncMeta={...(state.syncMeta||{}),owner:this.user.id};storage.save(state,false);await this.upload(true);toast('This device’s planner was uploaded securely')
    }
    this.subscribe();this.ready=true;this.error='';renderSyncUI();if(data?.data&&plannerContents(state)!==plannerContents(data.data))this.queueUpload();
  },
  subscribe(){
    this.unsubscribe();
    const accountId=this.user.id;
    this.channel=this.client.channel(`planner-${accountId}`).on('postgres_changes',{event:'UPDATE',schema:'public',table:'planner_state',filter:`user_id=eq.${this.user.id}`},payload=>{
      if(this.user?.id!==accountId)return;
      const row=payload.new;if(!validPlanner(row?.data)||row.device_id===deviceId||row.updated_at===this.lastCloudUpdate)return;
      state=storage.migrate(row.data,{existing:true,backup:false});state.syncMeta={...(state.syncMeta||{}),owner:this.user.id,cloudUpdatedAt:row.updated_at};this.lastCloudUpdate=row.updated_at;storage.save(state,false);focusTerm();render();toast('Planner updated from your other device')
    }).subscribe()
  },
  unsubscribe(){if(this.channel&&this.client)this.client.removeChannel(this.channel);this.channel=null},
  queueUpload(){if(!this.user||!this.ready)return;clearTimeout(this.timer);this.timer=setTimeout(()=>this.upload(),700)},
  async upload(force=false){
    if(!this.user||this.busy||state.syncMeta?.owner&&state.syncMeta.owner!==this.user.id)return;this.busy=true;renderSyncUI();
    const accountId=this.user.id;
    const updatedAt=new Date().toISOString();state.syncMeta={...(state.syncMeta||{}),owner:this.user.id,cloudUpdatedAt:updatedAt};localStorage.setItem(storage.key,JSON.stringify(state));
    const {error}=await this.client.from('planner_state').upsert({user_id:this.user.id,data:state,updated_at:updatedAt,device_id:deviceId},{onConflict:'user_id'});
    if(!error&&this.user?.id===accountId)await this.uploadOperationalProfile();
    this.busy=false;if(this.user?.id!==accountId)return;if(error){this.error=error.message;if(!force)toast('Saved locally; cloud sync will retry')}else{this.lastCloudUpdate=updatedAt;this.error=''}renderSyncUI()
  },
  async uploadOperationalProfile(){
    const profile=state.academic?.profile||{},consent=state.consent||{};
    const row={user_id:this.user.id,preferred_name:profile.preferredName||null,faculty:profile.faculty||null,programme:profile.programme||null,intake_year:Number(profile.intakeYear)||null,pathway:profile.pathway||null,consent_version:consent.version||null,consented_at:consent.acceptedAt||null,optional_analytics:!!consent.optionalAnalytics,last_seen_at:new Date().toISOString()};
    const {error}=await this.client.from('user_profiles').update(row).eq('user_id',this.user.id);this.profileSyncError=error?.message||''
  },
  async syncNow(){if(!this.user)return;await this.upload(true);if(!this.error)toast('Planner synced')}
};

function hasGoogleIdentity(user){const providers=user?.app_metadata?.providers||[];return user?.app_metadata?.provider==='google'||providers.includes('google')||user?.identities?.some(identity=>identity.provider==='google')}

window.plannerBridge={
  getState:()=>state,
  save:()=>{storage.save(state);render()},
  refresh:()=>render(),
  getUser:()=>syncEngine.user,
  getClient:()=>syncEngine.client,
  isCloudReady:()=>!!(syncEngine.user&&syncEngine.ready&&!syncEngine.error),
  hasGoogleIdentity:()=>hasGoogleIdentity(syncEngine.user),
  getGoogleAuthIssue:()=>syncEngine.oauthReturnIssue,
  signInWithGoogle:()=>syncEngine.signInWithGoogle()
};

function setSyncBusy(busy,message=''){['syncGoogleSignIn','syncSignIn','syncSignUp','onboardingNext'].forEach(id=>{if($('#'+id))$('#'+id).disabled=busy});if(message&&$('#syncStatus'))$('#syncStatus').textContent=message}
function renderSyncUI(){
  const status=$('#syncStatus'),signedOut=$('#syncSignedOut'),signedIn=$('#syncSignedIn');if(!status)return;
  signedOut.hidden=!!syncEngine.user;signedIn.hidden=!syncEngine.user;
  if(syncEngine.user){const username=syncEngine.profileUsername||syncEngine.user.user_metadata?.username||'',displayName=username||syncEngine.user.user_metadata?.full_name||syncEngine.user.user_metadata?.name||'Your account',provider=syncEngine.user.app_metadata?.provider;if($('#syncUsernameLabel'))$('#syncUsernameLabel').textContent=username?'@'+displayName:displayName;if($('#syncUserEmail'))$('#syncUserEmail').textContent=[syncEngine.user.email,hasGoogleIdentity(syncEngine.user)?'Google login':'Email login'].filter(Boolean).join(' · ');status.textContent=syncEngine.error?'Saved locally. Cloud connection needs attention.':syncEngine.busy||!syncEngine.ready?'Syncing your planner…':'Cloud sync is on. Changes are shared across your devices.'}
  else status.textContent=syncEngine.oauthReturnIssue||(syncEngine.error?'Cloud sync setup is not finished yet.':'Continue with Google to create your planner account and sync every device.')
}
function localDate(iso){return new Date(iso+'T12:00:00')}
function sameDate(a,b){return a.toDateString()===b.toDateString()}
function formatTime(t){if(!t)return'';const [h,m]=t.split(':');return new Date(2000,0,1,+h,+m).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}
function isRecess(date){const rs=state.semester.recessStart&&localDate(state.semester.recessStart),re=state.semester.recessEnd&&localDate(state.semester.recessEnd);return !!(rs&&re&&date>=rs&&date<=re)}
function teachingWeek(date=new Date()){date=localDate(localISODate(date));const start=localDate(state.semester.start);if(date<start)return 0;if(isRecess(date))return null;let week=Math.floor((date-start)/604800000)+1;const rs=state.semester.recessStart&&localDate(state.semester.recessStart),re=state.semester.recessEnd&&localDate(state.semester.recessEnd);if(rs&&re&&date>re)week-=Math.max(1,Math.ceil((re-rs+86400000)/604800000));return week}
function parseTeachingWeeks(value){if(Array.isArray(value))return [...new Set(value.map(Number).filter(n=>n>=1&&n<=30))].sort((a,b)=>a-b);const text=String(value||'').trim();if(!text)return[];const match=text.match(/(?:WK|WEEK|WKS)\s*[:.]?\s*([0-9,\-–—\s]+)/i);if(/[A-Z]/i.test(text)&&!match)return[];const source=(match?.[1]||text).replace(/[–—]/g,'-'),weeks=new Set();source.split(',').forEach(part=>{const nums=part.match(/\d+/g)?.map(Number)||[];if(nums.length>=2&&part.includes('-')){for(let n=Math.min(nums[0],nums[1]);n<=Math.max(nums[0],nums[1])&&n<=30;n++)if(n>=1)weeks.add(n)}else nums.forEach(n=>{if(n>=1&&n<=30)weeks.add(n)})});return [...weeks].sort((a,b)=>a-b)}
function formatTeachingWeeks(value){const weeks=parseTeachingWeeks(value);if(!weeks.length)return'Every teaching week';const parts=[];for(let i=0;i<weeks.length;){let j=i;while(j+1<weeks.length&&weeks[j+1]===weeks[j]+1)j++;parts.push(j>i+1?`${weeks[i]}–${weeks[j]}`:weeks.slice(i,j+1).join(', '));i=j+1}return `Wk ${parts.join(', ')}`}
function itemDate(item,reference=new Date()){if(item.type!=='class')return item.date?localDate(item.date):null;const start=localDate(state.semester.start),end=localDate(state.semester.end);let d=new Date(Math.max(reference,start));d.setHours(12,0,0,0);const target=DAY_NAMES.indexOf(item.day);d.setDate(d.getDate()+((target-d.getDay()+7)%7));while(d<=end){if(occursOn(item,d))return d;d.setDate(d.getDate()+7)}return null}
function occursOn(item,date){date=localDate(localISODate(date));if(item.type!=='class')return item.date===localISODate(date);const start=localDate(state.semester.start),end=localDate(state.semester.end);if(date<start||date>end||DAY_NAMES[date.getDay()]!==item.day||isRecess(date))return false;const week=teachingWeek(date),weeks=parseTeachingWeeks(item.weeks);return !weeks.length||weeks.includes(week)}
function render(){if(AcademicRecords.rollover(state)){focusTerm();storage.save(state); }renderChrome();renderToday();renderTodos();renderAssignments();renderSchedule();renderCalendar();renderSettings();if($('#dayOverviewDialog')?.open)renderDayOverview();window.renderLocations?.();window.renderAcademic?.();scheduleReminders()}
function renderChrome(){const d=new Date(),week=teachingWeek(d);$('#eyebrow').textContent=d.toLocaleDateString('en-SG',{weekday:'long',day:'numeric',month:'long'}).toUpperCase();$('#dateDay').textContent=d.getDate();$('#dateMonth').textContent=d.toLocaleString('en',{month:'short'}).toUpperCase();$('#semesterLabel').textContent=state.semester.name;const p=Math.max(0,Math.min(100,(d-localDate(state.semester.start))/(localDate(state.semester.end)-localDate(state.semester.start))*100));$('#semesterProgress').style.width=p+'%';$('#weekLabel').textContent=week===null?'Recess week':week>0?`Teaching week ${week}`:'Before semester';$('#heroWeek').textContent=week===null||week===0?'—':week;$('#assignmentBadge').textContent=state.items.filter(i=>i.type==='assignment'&&localDate(i.date)>=new Date().setHours(0,0,0,0)).length}
function renderToday(){const d=new Date(),all=state.items.filter(i=>occursOn(i,d)).sort((a,b)=>(a.startTime||a.endTime||'').localeCompare(b.startTime||b.endTime||'')),items=all.filter(i=>i.type!=='todo'),openTasks=all.filter(i=>i.type==='todo'&&!i.completed).length,classes=items.filter(i=>i.type==='class').length,other=items.length-classes;$('#timelineTitle').textContent=d.toLocaleDateString('en',{weekday:'long'});$('#heroSummary').textContent=items.length||openTasks?`${classes} class${classes===1?'':'es'}, ${other} other plan${other===1?'':'s'} and ${openTasks} task${openTasks===1?'':'s'} left today.`:'A clear day — make it yours.';$('#timeline').innerHTML=items.length?items.map(i=>`<div class="timeline-item" data-id="${esc(i.id)}"><time>${formatTime(i.startTime||i.endTime)}</time><i class="dot ${esc(i.type)}"></i><div><strong>${esc(i.title)}</strong><small>${esc(i.module||labelType(i.type))}${i.location?' · '+esc(i.location):''}</small></div>${i.location?`<button class="location-button" data-location="${esc(i.location)}">Find room ⌖</button>`:''}</div>`).join(''):'<div class="empty">Nothing scheduled today. Your checklist is just below.</div>';const deadlines=state.items.filter(i=>i.type==='assignment'&&localDate(i.date)>=new Date().setHours(0,0,0,0)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,4);$('#deadlineList').innerHTML=deadlines.length?deadlines.map(i=>`<div class="deadline" data-id="${esc(i.id)}"><div class="deadline-top"><strong>${esc(i.title)}</strong><span class="due">${relativeDate(i.date)}</span></div><small>${esc(i.module||'Assignment')} · ${localDate(i.date).toLocaleDateString('en-SG',{day:'numeric',month:'short'})}</small></div>`).join(''):'<div class="empty">No upcoming deadlines.</div>'}
function renderAssignments(){const items=state.items.filter(i=>i.type==='assignment').sort((a,b)=>a.date.localeCompare(b.date));$('#assignmentList').innerHTML=items.length?items.map(i=>`<article class="assignment-card" data-id="${esc(i.id)}"><span class="module">${esc(i.module||'GENERAL')}</span><h3>${esc(i.title)}</h3><footer><span>${localDate(i.date).toLocaleDateString('en-SG',{weekday:'short',day:'numeric',month:'short'})}</span><span>${formatTime(i.endTime)}</span></footer></article>`).join(''):'<div class="empty panel">No assignments yet.</div>'}
function todoDateLabel(item){const today=localDate(todayISO()),date=localDate(item.date),days=Math.round((date-today)/86400000);if(days===0)return'Today';if(days===1)return'Tomorrow';if(days===-1)return'Yesterday';if(days<0)return`${Math.abs(days)} days overdue`;return date.toLocaleDateString('en-SG',{weekday:'short',day:'numeric',month:'short'})}
function todoCheckButton(item,small=false){return `<button class="todo-check${small?' small':''}" type="button" data-todo-toggle="${esc(item.id)}" aria-label="${item.completed?'Mark task incomplete':'Complete task'}"><span>✓</span></button>`}
function todoMarkup(item,compact=false){const overdue=!item.completed&&item.date<todayISO();return `<article class="todo-item ${item.completed?'completed':''} ${overdue?'overdue':''} ${compact?'compact':''}" data-id="${esc(item.id)}" data-todo-id="${esc(item.id)}">${todoCheckButton(item)}<div class="todo-copy"><strong class="todo-title">${esc(item.title)}</strong><small class="${overdue?'todo-date-overdue':''}">${esc(todoDateLabel(item))}${item.module?' · '+esc(item.module):''}</small></div><button class="todo-remove" type="button" data-todo-delete="${esc(item.id)}" aria-label="Delete task">×</button><i class="todo-celebration"></i></article>`}
function renderTodos(){const all=state.items.filter(i=>i.type==='todo').sort((a,b)=>(a.completed-b.completed)||a.date.localeCompare(b.date)||a.title.localeCompare(b.title)),today=todayISO(),filtered=all.filter(i=>todoFilter==='open'?!i.completed:todoFilter==='today'?i.date===today:todoFilter==='completed'?i.completed:true),open=all.filter(i=>!i.completed).length,done=all.length-open,list=$('#todoList'),preview=$('#todayTodoList');if(list)list.innerHTML=filtered.length?filtered.map(i=>todoMarkup(i)).join(''):`<div class="todo-empty">${todoFilter==='completed'?'No completed tasks yet. Your first satisfying check is waiting.':todoFilter==='today'?'Nothing on today’s checklist.':'Your checklist is clear. Add one small task above.'}</div>`;if(preview){const todayItems=all.filter(i=>i.date===today||(!i.completed&&i.date<today)).slice(0,6);preview.innerHTML=todayItems.length?todayItems.map(i=>todoMarkup(i,true)).join(''):'<div class="empty">Nothing on today’s checklist. Enjoy the breathing room.</div>'}if($('#todoBadge'))$('#todoBadge').textContent=open;if($('#todoProgressText'))$('#todoProgressText').textContent=all.length?`${done} completed · ${open} still open`:'Add your first task for today.';if($('#clearCompletedTodos'))$('#clearCompletedTodos').hidden=!done;if($('#todoDate')&&!$('#todoDate').value)$('#todoDate').value=today;$$('[data-todo-filter]').forEach(button=>button.classList.toggle('active',button.dataset.todoFilter===todoFilter))}
function addTodo(title,date){state.items.push({id:uid(),type:'todo',title:title.trim(),date,completed:false,completedAt:'',reminder:0});storage.save(state);render();toast('Task added to your checklist')}
function toggleTodo(id){const item=state.items.find(i=>i.id===id&&i.type==='todo');if(!item)return;if(item.completed){item.completed=false;item.completedAt='';storage.save(state);render();toast('Task moved back to open');return}$$(`[data-todo-id="${id}"]`).forEach(row=>{row.classList.add('completing');row.querySelector('.todo-check')?.setAttribute('disabled','')});setTimeout(()=>{item.completed=true;item.completedAt=new Date().toISOString();storage.save(state);render();toast('Nice work — task completed')},460)}
function deleteTodo(id){const item=state.items.find(i=>i.id===id&&i.type==='todo');if(!item)return;if(!confirm(`Delete “${item.title}” from your checklist?`))return;state.items=state.items.filter(i=>i.id!==id);storage.save(state);render();toast('Task removed')}
function datePlus(date,days){const next=new Date(date);next.setDate(next.getDate()+days);next.setHours(12,0,0,0);return next}
function scheduleWeekDates(date){const monday=datePlus(date,-((date.getDay()+6)%7));return Array.from({length:7},(_,index)=>datePlus(monday,index))}
function setScheduleFocus(date){scheduleFocusDate=new Date(date);scheduleFocusDate.setHours(12,0,0,0);renderSchedule()}
function renderSchedule(){
  const date=new Date(scheduleFocusDate),iso=localISODate(date),week=teachingWeek(date),isToday=iso===todayISO(),semesterEnd=localDate(state.semester.end);
  $('#scheduleDayTitle').textContent=isToday?`Today · ${DAY_NAMES[date.getDay()]}`:DAY_NAMES[date.getDay()];
  $('#scheduleDateLabel').textContent=date.toLocaleDateString('en-SG',{day:'numeric',month:'long',year:'numeric'});
  $('#scheduleWeekLabel').textContent=week===null?'RECESS WEEK':week>0&&date<=semesterEnd?`TEACHING WEEK ${week}`:date<localDate(state.semester.start)?'BEFORE SEMESTER':'AFTER SEMESTER';
  $('#scheduleWeekStrip').innerHTML=scheduleWeekDates(date).map(day=>{const dayIso=localISODate(day),count=state.items.filter(item=>item.type==='class'&&occursOn(item,day)).length;return `<button class="schedule-day-chip ${dayIso===iso?'active':''} ${dayIso===todayISO()?'today':''}" type="button" data-schedule-date="${dayIso}" aria-pressed="${dayIso===iso}"><small>${DAY_NAMES[day.getDay()].slice(0,3)}</small><b>${day.getDate()}</b>${count?`<i>${count}</i>`:'<span>—</span>'}</button>`}).join('');
  const items=state.items.filter(item=>item.type==='class'&&occursOn(item,date)).sort((a,b)=>(a.startTime||'').localeCompare(b.startTime||''));
  const empty=week===null?'Recess week — no recurring classes are scheduled.':date<localDate(state.semester.start)||date>semesterEnd?'This date is outside your teaching semester.':'No classes run on this date.';
  $('#scheduleList').innerHTML=items.map(item=>`<div class="schedule-row" data-id="${esc(item.id)}"><strong>${esc(item.module||'CLASS')}</strong><div><strong>${formatTime(item.startTime)}</strong><small>${formatTime(item.endTime)}</small></div><div><strong>${esc(item.title)}</strong><small>${esc(item.location||'Location not set')} · ${esc(formatTeachingWeeks(item.weeks))} · ${esc(item.reminder)} min reminder</small></div>${item.location?`<button class="location-button" data-location="${esc(item.location)}">Find room ⌖</button>`:'<span></span>'}</div>`).join('')||`<div class="empty panel schedule-empty"><b>${esc(DAY_NAMES[date.getDay()])}</b><span>${esc(empty)}</span></div>`;
}
function openScheduleInCalendar(){calendarDate=new Date(scheduleFocusDate);renderCalendar();switchView('calendar');openDayOverview(localISODate(scheduleFocusDate))}
function renderCalendar(){const y=calendarDate.getFullYear(),m=calendarDate.getMonth();$('#calendarMonthTitle').textContent=calendarDate.toLocaleDateString('en',{month:'long',year:'numeric'});const first=new Date(y,m,1),offset=(first.getDay()+6)%7,start=new Date(y,m,1-offset);let html='';for(let n=0;n<42;n++){const d=new Date(start);d.setDate(start.getDate()+n);const items=state.items.filter(i=>occursOn(i,d)).sort((a,b)=>(a.startTime||a.endTime||'').localeCompare(b.startTime||b.endTime||''));html+=`<div class="calendar-day ${d.getMonth()!==m?'muted':''} ${sameDate(d,new Date())?'today':''} ${items.length?'has-events':'no-events'}" data-date="${localISODate(d)}"><div class="calendar-date"><span class="day-number">${d.getDate()}</span><span class="mobile-date-label">${d.toLocaleDateString('en',{weekday:'short',month:'short'})}</span></div><div class="day-events">${items.slice(0,4).map(i=>`<div class="calendar-event ${esc(i.type)} ${i.type==='todo'&&i.completed?'completed':''}" data-id="${esc(i.id)}"><b>${esc(i.module||labelType(i.type))}</b><span>${i.startTime?formatTime(i.startTime)+' · ':''}${esc(i.title)}</span></div>`).join('')}${items.length>4?`<small class="more-events">+${items.length-4} more</small>`:''}</div></div>`}$('#calendarGrid').innerHTML=html}
function dayItems(iso){const date=localDate(iso);return state.items.filter(i=>occursOn(i,date)).sort((a,b)=>(a.startTime||a.endTime||'').localeCompare(b.startTime||b.endTime||''))}
function dayItemTime(item){const start=formatTime(item.startTime||item.endTime);if(item.startTime&&item.endTime)return `${start}–${formatTime(item.endTime)}`;return start||'Any time'}
function renderDayOverview(){if(!selectedCalendarDay)return;const date=localDate(selectedCalendarDay),items=dayItems(selectedCalendarDay),classes=items.filter(i=>i.type==='class').length,other=items.length-classes;const rows=items.map(item=>{const details=[item.module||labelType(item.type),item.location,item.type==='class'?formatTeachingWeeks(item.weeks):''].filter(Boolean).map(esc).join(' · '),main=item.type==='class'?`<button class="day-agenda-item-main is-course" type="button" data-day-edit="${esc(item.id)}"><strong>${esc(item.title)}</strong><small>${details}</small><span class="day-course-hint">Tap course to edit</span></button>`:item.type==='todo'?`<div class="day-agenda-item-main day-todo-main">${todoCheckButton(item,true)}<div><strong class="todo-title">${esc(item.title)}</strong><small>${details}</small></div></div>`:`<div class="day-agenda-item-main"><strong>${esc(item.title)}</strong><small>${details}</small></div>`,actions=dayEditMode?`<div class="day-item-actions"><button class="secondary" type="button" data-day-edit="${esc(item.id)}">Edit</button><button class="danger" type="button" data-day-remove="${esc(item.id)}">Remove</button></div>`:'';return `<article class="day-agenda-item ${item.type==='todo'&&item.completed?'todo-complete':''}"><time>${dayItemTime(item)}</time><i class="dot ${esc(item.type)}"></i>${main}${actions}</article>`}).join('');$('#dayOverviewContent').innerHTML=`<div class="day-overview-head"><div><p class="kicker">DAY OVERVIEW</p><h2>${date.toLocaleDateString('en-SG',{weekday:'long',day:'numeric',month:'long'})}</h2></div><div class="day-overview-head-actions"><div class="day-overview-date-nav"><button class="secondary" type="button" data-day-shift="-1" aria-label="Previous day">‹</button><button class="secondary" type="button" data-day-shift="1" aria-label="Next day">›</button></div><button class="secondary" type="button" data-day-toggle-edit>${dayEditMode?'Done':'Edit day'}</button><button class="close" type="button" data-day-close aria-label="Close day overview">×</button></div></div><div class="day-overview-summary"><span>${classes} class${classes===1?'':'es'}</span><span>${other} other plan${other===1?'':'s'}</span></div>${dayEditMode?'<div class="day-overview-edit-note">Edit mode is on. You can add, change or remove items from this day.</div>':''}<div class="day-agenda">${rows||'<div class="day-overview-empty">Nothing planned for this day.</div>'}</div><div class="day-overview-footer"><button class="secondary" type="button" data-day-close>Close</button>${dayEditMode?'<button class="primary" type="button" data-day-add>＋ Add to this day</button>':'<button class="primary" type="button" data-day-toggle-edit>Edit day</button>'}</div>`}
function shiftDayOverview(days){if(!selectedCalendarDay)return;const next=datePlus(localDate(selectedCalendarDay),days);selectedCalendarDay=localISODate(next);calendarDate=new Date(next);renderCalendar();renderDayOverview()}
function openDayOverview(iso){selectedCalendarDay=iso;dayEditMode=false;renderDayOverview();$('#dayOverviewDialog').showModal()}
function closeDayOverview(){const dialog=$('#dayOverviewDialog');if(dialog.open)dialog.close()}
function editDayItem(id){const item=state.items.find(i=>i.id===id);if(!item)return;closeDayOverview();openDialog(item)}
function removeDayItem(id){const item=state.items.find(i=>i.id===id);if(!item)return;const scope=item.type==='class'?'This removes the recurring course from the full timetable.':'This removes the item from your planner.';if(!confirm(`Remove “${item.title}”? ${scope}`))return;state.items=state.items.filter(i=>i.id!==id);storage.save(state);render();renderDayOverview();toast(item.type==='class'?'Course removed from the timetable':'Item removed from this day')}
function setAuthMode(mode){$$('[data-auth-mode]').forEach(button=>button.classList.toggle('active',button.dataset.authMode===mode));if($('#syncSignInForm'))$('#syncSignInForm').hidden=mode!=='signin';if($('#syncSignUpForm'))$('#syncSignUpForm').hidden=mode!=='signup'}
function openPasswordReset(email=''){const dialog=$('#passwordResetDialog');$('#passwordResetRequestForm').hidden=false;$('#passwordUpdateForm').hidden=true;$('#passwordResetEmail').value=email;if(!dialog.open)dialog.showModal()}
function showPasswordUpdate(){const dialog=$('#passwordResetDialog');$('#passwordResetRequestForm').hidden=true;$('#passwordUpdateForm').hidden=false;if(!dialog.open)dialog.showModal()}
function closePasswordReset(){const dialog=$('#passwordResetDialog');if(dialog?.open)dialog.close()}
function renderSettings(){const history=state.academic?.timetableHistory||[],last=history.at(-1),restore=$('#restoreArchivedClasses');if(restore){restore.hidden=!last?.classes?.length||state.items.some(i=>i.type==='class');$('#termDateNote').textContent=state.semester.provisional?'Dates are provisional; verify against NTU’s published calendar.':history.length?`${history.length} previous timetable(s) preserved in your planner backup.`:'';}const f=$('#semesterForm');for(const k of ['name','start','end','recessStart','recessEnd'])f.elements[k].value=state.semester[k]||'';if($('#aiAccessStatus'))$('#aiAccessStatus').textContent=hasGoogleIdentity(syncEngine.user)?'Premium reader ready: 2 scans per day and 10 per month. Owner-granted credits are used only after the included allowance.':syncEngine.user?'This account can sync, but premium scanning requires Google sign-in. The free on-device reader remains available.':'Continue with Google to unlock premium AI scanning and cloud sync. Guests can still use the free on-device reader.';renderSyncUI()}
function switchView(view){$$('.view').forEach(v=>v.classList.toggle('active',v.id===view+'View'));$$('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.view===view));$('#pageTitle').textContent={today:'Good evening 👋',inbox:'Your smart inbox',calendar:'Your semester',todos:'Small wins',assignments:'Stay ahead',schedule:'Weekly rhythm',degree:'Your academic journey',modules:'Explore what fits',planner:'Build a better semester',exams:'Know what is ahead',locations:'Find your way',admin:'Operate responsibly',settings:'Make it yours'}[view];if(view==='locations')window.renderLocations?.();if(view==='inbox')window.openSmartInbox?.();if(['degree','modules','planner','exams','admin'].includes(view))window.renderAcademic?.();if(view==='todos')$('#todoTitle')?.focus();$('.sidebar').classList.remove('open')}
function weekdayFromDate(date){return date?DAY_NAMES[localDate(date).getDay()]:''}
function syncItemFormFields(){const f=$('#itemForm'),isClass=f.elements.type.value==='class',weekday=weekdayFromDate(f.elements.date.value);$('#classWeeksField').hidden=!isClass;$('#itemDayField').hidden=!isClass;$('#dateDayRow').classList.toggle('single-field',!isClass);$('#itemDayPreview').hidden=isClass;if(!isClass&&weekday){f.elements.day.value=weekday;$('#itemDayPreview').innerHTML=`This date is a <strong>${weekday}</strong>.`}}
function ensureClassWeeksField(){const f=$('#itemForm');if(f.elements.weeks)return;const dateLabel=f.elements.date.closest('label'),dayLabel=f.elements.day.closest('label'),row=dateLabel.parentElement;row.id='dateDayRow';dateLabel.id='itemDateField';dayLabel.id='itemDayField';const preview=document.createElement('small');preview.id='itemDayPreview';dateLabel.append(preview);const label=document.createElement('label');label.id='classWeeksField';label.innerHTML='Teaching weeks <input name="weeks" placeholder="e.g. 2-6, 8-12 (blank = every week)">';f.elements.reminder.closest('label').before(label);f.elements.type.addEventListener('change',syncItemFormFields);f.elements.date.addEventListener('change',syncItemFormFields);f.elements.date.addEventListener('input',syncItemFormFields)}
function openDialog(item={},preset){const f=$('#itemForm');ensureClassWeeksField();f.reset();f.elements.id.value=item.id||'';f.elements.type.value=item.type||preset||'event';f.elements.title.value=item.title||'';f.elements.module.value=item.module||'';f.elements.date.value=item.date||todayISO();f.elements.day.value=item.day||weekdayFromDate(f.elements.date.value)||DAY_NAMES[new Date().getDay()];f.elements.startTime.value=item.startTime||'';f.elements.endTime.value=item.endTime||'';f.elements.location.value=item.location||'';f.elements.weeks.value=parseTeachingWeeks(item.weeks).join(',');f.elements.reminder.value=String(item.reminder??30);syncItemFormFields();$('#dialogTitle').textContent=item.id?'Edit item':'Add item';$('#deleteItem').style.visibility=item.id?'visible':'hidden';$('#itemDialog').showModal()}
function saveForm(){const f=$('#itemForm'),data=Object.fromEntries(new FormData(f));data.type=data.type.trim().toLowerCase();data.day=data.type==='class'?data.day:weekdayFromDate(data.date);data.reminder=+data.reminder;data.weeks=data.type==='class'?parseTeachingWeeks(data.weeks):[];const idx=state.items.findIndex(i=>i.id===data.id),isNew=idx<0;if(idx>=0){const previous=state.items[idx];state.items[idx]={...previous,...data};if(data.type!=='class'||AcademicRecords.moduleCode(previous.module)!==AcademicRecords.moduleCode(data.module))delete state.items[idx].au;if(data.type==='todo'){state.items[idx].completed=previous.completed||false;state.items[idx].completedAt=previous.completedAt||''}else{delete state.items[idx].completed;delete state.items[idx].completedAt}}else{data.id=uid();if(data.type==='todo'){data.completed=false;data.completedAt=''}state.items.push(data)}storage.save(state);render();if(isNew&&data.type==='assignment')switchView('assignments');toast(data.type==='assignment'?'Assignment saved in Assignments':'Saved to your planner')}
function deleteCurrent(){const id=$('#itemForm').elements.id.value;if(!id)return;state.items=state.items.filter(i=>i.id!==id);storage.save(state);$('#itemDialog').close();render();toast('Item deleted')}
function getNavigationUrl(location){const OMNIBUS_DEEP_LINK_TEMPLATE=null;if(OMNIBUS_DEEP_LINK_TEMPLATE)return OMNIBUS_DEEP_LINK_TEMPLATE.replace('{destination}',encodeURIComponent(location));return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(location+', Nanyang Technological University, Singapore')}`}
function navigate(location){if(window.openVenueGuide)return window.openVenueGuide(location);window.open(getNavigationUrl(location),'_blank','noopener');toast('Opening map directions. Omnibus deep link is not officially configured.')}
const NOTIFICATION_PREF_KEY='ntu-planner-notifications-v2',NOTIFICATION_LOG_KEY='ntu-planner-notification-log-v2',REMINDER_CATCHUP_MS=20*60000,REMINDER_LOOKAHEAD_MS=24*3600000;
const notificationTimers=new Map();
function reminderItems(){const exams=(state.academic?.personalExams||[]).map(exam=>({...exam,id:`exam-${exam.id}`,type:'exam',location:exam.venue||exam.location||'',reminder:Number(exam.reminder??1440)}));return[...state.items,...exams].filter(item=>!(item.type==='todo'&&item.completed))}
function reminderEventAt(item,date){const time=item.startTime||item.endTime||'09:00';return new Date(`${date}T${time}:00`)}
function reminderCandidates(now=new Date(),lookAhead=REMINDER_LOOKAHEAD_MS,catchup=REMINDER_CATCHUP_MS){
  const minimum=now.getTime()-catchup,maximum=now.getTime()+lookAhead,candidates=[];
  for(const item of reminderItems()){
    const reminder=Math.max(0,Number(item.reminder)||0),offset=reminder*60000,dates=[];
    if(item.type==='class'){
      const first=localDate(localISODate(new Date(minimum+offset))),last=localDate(localISODate(new Date(maximum+offset))),semesterStart=localDate(state.semester.start),semesterEnd=localDate(state.semester.end);
      for(let date=new Date(Math.max(first,semesterStart));date<=last&&date<=semesterEnd;date=datePlus(date,1))if(occursOn(item,date))dates.push(localISODate(date));
    }else if(item.date)dates.push(item.date);
    for(const date of dates){const eventAt=reminderEventAt(item,date),remindAt=new Date(eventAt.getTime()-offset),time=remindAt.getTime();if(time<minimum||time>maximum)continue;candidates.push({item,date,eventAt,remindAt,reminder,key:`${esc(item.type)}:${esc(item.id)}:${date}:${reminder}`})}
  }
  return candidates.sort((a,b)=>a.remindAt-b.remindAt)
}
function notificationLog(){try{return JSON.parse(localStorage.getItem(NOTIFICATION_LOG_KEY)||'{}')}catch{return{}}}
function notificationWasSent(key){return!!notificationLog()[key]}
function rememberNotification(key){const log=notificationLog(),cutoff=Date.now()-35*86400000;for(const [entry,time] of Object.entries(log))if(Number(time)<cutoff)delete log[entry];log[key]=Date.now();localStorage.setItem(NOTIFICATION_LOG_KEY,JSON.stringify(log))}
function notificationBody(candidate){const item=candidate.item,parts=[item.module||labelType(item.type),candidate.eventAt.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})];if(item.location)parts.push(item.location);return parts.join(' · ')}
function isStandaloneApp(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}
function isIOSDevice(){return /iphone|ipad|ipod/i.test(navigator.userAgent)}
const notificationEngine={
  interval:null,
  enabled(){return 'Notification'in window&&Notification.permission==='granted'&&localStorage.getItem(NOTIFICATION_PREF_KEY)!=='off'},
  async show(title,options={}){if(!this.enabled())return false;try{const registration=await Promise.race([navigator.serviceWorker?.ready,new Promise(resolve=>setTimeout(()=>resolve(null),5000))]);if(registration?.showNotification)await registration.showNotification(title,options);else new Notification(title,options);return true}catch(error){console.warn('Notification could not be displayed',error);return false}},
  async fire(candidate){if(notificationWasSent(candidate.key))return;const shown=await this.show(candidate.item.title||labelType(candidate.item.type),{body:notificationBody(candidate),tag:`ntu-${candidate.key}`,data:{url:`./?from-notification=1&date=${candidate.date}`}});if(shown){rememberNotification(candidate.key);this.updateUI()}},
  schedule(){for(const timer of notificationTimers.values())clearTimeout(timer);notificationTimers.clear();this.updateUI();if(!this.enabled())return;const now=new Date();for(const candidate of reminderCandidates(now)){if(notificationWasSent(candidate.key))continue;const delay=candidate.remindAt-now;if(delay<=0){this.fire(candidate);continue}const timer=setTimeout(()=>{notificationTimers.delete(candidate.key);this.fire(candidate)},delay);notificationTimers.set(candidate.key,timer)}},
  async enable(){if(!('Notification'in window)||!('serviceWorker'in navigator)){toast('This browser does not support app notifications');this.updateUI();return false}if(isIOSDevice()&&!isStandaloneApp()){toast('On iPhone, add NTU Planner to your Home Screen first');this.updateUI('Install the planner from Safari’s Share menu, then open the Home Screen app and try again.');return false}const permission=await Notification.requestPermission();if(permission!=='granted'){toast(permission==='denied'?'Notifications are blocked in this phone’s settings':'Notification permission was not granted');this.updateUI();return false}localStorage.setItem(NOTIFICATION_PREF_KEY,'on');const shown=await this.show('NTU Planner reminders are ready',{body:'Your test worked. Keep notification permission enabled for this app.',tag:'ntu-planner-test',data:{url:'./?from-notification=1'}});toast(shown?'Test notification sent':'Permission is on, but the test notification could not be displayed');this.schedule();return shown},
  async test(){if(!this.enabled())return this.enable();const shown=await this.show('NTU Planner test reminder',{body:'Notifications are enabled on this device.',tag:`ntu-planner-test-${Date.now()}`,data:{url:'./?from-notification=1'}});toast(shown?'Test notification sent':'The test notification could not be displayed')},
  updateUI(override=''){const title=$('#notificationStatusTitle'),detail=$('#notificationStatusDetail'),light=$('#notificationStatusLight'),enable=$('#enableNotifications'),test=$('#testNotification');if(!title||!detail)return;light.className='';if(!('Notification'in window)||!('serviceWorker'in navigator)){title.textContent='Notifications are not supported here';detail.textContent='Use the phone-calendar alarm export below for reliable reminders.';light.classList.add('blocked');enable.disabled=true;test.disabled=true;return}if(isIOSDevice()&&!isStandaloneApp()){title.textContent='Install on the Home Screen first';detail.textContent=override||'On iPhone, open this page in Safari, tap Share, choose Add to Home Screen, then open the installed app.';light.classList.add('blocked');enable.textContent='Install first';test.disabled=true;return}if(Notification.permission==='denied'){title.textContent='Notifications are blocked';detail.textContent='Open this app’s notification settings on your phone and allow notifications, then return here.';light.classList.add('blocked');enable.textContent='Permission blocked';enable.disabled=true;test.disabled=true;return}if(this.enabled()){const next=reminderCandidates(new Date(),45*86400000,0).find(candidate=>!notificationWasSent(candidate.key));title.textContent='Reminders are enabled on this device';detail.textContent=next?`Next alert: ${next.item.title} · ${next.remindAt.toLocaleString('en-SG',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'No upcoming reminder is currently scheduled.';light.classList.add('ready');enable.textContent='Reminders enabled';enable.disabled=false;test.disabled=false}else{title.textContent='Reminders are not enabled yet';detail.textContent=override||'Enable them, then use Send test before relying on this phone.';enable.textContent='Enable reminders';enable.disabled=false;test.disabled=false}if($('#notificationDot'))$('#notificationDot').style.display=this.enabled()?'block':'none'},
  start(){if(this.interval)return;this.interval=setInterval(()=>this.schedule(),60000);window.addEventListener('focus',()=>this.schedule());document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.schedule()});this.schedule()}
};
function scheduleReminders(){notificationEngine.schedule()}
function openNotificationDestination(){const url=new URL(location.href),date=url.searchParams.get('date');if(url.searchParams.get('from-notification')!=='1')return;if(/^\d{4}-\d{2}-\d{2}$/.test(date||'')){calendarDate=localDate(date);switchView('calendar');setTimeout(()=>openDayOverview(date),120)}else switchView('today');url.searchParams.delete('from-notification');url.searchParams.delete('date');history.replaceState({},'',`${url.pathname}${url.search}${url.hash}`)}
function relativeDate(iso){const days=Math.ceil((localDate(iso)-new Date().setHours(0,0,0,0))/86400000);return days===0?'TODAY':days===1?'TOMORROW':`IN ${days} DAYS`}
function labelType(t){return({event:'Personal event',study:'Study block',todo:'To-do',assignment:'Assignment',class:'Class'})[t]||t}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500)}
function openPhotoImport(){selectedTimetablePhotos=[];extractedTimetableClasses=[];const aiReady=location.protocol!=='file:'&&!!syncEngine.user;$('#photoImportDialog .kicker').textContent=aiReady?'PREMIUM AI TIMETABLE READER':'REGISTRATION TABLE READER';$('#photoImportDialog .dialog-head h2').textContent='Import registration timetable';$('#photoDropZone strong').textContent='Choose 1–3 registration-table photos';$('#photoDropZone small').textContent='Use clear, upright screenshots and keep every required table column visible';$('#photoImportDialog .review-help').textContent='Each session row is checked for its inherited course, class type/group, exact venue, time, and Remark week rule.';$('#timetablePhoto').value='';$('#photoDropZone').hidden=false;$('#photoPreviewWrap').hidden=true;$('#extractedSection').hidden=true;$('#ocrProgress').hidden=true;$('#analysePhoto').disabled=true;$('#ocrStatus').textContent=aiReady?'Premium AI reader ready. You have 2 scans per day and 10 per month, plus any owner-granted credits.':'Sign in for the premium reader. Guests can continue with the free on-device reader.';$$('.import-step').forEach((s,i)=>s.classList.toggle('active',i===0));$('#photoImportDialog').showModal()}
function closePhotoImport(){$('#photoImportDialog').close()}
function renderPhotoSelection(){const holder=$('#photoPreviews');holder.innerHTML='';selectedTimetablePhotos.forEach((file,index)=>{const url=URL.createObjectURL(file),thumb=document.createElement('div'),image=document.createElement('img'),number=document.createElement('b'),remove=document.createElement('button');thumb.className='photo-thumb';image.alt=`Timetable photo ${index+1}`;image.src=url;image.onload=()=>URL.revokeObjectURL(url);number.textContent=index+1;remove.type='button';remove.className='remove-photo';remove.dataset.photoIndex=index;remove.setAttribute('aria-label',`Remove photo ${index+1}`);remove.textContent='×';thumb.append(image,number,remove);holder.appendChild(thumb)});const count=selectedTimetablePhotos.length;$('#photoName').textContent=`${count} of 3 photos selected`;$('#photoDropZone').hidden=count>0;$('#photoPreviewWrap').hidden=!count;$('#analysePhoto').disabled=!count;$('#changePhoto').hidden=count>=3;$('#changePhoto').textContent=count===2?'＋ Add final photo':'＋ Add another photo';$('#extractedSection').hidden=true;$('#ocrStatus').textContent=count?`Ready to read ${count} photo${count===1?'':'s'} in order. ${3-count?`You can add ${3-count} more.`:''}`:'Choose up to three clear screenshots to begin.'}
function chooseTimetablePhotos(files){const incoming=[...files].filter(file=>file.type.startsWith('image/'));if(!incoming.length)return toast('Please choose at least one image');const keys=new Set(selectedTimetablePhotos.map(file=>`${file.name}|${file.size}|${file.lastModified}`));for(const file of incoming){const key=`${file.name}|${file.size}|${file.lastModified}`;if(!keys.has(key)&&selectedTimetablePhotos.length<3){selectedTimetablePhotos.push(file);keys.add(key)}}if(selectedTimetablePhotos.length===3&&incoming.length>3)toast('The maximum is three timetable photos');$('#timetablePhoto').value='';renderPhotoSelection()}
function loadTesseract(){if(window.Tesseract)return Promise.resolve();return new Promise((resolve,reject)=>{const old=$('#tesseractLoader');if(old){old.addEventListener('load',resolve,{once:true});old.addEventListener('error',reject,{once:true});return}const script=document.createElement('script');script.id='tesseractLoader';script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';script.onload=resolve;script.onerror=()=>reject(new Error('Photo reader could not load'));document.head.appendChild(script)})}
function normalizeTime(value,meridiem=''){let v=value.replace('.',':').replace(/\s/g,'');let h,m;if(v.includes(':'))[h,m]=v.split(':');else{v=v.padStart(4,'0');h=v.slice(0,-2);m=v.slice(-2)}h=+h;m=+m;if(/PM/i.test(meridiem)&&h<12)h+=12;if(/AM/i.test(meridiem)&&h===12)h=0;if(h>23||m>59)return'';return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`}
function cleanOCR(value=''){return value.toUpperCase().replace(/[^A-Z0-9+&/\-]/g,'')}
function extractModuleCode(value=''){const compact=cleanOCR(value),variants=[compact];if(/^I[A-Z]{2}[0-9ILOQSB]{4}[A-Z]?$/.test(compact))variants.push(compact.slice(1));for(const variant of variants){const match=variant.match(/^([A-Z]{2})([0-9ILOQSB]{4})[A-Z]?$/);if(match){const digits=match[2].replace(/[OQD]/g,'0').replace(/[IL]/g,'1').replace(/S/g,'5').replace(/B/g,'8');if(/^\d{4}$/.test(digits))return match[1]+digits}}const single=compact.match(/^C([0OQ]{3}[1-9])$/);return single?'CC'+single[1].replace(/[OQ]/g,'0'):''}
function dayFromText(value=''){const letters=value.toUpperCase().replace(/[^A-Z]/g,''),map={MON:'Monday',TUE:'Tuesday',WED:'Wednesday',THU:'Thursday',FRI:'Friday',SAT:'Saturday',SUN:'Sunday'};for(const [key,day] of Object.entries(map))if(letters.includes(key))return day;return''}
function flattenOCRWords(blocks=[]){const words=[];(blocks||[]).forEach(block=>(block.paragraphs||[]).forEach(paragraph=>(paragraph.lines||[]).forEach(line=>(line.words||[]).forEach(word=>{const box=word.bbox||{};if(word.text&&Number.isFinite(box.x0)&&Number.isFinite(box.y0))words.push({text:word.text.trim(),x:(box.x0+box.x1)/2,y:(box.y0+box.y1)/2,x0:box.x0,x1:box.x1,y0:box.y0,y1:box.y1})}))));return words}
function imageDimensions(file){return new Promise((resolve,reject)=>{const image=new Image(),url=URL.createObjectURL(file);image.onload=()=>{resolve({width:image.naturalWidth,height:image.naturalHeight});URL.revokeObjectURL(url)};image.onerror=()=>{reject(new Error('Image could not be opened'));URL.revokeObjectURL(url)};image.src=url})}
function numericTime(value){let digits=value.toUpperCase().replace(/[OQD]/g,'0').replace(/[IL]/g,'1').replace(/S/g,'5').replace(/B/g,'8').replace(/\D/g,'');if(digits.length>4)digits=digits.slice(-4);digits=digits.padStart(4,'0');const h=+digits.slice(0,2),m=+digits.slice(2);return h<24&&m<60?`${digits.slice(0,2)}:${digits.slice(2)}`:''}
function extractTimeRange(value=''){const chunks=(value.toUpperCase().match(/[0-9OQDILSB]{3,10}/g)||[]).filter(chunk=>(chunk.match(/\d/g)||[]).length>=3),times=[],minutes=time=>+time.slice(0,2)*60+ +time.slice(3),add=time=>{if(time&&minutes(time)>=420&&minutes(time)<=1380)times.push(time)};for(const chunk of chunks){const digits=chunk.replace(/[OQD]/g,'0').replace(/[IL]/g,'1').replace(/S/g,'5').replace(/B/g,'8');if(digits.length>=8){add(numericTime(digits.slice(0,4)));add(numericTime(digits.slice(-4)))}else add(numericTime(digits));if(times.length>=2)break}if(times.length<2)return null;const start=minutes(times[0]),end=minutes(times[1]),duration=end-start;if(duration<40||duration>240)return null;return{startTime:times[0],endTime:times[1]}}
function sortReading(words){return [...words].sort((a,b)=>Math.abs(a.y-b.y)>8?a.y-b.y:a.x-b.x)}
function wordsText(words){return sortReading(words).map(word=>word.text).join(' ').replace(/\s+/g,' ').trim()}
function headerWord(words,label,nearY){const candidates=words.filter(word=>cleanOCR(word.text)===label&&(!Number.isFinite(nearY)||Math.abs(word.y-nearY)<65));return candidates.sort((a,b)=>a.y-b.y)[0]}
function detectTableSchema(result){const words=result.words,day=headerWord(words,'DAY'),time=headerWord(words,'TIME',day?.y),venue=headerWord(words,'VENUE',day?.y);if(!day||!time||!venue)return null;const course=headerWord(words,'COURSE',day.y),title=headerWord(words,'TITLE',day.y),au=headerWord(words,'AU',day.y),remark=headerWord(words,'REMARK',day.y);if(!course||!title)return null;const classHeader=words.filter(word=>cleanOCR(word.text)==='CLASS'&&Math.abs(word.y-day.y)<65&&word.x<day.x).sort((a,b)=>b.x-a.x)[0];return{courseX:course.x/result.width,titleX:title.x/result.width,auX:(au?.x||title.x+(day.x-title.x)*.12)/result.width,classX:(classHeader?.x||day.x-(time.x-day.x)*3)/result.width,dayX:day.x/result.width,timeX:time.x/result.width,venueX:venue.x/result.width,remarkX:(remark?.x||result.width*.96)/result.width,headerY:day.y/result.height}}
function tableModuleAnchors(result,schema){const courseRight=(schema.courseX+schema.titleX)/2*result.width;return result.words.map(word=>({...word,module:extractModuleCode(word.text)})).filter(word=>word.module&&word.x<courseRight).sort((a,b)=>a.y-b.y)}
function buildCourseTitles(results,schema){const titles={};results.forEach(result=>{if(!schema)return;const anchors=tableModuleAnchors(result,schema),left=(schema.courseX+schema.titleX)/2*result.width,right=(schema.titleX+schema.auX)/2*result.width;anchors.forEach(anchor=>{const titleWords=result.words.filter(word=>word.x>left&&word.x<right&&Math.abs(word.y-anchor.y)<58);let title=wordsText(titleWords).replace(/[^A-Z0-9&+/' -]/gi,' ').replace(/\s+/g,' ').trim();title=title.replace(/^\d+\s*/,'').replace(/\s+\d+$/,'');if(title.length>2)titles[anchor.module]=title})});return titles}
function buildCourseCatalog(results,schema){const catalog=new Set();results.forEach(result=>{if(result.width/result.height>1.8&&schema)tableModuleAnchors(result,schema).forEach(anchor=>catalog.add(anchor.module));const grid=findWishHeaders(result);if(grid){const academic=result.words.filter(word=>/ACADEMIC/i.test(word.text)&&word.y>grid.y).sort((a,b)=>a.y-b.y)[0];if(academic)result.words.filter(word=>word.y>academic.y).forEach(word=>{const module=extractModuleCode(word.text);if(module)catalog.add(module)})}});return catalog}
function correctModuleCode(module,catalog){if(!module)return'';if(!catalog.size||catalog.has(module))return module;const digits=module.slice(2),sameDigits=[...catalog].filter(code=>code.slice(2)===digits);if(sameDigits.length===1)return sameDigits[0];const prefixes=new Set([...catalog].map(code=>code.slice(0,2)));return prefixes.has(module.slice(0,2))?module:''}
function classTypeFromText(value=''){const upper=value.toUpperCase();if(/LEC\s*[/|]?\s*STU|LECTURE/.test(upper))return'Lecture / Studio';if(/\bTUT\b|TUTORIAL/.test(upper))return'Tutorial';if(/\bLAB\b|LABORATORY/.test(upper))return'Lab';if(/\bSEM\b|SEMINAR/.test(upper))return'Seminar';return''}
function cleanVenue(value=''){return value.replace(/TEACHING.*$/i,'').replace(/\bWK\s*\d[^ ]*/gi,'').replace(/[|\[\]]/g,' ').replace(/\s+/g,' ').replace(/^[-: ]+|[-: ;]+$/g,'').trim()}
function parseTableImages(results,schema,titles){const events=[],context={module:'',title:''};if(!schema)return events;results.forEach(result=>{const looksTable=detectTableSchema(result)||result.width/result.height>1.8;if(!looksTable)return;const anchors=tableModuleAnchors(result,schema),dayX=schema.dayX*result.width,timeX=schema.timeX*result.width,venueX=schema.venueX*result.width,remarkX=schema.remarkX*result.width;const dayAnchors=result.words.map(word=>({...word,day:dayFromText(word.text)})).filter(word=>word.day&&word.x>schema.classX*result.width&&word.x<(timeX+venueX)/2).sort((a,b)=>a.y-b.y);dayAnchors.forEach((dayWord,index)=>{const previous=(dayAnchors[index-1]?.y??dayWord.y-(result.height*.035)),next=(dayAnchors[index+1]?.y??dayWord.y+(result.height*.035)),top=(previous+dayWord.y)/2,bottom=(dayWord.y+next)/2;const latest=anchors.filter(anchor=>anchor.y<=dayWord.y+40).at(-1);if(latest){context.module=latest.module;context.title=titles[latest.module]||latest.module}if(!context.module)return;const timeWords=result.words.filter(word=>word.x>(dayX+timeX)/2&&word.x<(timeX+venueX)/2&&word.y>top&&word.y<bottom),range=extractTimeRange(wordsText(timeWords));if(!range)return;const venueWords=result.words.filter(word=>word.x>(timeX+venueX)/2&&word.x<(venueX+remarkX)/2&&word.y>top&&word.y<bottom);const rowWords=result.words.filter(word=>word.y>top&&word.y<bottom),rowText=wordsText(rowWords),session=classTypeFromText(rowText),title=context.title+(session?` · ${session}`:'');events.push({id:uid(),module:context.module,title,day:dayWord.day,...range,location:cleanVenue(wordsText(venueWords)).slice(0,90),weeks:parseTeachingWeeks(rowText),reminder:30})});if(anchors.length){const last=anchors.at(-1);context.module=last.module;context.title=titles[last.module]||last.module}});return events}
function findGridHeaders(result){const candidates=result.words.map(word=>({...word,day:dayFromText(word.text)})).filter(word=>word.day&&word.y<result.height*.45),groups=[];candidates.forEach(word=>{let group=groups.find(item=>Math.abs(item.y-word.y)<28);if(!group){group={y:word.y,words:[]};groups.push(group)}group.words.push(word);group.y=group.words.reduce((sum,item)=>sum+item.y,0)/group.words.length});const best=groups.sort((a,b)=>new Set(b.words.map(word=>word.day)).size-new Set(a.words.map(word=>word.day)).size)[0];if(!best||new Set(best.words.map(word=>word.day)).size<3)return null;const byDay={};best.words.forEach(word=>{if(!byDay[word.day])byDay[word.day]=word});return{y:best.y,days:Object.values(byDay).sort((a,b)=>a.x-b.x)}}
const findGridHeadersStrict=findGridHeaders;
function findWishHeaders(result){const detected=findGridHeadersStrict(result);if(detected)return detected;if(!/TIME\s*[\\/|]?\s*DAY/i.test(result.text||''))return null;const names=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],fractions=[.195,.341,.487,.634,.78,.926],headerWords=result.words.filter(word=>dayFromText(word.text)&&word.y<result.height*.45),timeDay=result.words.filter(word=>/TIME|DAY/i.test(word.text)&&word.y<result.height*.45).sort((a,b)=>a.y-b.y)[0],y=headerWords.length?Math.min(...headerWords.map(word=>word.y)):(timeDay?.y||result.height*.03);return{y,days:names.map((day,index)=>({day,x:result.width*fractions[index],y,text:day.slice(0,3)}))}}
findGridHeaders=findWishHeaders;
function cleanGridVenue(value,module){let text=value.replace(new RegExp(module,'ig'),' ').replace(/[0-9OQDILSB]{4}\s*(?:TO|-|–|—)\s*[0-9OQDILSB]{4}/gi,' ').replace(/\b[0-9OQDILSB]{8,10}\b/gi,' ').replace(/\b(?:LEC\s*[/|]?\s*STU(?:DIO)?|TUT(?:ORIAL)?|LAB(?:ORATORY)?|SEM(?:INAR)?)\s+(?:FDDC|LE\d+|SCL\d+|T\d+|\d{1,2})\b/gi,' ').replace(/\b(?:LEC\s*[/|]?\s*STU(?:DIO)?|TUT(?:ORIAL)?|LAB(?:ORATORY)?|SEM(?:INAR)?)\b/gi,' ').replace(/\b(?:FDDC|LE\d+|SCL\d+|T\d+)\b/gi,' ').replace(/\bWK\s*[\d,\-]+;?/gi,' ').replace(/[|;\[\]]/g,' ').replace(/\s+/g,' ').trim();return cleanVenue(text).slice(0,90)}
function parseGridImage(result,titles,catalog){const header=findGridHeaders(result);if(!header)return[];const academic=result.words.filter(word=>/ACADEMIC/i.test(word.text)&&word.y>header.y).sort((a,b)=>a.y-b.y)[0],bottom=academic?.y||result.height*.72,centers=header.days.map(word=>word.x),events=[];const anchors=result.words.map(word=>({...word,module:correctModuleCode(extractModuleCode(word.text),catalog)})).filter(word=>word.module&&word.y>header.y+12&&word.y<bottom&&word.x>centers[0]-(centers[1]-centers[0])/2);anchors.forEach(anchor=>{let dayIndex=0,min=Infinity;centers.forEach((x,index)=>{if(Math.abs(anchor.x-x)<min){min=Math.abs(anchor.x-x);dayIndex=index}});const columnLeft=dayIndex?((centers[dayIndex-1]+centers[dayIndex])/2):centers[0]-(centers[1]-centers[0])/2,columnRight=dayIndex<centers.length-1?((centers[dayIndex]+centers[dayIndex+1])/2):centers.at(-1)+(centers.at(-1)-centers.at(-2))/2;const next=anchors.filter(other=>other!==anchor&&other.y>anchor.y+8&&other.x>columnLeft&&other.x<columnRight).sort((a,b)=>a.y-b.y)[0],cellBottom=Math.min(next?.y-4||anchor.y+125,anchor.y+140,bottom),cellWords=result.words.filter(word=>word.x>columnLeft&&word.x<columnRight&&word.y>anchor.y-12&&word.y<cellBottom),cellText=wordsText(cellWords),timeText=wordsText(cellWords.filter(word=>!extractModuleCode(word.text)&&!/^(?:FDDC|LE\d+|SCL\d+|T\d+)$/i.test(cleanOCR(word.text)))),range=extractTimeRange(timeText);if(!range)return;const session=classTypeFromText(cellText),baseTitle=titles[anchor.module]||anchor.module;events.push({id:uid(),module:anchor.module,title:baseTitle+(session?` · ${session}`:''),day:header.days[dayIndex].day,...range,location:cleanGridVenue(cellText,anchor.module),weeks:parseTeachingWeeks(cellText),reminder:30})});return events}
function moduleFromLine(value,catalog){for(const token of value.split(/\s+/)){let module=extractModuleCode(token);if(!module){const compact=cleanOCR(token),match=compact.match(/^I?([A-Z]{2})([0-9ILOQSB]{4})/);if(match)module=extractModuleCode(match[1]+match[2])}module=correctModuleCode(module,catalog);if(module)return module}return''}
function explicitWeeksBelowTiming(lines,timeIndex){if(timeIndex<0)return[];const afterTiming=lines.slice(timeIndex).join(' '),match=afterTiming.match(/(?:WK|WEEK|WKS)\s*[:.]?\s*[0-9][0-9,\-–—\s]*/i);return match?parseTeachingWeeks(match[0]):[]}
function parseWishColumnText(text,day,catalog,titles){const lines=text.split(/\r?\n/).map(line=>line.replace(/\s+/g,' ').trim()).filter(Boolean),segments=[];let current=null;for(const line of lines){const module=moduleFromLine(line,catalog);if(module){if(current)segments.push(current);current={module,lines:[line]}}else if(current)current.lines.push(line)}if(current)segments.push(current);return segments.map(segment=>{const value=segment.lines.join(' '),withoutCodes=value.split(/\s+/).filter(token=>!moduleFromLine(token,catalog)&&!/^(?:FDDC|LE\d+|SCL\d+|T\d+)$/i.test(cleanOCR(token))).join(' '),range=extractTimeRange(withoutCodes);let timeLine=segment.lines.findIndex(line=>!!extractTimeRange(line));if(timeLine<0&&range){for(let index=0;index<segment.lines.length;index++){if(extractTimeRange(segment.lines.slice(index,index+2).join(' '))){timeLine=index;break}}}const session=classTypeFromText(value),baseTitle=titles[segment.module]||segment.module;return{id:uid(),module:segment.module,title:baseTitle+(session?` · ${session}`:''),day,startTime:range?.startTime||'',endTime:range?.endTime||'',location:cleanGridVenue(value,segment.module),weeks:explicitWeeksBelowTiming(segment.lines,timeLine),needsReview:!range,source:'wish-column',reminder:30}})}
async function scanWishColumns(worker,file,result,photoNumber,totalPhotos){const header=findGridHeaders(result);if(!header)return[];const academic=result.words.filter(word=>/ACADEMIC/i.test(word.text)&&word.y>header.y).sort((a,b)=>a.y-b.y)[0],bottom=Math.round(academic?.y||result.height*.72),centers=header.days.map(word=>word.x),columns=[];for(let index=0;index<header.days.length;index++){const left=Math.max(0,Math.round(index?(centers[index-1]+centers[index])/2:centers[0]-(centers[1]-centers[0])/2)),right=Math.min(result.width,Math.round(index<centers.length-1?(centers[index]+centers[index+1])/2:centers.at(-1)+(centers.at(-1)-centers.at(-2))/2)),top=Math.max(0,Math.round(header.y+8));if(right-left<20||bottom-top<40)continue;$('#ocrStatus').textContent=`Photo ${photoNumber} of ${totalPhotos}: reading ${header.days[index].day} column…`;const recognition=await worker.recognize(file,{rectangle:{left,top,width:right-left,height:bottom-top}},{text:true});columns.push({day:header.days[index].day,text:recognition.data.text||''})}return columns}
function dedupeClasses(classes){const merged=new Map();classes.forEach(item=>{const key=[item.module,item.day,item.startTime,item.endTime].join('|'),existing=merged.get(key);if(!existing){merged.set(key,{...item,weeks:parseTeachingWeeks(item.weeks)});return}if((!existing.location||existing.location.length<3)&&item.location)existing.location=item.location;if(existing.title===existing.module&&item.title!==item.module)existing.title=item.title});return [...merged.values()].sort((a,b)=>['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].indexOf(a.day)-['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].indexOf(b.day)||a.startTime.localeCompare(b.startTime))}
function parseOCRBatch(results){const titles={},catalog=buildCourseCatalog(results,null),classes=[];results.forEach(result=>{const authoritative=[];(result.wishColumns||[]).forEach(column=>authoritative.push(...parseWishColumnText(column.text,column.day,catalog,titles)));classes.push(...authoritative);const known=new Set(authoritative.map(item=>[item.module,item.day,item.startTime,item.endTime].join('|')));parseGridImage(result,titles,catalog).forEach(item=>{const key=[item.module,item.day,item.startTime,item.endTime].join('|');if(!known.has(key))classes.push({...item,source:'grid-fallback'})})});return dedupeClasses(classes)}
function parseTimetableText(text){const lines=text.split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean),results=[],seen=new Set();const modulePattern=/\b[A-Z]{2,4}\s?\d{4}[A-Z]?\b/gi;const dayPattern=/\b(MON(?:DAY)?|TUE(?:SDAY)?|WED(?:NESDAY)?|THU(?:RSDAY)?|FRI(?:DAY)?|SAT(?:URDAY)?|SUN(?:DAY)?)\b/i;const timePattern=/(\d{1,2}(?::|\.)\d{2}|\d{3,4})\s*(AM|PM)?\s*(?:-|–|—|TO)\s*(\d{1,2}(?::|\.)\d{2}|\d{3,4})\s*(AM|PM)?/i;const dayMap={MON:'Monday',TUE:'Tuesday',WED:'Wednesday',THU:'Thursday',FRI:'Friday',SAT:'Saturday',SUN:'Sunday'};lines.forEach((line,index)=>{const modules=[...line.matchAll(modulePattern)];modules.forEach(found=>{const context=lines.slice(Math.max(0,index-2),Math.min(lines.length,index+6)).join(' | '),dayMatch=context.match(dayPattern),timeMatch=context.match(timePattern);if(!dayMatch||!timeMatch)return;const module=found[0].replace(/\s/g,'').toUpperCase(),day=dayMap[dayMatch[1].slice(0,3).toUpperCase()],startTime=normalizeTime(timeMatch[1],timeMatch[2]),endTime=normalizeTime(timeMatch[3],timeMatch[4]);if(!startTime||!endTime)return;const key=[module,day,startTime].join('-');if(seen.has(key))return;seen.add(key);let title=line.replace(found[0],'').replace(dayPattern,'').replace(timePattern,'').replace(/[|·:–—-]+/g,' ').trim();if(title.length<3){title=lines.slice(index+1,index+4).find(s=>!modulePattern.test(s)&&!dayPattern.test(s)&&!timePattern.test(s)&&s.length>3)||module;modulePattern.lastIndex=0}const venueMatch=context.match(/(?:VENUE|LOCATION|ROOM)\s*[:\-]?\s*([^|]+)/i);const venueLine=lines.slice(index,index+6).find(s=>/\b(?:LT\d*|TR\+?\d*|HIVE|ARC|AUDITORIUM|NORTH SPINE|SOUTH SPINE|ROOM)\b/i.test(s));const location=(venueMatch?.[1]||venueLine||'').replace(modulePattern,'').replace(timePattern,'').trim();results.push({id:uid(),module,title:title.slice(0,80),day,startTime,endTime,location:location.slice(0,80),weeks:parseTeachingWeeks(context),reminder:30})})});return results}
function extractedRow(item){const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];return `<div class="ocr-class-row" data-import-id="${esc(item.id)}"><label><span>Module</span><input name="module" value="${esc(item.module)}" placeholder="SC1003" required></label><label><span>Class name</span><input name="title" value="${esc(item.title)}" placeholder="Course title"></label><label><span>Day</span><select name="day">${days.map(d=>`<option ${d===item.day?'selected':''}>${d}</option>`).join('')}</select></label><label><span>Starts</span><input name="startTime" type="time" value="${item.startTime||''}" required></label><label><span>Ends</span><input name="endTime" type="time" value="${item.endTime||''}" required></label><label><span>Location</span><input name="location" value="${esc(item.location)}" placeholder="The Hive, TR+14"></label><label class="weeks-field"><span>Teaching weeks</span><input name="weeks" value="${esc(parseTeachingWeeks(item.weeks).join(','))}" placeholder="2-6, 8-12"></label><label class="import-au-field"><span>Course AU</span><input name="au" type="number" min="0" max="30" step=".5" value="${AcademicRecords.validAu(item.au)?Number(item.au):''}" placeholder="Optional"></label><button class="remove-extracted" type="button" aria-label="Remove class">×</button></div>`}
function ensureWeek1ImportField(){if($('#week1ImportPrompt'))return;const prompt=document.createElement('div');prompt.id='week1ImportPrompt';prompt.className='week-one-prompt';prompt.innerHTML='<div><strong>When does Teaching Week 1 start?</strong><small>This lets entries such as Wk 2–6, 8–12 appear on the correct dates.</small></div><label>Week 1 Monday<input id="importWeek1Start" type="date" required></label>';$('#extractedSection').insertBefore(prompt,$('.review-help'))}
function renderExtracted(){if(!extractedTimetableClasses.length)extractedTimetableClasses=[{id:uid(),module:'',title:'',day:'Monday',startTime:'',endTime:'',location:'',weeks:[],reminder:30}];ensureWeek1ImportField();$('#importWeek1Start').value=state.semester.start||'';$('#extractedClasses').innerHTML=extractedTimetableClasses.map(extractedRow).join('');$('#extractedSection').hidden=false;$$('.import-step').forEach((s,i)=>s.classList.toggle('active',i<=1))}
function canvasBlob(canvas,quality){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Photo could not be prepared')),'image/jpeg',quality))}
async function prepareAIImage(file){const image=new Image(),url=URL.createObjectURL(file);try{await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error(`${file.name} could not be opened`));image.src=url});const maxSide=3600,scale=Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight));let canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d',{alpha:false}).drawImage(image,0,0,canvas.width,canvas.height);let quality=.94,blob=await canvasBlob(canvas,quality);while(blob.size>1350000&&quality>.72){quality-=.06;blob=await canvasBlob(canvas,quality)}while(blob.size>1350000&&Math.max(canvas.width,canvas.height)>2200){const smaller=document.createElement('canvas');smaller.width=Math.round(canvas.width*.9);smaller.height=Math.round(canvas.height*.9);smaller.getContext('2d',{alpha:false}).drawImage(canvas,0,0,smaller.width,smaller.height);canvas=smaller;blob=await canvasBlob(canvas,.82)}if(blob.size>1450000)throw new Error(`${file.name} is too large after preparation`);return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error(`${file.name} could not be prepared`));reader.readAsDataURL(blob)})}finally{URL.revokeObjectURL(url)}}
function normalizeAIClasses(classes=[]){return dedupeClasses(classes.map(item=>{const module=String(item.module||'').replace(/\s/g,'').toUpperCase(),session=String(item.sessionType||'').trim(),courseTitle=String(item.courseTitle||'').trim(),title=courseTitle&&courseTitle!==module?courseTitle:module;return{id:uid(),type:'class',module,title:title+(session?` · ${session}`:''),day:item.day||'Monday',startTime:item.startTime||'',endTime:item.endTime||'',location:String(item.location||'').trim(),weeks:item.weekRulePrinted?parseTeachingWeeks(item.weeks):[],needsReview:item.confidence==='low'||!module||!item.startTime||!item.endTime,source:'ai-vision',au:AcademicRecords.validAu(item.au)?Number(item.au):null,reminder:30}}).filter(item=>item.module))}
async function readTimetableWithAI(){
  if(!hasGoogleIdentity(syncEngine.user)){const error=new Error('Continue with Google to unlock the premium timetable reader');error.code='GOOGLE_SIGN_IN_REQUIRED';throw error}
  const sessionResult=syncEngine.client?await syncEngine.client.auth.getSession():null;
  const accessToken=sessionResult?.data?.session?.access_token||'';
  if(!accessToken){const error=new Error('Sign in to use the premium timetable reader');error.code='SIGN_IN_REQUIRED';throw error}
  const images=[];
  for(let index=0;index<selectedTimetablePhotos.length;index++){
    $('#ocrStatus').textContent=`Preparing high-detail photo ${index+1} of ${selectedTimetablePhotos.length}…`;
    $('#ocrProgress i').style.width=`${Math.round((index/selectedTimetablePhotos.length)*35)+5}%`;
    images.push(await prepareAIImage(selectedTimetablePhotos[index]))
  }
  $('#ocrStatus').textContent='AI is counting every registration-table session row and checking its venue and week rule…';
  $('#ocrProgress i').style.width='48%';
  const response=await fetch('/api/read-timetable',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${accessToken}`},body:JSON.stringify({images})});
  let result={};try{result=await response.json()}catch{}
  if(!response.ok){const error=new Error(result.error||`AI reader returned ${response.status}`);error.code=result.code||'AI_UNAVAILABLE';throw error}
  if(!result.isRegistrationTable){const error=new Error(result.message||'Only the NTU registration-table format is accepted');error.code='TABLE_ONLY';throw error}
  return result
}
async function analyseTimetablePhoto(){
  if(!selectedTimetablePhotos.length)return;
  if(location.protocol!=='file:'&&syncEngine.user){
    $('#analysePhoto').disabled=true;$('#ocrProgress').hidden=false;$('#ocrProgress i').style.width='3%';
    try{
      const result=await readTimetableWithAI();extractedTimetableClasses=normalizeAIClasses(result.classes);$('#ocrRawText').value=`PREMIUM AI READER\n${JSON.stringify(result,null,2)}`;renderExtracted();$('#ocrProgress i').style.width='100%';
      const needsReview=extractedTimetableClasses.filter(item=>item.needsReview).length,rowMismatch=Number.isInteger(result.rowCount)&&result.rowCount!==extractedTimetableClasses.length,warnings=(result.warnings||[]).length,bonusNote=result.usedBonus?' An extra credit was used.':Number(result.bonusCredits)>0?` ${result.bonusCredits} extra credit${result.bonusCredits===1?'':'s'} available.`:'',quotaNote=Number.isInteger(result.remainingToday)?` ${result.remainingToday} included scan${result.remainingToday===1?'':'s'} remaining today.${bonusNote}`:bonusNote;
      $('#ocrStatus').textContent=`AI counted ${result.rowCount} session row${result.rowCount===1?'':'s'} and extracted ${extractedTimetableClasses.length}.${rowMismatch?' The counts differ—review carefully.':''}${needsReview?` Check ${needsReview} low-confidence row${needsReview===1?'':'s'}.`:''}${warnings?` ${warnings} warning${warnings===1?'':'s'} reported.`:' Review venues and weeks once before replacing classes.'}${quotaNote}`;return
    }catch(error){
      console.warn('Premium AI reader:',error);
      if(error.code==='TABLE_ONLY'){$('#ocrStatus').textContent=error.message;toast('Only the NTU registration-table format can be imported');return}
      $('#ocrStatus').textContent=`Premium reader unavailable: ${error.message}. Continuing with the free on-device reader.`
    }finally{$('#analysePhoto').disabled=false}
  }
  $('#analysePhoto').disabled=true;
  $('#ocrProgress').hidden=false;
  $('#ocrProgress i').style.width='2%';
  $('#ocrStatus').textContent='Loading the free photo reader…';
  let worker;
  try{
    await loadTesseract();
    let currentPhoto=0;
    worker=await Tesseract.createWorker('eng',1,{logger:message=>{
      if(message.status==='recognizing text'){
        const overall=Math.round(((currentPhoto+(message.progress||0))/selectedTimetablePhotos.length)*100);
        $('#ocrProgress i').style.width=Math.min(overall,98)+'%';
        $('#ocrStatus').textContent=`Reading photo ${currentPhoto+1} of ${selectedTimetablePhotos.length}… ${overall}%`;
      }else if(message.status)$('#ocrStatus').textContent=message.status.replace(/\b\w/g,c=>c.toUpperCase());
    }});
    const results=[];
    for(currentPhoto=0;currentPhoto<selectedTimetablePhotos.length;currentPhoto++){
      const file=selectedTimetablePhotos[currentPhoto],dimensions=await imageDimensions(file),recognition=await worker.recognize(file,{}, {text:true,blocks:true});
      const result={name:file.name,text:recognition.data.text||'',blocks:recognition.data.blocks||[],words:flattenOCRWords(recognition.data.blocks),...dimensions};
      results.push(result);
    }
    if(!results.some(result=>detectTableSchema(result))){const unsupported=new Error('The Course, Class Type, Day, Time, Venue, and Remark columns were not found');unsupported.code='TABLE_ONLY';throw unsupported}
    await worker.terminate();worker=null;
    $('#ocrRawText').value=results.map((result,index)=>`PHOTO ${index+1}: ${result.name}\n${result.text}`).join('\n\n--------------------\n\n');
    extractedTimetableClasses=parseOCRBatch(results);
    renderExtracted();
    $('#ocrProgress i').style.width='100%';
    const needsReview=extractedTimetableClasses.filter(item=>!item.startTime||!item.endTime).length;
    $('#ocrStatus').textContent=extractedTimetableClasses.length?`Found ${extractedTimetableClasses.length} registration-table session row${extractedTimetableClasses.length===1?'':'s'}.${needsReview?` ${needsReview} need${needsReview===1?'s':''} a timing check.`:' Review all venues and teaching weeks.'}`:'No session rows were found. Try clearer, consecutive table screenshots.';
  }catch(error){
    console.error(error);if(error.code==='TABLE_ONLY'){$('#ocrStatus').textContent='The required NTU registration-table columns were not found.';toast('That image is not a supported registration table')}else{$('#ocrStatus').textContent='The registration-table photos could not be read. Check your connection or try clearer images.';toast('Photo reading was not completed')}
  }finally{
    if(worker)await worker.terminate().catch(()=>{});$('#analysePhoto').disabled=false;
  }
}
function collectReviewedClasses(){return $$('.ocr-class-row').map(row=>{const get=n=>row.querySelector(`[name="${n}"]`).value.trim();return{id:uid(),type:'class',module:AcademicRecords.moduleCode(get('module')),au:AcademicRecords.validAu(get('au'))?Number(get('au')):null,title:get('title')||get('module').toUpperCase(),day:get('day'),startTime:get('startTime'),endTime:get('endTime'),location:get('location'),weeks:parseTeachingWeeks(get('weeks')),reminder:30}}).filter(i=>i.module&&i.startTime&&i.endTime)}
function replaceClassesFromPhoto(){const rows=$$('.ocr-class-row'),classes=collectReviewedClasses(),week1=$('#importWeek1Start')?.value;if(!week1)return toast('Choose the Monday date of Teaching Week 1');if(localDate(week1).getDay()!==1)return toast('Teaching Week 1 must start on a Monday');if(classes.length!==rows.length)return toast('Complete or remove every class row that is missing a timing');if(!classes.length)return toast('Add at least one class with its module and times');if(rows.some(row=>{const value=row.querySelector('[name="au"]').value;return value!==''&&!AcademicRecords.validAu(value)}))return toast('Check the course AU values (0–30)');const importedAu=AcademicRecords.registrationSummary(classes);if(importedAu.modules.some(m=>m.source==='conflict'))return toast('Use the same course AU on all rows of each module');if(week1!==state.semester.start){AcademicRecords.changeTerm(state,AcademicRecords.forStart(week1,state.academic?.profile?.intakeYear));}focusTerm();const keptItems=state.items.filter(i=>i.type!=='class');state.items=[...keptItems,...classes];storage.save(state);$$('.import-step').forEach(s=>s.classList.add('active'));closePhotoImport();render();toast(`${classes.length} registration-table classes imported. Your other events were kept.`)}
document.addEventListener('click',e=>{
  const authMode=e.target.closest('[data-auth-mode]');if(authMode){setAuthMode(authMode.dataset.authMode);return}
  const scheduleDate=e.target.closest('[data-schedule-date]');if(scheduleDate){setScheduleFocus(localDate(scheduleDate.dataset.scheduleDate));return}
  const dayShift=e.target.closest('[data-day-shift]');if(dayShift){shiftDayOverview(Number(dayShift.dataset.dayShift));return}
  if(e.target.closest('[data-close-password-reset]')){closePasswordReset();return}
  const todoToggle=e.target.closest('[data-todo-toggle]');if(todoToggle){e.stopPropagation();toggleTodo(todoToggle.dataset.todoToggle);return}
  const todoDelete=e.target.closest('[data-todo-delete]');if(todoDelete){e.stopPropagation();deleteTodo(todoDelete.dataset.todoDelete);return}
  const todoFilterButton=e.target.closest('[data-todo-filter]');if(todoFilterButton){todoFilter=todoFilterButton.dataset.todoFilter;renderTodos();return}
  const dayClose=e.target.closest('[data-day-close]');if(dayClose){closeDayOverview();return}
  const dayToggle=e.target.closest('[data-day-toggle-edit]');if(dayToggle){dayEditMode=!dayEditMode;renderDayOverview();return}
  const dayAdd=e.target.closest('[data-day-add]');if(dayAdd){const iso=selectedCalendarDay,date=localDate(iso);closeDayOverview();openDialog({date:iso,day:DAY_NAMES[date.getDay()]},'event');return}
  const dayEdit=e.target.closest('[data-day-edit]');if(dayEdit){editDayItem(dayEdit.dataset.dayEdit);return}
  const dayRemove=e.target.closest('[data-day-remove]');if(dayRemove){removeDayItem(dayRemove.dataset.dayRemove);return}
  const nav=e.target.closest('[data-view]');if(nav)switchView(nav.dataset.view);
  const go=e.target.closest('[data-go]');if(go)switchView(go.dataset.go);
  const add=e.target.closest('[data-add-type]');if(add)openDialog({},add.dataset.addType);
  const loc=e.target.closest('[data-location]');if(loc){e.stopPropagation();navigate(loc.dataset.location);return}
  const calendarEvent=e.target.closest('.calendar-event[data-id]');if(calendarEvent){e.stopPropagation();const found=state.items.find(i=>i.id===calendarEvent.dataset.id);if(found?.type==='class')openDialog(found);else openDayOverview(calendarEvent.closest('.calendar-day').dataset.date);return}
  const item=e.target.closest('[data-id]');if(item){e.stopPropagation();const found=state.items.find(i=>i.id===item.dataset.id);if(found)openDialog(found);return}
  const day=e.target.closest('.calendar-day');if(day)openDayOverview(day.dataset.date);
});
$('#addButton').onclick=()=>{const active=$('.view.active')?.id,preset={assignmentsView:'assignment',todosView:'todo',scheduleView:'class'}[active];openDialog({},preset)};$('#mobileMenu').onclick=()=>$('.sidebar').classList.toggle('open');$('#closeDialog').onclick=$('#cancelDialog').onclick=()=>$('#itemDialog').close();$('#itemDialog').addEventListener('click',e=>{if(e.target===$('#itemDialog'))$('#itemDialog').close()});$('#dayOverviewDialog').addEventListener('click',e=>{if(e.target===$('#dayOverviewDialog'))closeDayOverview()});$('#itemForm').addEventListener('submit',e=>{e.preventDefault();saveForm();$('#itemDialog').close()});$('#deleteItem').onclick=deleteCurrent;
$('#todoQuickForm').addEventListener('submit',e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target)),title=data.title.trim();if(!title)return;addTodo(title,data.date);e.target.reset();$('#todoDate').value=todayISO();$('#todoTitle').focus()});
$('#clearCompletedTodos').onclick=()=>{const completed=state.items.filter(i=>i.type==='todo'&&i.completed);if(!completed.length)return;if(!confirm(`Clear ${completed.length} completed task${completed.length===1?'':'s'}?`))return;state.items=state.items.filter(i=>i.type!=='todo'||!i.completed);storage.save(state);render();toast('Completed tasks cleared')};
$('#restoreArchivedClasses').onclick=()=>{const last=state.academic?.timetableHistory?.at(-1);if(!last||state.items.some(i=>i.type==='class'))return;if(!confirm('Copy the archived classes to the active semester? Only do this if they are your newly imported timetable.'))return;state.items.push(...last.classes.map(item=>({...item,id:uid()})));focusTerm();storage.save(state);render();toast('Archived timetable copied to this semester');};
$('#semesterForm').onsubmit=e=>{e.preventDefault();const semester=Object.fromEntries(new FormData(e.target));if(localDate(semester.start).getDay()!==1)return toast('Teaching Week 1 must start on a Monday');if(semester.end<semester.start)return toast('Last teaching day must be on or after Week 1');if((semester.recessStart||semester.recessEnd)&&(!semester.recessStart||!semester.recessEnd||semester.recessStart<semester.start||semester.recessEnd>semester.end||semester.recessStart>semester.recessEnd))return toast('Recess dates must be inside the semester');AcademicRecords.changeTerm(state,semester);focusTerm();storage.save(state);render();toast('Semester dates updated')};
function erasePlannerItems(kind){const labels={classes:'all class timetable data',personal:'all personal events and study blocks',assignments:'all assignments and deadlines'},label=labels[kind];if(!confirm(`Erase ${label}? This cannot be undone unless you exported a backup.`))return;const before=state.items.length;state.items=state.items.filter(item=>kind==='classes'?item.type!=='class':kind==='assignments'?item.type!=='assignment':!['event','study'].includes(item.type));storage.save(state);render();toast(`${before-state.items.length} item${before-state.items.length===1?'':'s'} erased`)}
$('#eraseClasses').onclick=()=>erasePlannerItems('classes');$('#erasePersonal').onclick=()=>erasePlannerItems('personal');$('#eraseAssignments').onclick=()=>erasePlannerItems('assignments');
$('#syncGoogleSignIn').onclick=async()=>{if(window.ensureAccountConsent&&!(await window.ensureAccountConsent()))return;syncEngine.signInWithGoogle()};
$('#syncSignUpForm')?.addEventListener('submit',async e=>{e.preventDefault();const username=$('#syncUsername').value.trim(),email=$('#syncSignupEmail').value.trim(),password=$('#syncSignupPassword').value,confirmPassword=$('#syncSignupConfirm').value;if(!/^[A-Za-z0-9_]{3,24}$/.test(username))return toast('Username must be 3–24 letters, numbers or underscores');if(password.length<8)return toast('Use a password of at least 8 characters');if(password!==confirmPassword)return toast('The two passwords do not match');if(window.ensureAccountConsent&&!(await window.ensureAccountConsent()))return;syncEngine.signUp(username,email,password)});
$('#syncSignInForm').addEventListener('submit',async e=>{e.preventDefault();const email=$('#syncLoginEmail').value.trim(),password=$('#syncLoginPassword').value;if(!email||!password)return toast('Enter your email and password');if(window.ensureAccountConsent&&!(await window.ensureAccountConsent()))return;syncEngine.signIn(email,password)});
$('#syncForgotPassword').onclick=()=>openPasswordReset($('#syncLoginEmail').value.trim());
$('#passwordResetRequestForm').addEventListener('submit',e=>{e.preventDefault();syncEngine.resetPassword($('#passwordResetEmail').value.trim())});
$('#passwordUpdateForm').addEventListener('submit',e=>{e.preventDefault();const password=$('#passwordUpdateValue').value,confirmation=$('#passwordUpdateConfirm').value;if(password.length<8)return toast('Use at least 8 characters');if(password!==confirmation)return toast('The two passwords do not match');syncEngine.updatePassword(password)});
$('#passwordResetDialog').addEventListener('click',e=>{if(e.target===$('#passwordResetDialog'))closePasswordReset()});
$('#syncNow').onclick=()=>syncEngine.syncNow();$('#syncSignOut').onclick=()=>syncEngine.signOut();
$('#schedulePrevDay').onclick=()=>setScheduleFocus(datePlus(scheduleFocusDate,-1));$('#scheduleNextDay').onclick=()=>setScheduleFocus(datePlus(scheduleFocusDate,1));$('#scheduleToday').onclick=()=>setScheduleFocus(new Date());$('#scheduleOpenCalendar').onclick=openScheduleInCalendar;
$('#prevMonth').onclick=()=>{calendarDate.setMonth(calendarDate.getMonth()-1);renderCalendar()};$('#nextMonth').onclick=()=>{calendarDate.setMonth(calendarDate.getMonth()+1);renderCalendar()};
$('#todayMonth').onclick=()=>{calendarDate=new Date();renderCalendar();openDayOverview(todayISO())};
$('#enableNotifications').onclick=()=>notificationEngine.enable();$('#testNotification').onclick=()=>notificationEngine.test();
function icsEscape(value){return String(value??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;')}
function icsDate(iso){return String(iso||'').replace(/-/g,'')}
function icsLocalDateTime(iso,time){return `${icsDate(iso)}T${String(time||'09:00').replace(':','')}00`}
function icsUtcStamp(date=new Date()){return date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}
function icsFold(line){const characters=[...String(line)],parts=[];while(characters.length)parts.push(characters.splice(0,72).join(''));return parts.join('\r\n ')}
function addIcsMinutes(iso,time,minutes){const date=new Date(`${iso}T${time||'09:00'}:00`);date.setMinutes(date.getMinutes()+minutes);return{date:localISODate(date),time:`${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`}}
function calendarExportEntries(){
  const entries=[];
  for(const item of state.items){
    if(item.type==='todo'&&item.completed)continue;
    if(item.type==='class'){
      const end=localDate(state.semester.end);
      for(let date=localDate(state.semester.start);date<=end;date=datePlus(date,1))if(occursOn(item,date))entries.push({item,date:localISODate(date)});
    }else if(item.date)entries.push({item,date:item.date});
  }
  for(const exam of state.academic?.personalExams||[])if(exam.date)entries.push({item:{...exam,type:'exam',location:exam.venue||exam.location||'',reminder:Number(exam.reminder??1440)},date:exam.date});
  return entries.sort((a,b)=>a.date.localeCompare(b.date)||(a.item.startTime||a.item.endTime||'').localeCompare(b.item.startTime||b.item.endTime||''));
}
function buildIcsEvent(entry,stamp){
  const item=entry.item,date=entry.date,typeName={class:'Class',assignment:'Assignment deadline',study:'Study block',event:'Personal event',todo:'To-do task',exam:'Exam or assessment'}[item.type]||'Planner item',startTime=item.startTime||item.endTime||'',summary=[item.module&&`[${item.module}]`,item.title].filter(Boolean).join(' '),description=[typeName,item.type==='class'&&`Teaching week ${teachingWeek(localDate(date))}`,item.type==='todo'&&'Open checklist item','Exported from NTU Planner. This is a one-time calendar copy.'].filter(Boolean).join(' · '),lines=['BEGIN:VEVENT',`UID:${icsEscape(item.id||uid())}-${icsDate(date)}@ntu-planner`,`DTSTAMP:${stamp}`];
  if(startTime){
    const calculatedEnd=item.startTime&&item.endTime&&item.endTime>item.startTime?{date,time:item.endTime}:addIcsMinutes(date,startTime,item.type==='class'?60:30);
    lines.push(`DTSTART;TZID=Asia/Singapore:${icsLocalDateTime(date,startTime)}`,`DTEND;TZID=Asia/Singapore:${icsLocalDateTime(calculatedEnd.date,calculatedEnd.time)}`);
  }else{
    lines.push(`DTSTART;VALUE=DATE:${icsDate(date)}`,`DTEND;VALUE=DATE:${icsDate(localISODate(datePlus(localDate(date),1)))}`);
  }
  lines.push(`SUMMARY:${icsEscape(summary||typeName)}`,`DESCRIPTION:${icsEscape(description)}`);
  if(item.location)lines.push(`LOCATION:${icsEscape(item.location)}`);
  lines.push(`CATEGORIES:${icsEscape(typeName)}`,'STATUS:CONFIRMED','TRANSP:OPAQUE');
  const reminder=Number(item.reminder);if(Number.isFinite(reminder)&&reminder>=0)lines.push('BEGIN:VALARM',`TRIGGER:${reminder===0?'PT0M':`-PT${reminder}M`}`,'ACTION:DISPLAY',`DESCRIPTION:${icsEscape(summary||typeName)}`,'END:VALARM');
  lines.push('END:VEVENT');return lines;
}
function exportGoogleCalendar(){
  const entries=calendarExportEntries();if(!entries.length)return toast('Add something to your planner before exporting a calendar');
  const stamp=icsUtcStamp(),calendarName=`NTU Planner · ${state.semester.name||'Semester'}`,lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//NTU Planner//Semester Calendar//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',`X-WR-CALNAME:${icsEscape(calendarName)}`,'X-WR-TIMEZONE:Asia/Singapore',...entries.flatMap(entry=>buildIcsEvent(entry,stamp)),'END:VCALENDAR'],content=lines.map(icsFold).join('\r\n')+'\r\n',link=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}));
  link.href=url;link.download=`ntu-planner-${String(state.semester.name||'semester').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}.ics`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(`${entries.length} calendar item${entries.length===1?'':'s'} exported`)
}
$('#exportCalendar').onclick=exportGoogleCalendar;
$('#exportData').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='ntu-planner-backup.json';a.click();URL.revokeObjectURL(a.href)};
$('#importData').onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(!data.semester||!Array.isArray(data.items))throw Error();localStorage.setItem(`ntu-planner-before-import-${Date.now()}`,JSON.stringify(state));state=storage.migrate(data,{existing:true,backup:false});storage.save(state);render();toast('Planner data imported safely')}catch{toast('That backup file is not valid')}};
$('#photoImportButton').onclick=openPhotoImport;$('#closePhotoImport').onclick=$('#cancelPhotoImport').onclick=closePhotoImport;$('#photoImportDialog').addEventListener('click',e=>{if(e.target===$('#photoImportDialog'))closePhotoImport()});$('#timetablePhoto').onchange=e=>chooseTimetablePhotos(e.target.files);$('#changePhoto').onclick=()=>$('#timetablePhoto').click();$('#photoPreviews').onclick=e=>{const remove=e.target.closest('.remove-photo');if(!remove)return;selectedTimetablePhotos.splice(+remove.dataset.photoIndex,1);renderPhotoSelection()};$('#analysePhoto').onclick=analyseTimetablePhoto;$('#addExtractedClass').onclick=()=>{const item={id:uid(),module:'',title:'',day:'Monday',startTime:'',endTime:'',location:'',reminder:30};extractedTimetableClasses.push(item);$('#extractedClasses').insertAdjacentHTML('beforeend',extractedRow(item))};$('#extractedClasses').onclick=e=>{const button=e.target.closest('.remove-extracted');if(!button)return;const row=button.closest('.ocr-class-row');extractedTimetableClasses=extractedTimetableClasses.filter(i=>i.id!==row.dataset.importId);row.remove();if(!$('#extractedClasses').children.length)renderExtracted()};$('#replaceClasses').onclick=replaceClassesFromPhoto;
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js?v=51').catch(()=>{});render();notificationEngine.start();setInterval(()=>{if(AcademicRecords.rollover(state)){focusTerm();storage.save(state);render()}},60000);openNotificationDestination();syncEngine.initPromise=syncEngine.init();

