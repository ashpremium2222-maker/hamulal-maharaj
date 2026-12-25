const crypto=require('node:crypto');
const seconds=365*24*60*60;
const secret=()=>process.env.SYNC_ACCESS_KEY||'';
function equal(a,b){const x=Buffer.from(a||''),y=Buffer.from(b||'');return !!x.length&&x.length===y.length&&crypto.timingSafeEqual(x,y);}
function bearer(req){return equal((req.headers.authorization||'').replace(/^Bearer /,''),secret());}
function signature(payload){return crypto.createHmac('sha256',secret()).update('hamulal-session-v3:'+crypto.createHash('sha256').update(process.env.APP_LOGIN_PASSWORD||'').digest('hex')+':'+payload).digest('base64url');}
function session(req){
  if(!secret()||!(process.env.APP_LOGIN_PASSWORD||''))return false;
  const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-hamulal_sync='))?.slice('__Host-hamulal_sync='.length);
  if(!cookie)return false;
  const [payload,sig,extra]=cookie.split('.');
  return !!payload&&!!sig&&!extra&&equal(sig,signature(payload))&&Number(payload)>Math.floor(Date.now()/1000);
}
function issue(res){
  const payload=String(Math.floor(Date.now()/1000)+seconds);
  res.setHeader('Set-Cookie','__Host-hamulal_sync='+payload+'.'+signature(payload)+'; Path=/; Max-Age='+seconds+'; HttpOnly; Secure; SameSite=Strict');
}
function clear(res){res.setHeader('Set-Cookie','__Host-hamulal_sync=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');}
function sameOrigin(req){
  try{return !!req.headers.origin&&new URL(req.headers.origin).host===req.headers.host&&new URL(req.headers.origin).protocol==='https:';}catch{return false;}
}
function password(value){
  const expected=process.env.APP_LOGIN_PASSWORD||'';
  if(!expected.length||typeof value!=='string'||value.length>1024)return false;
  const digest=x=>crypto.createHash('sha256').update(x).digest();
  return crypto.timingSafeEqual(digest(value),digest(expected));
}
module.exports={bearer,session,issue,clear,sameOrigin,password};
