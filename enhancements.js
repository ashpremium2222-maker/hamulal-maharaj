function installSheetRules(ctx) {
  const {$,h,money,id,today,shortDate,toast,persist,dialog,clientName,sheetName,getSheet}=ctx;
  const S=()=>ctx.getState(), R=globalThis.SheetRules;
  let draft=R.blank(), draftSheet='', draftClient='', draftMarket='', dirty=false;
  const marketsBySheet=new Map();
  const panelMarket=()=>draftMarket==='__legacy__'?'':draftMarket;
  const clientId=()=>draftClient==='__mtk__'?'':draftClient;
  const inMarket=p=>(p.market||'')===panelMarket();
  const replaceButton=(key,fn)=>{const old=$(key),b=old.cloneNode(true);old.replaceWith(b);b.addEventListener('click',fn);};
  function clientForm(c) {
    const fields=[{key:'name',label:'Client name',required:true,maxLength:60,value:c?.name||''},
      ...[['pairRate','Pair rate'],['pairComm','Pair commission %'],['inOutRate','In/Out rate'],['inOutComm','In/Out commission %'],['share','Share / Patti %'],['referenceComm','Reference commission %'],['openingBalance','Opening balance']].map(([key,label])=>({key,label,type:'number',min:key==='openingBalance'?undefined:'0',step:'1',value:c?.[key]??0})),
      {key:'referenceId',label:'Reference client',type:'select',value:c?.referenceId||'',options:[{value:'',label:'No reference'},...S().clients.filter(x=>x.id!==c?.id).map(x=>({value:x.id,label:x.name}))]},
      {key:'khaiwal',label:'Khaiwal',type:'select',value:c?.khaiwal?'1':'0',options:[{value:'0',label:'No'},{value:'1',label:'Yes'}]}];
    dialog({title:c?'Edit client':'Add client',eyebrow:'CLIENT RECORD',submit:c?'Save changes':'Add client',fields,onSave:d=>{
      const name=d.name.trim();if(!name)return false;
      if(S().clients.some(x=>x.id!==c?.id&&x.name.toLowerCase()===name.toLowerCase())){toast('Client name already exists.');return false;}
      const values={...d,name,khaiwal:d.khaiwal==='1'};
      for(const k of ['pairRate','pairComm','inOutRate','inOutComm','share','referenceComm','openingBalance'])values[k]=Number(d[k])||0;
      if(c)Object.assign(c,values);else S().clients.push({...values,id:id(),createdAt:new Date().toISOString()});
      persist();toast(c?'Client updated.':'Client added.');
    }});
  }
  replaceButton('addClientBtn',()=>clientForm(null));ctx.setClientEditor(key=>{const c=S().clients.find(x=>x.id===key);if(c)clientForm(c);});
  const board=document.querySelector('.number-board-card');
  board.insertAdjacentHTML('beforebegin',`<article class="panel-card nf-panel" id="nfPanel"><div class="panel-head"><div><h2>Entry panel</h2><p>Choose a client and edit the number grid.</p></div><span class="soft-tag">120 positions</span></div>
    <div class="nf-toolbar" id="nfClientToolbar"><label>Market<select id="nfMarket"><option value="">Select market first</option>${MtkRules.markets.map(m=>`<option value="${h(m)}">${h(m)}</option>`).join('')}<option value="__legacy__">Unassigned (existing records)</option></select></label><label id="nfClientLabel">Client<select id="nfClient"></select></label><button class="button subtle" id="nfLoad">Load saved panel</button><button class="button subtle" id="nfMaster">Master preview</button></div>
    <p id="nfMarketHint" class="muted-text">Select a market to enter or paste numbers.</p>
    <div class="nf-tabs" id="nfTabs"><button data-mode="all" class="selected">Sheet</button><button data-mode="pair">Jodi / Pair</button><button data-mode="haraf">Haraf / Master positions</button><button data-mode="mtk">MTK Sheet</button><button data-mode="history">Entry History</button><small class="muted-text">Autosave on</small></div>
    <div class="nf-toolbar nf-actions" id="nfCommonActions"></div>
    <div class="nf-toolbar" id="nfCutActions"></div>
    <div id="nfHistoryTab" hidden></div><div id="nfMtkSheet" hidden></div><div id="nfStandard">
    <div id="nfGrid" class="nf-grid"></div><div class="nf-totals" id="nfTotals"></div>
    <div class="nf-toolbar nf-actions"><label>Number(s)<input id="nfNumbers" placeholder="2701 or 107"></label><label>Value<input id="nfValue" type="number" step="1" value="0"></label><button class="button primary" id="nfEnter">Enter</button><button class="button primary" id="nfSave">Save panel</button><button class="button subtle" id="nfMultiSave">Save to sheets</button><button class="button subtle" id="nfCancel">Cancel</button><button class="button subtle" id="nfCross">Crossing / Laddi</button><button class="button subtle" id="nfPaste">Copy / Paste</button><button class="button subtle" id="nfCompact">Compact</button></div>
    <div id="nfHistory" class="muted-text"></div><div id="nfPreviewControls" hidden></div><div id="nfSaved"></div></div></article>`);
  board.hidden=true;document.querySelector('.entry-card').hidden=true;document.querySelector('#page-sheet-detail > .table-card').hidden=true;
  const commonActions=$('nfCommonActions');
  const workspace=document.createElement('div');workspace.className='entry-with-history';
  $('nfStandard').before(workspace);
  const workspaceMain=document.createElement('div');workspaceMain.className='entry-workspace-main';
  workspace.append(workspaceMain);workspaceMain.append($('nfStandard'),$('nfMtkSheet'));
  const side=document.createElement('aside');side.className='entry-side-history';side.hidden=true;workspace.append(side);
  commonActions.append($('nfNumbers').closest('label'),$('nfValue').closest('label'),$('nfEnter'),$('nfPaste'));
  let mode='all', preview=false, history=[], savedHistory=[];
  function clientOptions(){
    $('nfClient').innerHTML='<option value="">Select client</option>'+S().clients.map(c=>`<option value="${h(c.id)}">${h(c.name)}</option>`).join('')+
      (mode==='mtk'||mode==='history'?'<option value="__mtk__">Unassigned MTK records</option>':'');
    $('nfClient').value=draftClient;
  }
  const savedPanel=()=>S().panels.find(p=>p.sheetId===draftSheet&&p.clientId===draftClient&&inMarket(p));
  function loadDraft(){const p=savedPanel();draft={...R.blank(),...(p?.map||{})};history=[...(p?.history||[])];savedHistory=[...history];dirty=false;preview=false;
    $('nfPreviewControls').hidden=true;$('nfMaster').textContent='Master preview';}
  function initPanel(){const sheet=getSheet();if(!sheet)return;
    if(draftSheet!==sheet.id){if(draftSheet)marketsBySheet.set(draftSheet,{market:draftMarket,client:draftClient});draftSheet=sheet.id;const prior=marketsBySheet.get(sheet.id);draftMarket=prior?.market||'';draftClient=prior?.client||sheet.clientId||'';loadDraft();}
    if(draftClient!=='__mtk__'&&!S().clients.some(c=>c.id===draftClient)){draftClient='';loadDraft();}
    clientOptions();$('nfMarket').value=draftMarket;draw();
  }
  function visibleMap(){if(!preview)return draft;
    const opts=previewOptions(), combined=R.blank();
    const selected=[...document.querySelectorAll('[data-master-client]:checked')].map(el=>el.dataset.masterClient);
    for(const p of S().panels.filter(p=>p.sheetId===draftSheet&&inMarket(p)&&selected.includes(p.clientId))){
      const c=S().clients.find(x=>x.id===p.clientId)||{};
      const source=p.khaiwal?Object.fromEntries(Object.entries(p.map).map(([k,v])=>[k,v>0?-v:v])):p.map;
      const part=R.transform(source,c,{haraf:opts.haraf,commission:opts.commission,share:opts.share});
      for(const k of R.keys)combined[k]+=(part[k]||0);
    }
    return R.transform(combined,{}, {...opts,haraf:false,commission:false,share:false});
  }
  function previewOptions(){return {haraf:$('nfExpand')?.checked||false,commission:$('nfComm')?.checked||false,share:$('nfShare')?.checked||false,round:$('nfRound')?.checked||false,percent:Number($('nfPercent')?.value??100),cutDown:$('nfDown')?.value===''?null:Number($('nfDown')?.value),cutUp:$('nfUp')?.value===''?null:Number($('nfUp')?.value),hideDown:$('nfHideDown')?.value===''?null:Number($('nfHideDown')?.value),hideUp:$('nfHideUp')?.value===''?null:Number($('nfHideUp')?.value)};}
  const drawMtk=installMtkSheet({$: $,h,id,today,toast,persist,persistQuiet:ctx.persistQuiet,getSheet,getState:S,getMarket:()=>panelMarket(),getClient:clientId,onChange:()=>renderSideHistory(),onNumber:k=>showNumberHistory('mtk',k)});
  const openCutting=installSheetCutting({$,h,id,toast,persistQuiet:ctx.persistQuiet,getState:S,getPositions:visibleMap,onSaved:()=>draw(),
    isPreview:()=>preview,applyPositionCuts:rows=>{
      const before=rows.map(r=>[r.key,draft[r.key]]),wasDirty=dirty;
      for(const r of rows)draft[r.key]=r.cut;
      dirty=true;
      if(saveTo([draftSheet],true))return true;
      for(const [k,v] of before)draft[k]=v;dirty=wasDirty;return false;
    },
    getContext:kind=>{if(kind==='pan')drawMtk();const m=drawMtk.getContext(),s=getSheet();
      return {sheetId:s?.id,market:panelMarket(),clientId:clientId(),clientName:clientName(clientId()),date:kind==='pan'?m.date:s?.date,mode:kind==='pan'?m.mode:''};}});

  const historyDialog=document.createElement('dialog');
  historyDialog.className='paste-dialog history-dialog';document.body.append(historyDialog);
  const standardSection=k=>Number(k)>100?'master':'jodi';
  function displayNumber(section,k){return section==='master'?((Number(k)<=110?'In ':'Out ')+Number(k)%10):section==='jodi'&&k==='100'?'00':k;}
  function historyRows(){
    const rows=[];
    for(const event of history)for(const k of event.keys||[]){
      const section=standardSection(k);
      rows.push({section,number:k,value:Number(event.value)||0,time:event.time,source:event.source||'Add',before:event.before,after:event.after});
    }
    for(const e of S().mtk.entryHistory||[])if(e.sheetId===draftSheet&&(e.market||'')===panelMarket()&&(e.clientId||'')===clientId())rows.push(e);
    return rows.sort((a,b)=>(b.time||'').localeCompare(a.time||''));
  }
  function historyTable(rows){
    return rows.length?'<div class="table-scroll"><table><thead><tr><th>Time</th><th>Sheet</th><th>Number</th><th>Action</th><th>Value / change</th><th>Balance</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+h(r.time?new Date(r.time).toLocaleString():'Unknown')+'</td><td>'+h(({jodi:'Jodi',master:'Master',mtk:'MTK'})[r.section]||r.section)+(r.mode?' · '+h(r.mode):'')+'</td><td>'+h(displayNumber(r.section,r.number))+'</td><td>'+h(r.source||'Add')+'</td><td>'+h(r.value>0?'+'+r.value:r.value)+'</td><td>'+h(r.after??'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted-text">No detailed entries recorded yet.</p>';
  }
  function showNumberHistory(section,k){
    const rows=historyRows().filter(r=>r.section===section&&String(r.number)===String(k));
    const balance=section==='mtk'? (S().mtk.entries||[]).filter(e=>MtkRules.belongsToSheet(e,draftSheet)&&e.market===panelMarket()&&(e.clientId||'')===clientId()&&e.number===k&&e.mode===drawMtk.getContext().mode&&e.date===drawMtk.getContext().date).reduce((n,e)=>n+Number(e.amount),0):(draft[k]||0);
    historyDialog.innerHTML='<div class="dialog-head"><h2>'+h(section.toUpperCase()+' · '+displayNumber(section,k))+' history</h2><button class="close-btn" data-close-history aria-label="Close">×</button></div><p>'+rows.length+' recorded entries · Current balance '+h(balance)+'</p>'+historyTable(rows)+'<p class="muted-text">Older balances may predate detailed history.</p>';
    historyDialog.querySelector('[data-close-history]').onclick=()=>historyDialog.close();
    if(!historyDialog.open)historyDialog.showModal();
  }
  function renderHistoryTab(){
    const box=$('nfHistoryTab');
    box.innerHTML='<h3>Entry History</h3><p class="muted-text">All recorded entries for this sheet, market and client.</p><div class="nf-toolbar"><label>Section<select id="historySection"><option value="">All sections</option><option value="jodi">Jodi</option><option value="master">Master</option><option value="mtk">MTK</option></select></label><label>Number<input id="historySearch" placeholder="Search number"></label></div><div id="historyRows"></div>';
    const update=()=>{const section=$('historySection').value,q=$('historySearch').value.trim().toLowerCase(),rows=historyRows().filter(r=>(!section||r.section===section)&&(!q||String(displayNumber(r.section,r.number)).toLowerCase().includes(q)));$('historyRows').innerHTML='<p>'+rows.length+' recorded entries</p>'+historyTable(rows)+'<p class="muted-text">Older balances may predate detailed history.</p>';};
    $('historySection').onchange=update;$('historySearch').oninput=update;update();
  }

  function renderSideHistory(){
    const show=!!draftMarket&&!!draftClient&&['pair','haraf','master','mtk'].includes(mode)&&!preview;
    side.hidden=!show;workspace.classList.toggle('has-history',show);if(!show)return;
    const section=mode==='mtk'?'mtk':mode==='pair'?'jodi':'master';
    const groups=new Map();
    function put(group,key,value,time,kind){
      if(!groups.has(group))groups.set(group,{group,items:[],time,kind});
      groups.get(group).items.push({key,value});
    }
    if(section!=='mtk'){
      history.forEach((e,i)=>{
        if(!e.keys?.length||standardSection(e.keys[0])!==section)return;
        const group=e.batchId?'batch:'+e.batchId:e.actionId?'standard:'+e.actionId:'index:'+i;
        for(const k of e.keys)put(group,displayNumber(section,k),Number(e.value)||0,e.time,'standard');
      });
    }else{
      const c=drawMtk.getContext();
      for(const e of S().mtk.entryHistory||[])if(e.sheetId===draftSheet&&(e.clientId||'')===clientId()&&e.market===panelMarket()&&e.date===c.date&&e.mode===c.mode)
        put(e.batchId?'batch:'+e.batchId:'mtk:'+(e.actionId||e.id),e.number,Number(e.value)||0,e.time,'mtk');
    }
    const rows=[...groups.values()].sort((a,b)=>(b.time||'').localeCompare(a.time||''));
    side.innerHTML='<h3>Data entry list</h3><p class="muted-text">'+rows.length+' recorded actions</p><div class="side-history-list">'+
      (rows.map(r=>'<div class="side-history-row"><div><strong>'+h(r.items.map(x=>x.key).join(' '))+' = '+h(r.items.every(x=>x.value===r.items[0].value)?r.items[0].value:'mixed')+'</strong><small>Time: '+h(r.time?new Date(r.time).toLocaleTimeString():'Unknown')+'</small></div><button type="button" class="side-delete" data-remove-action="'+h(r.group)+'" aria-label="Delete entry" title="Delete entry">Delete</button></div>').join('')||'<p class="muted-text">No recorded entries yet.</p>')+'</div>';
    side.querySelectorAll('[data-remove-action]').forEach(b=>b.onclick=()=>{
      if(!confirm('Delete this recorded action and subtract its amounts? A mixed paste is removed from all sections.'))return;
      if(ctx.removeEntryAction(b.dataset.removeAction,{sheetId:draftSheet,clientId:clientId(),market:panelMarket(),date:drawMtk.getContext().date,mode:drawMtk.getContext().mode})){
        loadDraft();draw();
      }
    });
  }
  function draw(){const isMtk=mode==='mtk',isHistory=mode==='history',ready=!!draftMarket&&!!draftClient&&(!isMtk||draftMarket!=='__legacy__');
    $('nfStandard').hidden=isMtk||isHistory||!ready;$('nfMtkSheet').hidden=!isMtk||!ready;$('nfHistoryTab').hidden=!isHistory||!ready;commonActions.hidden=!ready||isHistory;
    const cuts=mode==='all'?['jodi','master','pan']:mode==='pair'?['jodi']:mode==='haraf'||mode==='master'?['master']:['pan'];
    $('nfCutActions').hidden=!ready||isHistory;
    $('nfCutActions').innerHTML=cuts.map(k=>'<button type="button" class="button subtle" data-cutting="'+k+'">'+({jodi:'Jodi Cutting',master:'Master Cutting',pan:'Pan Cutting'}[k])+'</button>').join('');
    $('nfCutActions').querySelectorAll('[data-cutting]').forEach(b=>b.onclick=()=>openCutting(b.dataset.cutting));
    $('nfLoad').hidden=isMtk;$('nfMaster').hidden=isMtk;
    $('nfClient').disabled=!draftMarket;$('nfMarketHint').hidden=ready;
    $('nfMarketHint').textContent=draftMarket==='__legacy__'&&isMtk?'Select a named market for MTK Sheet.':draftMarket?'Select a client to enter or paste numbers.':'Select a market first, then a client.';
    document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.mode===mode));
    if(!ready){renderSideHistory();return;}
    if(isHistory){renderSideHistory();renderHistoryTab();return;}
    if(mode==='mtk'){drawMtk();renderSideHistory();return;}
    renderSideHistory();
    const map=visibleMap(), keys=R.keys.filter(k=>mode==='pair'?Number(k)<=100:mode==='haraf'||mode==='master'?Number(k)>100:true);
    keys.sort((a,b)=>Number(a)>100&&Number(b)>100&&Math.floor((Number(a)-101)/10)===Math.floor((Number(b)-101)/10)?Number(a)%10-Number(b)%10:Number(a)-Number(b));
    $('nfGrid').innerHTML=keys.map(k=>`${Number(k)>100&&k==='101'?'<h3 class="nf-grid-heading">In / Out · In</h3>':k==='111'?'<h3 class="nf-grid-heading">In / Out · Out</h3>':''}<div class="nf-cell"><button type="button" class="history-number" data-history-key="${k}">${mode==='pair'&&k==='100'?'00':Number(k)>100?Number(k)%10:k}</button><input aria-label="${Number(k)>100?(Number(k)<=110?'In':'Out')+' digit '+Number(k)%10:'Position '+(mode==='pair'&&k==='100'?'00':k)}" data-nf-key="${k}" type="number" step="1" value="${map[k]||''}" ${preview?'disabled':''}></div>`).join('');
    $('nfGrid').querySelectorAll('[data-history-key]').forEach(b=>b.onclick=()=>showNumberHistory(standardSection(b.dataset.historyKey),b.dataset.historyKey));
    $('nfGrid').querySelectorAll('[data-nf-key]').forEach(el=>{
      let initial=0,edit=null;
      el.onfocus=()=>{initial=Number(draft[el.dataset.nfKey])||0;edit=null;};
      el.oninput=()=>{const k=el.dataset.nfKey,next=Math.trunc(Number(el.value)||0);
        draft[k]=next;
        if(!edit){edit={keys:[k],value:next-initial,before:initial,after:next,source:'Cell edit',time:new Date().toISOString()};history.push(edit);}
        else {edit.after=next;edit.value=next-initial;}
        dirty=true;autoSavePanel();totals();renderSideHistory();
      };
    });
    totals();$('nfHistory').textContent=`${dirty?'Unsaved changes · ':''}${history.length} entry actions · ${S().panels.filter(p=>p.sheetId===draftSheet).length} saved client panels`;
    const panels=S().panels.filter(p=>p.sheetId===draftSheet&&inMarket(p));
    $('nfSaved').innerHTML=`<h3>Saved client panels</h3>${panels.map(p=>`<div class="recent-row"><strong>${h(clientName(p.clientId))}</strong><span>${p.total} total</span><button class="button subtle small" data-load-panel="${h(p.clientId)}">Open</button><button class="button subtle small" data-remove-panel="${h(p.id)}">Remove</button></div>`).join('')||'<p class="muted-text">No saved panels.</p>'}`;
    $('nfSaved').querySelectorAll('[data-load-panel]').forEach(b=>b.onclick=()=>{if(dirty&&!confirm('Discard unsaved changes?'))return;draftClient=b.dataset.loadPanel;$('nfClient').value=draftClient;loadDraft();draw();});
    $('nfSaved').querySelectorAll('[data-remove-panel]').forEach(b=>b.onclick=()=>{if(S().results.some(r=>r.sheetId===draftSheet&&r.declared)){toast('Undeclare the result first.');return;}if(!confirm('Remove this saved panel?'))return;const p=S().panels.find(x=>x.id===b.dataset.removePanel);if(!p)return;S().panels=S().panels.filter(x=>x.id!==p.id);S().entries=S().entries.filter(x=>x.panelId!==p.id);if(p.clientId===draftClient)loadDraft();persist();});
    document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.mode===mode));
  }
  function totals(){const t=R.totals(visibleMap());$('nfTotals').textContent=`Pair ${t.jodi}   ·   In/Out ${t.haraf}   ·   Total ${t.total}${dirty?'   ·   Unsaved':''}`;}
  $('nfMarket').onchange=()=>{const next=$('nfMarket').value;
    if(!autoSavePanel()||!drawMtk.beforeContextChange()){$('nfMarket').value=draftMarket;return;}
    draftMarket=next;draftClient='';loadDraft();clientOptions();draw();
  };
  $('nfClient').onchange=()=>{const next=$('nfClient').value;if(!autoSavePanel()||!drawMtk.beforeContextChange()){$('nfClient').value=draftClient;return;}draftClient=next;loadDraft();draw();};
  $('nfLoad').onclick=()=>{if(!dirty||confirm('Discard unsaved panel changes?')){loadDraft();draw();}};
  $('nfCancel').onclick=()=>{loadDraft();draw();};
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;
    if(draftClient==='__mtk__'&&mode!=='mtk'&&mode!=='history'){if(!drawMtk.beforeContextChange()) {mode='mtk';return;}draftClient='';loadDraft();}
    if(mode==='mtk'&&preview){preview=false;$('nfPreviewControls').hidden=true;$('nfMaster').textContent='Master preview';}
    clientOptions();draw();});
  function add(keys,value){if(!draftClient){toast('Select a client first.');return;}if(preview){toast('Exit master preview to edit.');return;}
    if(!Number.isSafeInteger(value)||keys.some(k=>!R.keys.includes(k))){toast('Enter valid positions and a whole number.');return;}
    const actionId=id();for(const k of keys){const before=Number(draft[k])||0;draft[k]=before+value;history.push({keys:[k],value,before,after:draft[k],source:'Add',actionId,time:new Date().toISOString()});}dirty=true;autoSavePanel();draw();
  }
  $('nfEnter').onclick=()=>{const raw=$('nfNumbers').value.trim(),value=Number($('nfValue').value);
    try{
      if(!draftClient||preview){toast('Select a client and exit preview first.');return;}
      if(mode==='mtk'&&/^\d{3}(?:[\s\p{P}\p{S}]+\d{3})*$/u.test(raw)&&drawMtk.enterFamily(raw,value))return;
      if(mode==='mtk'&&/^\d(?:[\s\p{P}\p{S}]+\d)*$/u.test(raw)&&drawMtk.enterAnks(raw,value))return;
      if(/^\d{1,3}(?:[\s\p{P}\p{S}]+\d{1,3})*$/u.test(raw)){
        const routed=MtkRules.common(raw,value);
        if(routed.triples.length&&!drawMtk.stagePatti(routed.triples))return;
        if(routed.positions.length){if(mode==='mtk'&&!routed.triples.length)mode='all';add(routed.positions.map(p=>p.key),value);}
        if(routed.triples.length){if(!routed.positions.length)mode='mtk';draw();if(!dirty)toast('Numbers routed and autosaved locally.');}
      }else{const keys=SheetPaste.positions(raw);if(!keys.length)throw Error();add(keys,value);}
    }catch{toast('Enter 1–3 digit numbers and a nonnegative whole value.');}};
  $('nfNumbers').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('nfValue').focus();$('nfValue').select();}});
  $('nfValue').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('nfEnter').click();$('nfNumbers').focus();$('nfNumbers').select();}});
  const pasteDialog=document.createElement('dialog');pasteDialog.id='pasteDialog';pasteDialog.className='paste-dialog';
  pasteDialog.innerHTML=`<div class="dialog-head"><div><div class="eyebrow">PANEL INPUT</div><h2>Copy / Paste</h2></div><button class="close-btn" id="pasteClose" aria-label="Close">×</button></div>
    <p class="muted-text">Paste multiple lines, such as 27=10, 01(20), 12 in 5 or a Total of (…) line. Check the preview before applying.</p>
    <textarea id="pasteText" rows="7" spellcheck="false" placeholder="27=10&#10;01(20)&#10;12 in 5"></textarea>
    <label><input type="checkbox" id="pasteRouteMtk" checked> Route by digit count to Haraf, Jodi and MTK</label>
    <div class="nf-toolbar"><label><input type="checkbox" id="pasteCommon"> Use one common value</label><label>Common value<input id="pasteCommonValue" type="number" min="0" step="1" value="0" disabled></label></div>
    <div class="nf-toolbar"><button class="button subtle" id="pasteRead">Read clipboard</button><button class="button subtle" id="pasteCopy">Copy current panel</button><button class="button primary" id="pasteCheck">Check</button><button class="button primary" id="pasteApply" disabled>Apply to panel</button></div>
    <div id="pastePreview" aria-live="polite"></div>`;
  document.body.append(pasteDialog);let checked=null,routed=[];
  function invalidate(){checked=null;routed=[];$('pasteApply').disabled=true;$('pastePreview').textContent='';}
  $('pasteText').oninput=invalidate;$('pasteRouteMtk').onchange=invalidate;$('pasteCommonValue').oninput=invalidate;
  $('pasteCommon').onchange=()=>{$('pasteCommonValue').disabled=!$('pasteCommon').checked;invalidate();};$('pasteClose').onclick=()=>pasteDialog.close();
  $('nfPaste').onclick=()=>{if(!draftClient||preview){toast('Select a client and exit preview first.');return;}invalidate();$('pasteText').value='';$('pasteCommonValue').value=$('nfValue').value;pasteDialog.showModal();$('pasteText').focus();};
  $('pasteRead').onclick=async()=>{try{if(!navigator.clipboard?.readText)throw Error();$('pasteText').value=await navigator.clipboard.readText();invalidate();}catch{$('pasteText').focus();toast('Use Ctrl+V to paste into the text box.');}};
  $('pasteCopy').onclick=async()=>{const text=SheetPaste.format(draft);$('pasteText').value=text;invalidate();
    try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(text);toast('Panel copied.');}catch{$('pasteText').focus();$('pasteText').select();toast('Text selected. Press Ctrl+C to copy.');}};
  $('pasteCheck').onclick=()=>{let route;
    if($('pasteCommon').checked){
      try{const r=MtkRules.common($('pasteText').value,$('pasteCommonValue').value);route={triples:r.triples,other:r.positions.map(p=>p.key+'='+p.value).join('\n')};}
      catch(e){invalidate();$('pastePreview').textContent=e.message;return;}
    }else route=$('pasteRouteMtk').checked?MtkRules.mixed($('pasteText').value):{triples:[],other:$('pasteText').value};
    const parsed=SheetPaste.parse(route.other);routed=route.triples;checked=null;$('pasteApply').disabled=true;
    if(parsed.errors.length){
      $('pastePreview').innerHTML='<div class="paste-errors"><strong>Paste errors</strong>'+parsed.errors.map(error=>{const m=error.match(/^Line (\d+):/);return `<div class="paste-error-row"><span>${h(error)}</span>${m?`<button class="button subtle small" type="button" data-paste-error-line="${m[1]}">Take me there</button>`:''}</div>`;}).join('')+'</div>';
      $('pastePreview').querySelectorAll('[data-paste-error-line]').forEach(button=>button.onclick=()=>{
        const lineNumber=Number(button.dataset.pasteErrorLine),textarea=$('pasteText'),lines=textarea.value.split('\n');
        let start=0;for(let i=1;i<lineNumber&&i<lines.length;i++)start+=lines[i-1].length+1;
        const end=start+(lines[lineNumber-1]?.length||0);textarea.focus();textarea.setSelectionRange(start,end);
      });
      return;
    }
    if(!parsed.entries.length&&!routed.length){$('pastePreview').textContent='No entries found.';return;}
    checked=parsed.entries;const sum=checked.reduce((n,e)=>n+e.value,0);
    $('pastePreview').innerHTML=`<strong>${checked.length} HAMULAL MAHARAJ positions · Total ${sum}</strong><div class="paste-preview-list">${checked.map(e=>`<span>${h(Number(e.key)>100?'Haraf '+(Number(e.key)%10):'Jodi '+e.key)} = ${e.value}</span>`).join('')}</div>${routed.length?`<p>Add directly to MTK Sheet: ${routed.map(e=>h(e.number)+' = '+e.amount+' ('+e.category+')').join(', ')}</p>`:''}<p class="muted-text">Single digits go to Haraf/Master In. All entries use the selected market and client.</p>`;$('pasteApply').disabled=false;};
  $('pasteApply').onclick=()=>{if(!checked||!draftClient||preview)return;
    const batchId=id();
    if(routed.length&&!drawMtk.stagePatti(routed,batchId))return;
    const mtkContext=drawMtk.getContext();
    for(const e of checked){const before=Number(draft[e.key])||0;draft[e.key]=before+e.value;history.push({keys:[e.key],value:e.value,before,after:draft[e.key],source:'Paste',batchId,time:new Date().toISOString()});}
    if(checked.length){dirty=true;if(!autoSavePanel()){toast('Could not save the panel.');return;}}
    S().pasteBatches??=[];S().pasteBatches.push({id:batchId,sheetId:draftSheet,clientId:clientId(),market:panelMarket(),time:new Date().toISOString(),text:$('pasteText').value,positions:checked.map(e=>({key:e.key,value:e.value})),triples:routed.map(e=>({number:e.number,amount:e.amount})),mtkDate:mtkContext.date,mtkMode:mtkContext.mode});
    ctx.persistQuiet();pasteDialog.close();if(routed.length&&!checked.length)mode='mtk';else if(checked.length&&!routed.length&&mode==='mtk')mode='all';draw();
    if(!dirty)toast('Entries autosaved locally.');
  };
  let compact=true;try{compact=localStorage.getItem('sheetdesk.compact')!=='off';}catch{}
  function density(){document.body.classList.toggle('compact-ui',compact);$('nfCompact').textContent=compact?'Comfortable':'Compact';}
  $('nfCompact').onclick=()=>{compact=!compact;try{localStorage.setItem('sheetdesk.compact',compact?'on':'off');}catch{}density();};density();
  function autoSavePanel(){return !dirty||saveTo([draftSheet],true);}
  function saveTo(sheetIds,quiet=false){if(!draftClient||!draftSheet){toast('Select a client and sheet.');return false;}if(preview){toast('Exit master preview before saving.');return false;}
    const sheets=S().sheets.filter(s=>sheetIds.includes(s.id));if(!sheets.length)return false;
    if(sheets.some(s=>s.status==='closed'||S().results.some(r=>r.sheetId===s.id&&r.declared))){toast('Reopen or undeclare each selected sheet first.');return false;}
    const overwrites=sheets.filter(s=>S().panels.some(p=>p.sheetId===s.id&&p.clientId===draftClient&&inMarket(p)));
    if(sheets.length>1&&overwrites.length&&!confirm('Replace the saved client panel on the selected sheets?'))return false;
    for(const sheet of sheets){const old=S().panels.find(p=>p.sheetId===sheet.id&&p.clientId===draftClient&&inMarket(p));
      const p={id:old?.id||id(),sheetId:sheet.id,clientId:draftClient,market:panelMarket(),khaiwal:!!S().clients.find(c=>c.id===draftClient)?.khaiwal,map:{...draft},history:[...history],...R.totals(draft),updatedAt:new Date().toISOString()};
      S().panels=S().panels.filter(x=>!(x.sheetId===sheet.id&&x.clientId===draftClient&&inMarket(x)));S().panels.push(p);
      S().entries=S().entries.filter(x=>x.panelId!==p.id);
      for(const [number,amount] of Object.entries(draft))if(amount!==0)S().entries.push({id:id(),panelId:p.id,sheetId:sheet.id,clientId:draftClient,market:panelMarket(),number,amount,type:Number(number)>100?'Haraf':'Jodi',date:sheet.date,createdAt:p.updatedAt});
    }
    if(quiet){if(!ctx.persistQuiet())return false;dirty=false;return true;}
    dirty=false;persist();toast(`Saved to ${sheets.length} sheet${sheets.length===1?'':'s'}.`);return true;
  }
  $('nfSave').onclick=()=>saveTo([draftSheet]);
  $('nfSave').hidden=true;$('nfCancel').hidden=true;
  const multi=document.createElement('dialog');multi.className='paste-dialog';multi.id='multiSheetDialog';document.body.append(multi);
  $('nfMultiSave').onclick=()=>{if(!draftClient||preview){toast('Select a client and exit preview first.');return;}
    multi.innerHTML=`<div class="dialog-head"><h2>Save to sheets</h2><button class="close-btn" id="multiClose">×</button></div><div class="multi-list">${S().sheets.filter(s=>s.status!=='closed'&&!S().results.some(r=>r.sheetId===s.id&&r.declared)).map(s=>`<label><input type="checkbox" value="${h(s.id)}" ${s.id===draftSheet?'checked':''}> ${h(s.name)} · ${shortDate(s.date)}</label>`).join('')||'No open sheets.'}</div><div class="form-actions"><button class="button primary" id="multiApply">Save selected</button></div>`;
    $('multiClose').onclick=()=>multi.close();$('multiApply').onclick=()=>{const ids=[...multi.querySelectorAll('input:checked')].map(x=>x.value);if(saveTo(ids))multi.close();};multi.showModal();
  };
  $('nfCross').onclick=()=>dialog({title:'Crossing or Laddi',eyebrow:'PANEL INPUT',submit:'Apply',fields:[
    {key:'from',label:'Range from',type:'number',min:'0',step:'1'},{key:'to',label:'Range to',type:'number',min:'0',step:'1'},
    {key:'left',label:'Cross first digits'},{key:'right',label:'Cross second digits'},
    {key:'exclude',label:'Exclude equal digits',type:'select',value:'0',options:[{value:'0',label:'No'},{value:'1',label:'Yes'}]},
    {key:'value',label:'Value',type:'number',step:'1',value:0}],onSave:d=>{
      let keys=[];if(d.from!==''&&d.to!==''){const a=Number(d.from),b=Number(d.to);if(a<0||b>120||a>b){toast('Choose a range from 0 to 120.');return false;}for(let i=a;i<=b;i++)keys.push(i===0?'100':i<10?String(i).padStart(2,'0'):String(i));}
      if(d.left||d.right){if(!/^\d+$/.test(d.left)||!/^\d+$/.test(d.right)){toast('Cross inputs must contain digits.');return false;}for(const b of d.right)for(const a of d.left)if(d.exclude!=='1'||a!==b)keys.push(R.normalize(a+b));}
      if(!keys.length){toast('Enter a range or two digit sets.');return false;}add(keys,Number(d.value));
    }});
  $('nfMaster').onclick=()=>{preview=!preview;mode=preview?'all':'all';$('nfMaster').textContent=preview?'Exit preview':'Master preview';
    const box=$('nfPreviewControls');box.hidden=!preview;
    if(preview){box.innerHTML=`<h3>Included clients</h3><div class="nf-toolbar">${S().panels.filter(p=>p.sheetId===draftSheet&&inMarket(p)).map(p=>`<label><input type="checkbox" data-master-client="${h(p.clientId)}" checked> ${h(clientName(p.clientId))}</label>`).join('')||'Save a panel first.'}</div><div class="nf-toolbar">${[['nfExpand','Expand Haraf'],['nfComm','Less commission'],['nfShare','Less share'],['nfRound','Equal rounding']].map(([k,l])=>`<label><input type="checkbox" id="${k}"> ${l}</label>`).join('')}
      ${[['nfPercent','Percent',100],['nfDown','Cut down',''],['nfUp','Cut up',''],['nfHideDown','Hide down',''],['nfHideUp','Hide up','']].map(([k,l,v])=>`<label>${l}<input id="${k}" type="number" min="0" value="${v}"></label>`).join('')}</div>`;
      box.querySelectorAll('input').forEach(el=>el.oninput=draw);}
    draw();};
  window.addEventListener('paste-batches-changed',()=>{if(draftSheet){loadDraft();draw();}});
  ctx.wrapDetail(initPanel);
  const form=$('resultForm'), fresh=form.cloneNode(true);form.replaceWith(fresh);
  $('resultNumber').pattern='[0-9]{2}';$('resultNumber').maxLength=2;$('resultNumber').placeholder='Two digits';
  function syncResultDate(){const sheet=S().sheets.find(s=>s.id===$('resultSheet').value);$('resultDate').value=sheet?.date||today();}
  function calculateDetails(sheetId,number){return S().panels.filter(p=>p.sheetId===sheetId).map(p=>{const c=S().clients.find(x=>x.id===p.clientId)||{};return {clientId:p.clientId,clientName:c.name||'Deleted client',rates:{...c},...R.settle(p.map,number,c,p.khaiwal)};});}
  $('resultSheet').addEventListener('change',syncResultDate);$('resultDate').readOnly=true;
  $('resultForm').addEventListener('submit',e=>{e.preventDefault();const sheet=S().sheets.find(s=>s.id===$('resultSheet').value),number=$('resultNumber').value.trim();
    if(!sheet||!/^\d{2}$/.test(number)){toast('Choose a sheet and a two digit result.');return;}
    if(S().results.some(r=>r.sheetId===sheet.id&&r.declared)){toast('This sheet already has a declared result.');return;}
    const details=calculateDetails(sheet.id,number);
    S().results.push({id:id(),sheetId:sheet.id,date:sheet.date,number,label:$('resultLabel').value.trim(),declared:true,details,createdAt:new Date().toISOString()});
    persist();$('resultNumber').value='';$('resultLabel').value='';toast('Result and calculation details saved.');
  });
  function renderResults(){syncResultDate();const rows=[...S().results].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
    $('resultTable').innerHTML=rows.length?rows.map(r=>`<article class="nf-result"><strong>${h(sheetName(r.sheetId))} · ${h(r.number)}</strong> <span class="soft-tag">${r.declared?'Declared':'Undeclared'}</span><p>${shortDate(r.date)}</p>
      <div class="table-scroll"><table><thead><tr><th>Client</th><th>Total</th><th>Pair comm</th><th>In/Out comm</th><th>Pair win</th><th>In/Out win</th><th>Subtotal</th><th>Final</th></tr></thead><tbody>${(r.details||[]).map(d=>`<tr><td>${h(d.clientName)}</td>${['total','jodiCommission','harafCommission','jodiWin','harafWin','subtotal','final'].map(k=>`<td>${money(d[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <button class="button subtle" data-result-toggle="${h(r.id)}">${r.declared?'Undeclare':'Declare again'}</button></article>`).join(''):'<div class="empty-state">No results declared yet.</div>';
    const active=rows.filter(r=>r.declared), sums=new Map();for(const r of active)for(const d of r.details||[])sums.set(d.clientName,(sums.get(d.clientName)||0)+d.final);
    const profit=[...sums.values()].filter(v=>v>0).reduce((a,b)=>a+b,0),loss=[...sums.values()].filter(v=>v<=0).reduce((a,b)=>a+b,0);
    $('resultMatches').innerHTML=`<p>Profit ${money(profit)} · Loss ${money(loss)}</p>${[...sums].map(([name,v])=>`<div class="recent-row"><strong>${h(name)}</strong><span>${money(v)}</span></div>`).join('')||'No declared calculations.'}`;
    document.querySelectorAll('[data-result-toggle]').forEach(b=>b.onclick=()=>{const r=S().results.find(x=>x.id===b.dataset.resultToggle);if(!r)return;
      if(!r.declared&&S().results.some(x=>x.id!==r.id&&x.sheetId===r.sheetId&&x.declared)){toast('Another result is already declared.');return;}
      if(confirm(r.declared?'Undeclare this result?':'Declare this result again using current panels and rates?')){if(!r.declared)r.details=calculateDetails(r.sheetId,r.number);r.declared=!r.declared;persist();}});
  }
  ctx.setResultsRenderer(renderResults);
  function accountRows(){return S().clients.map(c=>{const tx=S().transactions.filter(t=>t.clientId===c.id).reduce((n,t)=>n+(t.direction==='in'?1:-1)*Number(t.amount),0);
    const declared=S().results.filter(r=>r.declared).flatMap(r=>(r.details||[]).filter(d=>d.clientId===c.id));
    const result=declared.reduce((n,d)=>n+Number(d.ledgerAmount||0),0);
    return {name:c.name,opening:Number(c.openingBalance)||0,tx,result,balance:(Number(c.openingBalance)||0)+tx+result};});}
  function ledgerDetails(c){let balance=Number(c.openingBalance)||0;const items=[];
    for(const t of S().transactions.filter(t=>t.clientId===c.id))items.push({date:t.date,order:t.createdAt,title:t.note||'Cash entry',amount:(t.direction==='in'?1:-1)*Number(t.amount)});
    for(const r of S().results.filter(r=>r.declared))for(const d of r.details||[])if(d.clientId===c.id)items.push({date:r.date,order:r.createdAt,title:`${sheetName(r.sheetId)} · ${r.number}`,amount:d.ledgerAmount});
    items.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.order||'').localeCompare(b.order||''));
    return items.map(x=>{const before=balance;balance+=Number(x.amount)||0;return `<tr><td>${shortDate(x.date)}</td><td>${h(x.title)}</td><td>${money(before)}</td><td>${money(x.amount)}</td><td>${money(balance)}</td></tr>`;}).join('');
  }
  const accountHtml=()=>`<article class="panel-card nf-accounts"><div class="panel-head"><div><h2>Client account balances</h2><p>Opening balance plus recorded entries and declared results</p></div></div><div class="table-scroll"><table><thead><tr><th>Client</th><th>Opening</th><th>Ledger</th><th>Results</th><th>Balance</th></tr></thead><tbody>${accountRows().map(r=>`<tr><td>${h(r.name)}</td>${['opening','tx','result','balance'].map(k=>`<td>${money(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${S().clients.map(c=>`<details class="nf-ledger-detail"><summary>${h(c.name)} ledger</summary><div class="table-scroll"><table><thead><tr><th>Date</th><th>Entry</th><th>Before</th><th>Amount</th><th>After</th></tr></thead><tbody>${ledgerDetails(c)||'<tr><td colspan="5">No entries</td></tr>'}</tbody></table></div></details>`).join('')}</article>`;
  const ledgerSection=$('page-ledger'),reportSection=$('page-reports');
  const toolbar=reportSection.querySelector('.report-toolbar');
  toolbar.insertAdjacentHTML('beforebegin',`<div class="report-presets" aria-label="Report period"><button class="button subtle" data-period="today">Today</button><button class="button subtle" data-period="yesterday">Yesterday</button><button class="button subtle" data-period="week">This week</button><button class="button subtle" data-period="lastWeek">Last week</button><button class="button subtle" data-period="month">This month</button><button class="button subtle" data-period="all">All time</button><button class="button subtle" data-period="custom">Custom dates</button></div>`);
  function localDate(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function setPeriod(period){const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()),end=new Date(start);
    if(period==='yesterday'){start.setDate(start.getDate()-1);end.setDate(end.getDate()-1);}
    if(period==='week'||period==='lastWeek'){start.setDate(start.getDate()-((start.getDay()+6)%7)-(period==='lastWeek'?7:0));end.setTime(start.getTime());end.setDate(end.getDate()+6);}
    if(period==='month'){start.setDate(1);end.setMonth(end.getMonth()+1,0);}
    if(period!=='custom'){$('reportFrom').value=period==='all'?'':localDate(start);$('reportTo').value=period==='all'?'':localDate(end);}
    reportSection.querySelectorAll('[data-period]').forEach(b=>b.classList.toggle('selected',b.dataset.period===period));
    renderAccountReport();renderPeriodSummary();$('reportFrom').dispatchEvent(new Event('change'));
  }
  reportSection.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>setPeriod(b.dataset.period));
  const periodBox=document.createElement('article');periodBox.className='panel-card period-summary';toolbar.insertAdjacentElement('afterend',periodBox);
  const inPeriod=date=>(!$('reportFrom').value||date>=$('reportFrom').value)&&(!$('reportTo').value||date<=$('reportTo').value);
  function renderPeriodSummary(){const client=$('reportClient').value, matches=id=>client==='all'||!client||id===client, days=new Map();
    function day(date){if(!days.has(date))days.set(date,{entries:0,amount:0,final:0,in:0,out:0});return days.get(date);}
    for(const e of S().entries)if(inPeriod(e.date)&&matches(e.clientId)){const d=day(e.date);d.entries++;d.amount+=Number(e.amount)||0;}
    for(const r of S().results)if(r.declared&&inPeriod(r.date))for(const x of r.details||[])if(matches(x.clientId))day(r.date).final+=Number(x.final)||0;
    for(const t of S().transactions)if(inPeriod(t.date)&&matches(t.clientId))day(t.date)[t.direction==='in'?'in':'out']+=Number(t.amount)||0;
    const rows=[...days].sort((a,b)=>b[0].localeCompare(a[0])),tot={entries:0,amount:0,final:0,in:0,out:0};for(const [,d] of rows)for(const k of Object.keys(tot))tot[k]+=d[k];
    periodBox.innerHTML=`<div class="panel-head"><div><h2>Period summary</h2><p>${rows.length} days · ${client==='all'||!client?'All clients':h(clientName(client))}</p></div><button class="button subtle small" id="exportPeriod">Export summary</button></div>
      <div class="period-stats">${[['Entries',tot.entries],['Entry amount',money(tot.amount)],['Result net',money(tot.final)],['In',money(tot.in)],['Out',money(tot.out)]].map(([l,v])=>`<div><small>${l}</small><strong>${v}</strong></div>`).join('')}</div>
      <div class="table-scroll"><table><thead><tr><th>Date</th><th>Entries</th><th>Entry amount</th><th>Result net</th><th>In</th><th>Out</th></tr></thead><tbody>${rows.map(([date,d])=>`<tr><td>${shortDate(date)}</td><td>${d.entries}</td>${['amount','final','in','out'].map(k=>`<td>${money(d[k])}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="6">No records in this period.</td></tr>'}</tbody></table></div>`;
    $('exportPeriod').onclick=()=>{const csv=[['Date','Entries','Entry amount','Result net','In','Out'],...rows.map(([date,d])=>[date,d.entries,d.amount,d.final,d.in,d.out])].map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='sheetdesk-period.csv';a.click();URL.revokeObjectURL(url);};
  }
  ['reportFrom','reportTo','reportClient'].forEach(k=>$(k).addEventListener('change',()=>{if(k!=='reportClient')reportSection.querySelectorAll('[data-period]').forEach(b=>b.classList.toggle('selected',b.dataset.period==='custom'));renderPeriodSummary();renderAccountReport();}));
  $('clearReportFilters').addEventListener('click',()=>setPeriod('all'));
  let selectedReports=null;
  const reportBox=document.createElement('article');reportBox.className='panel-card nf-account-report';
  reportSection.querySelector('.page-heading').insertAdjacentElement('afterend',reportBox);
  function renderAccountReport(){const client=$('reportClient').value,results=S().results.filter(r=>r.declared&&inPeriod(r.date)),selected=selectedReports??new Set(results.map(r=>r.id));
    const sums=new Map();for(const r of results.filter(r=>selected.has(r.id)))for(const d of r.details||[]){if(client&&client!=='all'&&d.clientId!==client)continue;const row=sums.get(d.clientId)||{name:d.clientName,total:0,amount:0,details:[]};
      row.total+=Number(d.total)||0;row.amount+=Number(d.final)||0;row.details.push(`${sheetName(r.sheetId)} ${shortDate(r.date)} · ${r.number}: ${money(d.final)}`);sums.set(d.clientId,row);}
    const profit=[...sums.values()].reduce((n,r)=>n+Math.max(0,r.amount),0),loss=[...sums.values()].reduce((n,r)=>n+Math.min(0,r.amount),0);
    reportBox.innerHTML=`<div class="panel-head"><div><h2>Account report</h2><p>Select declared sheets to combine client results.</p></div><button class="button subtle small" id="reportSelectAll">Select all</button></div>
      <div class="nf-report-select">${results.map(r=>`<label><input type="checkbox" data-report-result="${h(r.id)}" ${selected.has(r.id)?'checked':''}> ${h(sheetName(r.sheetId))} · ${shortDate(r.date)} · ${h(r.number)}</label>`).join('')||'<span>No declared sheets.</span>'}</div>
      <div class="nf-totals">Profit ${money(profit)} · Loss ${money(loss)}</div><div class="table-scroll"><table><thead><tr><th>Client</th><th>Entry total</th><th>Loss</th><th>Profit</th><th>Details</th></tr></thead><tbody>
      ${[...sums.values()].map(r=>`<tr><td>${h(r.name)}</td><td>${money(r.total)}</td><td>${r.amount<0?money(r.amount):'—'}</td><td>${r.amount>0?money(r.amount):'—'}</td><td>${r.details.map(h).join('<br>')}</td></tr>`).join('')||'<tr><td colspan="5">No selected results.</td></tr>'}</tbody></table></div>`;
    reportBox.querySelectorAll('[data-report-result]').forEach(el=>el.onchange=()=>{if(selectedReports===null)selectedReports=new Set(results.map(r=>r.id));if(el.checked)selectedReports.add(el.dataset.reportResult);else selectedReports.delete(el.dataset.reportResult);renderAccountReport();});
    $('reportSelectAll').onclick=()=>{selectedReports=null;renderAccountReport();};
  }
  function updateAccounts(section){let el=section.querySelector('.nf-accounts');if(!el){section.insertAdjacentHTML('beforeend',accountHtml());}else{el.outerHTML=accountHtml();}}
  ctx.wrapLedger(()=>updateAccounts(ledgerSection));ctx.wrapReport(()=>{updateAccounts(reportSection);renderAccountReport();renderPeriodSummary();});
  setPeriod('today');
}

