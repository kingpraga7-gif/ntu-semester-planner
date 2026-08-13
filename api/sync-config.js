function send(response,status,body){response.status(status).setHeader('Cache-Control','no-store').json(body)}

module.exports=function syncConfig(request,response){
  if(request.method!=='GET')return send(response,405,{error:'Use GET'});
  const url=process.env.SUPABASE_URL;
  const key=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY;
  if(!url||!key)return send(response,503,{error:'Cloud sync is not configured'});
  return send(response,200,{url,key});
};
