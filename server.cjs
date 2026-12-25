const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
require('dotenv').config({quiet:true});
const {MongoClient}=require('mongodb');
let uri=process.env.MONGODB_URI;
if(!uri||!process.env.SYNC_ACCESS_KEY)throw Error('Set MONGODB_URI and SYNC_ACCESS_KEY in .env.');
if(!uri.includes('@')){
  const user=encodeURIComponent(process.env.MONGODB_USERNAME||'');
  const pass=encodeURIComponent(process.env.MONGODB_PASSWORD||'');
  uri=uri.replace(/^(mongodb(?:\+srv)?:\/\/)/,'$1'+user+':'+pass+'@');
}
const client=new MongoClient(uri,{serverSelectionTimeoutMS:10000});
const key=Buffer.from(process.env.SYNC_ACCESS_KEY);
const localSession=crypto.randomBytes(32).toString('hex');
const localHost=()=>['127.0.0.1','localhost','::1'].includes(process.env.HOST||'127.0.0.1');
const loopbackRequest=req=>localHost()&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host||'')&&req.headers['sec-fetch-site']==='same-origin';
const files=new Set(['index.html','comparison.html','styles.css','app.js','engine.js','enhancements.js','mtk-grid.js','mtk.js','paste-batches.js','paste.js','patti-table.js','sheet-cutting.js','sync.js','auth-ui.js','logo.png','favicon.png']);
const validAuth=req=>{
  const cookie=(req.headers.cookie||'').split('; ').find(x=>x.startsWith('hamulal_session='))?.slice(16);
  if(cookie===localSession&&localHost())return true;
  const provided=Buffer.from((req.headers.authorization||'').replace(/^Bearer /,''));
  return provided.length===key.length&&crypto.timingSafeEqual(provided,key);
};
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
async function start(){
  await client.connect();
  const coll=client.db(process.env.MONGODB_DATABASE||'hamulal_maharaj').collection('workspaces');
  await coll.updateOne({_id:'default'},{$setOnInsert:{revision:0,state:null,updatedAt:new Date()}},{upsert:true});
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/api/local-session'){
        if(req.method!=='POST'||!loopbackRequest(req))return json(res,403,{error:'Local session unavailable.'});
        res.setHeader('Set-Cookie','hamulal_session='+localSession+'; HttpOnly; SameSite=Strict; Path=/');return json(res,200,{ok:true});
      }
      if(url.pathname==='/api/workspace'){
        if(!validAuth(req))return json(res,401,{error:'Invalid sync access key.'});
        if(req.method==='GET'){
          const doc=await coll.findOne({_id:'default'});
          return json(res,200,{revision:doc.revision,state:doc.state});
        }
        if(req.method==='PUT'){
          if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'JSON required.'});
          let size=0,chunks=[];
          for await(const chunk of req){size+=chunk.length;if(size>12*1024*1024)return json(res,413,{error:'Workspace exceeds 12 MB.'});chunks.push(chunk);}
          let body;try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{return json(res,400,{error:'Invalid JSON.'});}
          if(!Number.isSafeInteger(body.revision)||!body.state||typeof body.state!=='object'||Array.isArray(body.state))return json(res,400,{error:'Invalid workspace.'});
          const result=await coll.updateOne({_id:'default',revision:body.revision},{$set:{state:body.state,updatedAt:new Date()},$inc:{revision:1}});
          if(!result.matchedCount)return json(res,409,{error:'Remote workspace changed. Resolve the conflict before syncing.'});
          return json(res,200,{revision:body.revision+1});
        }
        return json(res,405,{error:'Method not allowed.'});
      }
      const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
      if(req.method!=='GET'||!files.has(name))return json(res,404,{error:'Not found.'});
      const ext=path.extname(name),type=ext==='.png'?'image/png':ext==='.html'?'text/html; charset=utf-8':ext==='.css'?'text/css; charset=utf-8':'text/javascript; charset=utf-8';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});
      fs.createReadStream(path.join(__dirname,name)).pipe(res);
    }catch{if(!res.headersSent)json(res,500,{error:'Sync service unavailable.'});else res.end();}
  });
  server.listen(Number(process.env.PORT)||3000,process.env.HOST||'127.0.0.1',()=>console.log('HAMULAL MAHARAJ sync server listening on port '+(Number(process.env.PORT)||3000)));
}
start().catch(()=>{console.error('MongoDB connection or initialization failed. Check local configuration and Atlas network access.');process.exitCode=1;});
