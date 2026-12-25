const auth=require('../auth-session.cjs');
const limiter=require('../login-limit.cjs');
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET')return res.status(200).json({authenticated:auth.session(req)});
  if(!auth.sameOrigin(req))return res.status(403).json({error:'Invalid origin.'});
  if(req.method==='DELETE'){auth.clear(res);return res.status(200).json({ok:true});}
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'});
  const body=typeof req.body==='string'?(()=>{try{return JSON.parse(req.body)}catch{return {}}})():req.body;
  let permit;
  try{
    permit=await limiter.allowed(req);
    if(!permit)return res.status(429).json({error:'Too many login attempts. Try again after the current rate-limit window.'});
  }catch{return res.status(503).json({error:'Login service unavailable.'});}
  if(!auth.password(body?.password))return res.status(401).json({error:'Incorrect password.'});
  await permit.release().catch(()=>{});
  auth.issue(res);return res.status(200).json({ok:true});
};
