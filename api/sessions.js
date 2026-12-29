const auth=require('../auth-session.cjs');
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  let current;
  try{current=await auth.session(req);if(current?.legacy)current=await auth.issue(res,req);}
  catch{return res.status(503).json({error:'Session service unavailable.'});}
  if(!current)return res.status(401).json({error:'Login required.'});
  if(req.method!=='GET'&&!auth.sameOrigin(req))return res.status(403).json({error:'Invalid origin.'});
  try{
    if(req.method==='GET')return res.status(200).json({currentId:current._id,sessions:await auth.list()});
    if(req.method!=='DELETE')return res.status(405).json({error:'Method not allowed.'});
    const body=typeof req.body==='string'?(()=>{try{return JSON.parse(req.body)}catch{return {}}})():req.body||{};
    if(typeof body.sessionId!=='string')return res.status(400).json({error:'Choose a session to log out.'});
    await auth.revoke(body.sessionId);
    const isCurrent=body.sessionId===current._id;
    if(isCurrent)await auth.clear(req,res);
    return res.status(200).json({ok:true,current:isCurrent});
  }catch{return res.status(503).json({error:'Could not manage login sessions.'});}
};
