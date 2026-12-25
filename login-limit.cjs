const crypto=require('node:crypto');
const {MongoClient}=require('mongodb');
let collectionPromise;
async function collection(){
  if(!collectionPromise){
    let uri=process.env.MONGODB_URI;
    if(!uri||!process.env.SYNC_ACCESS_KEY)throw Error('Not configured');
    if(!uri.includes('@'))uri=uri.replace(/^(mongodb(?:\+srv)?:\/\/)/,'$1'+encodeURIComponent(process.env.MONGODB_USERNAME||'')+':'+encodeURIComponent(process.env.MONGODB_PASSWORD||'')+'@');
    const client=new MongoClient(uri,{serverSelectionTimeoutMS:10000});
    collectionPromise=client.connect().then(()=>client.db(process.env.MONGODB_DATABASE||'hamulal_maharaj').collection('login_attempts')).catch(e=>{collectionPromise=null;throw e;});
  }
  return collectionPromise;
}
async function allowed(req){
  const coll=await collection(),weak=(process.env.APP_LOGIN_PASSWORD||'').length<8;
  const windowMs=weak?3600000:900000,limit=weak?3:15,slot=Math.floor(Date.now()/windowMs);
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const hashed=crypto.createHmac('sha256',process.env.SYNC_ACCESS_KEY).update(ip).digest('hex');
  const keys=weak?['global:'+slot,'ip:'+hashed+':'+slot]:['ip:'+hashed+':'+slot,'global:'+slot];
  const limits=weak?[limit,limit]:[limit,100];
  for(let i=0;i<keys.length;i++){
    const doc=await coll.findOneAndUpdate({_id:keys[i]},{$inc:{count:1},$setOnInsert:{expiresAt:new Date((slot+2)*windowMs)}},{upsert:true,returnDocument:'after'});
    if(doc.count>limits[i])return false;
  }
  return {release:()=>coll.updateMany({_id:{$in:keys},count:{$gt:0}},{$inc:{count:-1}})};
}
module.exports={allowed};
