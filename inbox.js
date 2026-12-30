(()=>{'use strict';
const C=window.InboxCore,bridge=window.plannerBridge,$=s=>document.querySelector(s),root=$('#inboxView');
if(!root||!bridge||!C)return;
const status=$('#inboxStatus'), scopes='https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.ReadBasic';
let cfg=null,token='',expires=0,account='',owner='',rows=[],selection=new Set(),chosenInterests=['career','startup','programmes','funding'],generation=0,busy=false,demo=false,oauth=null,controller=null,review=null;
let checkedUser='',configPending=false,mode='all',query='';
const message=t=>{status.textContent=t;};
const node=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt!=null)el.textContent=txt;if(cls)el.className=cls;return el;};
const button=(txt,fn,cls='secondary')=>{const b=node('button',txt,cls);b.type='button';b.onclick=fn;return b;};
const userId=()=>bridge.getUser()?.id||'';
const active=()=>!!token&&Date.now()<expires&&owner===userId();
const dateInSG=date=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);const get=t=>parts.find(p=>p.type===t).value;return get('year')+'-'+get('month')+'-'+get('day');};
const today=()=>dateInSG(new Date());
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
const auth=async()=>{const session=await bridge.getClient()?.auth.getSession();const jwt=session?.data?.session?.access_token;if(!jwt||!userId())throw Error('Sign in to your planner with Google first.');return jwt;};
function clearSession(){generation++;controller?.abort();controller=null;busy=false;clearTimeout(oauth?.timer);oauth?.popup?.close();oauth=null;token='';expires=0;account='';owner='';rows=[];selection.clear();demo=false;review=null;$('#inboxAiConsent').checked=false;$('#inboxReadConsent').checked=false;if($('#inboxReview').open)$('#inboxReview').close();render();}
async function configure(){
 const uid=userId();if(!uid){cfg=null;checkedUser='';message('Sign in to your planner with Google to connect Outlook. You can preview the feature with sample data.');render();return;}
 if(configPending||checkedUser===uid)return;configPending=true;checkedUser=uid;
 try{const response=await fetch('/api/inbox',{headers:{Authorization:'Bearer '+await auth()},cache:'no-store'}),data=await response.json();if(uid!==userId())return;if(!response.ok)throw Error(data.error||'Pilot is not configured.');cfg=data;message('Connect your NTU school Outlook account. Read-only access; no background syncing.');}
 catch(error){if(uid===userId()){cfg=null;message(error.message);}}
 finally{configPending=false;render();if(userId()!==uid&&userId())configure();}
}
function render(){
 const connected=active(),available=connected||demo;
 $('#inboxConnect').disabled=!cfg||busy||connected||!$('#inboxReadConsent').checked;
 $('#inboxSync').disabled=!connected||busy;
 $('#inboxDisconnect').hidden=!connected&&!demo&&!oauth;
 $('#inboxDemo').disabled=busy||connected;
 $('#inboxApplyAI').disabled=!connected||!cfg?.aiEnabled||busy||!selection.size||!$('#inboxAiConsent').checked;
 $('#inboxSaveInterests').disabled=!connected||busy;$('#inboxConnection').textContent=connected?'Connected · read-only':demo?'Sample data · not real mail':'Not connected';
 $('#inboxSelection').textContent=selection.size+' / 8 selected · one shared AI credit per batch';
 $('#inboxScope').textContent=available?(demo?'Illustrative sample messages only':rows.length+' recent Inbox messages · subject lines only'):'Connect Outlook or open the sample inbox.';
 const brief=C.brief(rows,chosenInterests,today());$('#inboxBrief').replaceChildren();
 for(const [label,value] of [['Received today',brief.today],['Unread in loaded messages',brief.unread],['Matching interests',brief.matches],['Needs your review',rows.filter(r=>r.category==='other').length]]){const item=node('div',null,'inbox-metric');item.append(node('strong',value),node('span',label));$('#inboxBrief').append(item);}
 const briefing=$('#inboxHighlights');briefing.replaceChildren();if(available){const relevant=rows.filter(r=>(!r.isRead&&chosenInterests.includes(r.category))||r.category==='personal'&&!r.isRead).sort((a,b)=>b.received.localeCompare(a.received)).slice(0,3);if(relevant.length){briefing.append(node('strong','Worth reviewing'));for(const r of relevant){const line=node('p',C.categories[r.category]+' · '+r.subject,'fine-print');briefing.append(line);}}}
 const cats=$('#inboxCategories');cats.replaceChildren();for(const [key,label] of [['all','All loaded messages'],...Object.entries(C.categories)]){const n=key==='all'?rows.length:rows.filter(r=>r.category===key).length;const b=button(label+' · '+n,()=>{mode=key;render();},'inbox-filter'+(mode===key?' active':''));b.setAttribute('aria-pressed',String(mode===key));cats.append(b);}
 const list=$('#inboxMessages');list.replaceChildren();const matching=rows.filter(r=>(mode==='all'||r.category===mode)&&(!query||[r.subject,C.categories[r.category]].join(' ').toLowerCase().includes(query))).sort((a,b)=>Number(a.isRead)-Number(b.isRead)||b.received.localeCompare(a.received));
 if(!matching.length)list.append(node('div',available?'No messages match this view.':'Connect Outlook to see your messages here.','empty panel'));
 for(const row of matching){
 const card=node('article',null,'panel inbox-message'),head=node('div',null,'inbox-message-head'),meta=node('div');meta.append(node('span',C.categories[row.category]+(row.analysis?' · AI classified':' · Local sorting'),'inbox-tag'),node('h3',row.subject),node('p',(row.received?new Date(row.received).toLocaleDateString('en-SG',{timeZone:'Asia/Singapore'}):'Date unknown')+(row.isRead?'':' · Unread'),'fine-print'));head.append(meta);
 if(cfg?.aiEnabled&&row.aiEligible&&!demo&&!row.analysis){const label=node('label','Analyse','inbox-pick'),check=node('input');check.type='checkbox';check.checked=selection.has(row.id);check.disabled=busy||(!check.checked&&selection.size>=8);check.onchange=()=>{if(check.checked&&selection.size<8)selection.add(row.id);else selection.delete(row.id);$('#inboxAiConsent').checked=false;render();};label.prepend(check);head.append(label);}
 card.append(head);if(selection.has(row.id)){const details=node('details',null,'inbox-analysis');details.append(node('summary','Review exact redacted subject for AI'),node('p',C.redact(row.subject).slice(0,250)));card.append(details);}
 if(row.privateMail||row.category==='personal')card.append(node('p','Private or possibly personal — kept out of AI analysis.','fine-print'));
 if(row.category==='other')card.append(node('p','Not enough information in this subject. Choose a category below.','fine-print'));
 const footer=node('div',null,'inbox-message-actions'),select=node('select');select.setAttribute('aria-label','Change category');select.disabled=busy;for(const [key,label] of Object.entries(C.categories)){const o=node('option',label);o.value=key;o.selected=row.category===key;select.append(o);}select.onchange=()=>{row.category=select.value;if(row.category==='personal'){selection.delete(row.id);row.analysis=null;row.aiEligible=false;}$('#inboxAiConsent').checked=false;render();};footer.append(select);
 if(row.link&&!demo){const link=node('a','Read in Outlook ↗','secondary');link.href=row.link;link.target='_blank';link.rel='noopener noreferrer';footer.append(link);}
 const add=button('Review planner item',()=>openReview(row));add.disabled=!connected||busy;footer.append(add);card.append(footer);list.append(card);
 }
}
async function graph(url,access,signal){const response=await fetch(url,{headers:{Authorization:'Bearer '+access,Prefer:'IdType="ImmutableId"'},cache:'no-store',signal});if(response.status===401)throw Error('Outlook session expired. Disconnect and reconnect.');if(!response.ok)throw Error('Microsoft Graph could not read the requested data. Check account permissions.');return response.json();}
async function sync(){
 if(!active()||busy)return;busy=true;const g=++generation,own=owner,access=token;controller=new AbortController();const signal=controller.signal;message('Loading recent Inbox messages from Microsoft…');render();
 try{const url=new URL('https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages');url.searchParams.set('$top','50');url.searchParams.set('$orderby','receivedDateTime desc');url.searchParams.set('$select',C.graphFields);let next=url.href,loaded=[];
 for(let i=0;next&&i<4;i++){const page=await graph(next,access,signal);if(!Array.isArray(page.value))throw Error('Microsoft returned an unexpected response.');loaded.push(...page.value);next=page['@odata.nextLink']?C.safeNext(page['@odata.nextLink']):'';}
 if(g!==generation||own!==userId()||!active())return;
 const previous=new Map(rows.map(r=>[r.id,r]));rows=[...new Map(loaded.filter(m=>m?.id).map(m=>[m.id,m])).values()].slice(0,200).map(m=>{const row=C.classify(m),old=previous.get(row.id);if(old&&old.subject===row.subject&&!row.privateMail){row.category=old.category;row.analysis=old.analysis;if(row.category==='personal')row.aiEligible=false;}return row;});selection.clear();$('#inboxAiConsent').checked=false;mode='all';message('Loaded '+rows.length+' recent messages. Local sorting is free; select eligible subject lines for optional AI analysis.');}
 catch(err){if(g===generation)message(err.message);}finally{if(g===generation){busy=false;controller=null;render();}}
}
async function connect(){
 if(!cfg||busy||!$('#inboxReadConsent').checked||!userId())return;
 clearSession();$('#inboxReadConsent').checked=true;const popup=window.open('about:blank','ntu-outlook-'+random(),'popup,width=540,height=700');if(!popup){message('Allow pop-ups and click Connect Outlook again.');return;}
 busy=true;const g=++generation,own=userId();render();message('Complete Microsoft sign-in in the separate window.');
 try{const verifier=random(),state=random(),challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));if(g!==generation||own!==userId()){popup.close();return;}const redirect=location.origin+'/outlook-callback.html';oauth={popup,state,verifier,redirect,own,g,timer:setTimeout(()=>{if(oauth?.g===g){clearSession();message('Microsoft sign-in expired. Please reconnect.');}},300000)};render();
 const url=new URL('https://login.microsoftonline.com/'+cfg.tenant+'/oauth2/v2.0/authorize');url.search=new URLSearchParams({client_id:cfg.clientId,response_type:'code',redirect_uri:redirect,response_mode:'fragment',scope:scopes,state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});popup.location.href=url.href;}
 catch{popup.close();clearSession();message('Could not start Microsoft sign-in. Try again.');}
}
window.addEventListener('message',async event=>{
 if(!oauth||event.origin!==location.origin||event.source!==oauth.popup||event.data?.type!=='ntu-outlook-callback'||event.data.state!==oauth.state)return;
 const o=oauth;clearTimeout(o.timer);oauth=null;o.popup.close();
 if(o.g!==generation||o.own!==userId()){clearSession();return;}
 if(event.data.error||typeof event.data.code!=='string'||event.data.code.length>5000){clearSession();message(event.data.admin||event.data.error==='consent_required'?'Microsoft requires consent or administrator approval. Contact NTU CITS; do not bypass the restriction.':'Microsoft sign-in was cancelled or blocked. Reconnect if permitted.');return;}
 try{const answer=await fetch('https://login.microsoftonline.com/'+cfg.tenant+'/oauth2/v2.0/token',{method:'POST',body:new URLSearchParams({client_id:cfg.clientId,grant_type:'authorization_code',code:event.data.code,redirect_uri:o.redirect,scope:scopes,code_verifier:o.verifier}),cache:'no-store',signal:AbortSignal.timeout(20000)});if(!answer.ok)throw Error('Microsoft token exchange failed. Check the SPA redirect configuration or ask NTU CITS.');const payload=await answer.json();if(!payload.access_token||!C.basicScope(payload.scope))throw Error('Only Mail.ReadBasic is allowed. Check the Microsoft permissions and reconnect.');
 const profile=await graph('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName',payload.access_token,AbortSignal.timeout(15000));if(!C.schoolAccount(profile))throw Error('Use your NTU student account ending in @e.ntu.edu.sg.');
 if(o.g!==generation||o.own!==userId())return;token=payload.access_token;expires=Date.now()+Math.min(Number(payload.expires_in)||3600,3600)*1000;owner=o.own;account=[profile.mail,profile.userPrincipalName].find(x=>/@e\.ntu\.edu\.sg$/i.test(x));busy=false;message('NTU Outlook connected for this tab.');render();await sync();
 }catch(err){if(o.g===generation){clearSession();message(err.message);}}
});
async function analyse(){
 if(!active()||busy||!cfg?.aiEnabled||!$('#inboxAiConsent').checked)return;
 const chosen=rows.filter(r=>selection.has(r.id)&&r.aiEligible&&!r.privateMail&&r.category!=='personal').slice(0,8);if(!chosen.length)return;
 const g=++generation,own=owner;busy=true;controller=new AbortController();const signal=controller.signal;render();message('Classifying the selected redacted subjects…');
 try{const messages=chosen.map(r=>({subject:C.redact(r.subject).slice(0,250)}));const response=await fetch('/api/inbox',{method:'POST',headers:{Authorization:'Bearer '+await auth(),'Content-Type':'application/json'},body:JSON.stringify({messages,consent:true}),signal,cache:'no-store'}),data=await response.json();if(g!==generation||own!==userId()||!active())return;if(!response.ok)throw Error(data.error||'AI unavailable.');for(const item of data.messages){if(!C.validAnalysis(item,chosen.length))continue;const row=chosen[item.index];row.category=item.category;if(item.category==='personal'){row.aiEligible=false;row.privateMail=true;row.analysis=null;}else row.analysis=item;}selection.clear();$('#inboxAiConsent').checked=false;message('AI classification ready. Review any unsure categories. '+(Number.isInteger(data.remainingMonth)?data.remainingMonth+' included scans left this month.':''));
 }catch(err){if(g===generation)message(err.message);}finally{if(g===generation){busy=false;controller=null;render();}}
}
function openReview(row){if(!active()||busy||demo)return;review={row,g:generation,owner};const f=$('#inboxReviewForm');f.elements.title.value=row.subject;f.elements.date.value='';f.elements.type.value='todo';f.elements.startTime.value='';f.elements.endTime.value='';f.elements.confirm.checked=false;$('#inboxReviewSource').textContent='No email body is read. Check Outlook and manually enter a date.';$('#inboxReview').showModal();}
$('#inboxReviewForm').addEventListener('submit',async e=>{e.preventDefault();const saved=review,f=e.currentTarget;if(!saved||!active()||saved.owner!==userId()||saved.g!==generation||!f.elements.confirm.checked)return;const value=Object.fromEntries(new FormData(f));const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(account+'|'+saved.row.id));if(!active()||saved!==review||saved.owner!==userId()||saved.g!==generation)return;const item=C.makeTask({...value,sourceKey:base64url(new Uint8Array(digest))},bridge.getState().items,crypto.randomUUID());if(!item){$('#inboxReviewSource').textContent='Check the date/times or remove an existing item created from this message first.';return;}bridge.getState().items.push(item);bridge.save();$('#inboxReview').close();review=null;message('Reviewed '+(item.type==='todo'?'task':'calendar event')+' added to your planner. Outlook was not changed.');});
$('#inboxReviewCancel').onclick=()=>{$('#inboxReview').close();review=null;};
$('#inboxConnect').onclick=connect;$('#inboxSync').onclick=sync;$('#inboxDisconnect').onclick=()=>{clearSession();message('Disconnected. Email subjects and AI results cleared from this tab. To revoke Microsoft consent, use your Microsoft account app permissions.');};$('#inboxApplyAI').onclick=analyse;
$('#inboxDemo').onclick=()=>{clearSession();demo=true;mode='all';const examples=['CareerConnect: internship fair','Student founder programme','Professor: project meeting','NTU workshop series','University service notice','Weekly student digest','Update'];rows=examples.map((subject,i)=>({...C.classify({id:'demo-'+i,subject,receivedDateTime:new Date().toISOString(),isRead:i>2}),aiEligible:false}));message('Sample inbox. No real mail or AI calls.');render();};
$('#inboxSaveInterests').onclick=()=>{if(!active())return;const state=bridge.getState();state.academic??={};state.academic.inboxInterests=[...chosenInterests];bridge.save();message('Interest categories saved to your planner; no email contents saved.');};
 $('#inboxReadConsent').onchange=render;$('#inboxAiConsent').onchange=render;$('#inboxQuery').oninput=e=>{query=e.target.value.trim().toLowerCase();render();};
for(const key of C.interests){const label=node('label',C.categories[key],'check-line'),check=node('input');check.type='checkbox';check.checked=chosenInterests.includes(key);check.onchange=()=>{chosenInterests=[...$('#inboxInterests').querySelectorAll('input:checked')].map(c=>c.value);$('#inboxAiConsent').checked=false;render();};check.value=key;label.prepend(check);$('#inboxInterests').append(label);}
window.addEventListener('planner-auth-changed',()=>{if((owner&&owner!==userId())||(oauth&&oauth.own!==userId()))clearSession();if(checkedUser!==userId()){cfg=null;checkedUser='';configure();}render();});
window.addEventListener('pagehide',()=>{clearSession();});window.addEventListener('pageshow',()=>render());
setInterval(()=>{if(oauth?.popup?.closed){clearSession();message('Microsoft sign-in window was closed. Reconnect to try again.');}if(token&&!active()){clearSession();message('Outlook session expired. Reconnect to continue.');}},15000);
window.openSmartInbox=()=>{const saved=bridge.getState().academic?.inboxInterests;if(Array.isArray(saved)&&!active()&&!demo){chosenInterests=saved.filter(x=>C.interests.includes(x));for(const i of $('#inboxInterests').querySelectorAll('input'))i.checked=chosenInterests.includes(i.value);}configure();render();};render();
})();
