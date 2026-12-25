const auth=require('../auth-session.cjs');
const {MongoClient}=require('mongodb');
let connection;
async function collection(){
  let uri=process.env.MONGODB_URI;
  if(!uri||!process.env.SYNC_ACCESS_KEY)throw Error('Not configured');
  if(!uri.includes('@'))uri=uri.replace(/^(mongodb(?:\+srv)?:\/\/)/,'$1'+encodeURIComponent(process.env.MONGODB_USERNAME||'')+':'+encodeURIComponent(process.env.MONGODB_PASSWORD||'')+'@');
  if(!connection){
    const client=new MongoClient(uri,{serverSelectionTimeoutMS:10000});
    connection=client.connect().then(async()=>{
      const coll=client.db(process.env.MONGODB_DATABASE||'hamulal_maharaj').collection('workspaces');
      await coll.updateOne({_id:'default'},{$setOnInsert:{revision:0,state:null,updatedAt:new Date()}},{upsert:true});
      return coll;
    }).catch(e=>{connection=null;throw e;});
  }
  return connection;
}
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const bearer=auth.bearer(req),session=auth.session(req);
  if(req.method==='POST'){
    if(!bearer)return res.status(401).json({error:'Invalid sync access key.'});
    auth.issue(res);return res.status(200).json({ok:true});
  }
  if(!bearer&&!session)return res.status(401).json({error:'Sync connection required.'});
  if(!bearer&&req.method!=='GET'&&!auth.sameOrigin(req))return res.status(403).json({error:'Invalid origin.'});
  if(req.method==='DELETE'){auth.clear(res);return res.status(200).json({ok:true});}
  if(session)auth.issue(res);
  try{
    const coll=await collection();
    if(req.method==='GET'){
      const doc=await coll.findOne({_id:'default'});return res.status(200).json({revision:doc.revision,state:doc.state});
    }
    if(req.method==='PUT'){
      const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
      if(!body||!Number.isSafeInteger(body.revision)||!body.state||typeof body.state!=='object'||Array.isArray(body.state))return res.status(400).json({error:'Invalid workspace.'});
      const result=await coll.updateOne({_id:'default',revision:body.revision},{$set:{state:body.state,updatedAt:new Date()},$inc:{revision:1}});
      if(!result.matchedCount)return res.status(409).json({error:'Remote workspace changed. Resolve the conflict before syncing.'});
      return res.status(200).json({revision:body.revision+1});
    }
    return res.status(405).json({error:'Method not allowed.'});
  }catch{return res.status(503).json({error:'Sync service unavailable.'});}
};
