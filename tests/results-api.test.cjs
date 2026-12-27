const {test}=require('node:test'),assert=require('node:assert/strict'),handler=require('../api/read-timetable.js');
test('results reader uses existing auth and quota, report schema, and no OpenAI storage',async()=>{
 const original=global.fetch,env={...process.env},calls=[];
 try{
 Object.assign(process.env,{OPENAI_API_KEY:'test',SUPABASE_URL:'https://test.invalid',SUPABASE_PUBLISHABLE_KEY:'test'});
 global.fetch=async(url,options)=>{calls.push({url,options});
 const obj=url.includes('/auth/')?{app_metadata:{providers:['google']}}:url.includes('/rpc/')?[{allowed:true,remaining_today:1}]:{status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({isResultsReport:true,modules:[{module:'AB1201',title:'Finance',au:3,grade:'A'}],reportedGpa:4.5,reportedCgpa:4.3,warnings:[]})}]}]};
 return new Response(JSON.stringify(obj),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const response={setHeader(){},status(n){this.statusCode=n;return this},json(body){this.body=body;return this}};
 await handler({method:'POST',headers:{authorization:'Bearer test'},body:{mode:'results',images:['data:image/jpeg;base64,AA==']}},response);
 assert.equal(response.statusCode,200);assert.equal(response.body.modules[0].grade,'A');assert.equal(calls.length,3);
 const payload=JSON.parse(calls[2].options.body);assert.equal(payload.store,false);assert.equal(payload.text.format.name,'semester_results');assert.equal(payload.text.format.strict,true);assert.equal(response.body.reportedCgpa,4.3);assert.deepEqual(payload.text.format.schema.properties.reportedCgpa.type,['number','null']);
 }finally{global.fetch=original;for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env)}
});
test('registration reader requests course AU as a nullable structured field',async()=>{
 const original=global.fetch,env={...process.env};let payload;
 try{
 Object.assign(process.env,{OPENAI_API_KEY:'test',SUPABASE_URL:'https://test.invalid',SUPABASE_PUBLISHABLE_KEY:'test'});
 global.fetch=async(url,options)=>{
 const obj=url.includes('/auth/')?{app_metadata:{providers:['google']}}:url.includes('/rpc/')?[{allowed:true}]:{status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({isRegistrationTable:true,rowCount:1,classes:[{module:'SC1002',au:2}],warnings:[]})}]}]};
 if(url.includes('openai.com'))payload=JSON.parse(options.body);
 return new Response(JSON.stringify(obj),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const response={setHeader(){},status(n){this.statusCode=n;return this},json(body){this.body=body;return this}};
 await handler({method:'POST',headers:{authorization:'Bearer test'},body:{images:['data:image/jpeg;base64,AA==']}},response);
 assert.equal(response.statusCode,200);assert.equal(response.body.classes[0].au,2);
 const schema=payload.text.format.schema.properties.classes.items;
 assert.ok(schema.required.includes('au'));assert.deepEqual(schema.properties.au.type,['number','null']);
 }finally{global.fetch=original;for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env)}
});
