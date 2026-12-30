const {test}=require('node:test'),assert=require('node:assert/strict'),handler=require('../api/sync-config');
const jwt=role=>['e30',Buffer.from(JSON.stringify({role})).toString('base64url'),'signature'].join('.');
function invoke(key,url='https://example.supabase.co'){
  const saved={...process.env};try{
    process.env.SUPABASE_URL=url;process.env.SUPABASE_PUBLISHABLE_KEY=key;
    const res={status(n){this.code=n;return this},setHeader(){return this},json(b){this.body=b;return this}};
    handler({method:'GET'},res);return res;
  }finally{for(const k of Object.keys(process.env))if(!(k in saved))delete process.env[k];Object.assign(process.env,saved)}
}
test('only publishable and legacy anon credentials may leave the server',()=>{
  for(const key of ['sb_publishable_example',jwt('anon')])assert.equal(invoke(key).code,200);
  for(const key of ['sb_secret_example',jwt('service_role'),'unknown']){const r=invoke(key);assert.equal(r.code,503);assert.ok(!('key' in r.body))}
  assert.equal(invoke('sb_publishable_example','http://example.supabase.co').code,503);
});
