function installSheetCutting(ctx) {
  const {$,h,id,toast,persistQuiet,getState,getContext,getPositions}=ctx;
  const dialog=document.createElement('dialog');dialog.className='paste-dialog cutting-dialog';document.body.append(dialog);
  let scope=null,type='',record=null,selected=new Map(),filter='',category='All';
  const S=()=>getState();
  const same=r=>r.sheetId===scope.sheetId&&r.market===scope.market&&r.clientId===scope.clientId&&r.type===type&&
    (type!=='pan'||(r.date===scope.date&&r.mode===scope.mode));
  const records=()=>S().sheetCuttings.filter(same).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  const fmt=n=>(Number(n)||0).toFixed(2);
  function retainedText(rows,kind){
    if(kind!=='master')return rows.map(x=>x.number+' - '+Number(Number(x.cut).toFixed(2))).join('\n\n');
    return ['In','Out'].map(group=>{
      const list=rows.filter(r=>(r.group||(Number(r.key)<=110?'In':'Out'))===group);
      return list.length?group+'\n'+list.map(r=>String(Number(r.key)%10)+' - '+Number(Number(r.cut).toFixed(2))).join('\n'):'';
    }).filter(Boolean).join('\n\n');
  }
  function retainedHistory(dialog,current,kind){
    const section=document.createElement('section');section.className='retained-cuttings';dialog.append(section);
    function refresh(){
      const list=S().sheetCuttings.filter(r=>r.sheetId===current.sheetId&&r.market===current.market&&
        r.clientId===current.clientId&&r.type===kind&&(kind!=='pan'||(r.date===current.date&&r.mode===current.mode)))
        .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
      section.innerHTML='<h3>My retained cuttings</h3>'+(list.length?
        '<label>Saved cutting<select data-retained-select>'+list.map(r=>'<option value="'+h(r.id)+'">'+
        h(new Date(r.updatedAt).toLocaleString())+' · Retained '+fmt(r.total)+'</option>').join('')+'</select></label>'+
        '<textarea data-retained-text rows="4" readonly aria-label="Retained cut amounts"></textarea>'+
        '<button class="button subtle" data-retained-copy>Copy retained amounts</button>':
        '<p class="muted-text">Saved cuts will appear here.</p>');
      if(!list.length)return;
      const select=section.querySelector('[data-retained-select]'),box=section.querySelector('[data-retained-text]');
      function show(){const r=list.find(x=>x.id===select.value);box.value=retainedText(r?.rows||[],kind);}
      select.onchange=show;show();
      section.querySelector('[data-retained-copy]').onclick=async()=>{
        try{await navigator.clipboard.writeText(box.value);toast('Retained amounts copied.');}
        catch{box.focus();box.select();toast('Press Ctrl+C to copy.');}
      };
    }
    refresh();return refresh;
  }
  function source(){
    if(type==='pan')return S().mtk.entries.filter(e=>e.pan&&e.sheetId===scope.sheetId&&e.market===scope.market&&
      (e.clientId||'')===scope.clientId&&e.date===scope.date&&e.mode===scope.mode)
      .map(e=>({key:e.id,number:e.number,amount:Number(e.amount)||0,category:MtkRules.classify(e.number)?.category||'Other'}));
    const map=getPositions();
    return SheetRules.keys.filter(k=>(type==='jodi'?Number(k)<=100:Number(k)>100)&&Number(map[k])!==0)
      .map(k=>({key:k,number:type==='jodi'&&k==='100'?'00':type==='master'?String(Number(k)%10):k,
        amount:Number(map[k])||0,category:type==='master'?(Number(k)<=110?'In':'Out'):'Jodi'}));
  }
  function save(){
    if(!selected.size&&!record)return;
    if(!record){record={id:id(),...scope,type,createdAt:new Date().toISOString()};S().sheetCuttings.push(record);}
    record.rows=[...selected.values()];record.total=record.rows.reduce((s,r)=>s+r.amount,0);
    record.updatedAt=new Date().toISOString();record.category=category;record.filter=filter;
    if(!persistQuiet())toast('Could not autosave cutting.');
  }
  function load(r){
    record=r||null;selected=new Map((r?.rows||[]).map(x=>[x.key,x]));filter=r?.filter||'';category=r?.category||'All';render();
  }
  function visible(){
    return source().filter(r=>(category==='All'||r.category===category)&&(filter===''||r.amount===Number(filter)));
  }
  function totals(){
    const rows=visible();$('cutTotals').textContent='Visible '+fmt(rows.reduce((n,r)=>n+r.amount,0))+
      ' · Selected '+fmt([...selected.values()].reduce((n,r)=>n+r.amount,0));
  }
  function render(){
    const title={pan:'Pan Cutting',jodi:'Jodi Cutting',master:'Master Cutting'}[type];
    dialog.innerHTML='<div class="dialog-head"><h2>'+title+'</h2><button class="close-btn" id="cutClose" aria-label="Close">×</button></div>'+
      '<p class="muted-text">Current sheet · '+h(scope.market)+' · '+h(scope.clientName)+' · selections autosave.</p>'+
      '<div class="nf-toolbar"><label>Cutting record<select id="cutRecord"><option value="">New cutting</option>'+records().map(r=>'<option value="'+h(r.id)+'" '+(r.id===record?.id?'selected':'')+'>'+h(new Date(r.updatedAt).toLocaleString())+' · '+fmt(r.total)+'</option>').join('')+'</select></label>'+
      (type==='pan'?'<label>Category<select id="cutCategory">'+['All','SP','DP','TP','Other'].map(c=>'<option '+(category===c?'selected':'')+'>'+c+'</option>').join('')+'</select></label>':'')+
      '<label>Exact amount<input id="cutFilter" type="number" step="any" value="'+h(filter)+'" placeholder="All"></label>'+
      '<button class="button subtle" id="cutCopy">Copy selected</button></div>'+
      '<div id="cutTotals" class="nf-totals"></div><div class="cut-table"></div>'+
      '<p class="muted-text">Cutting records retain a snapshot of selected values. Source entries stay unchanged.</p>';
    $('cutClose').onclick=()=>dialog.close();
    $('cutRecord').onchange=()=>load(records().find(r=>r.id===$('cutRecord').value));
    if($('cutCategory'))$('cutCategory').onchange=()=>{category=$('cutCategory').value;renderRows();if(record)save();};
    $('cutFilter').oninput=()=>{filter=$('cutFilter').value;renderRows();if(record)save();};
    $('cutCopy').onclick=async()=>{
      const text=[...selected.values()].map(r=>r.number+' '+fmt(r.amount)).join('\n');
      if(!text){toast('Select rows first.');return;}
      try{await navigator.clipboard.writeText(text);toast('Cutting copied.');}
      catch{const box=document.createElement('textarea');box.value=text;dialog.append(box);box.focus();box.select();toast('Press Ctrl+C to copy.');}
    };
    renderRows();
  }
  function renderRows(){
    const rows=visible(),box=dialog.querySelector('.cut-table');
    box.innerHTML=rows.length?'<div class="table-scroll"><table><thead><tr><th>Select</th><th>Number</th><th>Type</th><th>Amount</th></tr></thead><tbody>'+
      rows.map((r,i)=>'<tr><td><input type="checkbox" data-cut-index="'+i+'" aria-label="Select '+h(r.number)+'" '+(selected.has(r.key)?'checked':'')+'></td><td>'+h(r.number)+'</td><td>'+h(r.category)+'</td><td>'+fmt(r.amount)+'</td></tr>').join('')+'</tbody></table></div>':
      '<p class="empty-state">No matching entries on this sheet.</p>';
    box.querySelectorAll('[data-cut-index]').forEach(el=>el.onchange=()=>{
      const row=rows[Number(el.dataset.cutIndex)];
      if(el.checked)selected.set(row.key,{...row});else selected.delete(row.key);
      save();totals();
      const option=$('cutRecord').querySelector('option[value="'+record?.id+'"]');
      if(!option&&record){const o=new Option(new Date(record.updatedAt).toLocaleString()+' · '+fmt(record.total),record.id,true,true);$('cutRecord').add(o);}
      else if(option)option.textContent=new Date(record.updatedAt).toLocaleString()+' · '+fmt(record.total);
    });
    totals();
  }
  function openPanCutting() {
    const current=getContext('pan');
    if(!current?.sheetId||!current.market||!current.clientId){toast('Select a market and client first.');return;}
    const d=document.createElement('dialog');d.className='paste-dialog cutting-dialog';document.body.append(d);
    let preview=[],saved=false;
    const fmt=n=>Number(n).toFixed(2);
    function getRows(category){
      const groups=new Map();
      for(const e of S().mtk.entries){
        if(!e.pan||e.sheetId!==current.sheetId||e.market!==current.market||(e.clientId||'')!==current.clientId||
          e.date!==current.date||e.mode!==current.mode||MtkRules.classify(e.number)?.category!==category||Number(e.amount)<=0)continue;
        const number=String(MtkRules.classify(e.number).display).padStart(3,'0');
        if(!groups.has(number))groups.set(number,{number,original:0,sources:[]});
        const row=groups.get(number);row.original+=Number(e.amount);row.sources.push({id:e.id,amount:Number(e.amount),percent:Number(e.percent)||0});
      }
      return [...groups.values()];
    }
    d.innerHTML='<div class="dialog-head"><h2>Pan Cutting</h2><button class="close-btn" data-close aria-label="Close">×</button></div>'+
      '<p>'+h(current.date)+' · '+h(current.market)+' · '+h(current.mode)+' · '+h(current.clientName)+'</p>'+
      '<div class="mk-choice-row" role="group" aria-label="Patti category">'+['SP','DP','TP'].map((c,i)=>'<button type="button" class="mk-choice '+(!i?'active':'')+'" data-cat="'+c+'" aria-pressed="'+(!i)+'">'+c+'</button>').join('')+'</div>'+
      '<div class="nf-toolbar"><label>Cutting level<input type="number" min=".01" step=".01" id="panCutLevel" placeholder="20"></label><button class="button primary" data-get>Get Cutting</button><button class="button subtle" data-copy disabled>Copy to send</button><button class="button subtle" data-full disabled>Copy full details</button></div>'+
      '<div class="pan-cut-results"><p class="muted-text">Choose a category and cutting level.</p></div>'+
      '<div class="form-actions"><button class="button primary" data-save disabled>Save Cutting</button><button class="button subtle" data-close>Cancel</button></div>'+
      '<p class="muted-text">With us keeps up to the cutting level. The excess is copied to send. Changes take effect only when you save.</p>';
    const refreshRetained=retainedHistory(d,current,'pan');
    let category='SP',level=0;
    const get=d.querySelector('[data-get]'),copy=d.querySelector('[data-copy]'),full=d.querySelector('[data-full]'),save=d.querySelector('[data-save]'),out=d.querySelector('.pan-cut-results');
    function invalidate(){preview=[];saved=false;copy.disabled=true;full.disabled=true;save.disabled=true;out.innerHTML='<p class="muted-text">Get Cutting to preview this level.</p>';}
    d.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{category=b.dataset.cat;
      d.querySelectorAll('[data-cat]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});invalidate();});
    d.querySelector('#panCutLevel').oninput=invalidate;
    get.onclick=()=>{
      level=Number(d.querySelector('#panCutLevel').value);
      if(!Number.isFinite(level)||level<=0){toast('Enter a positive cutting level.');return;}
      preview=getRows(category).map(r=>({...r,...MtkRules.cutValues(r.original,level)}));
      const total=preview.reduce((n,r)=>n+r.cut,0);
      out.innerHTML=preview.length?'<div class="table-scroll"><table><thead><tr><th>Number</th><th>Original</th><th>With us</th><th>To send</th></tr></thead><tbody>'+
        preview.map(r=>'<tr><td>'+h(r.number)+'</td><td>'+fmt(r.original)+'</td><td>'+fmt(r.cut)+'</td><td>'+fmt(r.remaining)+'</td></tr>').join('')+
        '</tbody></table></div><p><strong>Total with us '+fmt(total)+'</strong></p>':'<p class="empty-state">No positive amounts in this category.</p>';
      copy.disabled=!preview.length;full.disabled=!preview.length;save.disabled=!preview.length;
    };
    async function copyText(text){
      if(!text){toast('No remaining amounts to copy.');return;}
      try{await navigator.clipboard.writeText(text);toast('Cutting output copied.');}
      catch{const box=document.createElement('textarea');box.value=text;d.append(box);box.focus();box.select();toast('Press Ctrl+C to copy.');}
    }
    copy.onclick=()=>copyText(preview.filter(r=>r.remaining>0).map(r=>r.number+' - '+Number(r.remaining.toFixed(2))).join('\n\n'));
    full.onclick=()=>{
      const text=['Pan Cutting',current.date+' | '+current.market+' | '+current.mode+' | '+category,
        'Level\t'+fmt(level),'Number\tOriginal\tWith us\tTo send',
        ...preview.map(r=>[r.number,fmt(r.original),fmt(r.cut),fmt(r.remaining)].join('\t')),
        'Total cut\t'+fmt(preview.reduce((n,r)=>n+r.cut,0))].join('\n');
      copyText(text);
    };
    save.onclick=()=>{
      if(saved||!preview.length)return;
      const sheet=S().sheets.find(s=>s.id===current.sheetId);
      if(!sheet||sheet.status==='closed'||S().results.some(r=>r.sheetId===current.sheetId&&r.declared)){toast('Reopen or undeclare the sheet first.');return;}
      const entries=S().mtk.entries;
      if(preview.some(r=>r.sources.some(src=>{const e=entries.find(x=>x.id===src.id);return !e||Number(e.amount)!==src.amount;}))){
        toast('Source amounts changed. Get Cutting again.');invalidate();return;
      }
      const backups=[];
      for(const row of preview){
        let left=row.cut;
        for(const src of row.sources){
          const e=entries.find(x=>x.id===src.id),cut=Math.min(left,src.amount);left-=cut;
          backups.push({e,amount:e.amount,net:e.net});
          e.amount=cut;e.net=MtkRules.net(e.amount,Number(e.percent)||0,S().mtk.settings.legacy);
        }
      }
      const record={id:id(),...current,type:'pan',category,level,rows:preview.map(r=>({...r})),
        total:preview.reduce((n,r)=>n+r.cut,0),updatedAt:new Date().toISOString()};
      S().sheetCuttings.push(record);
      if(!persistQuiet()){
        for(const b of backups){b.e.amount=b.amount;b.e.net=b.net;}
        S().sheetCuttings.pop();toast('Cutting could not be saved.');return;
      }
      saved=true;save.disabled=true;get.disabled=true;d.querySelector('#panCutLevel').disabled=true;
      d.querySelectorAll('[data-cat]').forEach(b=>b.disabled=true);
      refreshRetained();
      toast('Cutting saved and MTK amounts updated.');
      if(ctx.onSaved)ctx.onSaved();
    };
    d.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>d.close());
    d.onclose=()=>d.remove();d.showModal();
  }
  function openPositionCutting(kind){
    const current=getContext(kind);
    if(!current?.sheetId||!current.market||!current.clientId){toast('Select a market and client first.');return;}
    if(ctx.isPreview?.()){toast('Exit master preview before cutting the client panel.');return;}
    const d=document.createElement('dialog');d.className='paste-dialog cutting-dialog';document.body.append(d);
    let rows=[],level=0,saved=false;
    const fmt=n=>Number(Number(n).toFixed(2));
    d.innerHTML='<div class="dialog-head"><h2>'+(kind==='jodi'?'Jodi Cutting':'Master Cutting')+'</h2><button class="close-btn" data-close aria-label="Close">×</button></div>'+
      '<p>'+h(current.market)+' · '+h(current.clientName)+'</p>'+
      '<div class="nf-toolbar"><label>Cutting level<input type="number" min=".01" step=".01" data-level placeholder="20"></label>'+
      '<button class="button primary" data-get>Get Cutting</button><button class="button subtle" data-copy disabled>Copy to send</button></div>'+
      '<div class="position-cut-results"><p class="muted-text">Enter a cutting level to preview.</p></div>'+
      '<div class="form-actions"><button class="button primary" data-save disabled>Save Cutting</button><button class="button subtle" data-close>Cancel</button></div>'+
      '<p class="muted-text">With us keeps up to the cutting level. The excess is copied to send. Changes apply only after saving.</p>';
    const refreshRetained=retainedHistory(d,current,kind);
    const input=d.querySelector('[data-level]'),get=d.querySelector('[data-get]'),copy=d.querySelector('[data-copy]'),
      save=d.querySelector('[data-save]'),out=d.querySelector('.position-cut-results');
    input.oninput=()=>{rows=[];saved=false;copy.disabled=true;save.disabled=true;out.innerHTML='<p class="muted-text">Get Cutting to preview.</p>';};
    get.onclick=()=>{
      level=Number(input.value);if(!Number.isFinite(level)||level<=0){toast('Enter a positive cutting level.');return;}
      const map=getPositions();
      rows=SheetRules.keys.filter(k=>(kind==='jodi'?Number(k)<=100:Number(k)>100)&&Number(map[k])>0).map(k=>{
        const original=Number(map[k]),number=kind==='master'?String(Number(k)%10):k==='100'?'00':k;
        return {key:k,number,group:kind==='master'?(Number(k)<=110?'In':'Out'):'',original,...MtkRules.cutValues(original,level)};
      });
      if(kind==='master')rows.sort((a,b)=>a.group.localeCompare(b.group)||Number(a.number)-Number(b.number));
      out.innerHTML=rows.length?'<div class="table-scroll"><table><thead><tr><th>Number</th>'+(kind==='master'?'<th>Group</th>':'')+'<th>Original</th><th>With us</th><th>To send</th></tr></thead><tbody>'+
        rows.map(r=>'<tr><td>'+h(r.number)+'</td>'+(kind==='master'?'<td>'+h(r.group)+'</td>':'')+'<td>'+fmt(r.original)+'</td><td>'+fmt(r.cut)+'</td><td>'+fmt(r.remaining)+'</td></tr>').join('')+
        '</tbody></table></div><p><strong>Total cut '+fmt(rows.reduce((n,r)=>n+r.cut,0))+'</strong></p>':'<p>No positive amounts in this section.</p>';
      copy.disabled=!rows.length;save.disabled=!rows.length||saved;
    };
    copy.onclick=async()=>{
      const sending=rows.filter(r=>r.remaining>0);
      const text=kind==='master'?['In','Out'].map(g=>{const group=sending.filter(r=>r.group===g);return group.length?g+'\n'+group.map(r=>r.number+' - '+fmt(r.remaining)).join('\n'):'';}).filter(Boolean).join('\n\n'):
        sending.map(r=>r.number+' - '+fmt(r.remaining)).join('\n\n');
      if(!text){toast('No amounts to send.');return;}
      try{await navigator.clipboard.writeText(text);toast('Amounts to send copied.');}
      catch{const box=document.createElement('textarea');box.value=text;d.append(box);box.focus();box.select();toast('Press Ctrl+C to copy.');}
    };
    save.onclick=()=>{
      if(saved||!rows.length)return;
      const map=getPositions();
      if(rows.some(r=>Number(map[r.key])!==r.original)){toast('Amounts changed. Get Cutting again.');return;}
      const record={id:id(),...current,type:kind,level,rows:rows.map(r=>({...r})),
        total:rows.reduce((n,r)=>n+r.cut,0),updatedAt:new Date().toISOString()};
      S().sheetCuttings.push(record);
      if(!ctx.applyPositionCuts(rows)){S().sheetCuttings.pop();return;}
      saved=true;save.disabled=true;get.disabled=true;input.disabled=true;
      refreshRetained();toast('Cutting saved and amounts updated.');ctx.onSaved?.();
    };
    d.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>d.close());
    d.onclose=()=>d.remove();d.showModal();
  }
  return typeName=>{
    if(typeName==='pan'){openPanCutting();return;}
    if(typeName==='jodi'||typeName==='master'){openPositionCutting(typeName);return;}
    scope=getContext(typeName);if(!scope?.sheetId||!scope.market||!scope.clientId){toast('Select a market and client first.');return;}
    type=typeName;load(records()[0]);dialog.showModal();
  };
}
