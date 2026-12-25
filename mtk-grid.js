function installMtkSheet(ctx) {
  const {$,h,id,today,toast,persistQuiet,getSheet,getState,getMarket,getClient}=ctx, R=MtkRules;
  const root=$('nfMtkSheet'), values=PattiTable.flat();
  const key=p=>String(p).padStart(3,'0');
  let sheetId='', context={date:today(),market:'',mode:'Open',percent:0,pan:true,subtype:'Other'}, changes=new Map(), pending=[], mounted=false;
  const drafts=new Map();
  let stagedEvents=[],editSession=null;
  const S=()=>getState().mtk;
  const fmt=n=>(Number(n)||0).toFixed(2);
  function stage(list){
    if(!getMarket()){toast('Select a named market above the tabs first.');return false;}
    if(list.some(x=>!R.classify(x.number))){toast('One or more Patti numbers are invalid.');return false;}
    const actionId=id();
    for(const x of list){const k=key(R.classify(x.number).display),before=changes.has(k)?changes.get(k):cellValue(k),after=before+Number(x.amount);changes.set(k,after);stagedEvents.push({number:k,before,after,source:'Add',actionId});}
    return true;
  }
  function loadMatchingInbox(){
    const list=S().inbox.filter(x=>R.belongsToSheet(x,sheetId)&&!pending.includes(x)&&x.market===getMarket()&&x.clientId===getClient());
    if(list.length&&stage(list)){pending.push(...list);save();return true;}return false;
  }
  const option=(v,selected)=>'<option value="'+h(v)+'" '+(v===selected?'selected':'')+'>'+h(v)+'</option>';
  const matching=number=>S().entries.filter(e=>R.belongsToSheet(e,sheetId)&&e.date===context.date&&e.market===context.market&&e.mode===context.mode&&(e.clientId||'')===getClient()&&R.classify(e.number)?.display===R.classify(number)?.display);
  function cellValue(p){const rows=matching(key(p));return rows.reduce((n,e)=>n+Number(e.amount),0);}
  function totals(){
    const sums=Array(10).fill(0);
    values.forEach((p,i)=>{sums[i%10]+=changes.has(key(p))?changes.get(key(p)):cellValue(p);});
    root.querySelectorAll('[data-mk-sum]').forEach((el,i)=>el.textContent=fmt(sums[i]));
    $('mkGridTotal').textContent='Total '+fmt(sums.reduce((a,b)=>a+b,0));
    $('mkGridDirty').textContent=changes.size?'Not saved':'Autosaved locally';
  }
  function draw(){
    root.innerHTML='<div class="mk-grid-controls">'+
      '<label>Percentage<input id="mkGridPercent" type="number" min="0" max="100" step=".01" value="'+context.percent+'"></label>'+
      '<label>Date<input id="mkGridDate" type="date" value="'+h(context.date)+'"></label>'+
      '<label><input type="checkbox" id="mkGridPan" '+(context.pan?'checked':'')+'> Pan</label>'+
      '<label><input type="checkbox" id="mkGridShow" '+(context.show===false?'':'checked')+'> Show table</label></div>'+
      '<div class="mk-choice-row" role="group" aria-label="Mode"><strong>Mode</strong>'+
      ['Open','Close','Double','Total Tippan'].map(m=>'<button type="button" class="mk-choice '+(context.mode===m?'active':'')+'" data-mk-mode="'+m+'" aria-pressed="'+(context.mode===m)+'" '+(m==='Total Tippan'?'disabled title="Prerequisites are unverified"':'')+'>'+m+'</button>').join('')+'</div>'+
      (context.mode==='Double'?'<p class="muted-text">Double mode records the entered amounts directly. Automatic expansion is unverified.</p>':'')+
      '<div class="mk-choice-row" role="group" aria-label="Pan subtype"><strong>Subtype</strong>'+
      ['Other','SP','DP','SPDP','Family'].map(m=>'<button type="button" class="mk-choice '+(context.subtype===m?'active':'')+'" data-mk-subtype="'+m+'" aria-pressed="'+(context.subtype===m)+'" '+(!context.pan?'disabled':'')+'>'+m+'</button>').join('')+'</div>'+
      '<div class="mk-grid-actions"><button class="button subtle" id="mkGridPaste">Paste patti</button>'+
      (S().inbox.some(x=>!pending.includes(x)&&(!x.market||!x.clientId))?'<button class="button subtle" id="mkGridInbox">Review unassigned inbox</button>':'')+'<strong id="mkGridTotal"></strong><span id="mkGridDirty"></span></div>'+
      '<div class="mk-grid-scroll" '+(context.show===false?'hidden':'')+'><table class="mk-patti-grid"><thead><tr>'+Array.from({length:10},(_,i)=>'<th colspan="2">'+((i+1)%10)+'</th>').join('')+'</tr></thead><tbody>'+
      Array.from({length:22},(_,r)=>'<tr>'+Array.from({length:10},(_,c)=>{const p=PattiTable[r][c],k=key(p),v=changes.has(k)?changes.get(k):cellValue(p),locked=matching(k).length>1;
        return '<th scope="row"><button type="button" class="history-number" data-history-patti="'+k+'">'+h(k)+'</button></th><td><input type="number" min="0" step=".01" data-patti="'+k+'" aria-label="Patti '+k+' amount" title="'+(locked?'Multiple source records. Edit in Individual MTK.':'Amount')+'" value="'+(v||'')+'" '+(locked||!context.market?'disabled':'')+'></td>';}).join('')+'</tr>').join('')+
      '</tbody><tfoot><tr>'+Array.from({length:10},()=>'<td colspan="2" data-mk-sum>0.00</td>').join('')+'</tr></tfoot></table></div>'+
      '<p class="muted-text">Amounts belong to this sheet, market, client and mode. The percentage applies to edited cells. Cells with multiple source records are read-only here.</p>';
    const bind=(el,fn)=>$(el).onchange=fn;
    for(const [el,field] of [['mkGridDate','date'],['mkGridPan','pan']]){
      bind(el,()=>{if(changes.size&&!save()){draw();return;}
        context[field]=el==='mkGridPan'?$(el).checked:$(el).value;changes.clear();pending=[];draw();});
    }
    root.querySelectorAll('[data-mk-mode],[data-mk-subtype]').forEach(b=>b.onclick=()=>{
      const field=b.dataset.mkMode?'mode':'subtype',value=b.dataset.mkMode||b.dataset.mkSubtype;
      if(context[field]===value)return;
      if(changes.size&&!save())return;
      context[field]=value;changes.clear();pending=[];draw();
    });
    $('mkGridPercent').onchange=()=>{const v=Number($('mkGridPercent').value);if(!Number.isFinite(v)||v<0||v>100){$('mkGridPercent').value=context.percent;toast('Enter a percentage from 0 to 100.');return;}context.percent=v;};
    $('mkGridShow').onchange=()=>{context.show=$('mkGridShow').checked;root.querySelector('.mk-grid-scroll').hidden=!context.show;};
    root.querySelectorAll('[data-history-patti]').forEach(b=>b.onclick=()=>ctx.onNumber?.(b.dataset.historyPatti));
    root.querySelectorAll('[data-patti]').forEach((el,i,all)=>{
      el.onfocus=()=>{editSession=id();};el.onblur=()=>{editSession=null;};
      el.oninput=()=>{const v=Number(el.value);if(!Number.isFinite(v)||v<0)return;changes.set(el.dataset.patti,v);save();totals();};
      el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const next=all.slice(i+1).find(x=>!x.disabled);if(next){next.focus();next.select();}}};
    });
    if($('mkGridInbox'))$('mkGridInbox').onclick=()=>{
      if(!context.market){toast('Select a market first.');return;}
      const list=S().inbox.filter(x=>!pending.includes(x)&&(!x.market||x.market===context.market)&&(!x.clientId||x.clientId===getClient()));
      if(!list.length){toast('No inbox rows for this market.');return;}
      if(!confirm('Assign these inbox rows to the selected market and client?'))return;
      if(list.some(x=>!R.classify(x.number))){toast('Review unrecognized Patti numbers in MTK.');return;}
      stage(list);
      pending.push(...list);save();draw();
    };
    $('mkGridPaste').onclick=()=>{
      const d=document.createElement('dialog');d.className='paste-dialog';d.innerHTML='<h2>Paste patti amounts</h2><textarea rows="7" placeholder="137=50"></textarea><p aria-live="polite"></p><div class="nf-toolbar"><button class="button primary" data-add>Add to grid</button><button class="button subtle" data-close>Close</button></div>';document.body.append(d);
      d.querySelector('[data-add]').onclick=()=>{if(!context.market){d.querySelector('p').textContent='Select a market first.';return;}
        const parsed=R.mixed(d.querySelector('textarea').value);if(parsed.other.trim()||!parsed.triples.length){d.querySelector('p').textContent='Use patti amounts or ank expressions such as 3sp100dp50.';return;}
        stage(parsed.triples);
        save();d.close();draw();};
      d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal();
    };
    totals();
  }
  function save(){
    if(!context.market||!context.date){toast('Select a market and date first.');return false;}
    if(!changes.size)return true;
    const sheet=getSheet();
    if(!sheet||sheet.status==='closed'||getState().results.some(r=>r.sheetId===sheetId&&r.declared)){toast('Reopen or undeclare the sheet before editing.');return false;}
    for(const [number,value] of changes){
      const rows=matching(number),total=rows.reduce((n,e)=>n+Number(e.amount),0);
      if(rows.length>1&&value<total){toast('Multiple source records exist for '+number+'. Reduce them in Individual MTK.');return false;}
    }
    const events=stagedEvents.length?stagedEvents:[...changes].map(([number,after])=>({number,before:cellValue(number),after,source:'Cell edit',session:editSession}));
    S().entryHistory??=[];
    for(const e of events){
      if(e.before===e.after)continue;
      const last=S().entryHistory.at(-1);
      if(e.session&&last?.session===e.session&&last.number===e.number){
        last.after=e.after;last.value=last.after-last.before;last.time=new Date().toISOString();
      }else S().entryHistory.push({...e,id:id(),sheetId,clientId:getClient(),market:context.market,date:context.date,mode:context.mode,section:'mtk',actionId:e.actionId||e.session||id(),value:e.after-e.before,time:new Date().toISOString()});
    }
    for(const [number,value] of changes){
      const rows=matching(number),old=rows.length===1?rows[0]:null,percent=context.percent;
      const amount=rows.length>1?Math.round((value-rows.reduce((n,e)=>n+Number(e.amount),0))*100)/100:value;
      if(old)Object.assign(old,{amount:value,percent,net:R.net(value,percent,S().settings.legacy)});
      else if(amount!==0)S().entries.push({id:id(),sheetId,clientId:getClient(),date:context.date,market:context.market,marketCode:R.codes[R.markets.indexOf(context.market)],mode:context.mode,number,number2:'',amount,percent,net:R.net(amount,percent,S().settings.legacy),pan:context.pan,subtype:context.subtype,category:R.classify(number)?.category||'Other',memberId:'',createdAt:new Date().toISOString()});
    }
    const now=new Date().toISOString(),numbers=[...changes.keys()],last=S().audit.at(-1);
    if(last?.action==='autosave MTK sheet'&&last.record.sheetId===sheetId&&last.record.clientId===getClient()&&last.record.market===context.market&&last.record.mode===context.mode&&last.record.date===context.date&&Date.now()-Date.parse(last.date)<2000){
      last.date=now;last.record.numbers=[...new Set([...last.record.numbers,...numbers])];
    }else S().audit.push({date:now,action:'autosave MTK sheet',record:{sheetId,clientId:getClient(),...context,numbers}});
    S().inbox=S().inbox.filter(x=>!pending.includes(x));
    if(!persistQuiet())return false;
    pending=[];changes.clear();stagedEvents=[];ctx.onChange?.();return true;
  }
  const render=()=>{
    const sheet=getSheet();if(!sheet)return;
    if(sheet.id!==sheetId){
      if(sheetId)drafts.set(sheetId,{context:{...context},changes:new Map(changes),pending:[...pending]});
      sheetId=sheet.id;const saved=drafts.get(sheetId);
      context=saved?.context||{date:sheet.date||today(),market:'',mode:'Open',percent:0,pan:true,subtype:'Other'};
      changes=saved?.changes||new Map();pending=saved?.pending||[];mounted=false;
    }
    context.market=getMarket();
    if(loadMatchingInbox())draw();
    else if(!mounted||!changes.size)draw();
    mounted=true;
  };
  render.beforeContextChange=()=>{if(changes.size&&!save())return false;pending=[];mounted=false;return true;};
  render.stagePatti=(list,batchId)=>{render();const start=stagedEvents.length;const staged=stage(list);if(staged&&batchId)for(const e of stagedEvents.slice(start))e.batchId=batchId;const ok=staged&&save();if(ok)draw();return ok;};
  render.loadMatchingInbox=()=>{render();loadMatchingInbox();draw();};
  render.getContext=()=>({...context});
  render.enterFamily=(numbers,amount)=>{
    render();
    if(context.subtype!=='Family')return false;
    if(!context.pan){toast('Enable Pan for Family entry.');return true;}
    let list;
    try{list=R.familyEntries(numbers,amount);}
    catch(e){toast(e.message);return true;}
    if(stage(list)&&save()){draw();toast('Family Patti updated and autosaved.');}
    return true;
  };
  render.enterAnks=(numbers,amount)=>{
    render();
    if(!context.pan||!['SP','DP','SPDP'].includes(context.subtype))return false;
    let list;
    try{list=R.ankSelection(numbers,context.subtype,amount);}
    catch(e){toast(e.message);return true;}
    if(stage(list)&&save()){draw();toast('Selected MTK Patti updated and autosaved.');}
    return true;
  };
  return render;
}
