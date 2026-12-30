function send(response,status,body){response.status(status).setHeader('Cache-Control','no-store').json(body)}

// This endpoint is intentionally public. Never return an elevated credential,
// even if someone mistakenly puts it in the publishable-key environment variable.
function isPublicKey(key){
  if(typeof key!=='string')return false;
  if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return true;
  if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key))return false;
  try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString('utf8')).role==='anon'}catch{return false}
}

module.exports=function syncConfig(request,response){
  if(request.method!=='GET')return send(response,405,{error:'Use GET'});
  const url=process.env.SUPABASE_URL;
  const key=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY;
  let validUrl=false;
  try{const parsed=new URL(url);validUrl=parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.search&&!parsed.hash}catch{}
  if(!validUrl||!isPublicKey(key))return send(response,503,{error:'Cloud sync is not configured'});
  return send(response,200,{url,key});
};
