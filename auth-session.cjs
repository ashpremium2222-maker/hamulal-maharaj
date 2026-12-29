const crypto=require('node:crypto');
const {MongoClient}=require('mongodb');
const seconds=365*24*60*60;
const COOKIE='__Host-hamulal_sync';
const secret=()=>process.env.SYNC_ACCESS_KEY||'';
let sessionsPromise;
function equal(a,b){const x=Buffer.from(a||''),y=Buffer.from(b||'');return !!x.length&&x.length===y.length&&crypto.timingSafeEqual(x,y);}
function bearer(req){return equal((req.headers.authorization||'').replace(/^Bearer /,''),secret());}
function signature(payload){return crypto.createHmac('sha256',secret()).update('hamulal-session-v3:'+crypto.createHash('sha256').update(process.env.APP_LOGIN_PASSWORD||'').digest('hex')+':'+payload).digest('base64url');}
function cookieValue(req){return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';}
function sessionId(value){return crypto.createHash('sha256').update(value).digest('hex');}
async function sessions(){
  if(!process.env.MONGODB_URI||!secret())throw Error('Session storage is not configured.');
  if(!sessionsPromise){
    let uri=process.env.MONGODB_URI;
    if(!uri.includes('@'))uri=uri.replace(/^(mongodb(?:\+srv)?:\/\/)/,'$1'+encodeURIComponent(process.env.MONGODB_USERNAME||'')+':'+encodeURIComponent(process.env.MONGODB_PASSWORD||'')+'@');
    const client=new MongoClient(uri,{serverSelectionTimeoutMS:10000});
    sessionsPromise=client.connect().then(()=>client.db(process.env.MONGODB_DATABASE||'hamulal_maharaj').collection('login_sessions')).catch(e=>{sessionsPromise=null;throw e;});
  }
  return sessionsPromise;
}
function location(req){
  const read=name=>{try{return decodeURIComponent(String(req.headers[name]||'')).trim();}catch{return '';}};
  const city=read('x-vercel-ip-city'),region=read('x-vercel-ip-country-region'),country=read('x-vercel-ip-country');
  return [city,region,country].filter((x,i,a)=>x&&a.indexOf(x)===i).join(', ')||'Location unavailable';
}
async function session(req){
  if(!secret()||!(process.env.APP_LOGIN_PASSWORD||''))return false;
  const cookie=cookieValue(req);if(!cookie)return false;
  const parts=cookie.split('.');
  // Preserve existing stateless sessions until they next reach an API, then upgrade them.
  if(parts.length===2){const [payload,sig]=parts;if(payload&&Number(payload)>Math.floor(Date.now()/1000)&&equal(sig,signature(payload)))return {legacy:true};return false;}
  if(parts.length!==3)return false;
  const [payload,token,sig]=parts;
  if(!payload||!token||Number(payload)<=Math.floor(Date.now()/1000)||!equal(sig,signature(payload+'.'+token)))return false;
  const coll=await sessions();
  const record=await coll.findOne({_id:sessionId(token),expiresAt:{$gt:new Date()},revokedAt:{$exists:false}});
  if(record&&Date.now()-new Date(record.lastSeenAt||record.createdAt||0).getTime()>5*60*1000){
    record.lastSeenAt=new Date();await coll.updateOne({_id:record._id,revokedAt:{$exists:false}},{$set:{lastSeenAt:record.lastSeenAt}});
  }
  return record||false;
}
async function issue(res,req){
  const token=crypto.randomBytes(32).toString('base64url'),expiresAt=new Date(Date.now()+seconds*1000),payload=String(Math.floor(expiresAt.getTime()/1000));
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'Unknown').split(',')[0].trim().slice(0,128);
  const coll=await sessions();
  const record={_id:sessionId(token),ip,location:location(req),userAgent:String(req.headers['user-agent']||'Unknown device').slice(0,512),createdAt:new Date(),lastSeenAt:new Date(),expiresAt};
  await coll.insertOne(record);
  res.setHeader('Set-Cookie',COOKIE+'='+payload+'.'+token+'.'+signature(payload+'.'+token)+'; Path=/; Max-Age='+seconds+'; HttpOnly; Secure; SameSite=Strict');
  return record;
}
async function clear(req,res){
  const current=await session(req).catch(()=>false);
  if(current&&!current.legacy)await (await sessions()).updateOne({_id:current._id,revokedAt:{$exists:false}},{$set:{revokedAt:new Date()}});
  res.setHeader('Set-Cookie',COOKIE+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
}
async function list(){
  const coll=await sessions();
  return coll.find({expiresAt:{$gt:new Date()},revokedAt:{$exists:false}}).sort({lastSeenAt:-1}).project({ip:1,location:1,userAgent:1,createdAt:1,lastSeenAt:1}).toArray();
}
async function revoke(id){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))return false;
  const result=await (await sessions()).updateOne({_id:id,revokedAt:{$exists:false}},{$set:{revokedAt:new Date()}});
  return !!result.modifiedCount;
}
function sameOrigin(req){
  try{return !!req.headers.origin&&new URL(req.headers.origin).host===req.headers.host&&new URL(req.headers.origin).protocol==='https:';}catch{return false;}
}
function password(value){
  const expected=process.env.APP_LOGIN_PASSWORD||'';
  if(!expected.length||typeof value!=='string'||value.length>1024)return false;
  const digest=x=>crypto.createHash('sha256').update(x).digest();
  return crypto.timingSafeEqual(digest(value),digest(expected));
}
module.exports={bearer,session,issue,clear,list,revoke,sameOrigin,password};
