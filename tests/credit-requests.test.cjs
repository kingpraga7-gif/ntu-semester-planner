const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../credit-requests.js'),'utf8');
const schema=fs.readFileSync(path.join(__dirname,'../supabase-ai-credit-requests-migration.sql'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class Element{
 constructor(){this.children=[];this.events={};this.disabled=false;this.hidden=false;this.textContent='';this.classList={contains:()=>false};}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children}
 addEventListener(type,func){this.events[type]=func}
}
function setup(isOwner=false){
 const ids=['creditRequestForm','requestAiCredits','creditRequestControls','aiScanBalance','myCreditRequestStatus','adminCreditRequestList','adminCreditRequestStatus','refreshMyCredits','refreshCreditRequests','settingsView','adminView'];
 const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
 const form=elements.creditRequestForm;
 form.elements={amount:{value:'5'},reason:{value:'Need to check results'}};
 form.reset=()=>{form.elements.amount.value='5';form.elements.reason.value=''};
 const logged=[],uid=isOwner?'owner':'student';
 let requests=isOwner?[{id:19,user_id:'student',requested_credits:4,reason:'<b>real text</b>',status:'pending',created_at:'2026-12-30T00:00:00Z'}]:[];
 const rpc=async(name,args)=>{logged.push({name,args});if(name==='get_ai_scan_allowance')return{data:[{remaining_month:2,bonus_credits:1}]};if(name==='request_ai_scan_credits'){requests.push({id:21,user_id:uid,requested_credits:args.credits_requested,reason:args.request_reason,status:'pending'});return{data:21}}if(name==='review_ai_credit_request'){requests=requests.filter(r=>r.id!==args.request_id);return{data:null}}throw Error(name)};
 const from=table=>{const filters={};let query={select(){return query},eq(k,v){filters[k]=v;return query},order(){return query},limit(){return query},in(){return query},maybeSingle(){return Promise.resolve({data:table==='app_admins'&&isOwner?{role:'owner'}:null})},then(resolve){let rows=table==='user_profiles'?[{user_id:'student',username:'tester'}]:requests.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v));logged.push({table,filters});return Promise.resolve({data:rows}).then(resolve)}};return query};
 const client={rpc,from},user={id:uid},context={window:{plannerBridge:{getUser:()=>user,getClient:()=>client,hasGoogleIdentity:()=>true},addEventListener(){}},document:{getElementById:id=>elements[id],createElement:()=>new Element(),querySelectorAll:()=>[],addEventListener(){}},setTimeout,Date,Map,Set,Number,String,Array};
 vm.runInNewContext(source,context);
 return{elements,logged,form};
}
test('student can request once, sees pending approval and cannot access admin queue',async()=>{
 const {elements,logged,form}=setup();await tick();
 assert.match(elements.aiScanBalance.textContent,/2 scans of 5 included/);
 assert.equal(elements.requestAiCredits.disabled,false);form.elements.reason.value='Need a few more';
 await form.events.submit({preventDefault(){}});await tick();
 assert.match(elements.myCreditRequestStatus.textContent,/Pending: 5 scans/);
 assert.equal(elements.requestAiCredits.disabled,true);
 await form.events.submit({preventDefault(){}});assert.equal(logged.filter(x=>x.name==='request_ai_scan_credits').length,1);
 assert.equal(logged.filter(x=>x.table==='ai_credit_requests'&&x.filters.status==='pending').length,0);
});
test('owner sees request text safely and can approve exactly the selected request',async()=>{
 const {elements,logged}=setup(true);await tick();await tick();
 const card=elements.adminCreditRequestList.children[0];assert.ok(card);
 assert.equal(card.children[2].textContent,'<b>real text</b>');
 const approve=card.children[3].children[0];assert.equal(approve.textContent,'Approve 4 scans');
 await approve.events.click();await tick();await tick();
 assert.ok(logged.some(x=>x.name==='review_ai_credit_request'&&x.args.request_id===19&&x.args.approve===true));
 assert.equal(elements.adminCreditRequestList.children.length,0);
});
test('migration defines a monthly-only allowance, pending uniqueness and owner review',()=>{
 assert.match(schema,/monthly_limit constant integer := 5/);assert.doesNotMatch(schema,/daily_limit/);
 assert.match(schema,/unique index if not exists ai_credit_requests_one_pending/);
 assert.match(schema,/caller is null or not public\.is_app_admin\(\)/);
 assert.match(schema,/for update/);assert.match(schema,/enable row level security/);
});
