
(()=>{
  'use strict';
  const bridge=window.plannerBridge;
  const $=id=>document.getElementById(id);
  const form=$('creditRequestForm'), requestButton=$('requestAiCredits');
  if(!bridge||!form||!requestButton)return;
  let generation=0, account='', requestBusy=false, pending=false;
  const fields='id,user_id,requested_credits,reason,status,approved_credits,created_at,decided_at';
  const first=value=>Array.isArray(value)?value[0]:value;
  const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=String(value);if(cls)node.className=cls;return node};
  const label=n=>n+' scan'+(n===1?'':'s');
  const current=()=>bridge.getUser()?.id||'';
  const same=(id,token)=>id===current()&&token===generation;
  function resetUser(id){
    account=id;pending=false;requestBusy=false;requestButton.disabled=true;
    $('creditRequestControls').hidden=true;$('aiScanBalance').textContent=id?'Checking your scan allowance…':'Sign in with Google to see your allowance.';
    $('myCreditRequestStatus').textContent='Requests are reviewed by the admin before any extra scans are added.';
    $('adminCreditRequestList').replaceChildren();$('adminCreditRequestStatus').textContent='No requests loaded.';
    form.reset();
  }
  function showMyRequest(row){
    pending=row?.status==='pending';requestButton.disabled=requestBusy||pending;
    const status=$('myCreditRequestStatus');
    if(!row){status.textContent='Requests are reviewed by the admin before any extra scans are added.';return}
    if(pending)status.textContent='Pending: '+label(row.requested_credits)+' requested. Please wait for the admin to review it.';
    else if(row.status==='approved')status.textContent='Approved: '+label(row.approved_credits)+' added to your extra-credit balance.';
    else status.textContent='Your last request was declined. You may submit a new request if you need more scans.';
  }
  async function refresh(){
    const id=current(),token=++generation,client=bridge.getClient();
    if(id!==account)resetUser(id);
    if(!id||!client){resetUser('');return}
    $('creditRequestControls').hidden=!bridge.hasGoogleIdentity();
    requestButton.disabled=true;
    const balancePromise=client.rpc('get_ai_scan_allowance');
    const ownPromise=client.from('ai_credit_requests').select(fields).eq('user_id',id).order('id',{ascending:false}).limit(1);
    const rolePromise=client.from('app_admins').select('role').eq('user_id',id).maybeSingle();
    try{
      const [balance,own,role]=await Promise.all([balancePromise,ownPromise,rolePromise]);
      if(!same(id,token))return;
      if(balance.error)$('aiScanBalance').textContent='Could not load your scan allowance. Try Refresh status.';
      else{
        const row=first(balance.data);
        $('aiScanBalance').textContent=row?label(row.remaining_month)+' of 5 included remaining this month · '+label(row.bonus_credits)+' extra available.':'Scan allowance unavailable.';
      }
      if(own.error){$('myCreditRequestStatus').textContent='Could not load your request status. Refresh before submitting.';requestButton.disabled=true;}
      else showMyRequest(first(own.data));
      if(role.error||role.data?.role!=='owner'){
        $('adminCreditRequestList').replaceChildren();$('adminCreditRequestStatus').textContent='Owner access required.';return;
      }
      await loadQueue(client,id,token);
    }catch{
      if(same(id,token)){$('aiScanBalance').textContent='Could not load scan allowance. Try refreshing.';$('myCreditRequestStatus').textContent='Could not load request status.';requestButton.disabled=true;}
    }
  }
  async function loadQueue(client,id,token){
    $('adminCreditRequestStatus').textContent='Loading requests…';
    const {data,error}=await client.from('ai_credit_requests').select(fields).eq('status','pending').order('id',{ascending:true}).limit(100);
    if(!same(id,token))return;
    if(error){$('adminCreditRequestStatus').textContent='Could not load requests. Try Refresh.';return}
    const list=data||[];
    const ids=[...new Set(list.map(row=>row.user_id))];
    let labels=new Map();
    if(ids.length){
      const profiles=await client.from('user_profiles').select('user_id,username').in('user_id',ids);
      if(!same(id,token))return;
      if(!profiles.error)labels=new Map((profiles.data||[]).map(row=>[row.user_id,row.username?'@'+row.username:'Unnamed account']));
    }
    const holder=$('adminCreditRequestList');holder.replaceChildren();
    $('adminCreditRequestStatus').textContent=list.length?list.length+' pending request'+(list.length===1?'':'s')+(list.length===100?' (showing up to 100)':''):'No pending requests.';
    for(const row of list){
      const card=el('article',undefined,'credit-request-row');
      card.append(el('strong',(labels.get(row.user_id)||'Account '+String(row.user_id).slice(0,8))+' · '+label(row.requested_credits)),el('small',new Date(row.created_at).toLocaleString('en-SG'),'fine-print'));
      if(row.reason)card.append(el('p',row.reason));
      const buttons=el('div',undefined,'button-row'),approve=el('button','Approve '+label(row.requested_credits),'primary'),decline=el('button','Decline','secondary');
      approve.type=decline.type='button';
      const decide=async yes=>{
        if(current()!==id||approve.disabled)return;
        approve.disabled=decline.disabled=true;
        $('adminCreditRequestStatus').textContent='Saving decision…';
        try{
          const result=await client.rpc('review_ai_credit_request',{request_id:row.id,approve:yes});
          if(current()!==id)return;
          if(result.error)throw result.error;
          await refresh();
        }catch{
          if(current()===id){$('adminCreditRequestStatus').textContent='Decision could not be saved. Refresh to check whether it is still pending.';approve.disabled=decline.disabled=false;}
        }
      };
      approve.addEventListener('click',()=>decide(true));decline.addEventListener('click',()=>decide(false));buttons.append(approve,decline);card.append(buttons);holder.append(card);
    }
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const id=current(),client=bridge.getClient(),amount=Number(form.elements.amount.value),reason=form.elements.reason.value.trim();
    if(!id||!client||!bridge.hasGoogleIdentity()||requestBusy||pending||requestButton.disabled)return;
    if(!Number.isInteger(amount)||amount<1||amount>10||reason.length>300){$('myCreditRequestStatus').textContent='Request between 1 and 10 scans and use at most 300 characters.';return}
    requestBusy=true;requestButton.disabled=true;$('myCreditRequestStatus').textContent='Sending request…';
    try{
      const {error}=await client.rpc('request_ai_scan_credits',{credits_requested:amount,request_reason:reason});
      if(current()!==id)return;
      if(error)throw error;
      form.reset();requestBusy=false;await refresh();
    }catch(error){
      if(current()===id){requestBusy=false;if(error.code==='23505'){await refresh();return}
        requestButton.disabled=pending;$('myCreditRequestStatus').textContent='Request could not be sent. Try again.';}
    }
  });
  $('refreshMyCredits').addEventListener('click',refresh);
  $('refreshCreditRequests').addEventListener('click',refresh);
  window.addEventListener('planner-auth-changed',refresh);
  document.querySelectorAll('[data-view="settings"],[data-view="admin"]').forEach(nav=>nav.addEventListener('click',()=>setTimeout(refresh,0)));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&($('settingsView').classList.contains('active')||$('adminView').classList.contains('active')))refresh()});
  refresh();
})();
