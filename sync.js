(()=>{
  const DATA='sheetdesk.local.v1',META='hamulal.mongo.sync.v1',SESSION='hamulal.mongo.key';
  if(!/^https?:$/.test(location.protocol))return;
  const read=()=>{try{return JSON.parse(localStorage.getItem(DATA)||'null');}catch{return null;}};
  const meta=()=>{try{return JSON.parse(localStorage.getItem(META)||'null')||{};}catch{return {};}};
  const set=m=>localStorage.setItem(META,JSON.stringify(m));
  let key='',local=false,busy=false,timer,paused=false;
  const bar=document.createElement('button');bar.className='button subtle';bar.type='button';bar.textContent='Mongo sync: connect';
  (document.querySelector('.top-actions')||document.body).append(bar);
  const status=t=>{bar.textContent='Mongo sync: '+t;};
  const meaningful=s=>!!s&&(['clients','agents','sheets','panels','entries','results','transactions','allocations','sheetCuttings','pasteBatches'].some(k=>s[k]?.length)||['members','entries','results','cuttings','inbox'].some(k=>s.mtk?.[k]?.length));
  async function request(method='GET',body){
    const r=await fetch('/api/workspace',{method,headers:{...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'Sync failed.'),{status:r.status});return data;
  }
  function dialog(title,text,choices){
    return new Promise(resolve=>{
      const d=document.createElement('dialog');d.className='paste-dialog';
      const h=document.createElement('h2');h.textContent=title;const p=document.createElement('p');p.textContent=text;d.append(h,p);
      for(const [label,value] of choices){const b=document.createElement('button');b.className='button subtle';b.textContent=label;b.onclick=()=>d.close(value);d.append(b);}
      d.onclose=()=>{const v=d.returnValue;d.remove();resolve(v);};document.body.append(d);d.showModal();
    });
  }
  async function resolveRemote(remote){
    const local=read(),m=meta();
    if(JSON.stringify(local)===JSON.stringify(remote.state)){set({revision:remote.revision,dirty:false});return;}
    if(!remote.state){set({revision:remote.revision,dirty:!!local});return;}
    if(!meaningful(local)){localStorage.setItem(DATA,JSON.stringify(remote.state));set({revision:remote.revision,dirty:false});location.reload();return;}
    if(m.revision===remote.revision&&m.dirty){return;}
    const choice=await dialog('Sync conflict','Local and Atlas workspaces differ. Choose which complete workspace to keep. Export a backup first if you need both.',[['Keep local and upload','local'],['Use Atlas data','remote'],['Cancel','cancel']]);
    if(choice==='local'){set({revision:remote.revision,dirty:true});return;}
    if(choice==='remote'){localStorage.setItem(DATA,JSON.stringify(remote.state));set({revision:remote.revision,dirty:false});location.reload();return;}
    paused=true;status('conflict');throw Error('Sync paused.');
  }
  async function sync(initial=false){
    if((!key&&!local)||busy||paused)return;
    busy=true;
    try{
      const remote=await request(),m=meta();
      if(initial||m.revision===undefined){await resolveRemote(remote);}
      else if(remote.revision!==m.revision){
        if(m.dirty){await resolveRemote(remote);}
        else if(remote.state){
          if(document.querySelector('dialog[open]')||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'')){status('update waiting');return;}
          localStorage.setItem(DATA,JSON.stringify(remote.state));set({revision:remote.revision,dirty:false});location.reload();return;
        }else set({revision:remote.revision,dirty:!!read()});
      }
      const current=meta(),snapshot=read();
      if(current.dirty&&snapshot){
        const serialized=JSON.stringify(snapshot);
        const result=await request('PUT',{revision:current.revision,state:snapshot});
        set({revision:result.revision,dirty:JSON.stringify(read())!==serialized});
      }
      status(meta().dirty?'pending':'connected');
    }catch(e){if(e.status===409){paused=true;status('conflict');}else if(e.status===401){status('reconnect');sessionStorage.removeItem(SESSION);key='';local=false;}else if(!paused)status('offline');}
    finally{busy=false;}
  }
  window.addEventListener('workspace-saved',()=>{
    const m=meta();set({...m,dirty:true});if((key||local)&&!paused){status('pending');clearTimeout(timer);timer=setTimeout(()=>sync(),800);}
  });
  bar.onclick=async()=>{
    if((key||local)&&!paused){
      const choice=await dialog('Mongo sync','Manage this browser’s connection.',[['Sync now','sync'],['Logout','logout'],['Cancel','cancel']]);
      if(choice==='logout'){
        if(window.openWorkspaceLogin)await fetch('/api/login',{method:'DELETE'}).catch(()=>{});
        key='';local=false;paused=true;sessionStorage.removeItem(SESSION);status('disconnected');
        if(window.openWorkspaceLogin)window.openWorkspaceLogin();
        else {localStorage.setItem('hamulal.sync.disconnected','1');}
        return;
      }
      if(choice==='sync')await sync();return;
    }
    if(window.openWorkspaceLogin){window.openWorkspaceLogin();return;}
    localStorage.removeItem('hamulal.sync.disconnected');paused=false;await connect();
  };
  async function connect(){
    if(localStorage.getItem('hamulal.sync.disconnected')){status('disconnected');return;}
    sessionStorage.removeItem(SESSION);
    try{const r=await fetch('/api/local-session',{method:'POST'});if(r.ok){local=true;paused=false;await sync(true);return;}}catch{}
    try{await request();local=true;paused=false;await sync(true);return;}catch{}
    status('login required');
  }
  window.addEventListener('workspace-authenticated',()=>{paused=false;connect();});
  connect();
  setInterval(()=>{if((key||local)&&!paused)sync();},30000);
  window.addEventListener('online',()=>sync());
})();
