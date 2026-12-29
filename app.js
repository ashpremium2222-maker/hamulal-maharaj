(() => {
  'use strict';
  const KEY = 'sheetdesk.local.v1';
  const blank = () => ({ version: 3, clients: [], agents: [], sheets: [], panels: [], entries: [], results: [], transactions: [], allocations: [], sheetCuttings:[], pasteBatches:[], mtk: {members:[],entries:[],results:[],cuttings:[],audit:[],inbox:[],entryHistory:[],settings:{}} });
  const $ = (id) => document.getElementById(id);
  let state = loadState();
  let activePage = 'home';
  let refreshMtk=()=>{};
  let activeSheetId = null;
  let activeSlot = 'A';
  let toastTimer;
  document.querySelectorAll('[data-dialog-close]').forEach(button=>button.addEventListener('click',()=> $('recordDialog').close()));

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!parsed || typeof parsed !== 'object') return blank();
      const base = blank();
      for (const key of Object.keys(base)) if (Array.isArray(parsed[key])) base[key] = parsed[key];
      if(parsed.mtk && typeof parsed.mtk==='object') base.mtk={...base.mtk,...parsed.mtk};
      return base;
    } catch { return blank(); }
  }
  function persistQuiet() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); window.dispatchEvent(new Event('workspace-saved')); return true; }
    catch { toast('Could not save to browser storage. Download a backup and check browser storage settings.'); return false; }
  }
  function persist() {
    persistQuiet();
    renderAll();
  }
  function id() { return (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`); }
  function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function h(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function money(value) { return new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value)||0); }
  function shortDate(value) { if (!value) return 'No date'; const [y,m,d]=String(value).slice(0,10).split('-'); return y&&m&&d?`${d}/${m}/${y}`:value; }
  function timeOf(iso) { try { return new Date(iso).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}); } catch { return ''; } }
  function toast(message) { const el=$('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2800); }
  function clientName(clientId) { return state.clients.find(c=>c.id===clientId)?.name || 'No client'; }
  function sheetName(sheetId) { return state.sheets.find(s=>s.id===sheetId)?.name || 'Deleted sheet'; }
  function navigate(page) {
    if (page==='sheet-detail') { activePage=page; }
    else { activePage=page; }
    document.querySelectorAll('.page').forEach(el=>el.classList.toggle('active',el.id===`page-${page}`));
    document.querySelectorAll('.nav-item[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
    const label={home:'Overview',mtk:'MTK',sheets:'Sheets','sheet-detail':'Sheet detail',clients:'Clients',agents:'Agents',results:'Results',ledger:'Khata & ledger',reports:'Reports','paste-history':'Paste history','login-devices':'Login devices',settings:'Settings & backup'}[page]||'Workspace';
    $('pageCrumb').textContent=label;
    if (page==='sheet-detail') renderSheetDetail();
    if (page==='reports') renderReport();
    if (page==='paste-history') renderPasteHistory();
    if (page==='login-devices') renderLoginDevices();
    if (page==='mtk') refreshMtk();
    window.scrollTo({top:0,behavior:'smooth'});
  }
  document.querySelectorAll('[data-page]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.page)));
  document.querySelectorAll('[data-go]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.go)));
  $('todayChip').textContent=new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});

  function dialog({title,eyebrow='NEW RECORD',submit='Save',fields,onSave}) {
    $('dialogTitle').textContent=title; $('dialogEyebrow').textContent=eyebrow; $('dialogSubmit').textContent=submit;
    $('dialogFields').innerHTML=fields.map(field=>{
      const span=field.span?' span-two':'';
      let control='';
      if (field.type==='select') control=`<select name="${h(field.key)}" ${field.required?'required':''}>${(field.options||[]).map(o=>`<option value="${h(o.value)}" ${String(field.value??'')===String(o.value)?'selected':''}>${h(o.label)}</option>`).join('')}</select>`;
      else control=`<input name="${h(field.key)}" type="${h(field.type||'text')}" ${field.min!=null?`min="${h(field.min)}"`:''} ${field.step?`step="${h(field.step)}"`:''} ${field.maxLength?`maxlength="${h(field.maxLength)}"`:''} value="${h(field.value??'')}" placeholder="${h(field.placeholder||'')}" ${field.required?'required':''}>`;
      return `<label class="${span}">${h(field.label)}${field.optional?' <span class="optional">optional</span>':''}${control}</label>`;
    }).join('');
    const dlg=$('recordDialog');
    const form=$('recordDialogForm');
    form.onsubmit=(event)=>{ event.preventDefault(); const fd=new FormData(form); const data=Object.fromEntries(fd.entries()); if(onSave(data)!==false) dlg.close(); };
    dlg.showModal();
  }
  function optionsForClients(includeEmpty=true) {
    return [...(includeEmpty?[{value:'',label:'No client selected'}]:[]),...state.clients.map(c=>({value:c.id,label:c.name}))];
  }
  function optionsForSheets() { return state.sheets.map(s=>({value:s.id,label:`${s.name} · ${shortDate(s.date)}`})); }
  function renderAll() {
    renderDashboard(); renderSheets(); renderClients(); renderAgents(); renderResultSelects(); renderResults(); renderLedger(); renderReport(); renderAllocations(); updateNavCounts();
    if(activePage==='sheet-detail') renderSheetDetail();
  }
  function renderPasteHistory(){
    const list=$('pasteHistoryList'), batches=[...(state.pasteBatches||[])].reverse();
    list.innerHTML=batches.length?batches.map(b=>{
      const sheet=state.sheets.find(s=>s.id===b.sheetId);
      return '<article class="nf-result"><strong>'+h(sheet?.name||'Deleted sheet')+' · '+h(clientName(b.clientId))+'</strong><p>'+h(b.market)+' · '+h(new Date(b.time).toLocaleString())+'</p><p>'+(b.positions.length+b.triples.length)+' positions · '+(b.deletedAt?'Deleted':'Applied')+'</p><details><summary>View pasted data</summary><textarea readonly rows="5" style="width:100%">'+h(b.text)+'</textarea></details>'+(b.deletedAt?'':'<button class="button subtle" data-delete-paste="'+h(b.id)+'">Delete paste from sheet</button>')+'</article>';
    }).join(''):'<p class="muted-text">No tracked pastes yet. New applied pastes will appear here.</p>';
    list.querySelectorAll('[data-delete-paste]').forEach(btn=>btn.onclick=()=>{
      const b=state.pasteBatches.find(x=>x.id===btn.dataset.deletePaste);
      if(!b||!confirm('Remove all contributions from this paste from its original sheet?'))return;
      try{
        const next=JSON.parse(JSON.stringify(state));
        PasteBatches.reverse(next,next.pasteBatches.find(x=>x.id===b.id));
        localStorage.setItem(KEY,JSON.stringify(next));state=next;window.dispatchEvent(new Event('workspace-saved'));
        window.dispatchEvent(new Event('paste-batches-changed'));renderPasteHistory();renderAll();toast('Paste removed from the sheet.');
      }catch(e){toast(e.message||'Could not delete paste.');}
    });
  }
  async function renderLoginDevices(){
    const list=$('loginDevicesList');if(!list)return;list.innerHTML='<p class="muted-text">Loading login devices…</p>';
    try{
      const response=await fetch('/api/sessions',{cache:'no-store'}),data=await response.json();
      if(!response.ok)throw Error(data.error||'Could not load login devices.');
      const sessions=Array.isArray(data.sessions)?data.sessions:[];
      list.innerHTML=sessions.length?sessions.map(device=>{
        const current=device._id===data.currentId;
        const when=device.lastSeenAt?new Date(device.lastSeenAt).toLocaleString():'Unknown';
        return `<article class="device-row"><div class="device-main"><div class="device-title"><strong>${current?'This device':'Signed-in device'}</strong>${current?'<span class="device-current">Current</span>':''}</div><p>${h(device.userAgent||'Unknown device')}</p><div class="device-meta"><span><strong>IP</strong> ${h(device.ip||'Unknown')}</span><span><strong>Location</strong> ${h(device.location||'Location unavailable')}</span><span><strong>Last active</strong> ${h(when)}</span></div></div><button class="button subtle small" type="button" data-logout-device="${h(device._id)}">Log out</button></article>`;
      }).join(''):'<p class="muted-text">No active login sessions found.</p>';
      list.querySelectorAll('[data-logout-device]').forEach(button=>button.onclick=async()=>{
        const current=button.dataset.logoutDevice===data.currentId;
        if(!confirm(current?'Log out this device now?':'Log out this device?'))return;
        button.disabled=true;
        try{
          const result=await fetch('/api/sessions',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:button.dataset.logoutDevice})});
          const body=await result.json();if(!result.ok)throw Error(body.error||'Could not log out this device.');
          if(current){location.reload();return;}
          toast('Device logged out.');renderLoginDevices();
        }catch(error){button.disabled=false;toast(error.message||'Could not log out this device.');}
      });
    }catch(error){list.innerHTML=`<p class="muted-text">${h(error.message||'Could not load login devices.')}</p>`;}
  }
  $('refreshLoginDevices')?.addEventListener('click',renderLoginDevices);
  function updateNavCounts() { $('navSheets').textContent=state.sheets.filter(s=>s.status!=='closed').length; $('navClients').textContent=state.clients.length; }
  function renderDashboard() {
    $('statSheets').textContent=state.sheets.filter(s=>s.status!=='closed').length;
    $('statClients').textContent=state.clients.length;
    const todays=state.entries.filter(e=>e.date===today()).length;
    $('statEntries').textContent=todays;
    $('statEntrySub').textContent=`${state.entries.length} total sheet entries`;
    const net=state.transactions.reduce((sum,t)=>sum+(t.direction==='in'?1:-1)*Number(t.amount||0),0);
    $('statBalance').textContent=money(net);
    const recent=[...state.sheets].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||'')).slice(0,5);
    $('recentSheets').innerHTML=recent.length?recent.map(s=>`<div class="recent-row" data-sheet-open="${h(s.id)}"><span class="sheet-glyph">▦</span><span class="recent-info"><strong>${h(s.name)}</strong><small>${shortDate(s.date)}${s.clientId?` · ${h(clientName(s.clientId))}`:''}</small></span><span class="status-dot" style="${s.status==='closed'?'color:#997278;background:#f5eef0':''}">${s.status==='closed'?'Closed':'Open'}</span></div>`).join(''):`<div class="empty-block">No sheets yet. Create a sheet to get started.</div>`;
    document.querySelectorAll('[data-sheet-open]').forEach(el=>el.addEventListener('click',()=>openSheet(el.dataset.sheetOpen)));
  }
  function renderSheets() {
    const q=($('sheetSearch')?.value||'').trim().toLowerCase(); const filter=$('sheetFilter')?.value||'all';
    const rows=[...state.sheets].filter(s=>(filter==='all'||s.status===filter)&&(!q||s.name.toLowerCase().includes(q)||clientName(s.clientId).toLowerCase().includes(q))).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    $('sheetCards').innerHTML=rows.length?rows.map(s=>`<article class="sheet-card" data-sheet-open="${h(s.id)}"><div class="sheet-card-top"><span class="sheet-glyph">▦</span><span class="status-dot ${s.status==='closed'?'tag-closed':'tag-open'}">${s.status==='closed'?'Closed':'Open'}</span></div><h3 style="margin-top:13px">${h(s.name)}</h3><p>${shortDate(s.date)}${s.clientId?` · ${h(clientName(s.clientId))}`:''}</p><div class="sheet-card-foot"><span>${state.entries.filter(e=>e.sheetId===s.id).length} entries</span><strong>Open sheet →</strong></div></article>`).join(''):`<div class="empty-block" style="grid-column:1/-1">No matching sheets. Use “New sheet” to create one.</div>`;
    document.querySelectorAll('[data-sheet-open]').forEach(el=>el.addEventListener('click',()=>openSheet(el.dataset.sheetOpen)));
  }
  function addSheet() {
    dialog({title:'Create a sheet',eyebrow:'SHEET SETUP',submit:'Create sheet',fields:[{key:'name',label:'Sheet name',required:true,maxLength:60,placeholder:'e.g. Evening sheet'},{key:'date',label:'Date',type:'date',required:true,value:today()},{key:'clientId',label:'Client',type:'select',options:optionsForClients(),value:''}],onSave:data=>{const name=data.name.trim(); if(state.sheets.some(s=>s.name.toLowerCase()===name.toLowerCase()&&s.date===data.date)){toast('A sheet with that name already exists for this date.');return false;} const row={id:id(),name,date:data.date,clientId:data.clientId||null,status:'open',createdAt:new Date().toISOString()};state.sheets.push(row);persist();toast('Sheet created.');openSheet(row.id);}});
  }
  $('addSheetBtn').addEventListener('click',addSheet);
  function openSheet(sheetId) { activeSheetId=sheetId; navigate('sheet-detail'); }
  function renderSheetDetail() {
    const sheet=state.sheets.find(s=>s.id===activeSheetId); if(!sheet){navigate('sheets');return;}
    $('detailTitle').textContent=sheet.name; $('detailEyebrow').textContent=`SHEET · ${sheet.status==='closed'?'CLOSED':'OPEN'}`; $('detailSubtitle').textContent=`${shortDate(sheet.date)}${sheet.clientId?` · ${clientName(sheet.clientId)}`:''}`;
    $('toggleSheetStatus').textContent=sheet.status==='closed'?'Reopen sheet':'Close sheet';
    $('entryClient').innerHTML=optionsForClients().map(o=>`<option value="${h(o.value)}" ${o.value===(sheet.clientId||'')?'selected':''}>${h(o.label)}</option>`).join('');
    $('entrySlot').value=activeSlot;
    renderNumberBoard();
    const entries=[...state.entries].filter(e=>e.sheetId===sheet.id).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
    $('entryCount').textContent=`${entries.length} ${entries.length===1?'entry':'entries'}`;
    $('entriesBody').innerHTML=entries.length?entries.map(e=>`<tr><td>${h(timeOf(e.createdAt))}<br><span class="optional">${shortDate(e.date)}</span></td><td class="td-primary">${h(clientName(e.clientId))}</td><td>${h(e.slot||'—')}</td><td>${h(e.type)}</td><td class="td-primary">${h(e.number)}</td><td class="td-amount">${money(e.amount)}</td><td>${h(e.note||'—')}</td><td><button class="row-action" title="Delete entry" data-delete-entry="${h(e.id)}">×</button></td></tr>`).join(''):`<tr><td colspan="8"><div class="empty-state">No entries on this sheet yet.</div></td></tr>`;
    document.querySelectorAll('[data-delete-entry]').forEach(btn=>btn.addEventListener('click',()=>{if(confirm('Delete this entry?')){state.entries=state.entries.filter(e=>e.id!==btn.dataset.deleteEntry);persist();toast('Entry deleted.');}}));
  }
  function numberValues(){return Array.from({length:99},(_,i)=>String(i+1).padStart(2,'0')).concat('00');}
  function renderNumberBoard(){const value=$('entryNumber').value.trim().padStart(2,'0');$('selectedNumberLabel').textContent=$('entryNumber').value.trim()||'—';$('numberBoard').innerHTML=numberValues().map(n=>`<button type="button" class="number-cell ${n===value?'selected':''}" data-number="${n}" aria-label="Box number ${n}" aria-pressed="${n===value}">${n}</button>`).join('');document.querySelectorAll('[data-number]').forEach(btn=>btn.addEventListener('click',()=>{ $('entryNumber').value=btn.dataset.number; $('selectedNumberLabel').textContent=btn.dataset.number; $('numberBoard').querySelectorAll('.number-cell').forEach(cell=>{const selected=cell.dataset.number===btn.dataset.number;cell.classList.toggle('selected',selected);cell.setAttribute('aria-pressed',String(selected));}); $('entryAmount').focus();}));document.querySelectorAll('[data-slot]').forEach(btn=>btn.classList.toggle('selected',btn.dataset.slot===activeSlot));}
  document.querySelectorAll('[data-slot]').forEach(btn=>btn.addEventListener('click',()=>{activeSlot=btn.dataset.slot;$('entrySlot').value=activeSlot;document.querySelectorAll('[data-slot]').forEach(x=>x.classList.toggle('selected',x.dataset.slot===activeSlot));}));
  $('numberPad').addEventListener('click',event=>{const button=event.target.closest('[data-key]');if(!button)return;const key=button.dataset.key;let current=$('entryNumber').value;if(key==='clear')current='';else if(key==='back')current=current.slice(0,-1);else if(current.length<2)current+=key;$('entryNumber').value=current;renderNumberBoard();$('entryNumber').focus();});
  $('entryNumber').addEventListener('input',()=>renderNumberBoard());
  $('toggleSheetStatus').addEventListener('click',()=>{const s=state.sheets.find(x=>x.id===activeSheetId);if(!s)return;s.status=s.status==='closed'?'open':'closed';persist();toast(s.status==='closed'?'Sheet closed.':'Sheet reopened.');});
  $('entryFocus').addEventListener('click',()=>$('entryNumber').focus());
  $('entryForm').addEventListener('submit',event=>{event.preventDefault();const s=state.sheets.find(x=>x.id===activeSheetId);if(!s)return;if(s.status==='closed'){toast('Reopen this sheet before adding entries.');return;}const row={id:id(),sheetId:s.id,clientId:$('entryClient').value||s.clientId||null,slot:$('entrySlot').value,type:$('entryType').value,number:$('entryNumber').value.trim(),amount:Number($('entryAmount').value),note:$('entryNote').value.trim(),date:s.date,createdAt:new Date().toISOString()};if(!row.number||!Number.isFinite(row.amount)||row.amount<0){toast('Enter a valid number and amount.');return;}state.entries.push(row);persist();$('entryForm').reset();activeSlot='A';$('entrySlot').value='A';$('entryClient').value=s.clientId||'';renderNumberBoard();toast('Entry saved.');});
  $('exportEntries').addEventListener('click',()=>{const rows=state.entries.filter(e=>e.sheetId===activeSheetId);downloadCsv(`${sheetName(activeSheetId)}-entries.csv`,[['Date','Client','Position','Type','Number','Amount','Note'],...rows.map(e=>[e.date,clientName(e.clientId),e.slot||'',e.type,e.number,e.amount,e.note])]);});

  function renderClients() {
    const q=($('clientSearch')?.value||'').toLowerCase().trim();const rows=state.clients.filter(c=>!q||c.name.toLowerCase().includes(q)||(c.mobile||'').includes(q));
    $('clientCount').textContent=`${rows.length} ${rows.length===1?'client':'clients'}`;
    $('clientTable').innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>CLIENT</th><th>MOBILE</th><th>SHEETS</th><th>LEDGER NET</th><th>ADDED</th><th></th></tr></thead><tbody>${rows.map(c=>{const net=state.transactions.filter(t=>t.clientId===c.id).reduce((n,t)=>n+(t.direction==='in'?1:-1)*Number(t.amount),0);return `<tr><td class="td-primary">${h(c.name)}</td><td>${h(c.mobile||'—')}</td><td>${state.sheets.filter(s=>s.clientId===c.id).length}</td><td class="td-amount">${money(net)}</td><td>${shortDate(c.createdAt?.slice(0,10))}</td><td><button class="row-action" data-edit-client="${h(c.id)}" title="Edit">✎</button><button class="row-action" data-delete-client="${h(c.id)}" title="Delete">×</button></td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty-state">No clients found. Add a client to keep records organized.</div>`;
    document.querySelectorAll('[data-edit-client]').forEach(b=>b.onclick=()=>editClient(b.dataset.editClient));
    document.querySelectorAll('[data-delete-client]').forEach(b=>b.onclick=()=>deleteClient(b.dataset.deleteClient));
    fillClientSelects();
  }
  function editClient(clientId) {const c=state.clients.find(x=>x.id===clientId);if(!c)return;dialog({title:'Edit client',eyebrow:'CLIENT RECORD',submit:'Save changes',fields:[{key:'name',label:'Client name',required:true,maxLength:60,value:c.name},{key:'mobile',label:'Mobile number',optional:true,maxLength:30,value:c.mobile||''},{key:'note',label:'Note',optional:true,maxLength:160,value:c.note||'',span:true}],onSave:data=>{const name=data.name.trim();if(state.clients.some(x=>x.id!==c.id&&x.name.toLowerCase()===name.toLowerCase())){toast('A client with this name already exists.');return false;}Object.assign(c,{name,mobile:data.mobile.trim(),note:data.note.trim()});persist();toast('Client updated.');}});}
  function addClient() {dialog({title:'Add client',eyebrow:'CLIENT RECORD',submit:'Save client',fields:[{key:'name',label:'Client name',required:true,maxLength:60,placeholder:'Enter a name'},{key:'mobile',label:'Mobile number',optional:true,maxLength:30,placeholder:'Optional'},{key:'note',label:'Note',optional:true,maxLength:160,span:true,placeholder:'Optional note'}],onSave:data=>{const name=data.name.trim();if(state.clients.some(c=>c.name.toLowerCase()===name.toLowerCase())){toast('A client with this name already exists.');return false;}state.clients.push({id:id(),name,mobile:data.mobile.trim(),note:data.note.trim(),createdAt:new Date().toISOString()});persist();toast('Client added.');}});}
  $('addClientBtn').addEventListener('click',addClient);
  function deleteClient(clientId) {const c=state.clients.find(x=>x.id===clientId);if(!c)return;const linked=state.entries.some(e=>e.clientId===clientId)||state.transactions.some(t=>t.clientId===clientId)||state.sheets.some(s=>s.clientId===clientId);if(!confirm(`Delete client “${c.name}”?${linked?' Existing entries and transactions will keep their record but show no client name.':''}`))return;state.clients=state.clients.filter(x=>x.id!==clientId);persist();toast('Client deleted.');}

  function renderAgents() {
    const rows=state.agents;
    $('agentTable').innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>AGENT</th><th>MOBILE</th><th>OPENING BALANCE</th><th>NOTE</th><th></th></tr></thead><tbody>${rows.map(a=>`<tr><td class="td-primary">${h(a.name)}</td><td>${h(a.mobile||'—')}</td><td class="td-amount">${money(a.openingBalance||0)}</td><td>${h(a.note||'—')}</td><td><button class="row-action" data-edit-agent="${h(a.id)}">✎</button><button class="row-action" data-delete-agent="${h(a.id)}">×</button></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty-state">No agents saved yet.</div>`;
    document.querySelectorAll('[data-edit-agent]').forEach(b=>b.onclick=()=>editAgent(b.dataset.editAgent));document.querySelectorAll('[data-delete-agent]').forEach(b=>b.onclick=()=>{const a=state.agents.find(x=>x.id===b.dataset.deleteAgent);if(a&&confirm(`Delete agent “${a.name}”?`)){state.agents=state.agents.filter(x=>x.id!==a.id);persist();toast('Agent deleted.');}});
  }
  function agentDialog(a) {dialog({title:a?'Edit agent':'Add agent',eyebrow:'AGENT RECORD',submit:a?'Save changes':'Save agent',fields:[{key:'name',label:'Agent name',required:true,maxLength:60,value:a?.name||''},{key:'mobile',label:'Mobile number',optional:true,maxLength:30,value:a?.mobile||''},{key:'openingBalance',label:'Opening balance',type:'number',min:'0',step:'0.01',value:a?.openingBalance||0},{key:'note',label:'Note',optional:true,maxLength:160,value:a?.note||''}],onSave:d=>{const name=d.name.trim();if(!name)return false;if(state.agents.some(x=>x.id!==a?.id&&x.name.toLowerCase()===name.toLowerCase())){toast('An agent with this name already exists.');return false;}if(a)Object.assign(a,{name,mobile:d.mobile.trim(),openingBalance:Number(d.openingBalance)||0,note:d.note.trim()});else state.agents.push({id:id(),name,mobile:d.mobile.trim(),openingBalance:Number(d.openingBalance)||0,note:d.note.trim(),createdAt:new Date().toISOString()});persist();toast(a?'Agent updated.':'Agent added.');}});}
  function editAgent(agentId){const a=state.agents.find(x=>x.id===agentId);if(a)agentDialog(a);}
  $('addAgentBtn').addEventListener('click',()=>agentDialog(null));

  function renderResultSelects(){const select=$('resultSheet');const prior=select.value;select.innerHTML=state.sheets.map(s=>`<option value="${h(s.id)}">${h(s.name)} · ${shortDate(s.date)}</option>`).join('')||'<option value="">Create a sheet first</option>';if(state.sheets.some(s=>s.id===prior))select.value=prior;else if(state.sheets[0])select.value=state.sheets[0].id;if(!$('resultDate').value)$('resultDate').value=today();}
  $('resultForm').addEventListener('submit',event=>{event.preventDefault();const sheet=state.sheets.find(s=>s.id===$('resultSheet').value);if(!sheet){toast('Create a sheet before declaring a result.');return;}const date=$('resultDate').value;const number=$('resultNumber').value.trim();if(!date||!number){toast('Choose a date and enter a result.');return;}if(state.results.some(r=>r.sheetId===sheet.id&&r.date===date&&r.number.toLowerCase()===number.toLowerCase()&&r.declared)){toast('That result is already declared.');return;}state.results.push({id:id(),sheetId:sheet.id,date,number,label:$('resultLabel').value.trim(),declared:true,createdAt:new Date().toISOString()});persist();$('resultNumber').value='';$('resultLabel').value='';toast('Result declared. Matching entries are shown as a reference only.');renderResults();});
  function renderResults(){const rows=[...state.results].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));$('resultTable').innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>DATE</th><th>SHEET</th><th>RESULT</th><th>LABEL</th><th>STATUS</th><th>EXACT MATCHES</th><th></th></tr></thead><tbody>${rows.map(r=>{const count=state.entries.filter(e=>e.sheetId===r.sheetId&&e.date===r.date&&e.number.trim().toLowerCase()===r.number.trim().toLowerCase()).length;return `<tr><td>${shortDate(r.date)}</td><td>${h(sheetName(r.sheetId))}</td><td class="td-primary">${h(r.number)}</td><td>${h(r.label||'—')}</td><td><span class="status-dot ${r.declared?'':'tag-closed'}">${r.declared?'Declared':'Undeclared'}</span></td><td>${count}</td><td>${r.declared?`<button class="row-action" data-undeclare="${h(r.id)}">Undeclare</button>`:`<button class="row-action" data-redeclare="${h(r.id)}">Declare again</button>`}</td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty-state">No results declared yet.</div>`;
    document.querySelectorAll('[data-undeclare]').forEach(b=>b.onclick=()=>{const r=state.results.find(x=>x.id===b.dataset.undeclare);if(r&&confirm(`Undeclare result “${r.number}” for ${shortDate(r.date)}?`)){r.declared=false;persist();toast('Result undeclared.');}});document.querySelectorAll('[data-redeclare]').forEach(b=>b.onclick=()=>{const r=state.results.find(x=>x.id===b.dataset.redeclare);if(r){r.declared=true;persist();toast('Result declared again.');}});
    const selected=rows.find(r=>r.declared);if(selected)showMatches(selected);else $('resultMatches').innerHTML='Choose a declared result to review matching entries.';
  }
  function showMatches(result){const matches=state.entries.filter(e=>e.sheetId===result.sheetId&&e.date===result.date&&e.number.trim().toLowerCase()===result.number.trim().toLowerCase());$('resultMatches').innerHTML=matches.length?`<div class="match-summary"><strong>${matches.length}</strong> exact-number ${matches.length===1?'entry':'entries'}<small> · ${money(matches.reduce((s,e)=>s+Number(e.amount||0),0))} recorded amount</small></div>${matches.slice(0,8).map(e=>`<div class="recent-row"><span class="sheet-glyph">◈</span><span class="recent-info"><strong>${h(clientName(e.clientId))} · ${h(e.type)}</strong><small>${h(e.number)} · ${shortDate(e.date)}</small></span><strong>${money(e.amount)}</strong></div>`).join('')}<p class="muted-text">Exact text matches are informational. No winning amount or commission is calculated.</p>`:`<div class="empty-state small-empty">No exact-number entries match this result.</div>`;}

  function fillClientSelects(){for(const idName of ['transactionClient','reportClient']){const select=$(idName);if(!select)continue;const prior=select.value;const empty=idName==='reportClient'?'<option value="all">All clients</option>':'<option value="">Select client</option>';select.innerHTML=empty+state.clients.map(c=>`<option value="${h(c.id)}">${h(c.name)}</option>`).join('');if([...select.options].some(o=>o.value===prior))select.value=prior;}}
  $('transactionDate').value=today();
  $('transactionForm').addEventListener('submit',event=>{event.preventDefault();const clientId=$('transactionClient').value;const amount=Number($('transactionAmount').value);if(!clientId){toast('Select a client first.');return;}if(!Number.isFinite(amount)||amount<=0){toast('Enter an amount greater than zero.');return;}state.transactions.push({id:id(),clientId,direction:$('transactionDirection').value,amount,date:$('transactionDate').value,note:$('transactionNote').value.trim(),createdAt:new Date().toISOString()});persist();$('transactionAmount').value='';$('transactionNote').value='';toast('Transaction saved.');});
  function renderLedger(){const totalIn=state.transactions.filter(t=>t.direction==='in').reduce((s,t)=>s+Number(t.amount),0);const totalOut=state.transactions.filter(t=>t.direction==='out').reduce((s,t)=>s+Number(t.amount),0);const net=totalIn-totalOut;$('ledgerBalance').textContent=money(net);$('ledgerBalanceLarge').textContent=money(net);$('totalIn').textContent=money(totalIn);$('totalOut').textContent=money(totalOut);$('transactionCount').textContent=`${state.transactions.length} ${state.transactions.length===1?'transaction':'transactions'}`;const rows=[...state.transactions].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));$('transactionTable').innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>DATE</th><th>CLIENT</th><th>DIRECTION</th><th>AMOUNT</th><th>DESCRIPTION</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr><td>${shortDate(t.date)}</td><td class="td-primary">${h(clientName(t.clientId))}</td><td><span class="status-dot ${t.direction==='out'?'tag-closed':'tag-open'}">${t.direction==='in'?'In':'Out'}</span></td><td class="td-amount">${money(t.amount)}</td><td>${h(t.note||'—')}</td><td><button class="row-action" data-delete-tx="${h(t.id)}">×</button></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty-state">No transactions recorded.</div>`;document.querySelectorAll('[data-delete-tx]').forEach(b=>b.onclick=()=>{if(confirm('Delete this transaction?')){state.transactions=state.transactions.filter(t=>t.id!==b.dataset.deleteTx);persist();toast('Transaction deleted.');}});}
  $('exportTransactions').addEventListener('click',()=>downloadCsv('sheetdesk-transactions.csv',[['Date','Client','Direction','Amount','Note'],...state.transactions.map(t=>[t.date,clientName(t.clientId),t.direction,t.amount,t.note])]));

  function inRange(date,from,to){return (!from||date>=from)&&(!to||date<=to);}
  function renderReport(){if(!$('reportTable'))return;const from=$('reportFrom').value,to=$('reportTo').value,client=$('reportClient').value;const entries=state.entries.filter(e=>inRange(e.date,from,to)&&(client==='all'||!client||e.clientId===client));const tx=state.transactions.filter(t=>inRange(t.date,from,to)&&(client==='all'||!client||t.clientId===client));$('reportEntries').textContent=entries.length;$('reportEntryAmount').textContent=money(entries.reduce((s,e)=>s+Number(e.amount),0));$('reportIn').textContent=money(tx.filter(t=>t.direction==='in').reduce((s,t)=>s+Number(t.amount),0));$('reportOut').textContent=money(tx.filter(t=>t.direction==='out').reduce((s,t)=>s+Number(t.amount),0));$('reportTable').innerHTML=entries.length?`<div class="table-scroll"><table><thead><tr><th>DATE</th><th>SHEET</th><th>CLIENT</th><th>TYPE</th><th>NUMBER</th><th>AMOUNT</th><th>NOTE</th></tr></thead><tbody>${entries.map(e=>`<tr><td>${shortDate(e.date)}</td><td>${h(sheetName(e.sheetId))}</td><td>${h(clientName(e.clientId))}</td><td>${h(e.type)}</td><td class="td-primary">${h(e.number)}</td><td class="td-amount">${money(e.amount)}</td><td>${h(e.note||'—')}</td></tr>`).join('')}</tbody></table></div>`:`<div class="empty-state">No entries match these filters.</div>`;}
  ['reportFrom','reportTo','reportClient'].forEach(k=>$(k).addEventListener('change',renderReport));$('clearReportFilters').addEventListener('click',()=>{$('reportFrom').value='';$('reportTo').value='';$('reportClient').value='all';renderReport();});$('printReport').addEventListener('click',()=>window.print());$('exportReport').addEventListener('click',()=>{const from=$('reportFrom').value,to=$('reportTo').value,client=$('reportClient').value;const entries=state.entries.filter(e=>inRange(e.date,from,to)&&(client==='all'||!client||e.clientId===client));downloadCsv('sheetdesk-report.csv',[['Date','Sheet','Client','Type','Number','Amount','Note'],...entries.map(e=>[e.date,sheetName(e.sheetId),clientName(e.clientId),e.type,e.number,e.amount,e.note])]);});

  function renderAllocations(){const rows=[...state.allocations].sort((a,b)=>(a.expiresAt||'').localeCompare(b.expiresAt||''));$('allocationTable').innerHTML=rows.length?rows.map(a=>{const expired=a.expiresAt<today();return `<div class="allocation-row"><span><strong>${h(a.name)}</strong><small>${h(a.note||'Local allocation record')}</small></span><span class="status-dot ${expired?'tag-closed':'tag-open'}">${expired?'Expired':'Until '+shortDate(a.expiresAt)}</span></div>`}).join(''):`<div class="empty-state">No local allocation records.</div>`;}
  $('addAllocationBtn').addEventListener('click',()=>dialog({title:'Add time allocation',eyebrow:'LOCAL ADMIN RECORD',submit:'Save allocation',fields:[{key:'name',label:'User / account name',required:true,maxLength:60},{key:'expiresAt',label:'Allocated until',type:'date',required:true,value:today()},{key:'note',label:'Note',optional:true,maxLength:160,span:true}],onSave:d=>{if(d.expiresAt<today()){toast('Choose today or a future date.');return false;}state.allocations.push({id:id(),name:d.name.trim(),expiresAt:d.expiresAt,note:d.note.trim(),createdAt:new Date().toISOString()});persist();toast('Local allocation record saved.');}}));

  function downloadBlob(filename,blob){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function csvCell(value){let text=String(value??'');if(/^[=+@\-]/.test(text))text="'"+text;return `"${text.replace(/"/g,'""')}"`;}
  function downloadCsv(filename,rows){const content='\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');downloadBlob(filename,new Blob([content],{type:'text/csv;charset=utf-8'}));}
  $('downloadBackup').addEventListener('click',()=>downloadBlob(`sheetdesk-backup-${today()}.json`,new Blob([JSON.stringify(state,null,2)],{type:'application/json'})));
  $('restoreBackup').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());const required=['clients','agents','sheets','entries','results','transactions','allocations'];if(!data||typeof data!=='object'||required.some(k=>!Array.isArray(data[k])))throw new Error('File does not look like a HAMULAL MAHARAJ backup.');if(!confirm('Restore this backup and replace all current local records, including MTK?'))return;state={...blank(),...Object.fromEntries(required.map(k=>[k,data[k]])),panels:Array.isArray(data.panels)?data.panels:[],sheetCuttings:Array.isArray(data.sheetCuttings)?data.sheetCuttings:[],pasteBatches:Array.isArray(data.pasteBatches)?data.pasteBatches:[],mtk:{...blank().mtk,...(data.mtk||{})}};persist();toast('Backup restored.');}catch(err){toast(err.message||'Could not read backup.');}finally{event.target.value='';}});
  $('clearAllData').addEventListener('click',()=>{if(!confirm('Clear HAMULAL MAHARAJ records? MTK records will be kept. Download a backup first if needed.'))return;const mtk=state.mtk;state=blank();state.mtk=mtk;persist();navigate('home');toast('HAMULAL MAHARAJ records cleared.');});
  $('sheetSearch').addEventListener('input',renderSheets);$('sheetFilter').addEventListener('change',renderSheets);$('clientSearch').addEventListener('input',renderClients);$('quickAdd').addEventListener('click',()=>{if(!state.sheets.length){navigate('sheets');addSheet();}else{openSheet([...state.sheets].sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0].id);setTimeout(()=>$('entryNumber').focus(),80);}});
  installSheetRules({getState:()=>state, $, h, money, id, today, shortDate, toast, persist, persistQuiet, dialog, clientName, sheetName,
    getSheet:()=>state.sheets.find(s=>s.id===activeSheetId), renderAll,
    wrapDetail:fn=>{const previous=renderSheetDetail;renderSheetDetail=()=>{previous();fn();};},
    wrapLedger:fn=>{const previous=renderLedger;renderLedger=()=>{previous();fn();};},
    wrapReport:fn=>{const previous=renderReport;renderReport=()=>{previous();fn();};},
    removeEntryAction:(group,scope)=>{
      try{
        const next=JSON.parse(JSON.stringify(state));
        if(group.startsWith('batch:')){
          const b=next.pasteBatches.find(x=>x.id===group.slice(6));if(!b)throw Error('Paste not found.');PasteBatches.reverse(next,b);
        }else{
          const panel=next.panels.find(p=>p.sheetId===scope.sheetId&&p.clientId===scope.clientId&&(p.market||'')===scope.market);
          const batch={id:'side-delete',...scope,mtkDate:scope.date,mtkMode:scope.mode,positions:[],triples:[]};
          if(group.startsWith('mtk:')){
            const key=group.slice(4);for(const e of next.mtk.entryHistory||[])if(e.sheetId===scope.sheetId&&(e.clientId||'')===scope.clientId&&e.market===scope.market&&e.date===scope.date&&e.mode===scope.mode&&(e.actionId||e.id)===key){batch.triples.push({number:e.number,amount:e.value});e.batchId=batch.id;}
          }else if(panel){
            const key=group.slice(group.indexOf(':')+1);panel.history.forEach((e,i)=>{if((group.startsWith('standard:')&&e.actionId===key)||(group.startsWith('index:')&&String(i)===key)){for(const k of e.keys||[])batch.positions.push({key:k,value:e.value});e.batchId=batch.id;}});
          }
          if(!batch.positions.length&&!batch.triples.length)throw Error('Entry not found.');
          PasteBatches.reverse(next,batch);
        }
        localStorage.setItem(KEY,JSON.stringify(next));state=next;window.dispatchEvent(new Event('workspace-saved'));toast('Entry removed.');return true;
      }catch(e){toast(e.message||'Could not remove entry.');return false;}
    },
    setClientEditor:fn=>{editClient=fn;}, setResultsRenderer:fn=>{renderResults=fn;} });
  refreshMtk=installMtk({getState:()=>state,$,h,id,today,toast,persist,dialog,navigate,downloadCsv,downloadBlob});
  renderAll();
})();
