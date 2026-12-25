const auth=require('../auth-session.cjs');
const crypto=require('node:crypto');
const attempts=new Map();
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET')return res.status(200).json({authenticated:auth.session(req)});
  if(!auth.sameOrigin(req))return res.status(403).json({error:'Invalid origin.'});
  if(req.method==='DELETE'){auth.clear(res);return res.status(200).json({ok:true});}
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'});
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const id=crypto.createHash('sha256').update(ip).digest('hex'),now=Date.now();
  let a=attempts.get(id);
  if(!a||now-a.time>60000){a={time:now,count:0};attempts.set(id,a);}
  if(a.count>=10)return res.status(429).json({error:'Too many attempts. Try again in a minute.'});
  const body=typeof req.body==='string'?(()=>{try{return JSON.parse(req.body)}catch{return {}}})():req.body;
  if(!auth.password(body?.password)){a.count++;return res.status(401).json({error:'Incorrect password.'});}
  attempts.delete(id);auth.issue(res);return res.status(200).json({ok:true});
};
