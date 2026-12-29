globalThis.MtkRules = (() => {
  const markets=['Time Day','Sridevi Day','Sridevi Night','Milan Day','Milan Night','Rajdhani Day','Rajdhani Night','Kalyan Day','Kalyan Night','Main Bajar'];
  const codes=['TD','SD','SN','MD','MN','RD','RN','K','KN','M'];
  const canonical=s=>String(s).padStart(3,'0').split('').sort().join('');
  const belongsToSheet=(record,sheetId)=>!!sheetId&&record.sheetId===sheetId;
  const table=new Map();
  (globalThis.PattiTable||[]).forEach(row=>row.forEach((p,i)=>table.set(canonical(p),{display:p,ank:(i+1)%10})));
  function classify(s) {
    if(!/^\d{3}$/.test(s))return null;
    const ref=table.get(canonical(s));if(!ref)return null;
    const n=new Set(s).size;
    return {...ref,category:n===3?'SP':n===2?'DP':'TP'};
  }
  function net(amount,percent,legacy=false) {
    if(legacy){amount=Math.trunc(amount);percent=Math.trunc(percent);return amount-Math.trunc(amount*percent/100);}
    return Math.round((amount-amount*percent/100)*100)/100;
  }
  function cutValues(original,level) {
    const round=n=>Math.round(n*100)/100;
    const cut=round(Math.min(Math.max(0,original),Math.max(0,level)));
    return {cut,remaining:round(Math.max(0,original-cut))};
  }
  function common(numbers,value) {
    const tokens=numbers.trim().split(/[\s\p{P}\p{S}]+/u).filter(Boolean), amount=Number(value);
    if(!tokens.length||tokens.some(n=>!/^\d{1,3}$/.test(n))||!Number.isSafeInteger(amount)||amount<0)throw Error('Use 1–3 digit numbers and a nonnegative whole value.');
    const positions=[],triples=[];
    for(const n of tokens){
      if(n.length===1)positions.push({key:String(100+(Number(n)||10)),value:amount});
      else if(n.length===2)positions.push({key:n==='00'?'100':n,value:amount});
      else {const ref=classify(n);if(!ref)throw Error('Unknown patti '+n);triples.push({number:n,amount,category:ref.category,ank:ref.ank});}
    }
    return {positions,triples};
  }
  function route(text) {
    const triples=[],other=[];
    const lines=text.replace(/\r/g,'').split('\n').flatMap(raw=>{
      const parts=raw.trim().split(/[,;\s]+/);
      return parts.length>1&&parts.every(p=>/^\d{1,3}[=+*/:.×-]+\d+(?:\.\d{1,2})?\.?$/.test(p))?parts:[raw];
    });
    for(const raw of lines){
      const line=raw.trim().replace(/\\+\s*$/,'').trim();
      const m=line.match(/^(\d{3})\s*(?:[=+*/:.×-]+)\s*(\d+(?:\.\d{1,2})?)\s*\.?$/);
      const ref=m&&classify(m[1]);
      if(ref)triples.push({number:m[1],amount:Number(m[2]),category:ref.category,ank:ref.ank});
      else if(line)other.push(raw);
    }
    return {triples,other:other.join('\n')};
  }
  function ankEntries(ank,category,amount) {
    ank=Number(ank);category=category.toUpperCase();amount=Number(amount);
    if(!Number.isInteger(ank)||ank<0||ank>9||!['SP','DP','TP'].includes(category)||!Number.isFinite(amount)||amount<0)throw Error('Invalid ank expression.');
    const col=(ank+9)%10;
    return PattiTable.map(row=>String(row[col]).padStart(3,'0')).filter(n=>classify(n)?.category===category)
      .map(number=>({number,amount,category,ank}));
  }
  function ankSelection(numbers,subtype,amount) {
    const tokens=numbers.trim().split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
    if(!tokens.length||tokens.some(n=>!/^\d$/.test(n))||!['SP','DP','SPDP'].includes(subtype)||
      !Number.isSafeInteger(Number(amount))||Number(amount)<0)throw Error('Enter single anks and a whole value.');
    const categories=subtype==='SPDP'?['SP','DP']:[subtype];
    return [...new Set(tokens)].flatMap(ank=>categories.flatMap(cat=>ankEntries(ank,cat,amount)));
  }
  function familyEntries(numbers,amount) {
    const tokens=numbers.trim().split(/[\s\p{P}\p{S}]+/u).filter(Boolean),value=Number(amount);
    if(!tokens.length||tokens.some(n=>!classify(n))||!Number.isSafeInteger(value)||value<0)
      throw Error('Enter three-digit Patti numbers and a nonnegative whole value.');
    // Pair digits five apart and compare the unordered three-digit groups.
    const familyKey=n=>[...n].map(d=>Number(d)%5).sort((a,b)=>a-b).join('');
    const families=new Set(tokens.map(familyKey));
    return [...table.values()].filter(ref=>families.has(familyKey(String(ref.display).padStart(3,'0'))))
      .map(ref=>{const number=String(ref.display).padStart(3,'0');return {number,amount:value,category:classify(number).category,ank:ref.ank};});
  }
  function isMarketHeading(line) {
    const clean=line.toLowerCase().replace(/['’.]/g,'').replace(/\s+/g,' ').trim();
    return /^(?:time(?:\s*(?:bazar|bajar))?|sridevi|milan|rajdhani|kalyan|main\s*(?:bazar|bajar))(?:\s+(?:day|night|[oc]))?(?:\s+pana)?$/.test(clean);
  }
  function mixed(text) {
    let market='',marketLabel='',section=[],masterGroup='';const triples=[],other=[];
    let lines=text.replace(/\r/g,'').split('\n').map(raw=>raw.trim()
      .replace(/^\[\d{1,2}:\d{2}(?:\s*[ap]m)?\s*,\s*\d{1,2}[/. -]\d{1,2}[/. -]\d{2,4}\]\s*[^:\n]*:\s*/i,'')
      .replace(/\\\*/g,'*').replace(/\\+\s*$/,'').replace(/^,\s*(?=\d)/,'')
      .replace(/^([a-z])[\s.]+([a-z])[\s.]*$/i,'$1$2').trim());
    lines=lines.map(line=>{
      if(/^(?:ಮಿಲನ್|ಮಿಲನ)\s*ಡೇ\s*$/u.test(line)||/^milana\s+day$/i.test(line))return 'Milan Day';
      if(/^shridevi(?:\s+day)?$/i.test(line))return 'Sridevi Day';
      if(/^(?:sridvei|seridevi)$/i.test(line))return 'Sridevi';
      return line;
    });
    // WhatsApp notes sometimes use a rate marker between two number lists:
    // 50+51+56+(25)opaa+112+348+(25). Keep the marker's value on both lists.
    lines=lines.flatMap(line=>{
      if(/^\d{1,2}[-/.]+\d{1,2}[-/.]+\d{4}$/.test(line))return [];
      const marked=line.match(/^([\d+*/:.×-]+?)\s*[+*/:.×-]+\s*\((\d+)\)\s*opaa\s*[+*/:.×-]+\s*([\d+*/:.×-]+?)\s*\((\d+)\)\s*$/i);
      if(marked)return [marked[1]+'='+marked[2],marked[3]+'='+marked[4]];
      if(/^[\\/\s._=+*-]+$/.test(line)||/^total\s*[-=:.]*\s*\d+\s*$/i.test(line))return [];
      return [line.replace(/sd\s*$/i,'').trim()];
    });
    // A trailing "rs" applies one rate to every number in the list.
    lines=lines.map(line=>{
      const all=line.match(/^(\d{1,3}(?:[.\s/*=+-]+\d{1,3})+)[.\s/*=+-]*all[.\s/*=+-]*(\d+(?:\.\d{1,2})?)\s*\.?$/i);
      if(all)return all[1].match(/\d{1,3}/g).map(n=>n+'='+all[2]).join('\n');
      const m=line.match(/^(\d{1,3}(?:[.\s/*=+-]+\d{1,3})+)[.\s/*=+-]*rs[.\s]*(\d+(?:\.\d{1,2})?)\s*\.?$/i);
      return m?m[1].match(/\d{1,3}/g).map(n=>n+'='+m[2]).join('\n'):line;
    }).flatMap(line=>line.split('\n'));
    // "All 100", "All.100" and "Al.100" assign one value to every
    // preceding bare number, including slash-separated Patti lists.
    for(let i=0;i<lines.length;i++){
      const all=lines[i].match(/^all?\s*(?:[.=:+*/-]+\s*)?(\d+(?:\.\d{1,2})?)\s*(?:rs|inr)?\s*\.?$/i);
      if(!all)continue;
      let j=i-1,found=false;
      while(j>=0){
        const raw=lines[j],clean=raw.replace(/[\s/.*=]+$/g,'');
        if(!/^\d{1,3}(?:[\s/,.*=]+\d{1,3})*$/.test(clean))break;
        // A single explicit number=value remains an independent entry.
        if((clean.match(/=/g)||[]).length===1&&!/[=]\s*$/.test(raw))break;
        const nums=clean.match(/\d{1,3}/g);
        lines[j]=nums.map(n=>n+'='+all[1]).join('\n');found=true;j--;
      }
      if(found)lines[i]='';
    }
    lines=lines.flatMap(line=>line.split('\n'));
    // Vertical anks followed by a category and rate, e.g. 4 / 2 / SP 5.
    for(let i=0;i<lines.length;i++){
      const rate=lines[i].match(/^(spdp|sp|dp|tp)[\s\p{P}\p{S}]*(\d+(?:\.\d{1,2})?)\s*(?:rs|inr)?\s*\.?$/iu);
      if(!rate)continue;
      let j=i-1;const digits=[];
      while(j>=0&&/^\d$/.test(lines[j])){digits.unshift(lines[j]);lines[j]='';j--;}
      if(digits.length)lines[i]=digits.join('.')+'.'+rate[1]+rate[2];
    }
    // A vertical list of anks can precede a shared SP/DP rate.
    for(let i=0;i<lines.length;i++){
      if(!/^\d[\s\p{P}\p{S}]*(?:sp|dp|tp|spdp)\b/iu.test(lines[i]) &&
         !/^\d[\s\p{P}\p{S}]*(?:sp|dp|tp|spdp)/iu.test(lines[i]))continue;
      let j=i-1;const prefix=[];
      while(j>=0&&/^\d$/.test(lines[j])){prefix.unshift(lines[j]);lines[j]='';j--;}
      if(prefix.length)lines[i]=prefix.join('.')+'.'+lines[i];
    }
    let previousAmount=null;
    for(let i=0;i<lines.length;i++){
      const explicit=lines[i].match(/^(\d{1,3})\s*[\p{P}\p{S}]+\s*(\d+(?:\.\d{1,2})?)\s*\.?$/u);
      const missing=lines[i].match(/^(\d{1,3})\s*[\p{P}\p{S}]+$/u);
      const grouped=lines[i].match(/^(\d{3}(?:[\s\p{P}\p{S}]+\d{3}){2,})$/u);
      const groupValue=lines[i].match(/=\s*(\d+(?:\.\d{1,2})?)\s*$/);
      if(groupValue){previousAmount=groupValue[1];continue;}
      if(grouped&&previousAmount!==null){lines[i]+='='+previousAmount;continue;}
      if(explicit)previousAmount=explicit[2];
      else if(missing&&previousAmount!==null)lines[i]=missing[1]+'='+previousAmount;
      else if(!lines[i])previousAmount=null;
    }
    for(let i=0;i<lines.length;i++){
      const raw=lines[i];
      const line=raw.trim().replace(/\\+\s*$/,'').trim();
      if(!line){section=[];masterGroup='';continue;}
      if(/^(?:open|close|double)\s*[:.]?$/i.test(line)){section=[];masterGroup='';continue;}
      if(/^(in|out)$/i.test(line)){masterGroup=line.toLowerCase();continue;}
      if(masterGroup){
        const row=line.match(/^(\d)\s*[\p{P}\p{S}]+\s*(\d+(?:\.\d{1,2})?)\s*\.?$/u);
        if(row){other.push(String((masterGroup==='in'?100:110)+(Number(row[1])||10))+'='+row[2]);continue;}
        masterGroup='';
      }
      if(/^t\s*=\s*\d+(?:\.\d{1,2})?\s*\.?$/i.test(line))continue;
      // Ank lists followed by SP/DP rates, including "0..sp dp 10rs".
      // Bare single digits immediately before the expression share its rates.
      const rated=line.match(/^(\d(?:[\s\p{P}\p{S}]+\d)*)[\s\p{P}\p{S}]*(sp|dp|tp|spdp)\s*(sp|dp|tp)?[\s\p{P}\p{S}]*(\d+(?:\.\d{1,2})?)\s*(?:rs|inr)?\s*\.?$/iu);
      if(rated){
        const digits=rated[1].match(/\d/g);
        let j=i-1;
        while(j>=0&&/^\d$/.test(lines[j])){digits.unshift(lines[j]);lines[j]='';j--;}
        const cats=[...new Set((rated[2]+(rated[3]||'')).toUpperCase().match(/SP|DP|TP/g)||[])];
        for(const digit of new Set(digits))for(const cat of cats)
          triples.push(...ankEntries(digit,cat,rated[4]).map(x=>({...x,market,marketLabel})));
        continue;
      }
      if(/^(?:sp|dp|tp)(?:[\s\p{P}\p{S}]+(?:sp|dp|tp))*$/iu.test(line)){
        section=[...new Set((line.match(/sp|dp|tp/ig)||[]).map(x=>x.toUpperCase()))];continue;
      }
      if(section.length){
        const row=line.match(/^(\d)\s*[\p{P}\p{S}]+\s*(\d+(?:\.\d{1,2})?)\s*\.?$/u);
        if(row){
          for(const cat of section)triples.push(...ankEntries(row[1],cat,row[2]).map(x=>({...x,market,marketLabel})));
          continue;
        }
        section=[];
      }
      const postfix=line.match(/^(\d(?:[\s\p{P}\p{S}]+\d)+)[\s\p{P}\p{S}]+(\d+(?:\.\d{1,2})?)\s*\.?$/u);
      if(postfix&&/^(sp|dp|tp)$/i.test(lines[i+1]||'')){
        const cat=lines[++i];
        for(const digit of new Set(postfix[1].match(/\d/g)))
          triples.push(...ankEntries(digit,cat,postfix[2]).map(x=>({...x,market,marketLabel})));
        continue;
      }
      if(/^\d{1,3}$/.test(line)){
        let end=i;while(end<lines.length&&/^\d{1,3}$/.test(lines[end]))end++;
        const final=lines[end]?.match(/^(\d{1,3})\s*[\p{P}\p{S}]+\s*(\d+)\s*\.?$/u);
        if(final){
          const parsed=common([...lines.slice(i,end),final[1]].join(' '),final[2]);
          other.push(...parsed.positions.map(p=>p.key+'='+p.value));
          triples.push(...parsed.triples.map(x=>({...x,market,marketLabel})));
          i=end;continue;
        }
      }
      const upper=line.toUpperCase(),codeAlias=({KD:'K',KDC:'K',KDO:'K'})[upper]||upper.replace(/^([A-Z]{2})[CO]$/,'$1');
      const code=codes.indexOf(codeAlias);
      if(code>=0){market=markets[code];marketLabel=market;continue;}
      if(isMarketHeading(line)){
        marketLabel=line.replace(/\s+pana\s*$/i,'').trim();
        market=markets.find(m=>m.toLowerCase()===marketLabel.toLowerCase())||'';
        continue;
      }
      const compact=line.match(/^(\d)[\s\p{P}\p{S}]*((?:(?:sp|dp|tp)\s*\d+(?:\.\d{1,2})?[\s\p{P}\p{S}]*)+)$/iu);
      if(compact){
        for(const part of compact[2].matchAll(/(sp|dp|tp)\s*(\d+(?:\.\d{1,2})?)/ig))
          triples.push(...ankEntries(compact[1],part[1],part[2]).map(x=>({...x,market,marketLabel})));
        continue;
      }
      const multi=line.match(/^(\d(?:[\s\p{P}\p{S}]+\d)+)[\s\p{P}\p{S}]*(spdp|sp|dp|tp)[\s\p{P}\p{S}]*(\d+(?:\.\d{1,2})?)\s*\.?$/iu);
      if(multi){
        const digits=multi[1].match(/\d/g), category=multi[2].toUpperCase();
        for(const digit of new Set(digits))for(const cat of category==='SPDP'?['SP','DP']:[category])
          triples.push(...ankEntries(digit,cat,multi[3]).map(x=>({...x,market,marketLabel})));
        continue;
      }
      const separate=line.match(/^(\d)\s*\.{2,}\s*(\d+(?:\.\d{1,2})?)\s*\.?$/);
      if(separate&&/^(sp|dp|tp)$/i.test(lines[i+1]||'')){
        triples.push(...ankEntries(separate[1],lines[++i],separate[2]).map(x=>({...x,market,marketLabel})));
        continue;
      }
      const heading=line.match(/^(.+?)\s+pana\s*$/i);
      if(heading){marketLabel=heading[1].trim();market=markets.find(m=>m.toLowerCase()===marketLabel.toLowerCase())||'';continue;}
      const masterList=line.match(/^(\d(?:\s*=\s*\d)+)\s*=\s*(\d+)\s*\.?$/);
      if(masterList){
        for(const digit of masterList[1].match(/\d/g))other.push(String(100+(Number(digit)||10))+'='+masterList[2]);
        continue;
      }
      const group=line.includes('=')
        ?line.match(/^([^=]+)\s*=\s*(\d+)\s*\.?$/u)
        :line.match(/^(\d{1,3}(?:\s*[\p{P}\p{S}]+\s*\d{1,3})+)\s*[\p{P}\p{S}]+\s*(\d+)\s*\.?$/u)
          ||line.match(/^(\d{1,3}(?:\s+\d{1,3})+)\s*[=+*/:.×-]+\s*(\d+)\s*\.?$/);
      if(group){try{const parsed=common(group[1],group[2]);other.push(...parsed.positions.map(p=>p.key+'='+p.value));triples.push(...parsed.triples.map(x=>({...x,market,marketLabel})));continue;}catch{}}
      const routed=route(line);
      if(routed.triples.length&&!routed.other){triples.push(...routed.triples.map(x=>({...x,market,marketLabel})));continue;}
      const single=line.match(/^(\d)\s*[=+*/:.×-]+\s*(\d+(?:\.\d{1,2})?)\s*\.?$/);
      if(single){other.push(String(100+(Number(single[1])||10))+'='+single[2]);continue;}
      if(line)other.push(raw);
    }
    return {triples,other:other.join('\n')};
  }
  return {markets,codes,classify,net,cutValues,route,mixed,common,ankEntries,ankSelection,familyEntries,belongsToSheet};
})();

function installMtk(ctx) {
  const {$,h,id,today,toast,persist,dialog,navigate,downloadCsv}=ctx, R=MtkRules;
  const S=()=>ctx.getState().mtk, root=$('page-mtk');
  let tab='entry', edit=null, draft=[], cutting=[], individual=null, draftEdit=null;
  const context={date:today(),market:'',mode:'Open'};
  const opt=(v,label,selected)=>'<option value="'+h(v)+'" '+(v===selected?'selected':'')+'>'+h(label)+'</option>';
  const amount=n=>Number(n||0).toFixed(2);
  const audit=(action,record)=>S().audit.push({date:new Date().toISOString(),action,record});
  const rows=()=>S().entries.filter(e=>e.date===context.date&&e.market===context.market&&e.mode===context.mode);
  const category=s=>R.classify(s)?.category||'Other';
  const escRows=(arr,actions='')=>arr.map(e=>'<tr><td>'+h(e.number)+'</td><td>'+h(e.category||'Other')+'</td><td>'+amount(e.amount)+'</td><td>'+amount(e.percent)+'%</td><td>'+amount(e.net)+'</td><td>'+actions.replaceAll('{id}',h(e.id))+'</td></tr>').join('');
  const table=(head,body)=>'<div class="table-scroll"><table><thead><tr>'+head.map(x=>'<th>'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+(body||'<tr><td colspan="'+head.length+'">No records.</td></tr>')+'</tbody></table></div>';
  const entryTable=(arr,actions)=>table(['Number','Category','Amount','Deduction','Net','Actions'],escRows(arr,actions));
  const tabs=[['entry','MTK'],['cut','Pan Cutting'],['individual','Individual MTK'],['results','Result'],['members','Member Details'],['admin','Clear Data']];
  function contextHtml(){return '<div class="nf-toolbar"><label>Date<input id="mkDate" type="date" value="'+h(context.date)+'"></label><label>Market<select id="mkMarket">'+opt('','Select market',context.market)+R.markets.map(m=>opt(m,m,context.market)).join('')+'</select></label><label>Mode<select id="mkMode">'+['Open','Close','Double','Total Tippan'].map(m=>opt(m,m,context.mode)).join('')+'</select></label></div>';}
  function bindContext(){if(!$('mkDate'))return;['mkDate','mkMarket','mkMode'].forEach((k,i)=>$(k).onchange=()=>{const key=['date','market','mode'][i];if(draft.length&&!confirm('Discard unsaved MTK rows before changing context?')){$(k).value=context[key];return;}context[key]=$(k).value||today();draft=[];cutting=[];individual=null;edit=null;render();});}
  function render(){
    root.innerHTML='<div class="page-heading"><div><div class="eyebrow">MARKET RECORDS</div><h1>MTK</h1><p>Local market entries and patti records.</p></div></div><div class="report-presets">'+tabs.map(([k,l])=>'<button class="button subtle '+(tab===k?'selected':'')+'" data-mktab="'+k+'">'+l+'</button>').join('')+'</div><div id="mkBody"></div>';
    root.querySelectorAll('[data-mktab]').forEach(b=>b.onclick=()=>{tab=b.dataset.mktab;edit=null;individual=null;render();});
    if(tab==='entry'||tab==='individual')entryScreen();
    if(tab==='cut')cutScreen();
    if(tab==='members')memberScreen();
    if(tab==='results')resultScreen();
    if(tab==='admin')adminScreen();
    bindContext();
  }
  function entryScreen(){
    const individualMode=tab==='individual';
    const editing=individual&&S().entries.find(e=>e.id===individual);
    const body=$('mkBody');
    const recent=rows().slice().reverse().slice(0,20);
    const inbox=S().inbox;
    body.innerHTML='<article class="panel-card"><h2>'+(individualMode?'Individual MTK':'MTK entry')+'</h2>'+contextHtml()+
      (['Double','Total Tippan'].includes(context.mode)?'<p class="muted-text">This mode is available for manual recording. Automatic expansion is unverified.</p>':'')+
      '<form id="mkEntryForm" class="form-grid"><label>Number<input id="mkNumber" required value="'+h(editing?.number||'')+'" placeholder="e.g. 137"></label><label>Amount<input id="mkAmount" type="number" min="0" step=".01" required value="'+h(editing?.amount??'')+'"></label><label>Percentage<input id="mkPercent" type="number" min="0" max="100" step=".01" value="'+h(editing?.percent??0)+'"></label><label>Member<select id="mkMember">'+opt('','No member',editing?.memberId||'')+S().members.map(m=>opt(m.id,m.name,editing?.memberId)).join('')+'</select></label><label><input type="checkbox" id="mkPan" '+(editing?.pan?'checked':'')+'> Pan</label><label>Pan subtype<select id="mkCategory">'+['Other','SP','DP','SPDP','Family'].map(c=>opt(c,c,editing?.subtype||'Other')).join('')+'</select></label><div class="form-actions span-two"><button class="button primary" '+(!context.market?'disabled':'')+'>'+(editing?'Update record':individualMode?'Save individual':'Add row')+'</button></div></form>'+
      (!context.market?'<p class="muted-text">Select a market to enable entry.</p>':'')+
      (individualMode?'':'<div id="mkDraft"></div><div class="nf-toolbar"><button class="button primary" id="mkSave">Save rows</button><button class="button subtle" id="mkPaste">Paste patti</button><button class="button subtle" id="mkCut">Pan Cutting</button><button class="button subtle" id="mkReference">Patti table</button></div><div id="mkRef"></div>')+
      '</article><article class="panel-card section-gap"><h2>Recent entries</h2><p>Latest 20 for this date, market and mode.</p><div id="mkRecent">'+entryTable(recent,'<button class="button subtle small" data-mkedit="{id}">Edit</button> <button class="button subtle small" data-mkdelete="{id}">Delete</button>')+'</div></article>'+
      (inbox.length?'<article class="panel-card section-gap"><h2>Pasted patti inbox</h2><p>Choose a market and review these rows before saving.</p><div id="mkInbox"></div><button class="button primary" id="mkImport">Move to current rows</button></article>':'');
    $('mkPan').onchange=syncPan;syncPan();
    function syncPan(){$('mkCategory').disabled=!$('mkPan').checked;}
    $('mkEntryForm').onsubmit=e=>{e.preventDefault();if(!context.market)return;
      const number=$('mkNumber').value.trim(), amountValue=Number($('mkAmount').value),percent=Number($('mkPercent').value||0);
      if(!/^\d+$/.test(number)||!Number.isFinite(amountValue)||amountValue<0||percent<0||percent>100){toast('Enter a numeric number, amount and valid percentage.');return;}
      const pan=$('mkPan').checked, subtype=pan?$('mkCategory').value:'Other', ref=R.classify(number);
      const row={id:editing?.id||draftEdit||id(),...context,marketCode:R.codes[R.markets.indexOf(context.market)],number,number2:'',amount:amountValue,percent,net:R.net(amountValue,percent,S().settings.legacy),pan,subtype,category:ref?.category||subtype,memberId:$('mkMember').value,createdAt:editing?.createdAt||new Date().toISOString()};
      if(individualMode){if(editing){Object.assign(editing,row);audit('edit entry',row.id);}else{S().entries.push(row);audit('add entry',row.id);}individual=null;persist();toast('Individual record saved.');render();}
      else{if(draftEdit){draft=draft.map(x=>x.id===draftEdit?row:x);draftEdit=null;}else draft.push(row);$('mkNumber').value='';$('mkAmount').value='';drawDraft();$('mkNumber').focus();}
    };
    if(!individualMode){
      drawDraft();
      $('mkSave').onclick=()=>{if(!draft.length){toast('Add rows first.');return;}S().entries.push(...draft);audit('save entries',draft.map(x=>x.id));draft=[];persist();toast('MTK rows saved.');render();};
      $('mkCut').onclick=()=>{tab='cut';render();};
      $('mkPaste').onclick=()=>{
        const d=document.createElement('dialog');d.className='paste-dialog';
        d.innerHTML='<h2>Paste patti</h2><p>Use one number and amount per line.</p><textarea rows="8" placeholder="137=50"></textarea><p class="mk-paste-preview" aria-live="polite"></p><div class="nf-toolbar"><button class="button subtle" data-check>Check</button><button class="button primary" data-apply disabled>Add rows</button><button class="button subtle" data-close>Close</button></div>';
        document.body.append(d);let parsed=[];const box=d.querySelector('textarea'),apply=d.querySelector('[data-apply]');
        box.oninput=()=>{parsed=[];apply.disabled=true;};
        d.querySelector('[data-check]').onclick=()=>{const r=R.mixed(box.value);parsed=r.triples;apply.disabled=!parsed.length||!!r.other.trim();d.querySelector('.mk-paste-preview').textContent=r.other.trim()?'Unrecognized lines: '+r.other:parsed.map(x=>x.number+' = '+x.amount+' ('+x.category+')').join(' · ')||'No patti found.';};
        apply.onclick=()=>{if(!context.market){toast('Select a market first.');return;}draft.push(...parsed.map(x=>({...x,...context,id:id(),pan:true,subtype:x.category==='TP'?'Other':x.category,percent:0,net:x.amount,number2:'',marketCode:R.codes[R.markets.indexOf(context.market)],createdAt:new Date().toISOString()})));d.close();drawDraft();};
        d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal();
      };
      $('mkReference').onclick=()=>{$('mkRef').innerHTML=$('mkRef').innerHTML?'':table(['1','2','3','4','5','6','7','8','9','0'],PattiTable.map(r=>'<tr>'+r.map(x=>'<td>'+h(String(x).padStart(3,'0'))+'</td>').join('')+'</tr>').join(''));};
    }
    root.querySelectorAll('[data-mkedit]').forEach(b=>b.onclick=()=>{individual=b.dataset.mkedit;const e=S().entries.find(x=>x.id===individual);if(e)Object.assign(context,{date:e.date,market:e.market,mode:e.mode});tab='individual';render();});
    root.querySelectorAll('[data-mkdelete]').forEach(b=>b.onclick=()=>{if(confirm('Delete this MTK entry?')){S().entries=S().entries.filter(e=>e.id!==b.dataset.mkdelete);audit('delete entry',b.dataset.mkdelete);persist();render();}});
    if(inbox.length){$('mkInbox').innerHTML=table(['Number','Category','Amount','Source market'],inbox.map(x=>'<tr><td>'+h(x.number)+'</td><td>'+h(x.category)+'</td><td>'+amount(x.amount)+'</td><td>'+h(x.marketLabel||x.market||'Unassigned')+'</td></tr>').join(''));
      $('mkImport').onclick=()=>{if(!context.market){toast('Select a market first.');return;}if(individualMode){tab='entry';render();return;}
        const list=inbox.filter(x=>!x.market||x.market===context.market);if(!list.length){toast('No inbox rows for this market.');return;}
        if(list.some(x=>x.marketLabel&&!x.market)&&!confirm('Assign rows with unrecognized market headings to '+context.market+'?'))return;
        draft.push(...list.map(x=>({...x,...context,id:id(),number2:'',pan:true,subtype:x.category==='TP'?'Other':x.category,percent:0,net:x.amount,marketCode:R.codes[R.markets.indexOf(context.market)],createdAt:new Date().toISOString()})));S().inbox=S().inbox.filter(x=>!list.includes(x));persist();render();};}
  }
  function drawDraft(){if(!$('mkDraft'))return;$('mkDraft').innerHTML='<h3>Current rows</h3>'+entryTable(draft,'<button class="button subtle small" data-draft-edit="{id}">Edit</button> <button class="button subtle small" data-mkremove="{id}">Remove</button>')+'<p>Total net '+amount(draft.reduce((n,e)=>n+e.net,0))+'</p>';
    root.querySelectorAll('[data-draft-edit]').forEach(b=>b.onclick=()=>{const e=draft.find(x=>x.id===b.dataset.draftEdit);if(!e)return;draftEdit=e.id;$('mkNumber').value=e.number;$('mkAmount').value=e.amount;$('mkPercent').value=e.percent;$('mkPan').checked=e.pan;$('mkCategory').disabled=!e.pan;$('mkCategory').value=e.subtype;$('mkMember').value=e.memberId||'';$('mkNumber').focus();});
    root.querySelectorAll('[data-mkremove]').forEach(b=>b.onclick=()=>{draft=draft.filter(e=>e.id!==b.dataset.mkremove);if(draftEdit===b.dataset.mkremove)draftEdit=null;drawDraft();});}
  function cutScreen(){
    $('mkBody').innerHTML='<article class="panel-card"><h2>Pan Cutting</h2>'+contextHtml()+'<div class="nf-toolbar"><label>Category<select id="mkCutCategory">'+['SP','DP','TP'].map(x=>opt(x,x,'SP')).join('')+'</select></label><label>Amount filter<input id="mkCutAmount" type="number" min="0" step=".01" placeholder="All amounts"></label><button class="button primary" id="mkSearchCut">Search</button></div><div id="mkCutRows"></div><div class="nf-toolbar"><button class="button subtle" id="mkCopyCut">Copy selected</button><button class="button primary" id="mkSaveCut">Save selected cutting</button></div><div id="mkCutHistory"></div></article>';
    function show(){
      const filter=$('mkCutAmount').value,cat=$('mkCutCategory').value;
      cutting=rows().filter(e=>e.pan&&category(e.number)===cat&&(filter===''||Number(e.amount)===Number(filter)));
      $('mkCutRows').innerHTML=table(['Select','Number','Amount','Net'],cutting.map(e=>'<tr><td><input type="checkbox" data-cut-id="'+h(e.id)+'" aria-label="Select '+h(e.number)+'" checked></td><td>'+h(e.number)+'</td><td>'+amount(e.amount)+'</td><td>'+amount(e.net)+'</td></tr>').join(''))+'<p>Visible amount total '+amount(cutting.reduce((n,e)=>n+Number(e.amount),0))+'</p><p class="muted-text">Local filter uses exact entered amount and patti classification.</p>';
    }
    const selected=()=>cutting.filter(e=>[...root.querySelectorAll('[data-cut-id]:checked')].some(c=>c.dataset.cutId===e.id));
    $('mkSearchCut').onclick=show;show();
    $('mkCopyCut').onclick=async()=>{const text=selected().map(e=>e.number+' '+amount(e.amount)).join('\n');if(!text){toast('Select rows first.');return;}try{await navigator.clipboard.writeText(text);toast('Copied.');}catch{dialog({title:'Copy cutting',fields:[{key:'text',label:'Select and copy',value:text}],onSave:()=>true});}};
    $('mkSaveCut').onclick=()=>{const list=selected();if(!list.length){toast('Select rows first.');return;}S().cuttings.push({id:id(),...context,category:$('mkCutCategory').value,sourceIds:list.map(e=>e.id),values:list.map(e=>({number:e.number,amount:e.amount})),total:list.reduce((n,e)=>n+e.amount,0),createdAt:new Date().toISOString()});audit('save cutting',list.map(e=>e.id));persist();toast('Cutting saved.');render();};
    $('mkCutHistory').innerHTML='<h3>Saved cuttings</h3>'+table(['Date','Market','Category','Total'],S().cuttings.map(c=>'<tr><td>'+h(c.date)+'</td><td>'+h(c.market)+'</td><td>'+h(c.category)+'</td><td>'+amount(c.total)+'</td></tr>').join(''));
  }
  function memberScreen(){
    const fields=[['sb','Single Bhav'],['jb','Jodi Bhav'],['sp','Single Pan'],['dp','Double Pan'],['tp','Tripleing Pan'],['commission','Commission'],['fati','Fati %'],['gb','GB'],['jackpot','Jackpot Bhav']];
    const member=S().members.find(m=>m.id===edit);
    const input=([k,l])=>'<label>'+l+'<input name="'+k+'" type="number" min="0" step="any" required value="'+h(member?.[k]??0)+'"></label>';
    $('mkBody').innerHTML='<article class="panel-card"><h2>Member Details</h2><form id="mkMemberForm" class="form-grid"><label>Member Name<input name="name" required value="'+h(member?.name||'')+'"></label>'+fields.slice(0,7).map(input).join('')+'<details class="span-two"><summary>Additional rates</summary><div class="form-grid">'+fields.slice(7).map(input).join('')+'</div></details><div class="form-actions span-two"><button class="button primary">'+(member?'Update member':'Add member')+'</button><button type="button" class="button subtle" id="mkResetMember">Reset</button></div></form></article><article class="panel-card section-gap"><label>Search members<input id="mkMemberSearch"></label><div id="mkMembers"></div></article>';
    function list(){const q=$('mkMemberSearch').value.toLowerCase();$('mkMembers').innerHTML=table(['Name','Single Bhav','Jodi Bhav','Commission','Edit'],S().members.filter(m=>m.name.toLowerCase().includes(q)).map(m=>'<tr><td>'+h(m.name)+'</td><td>'+h(m.sb)+'</td><td>'+h(m.jb)+'</td><td>'+h(m.commission)+'</td><td><button class="button subtle small" data-member-edit="'+h(m.id)+'">Edit</button></td></tr>').join(''));root.querySelectorAll('[data-member-edit]').forEach(b=>b.onclick=()=>{edit=b.dataset.memberEdit;render();});}
    $('mkMemberSearch').oninput=list;list();$('mkResetMember').onclick=()=>{edit=null;render();};
    $('mkMemberForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target)),name=d.name.trim();if(!name||S().members.some(m=>m.id!==edit&&m.name.toLowerCase()===name.toLowerCase())){toast('Enter a unique member name.');return;}const record={id:member?.id||id(),name};for(const [k] of fields)record[k]=Number(d[k]);if(member)Object.assign(member,record);else S().members.push(record);audit(member?'edit member':'add member',record.id);edit=null;persist();toast('Member saved.');render();};
  }
  function resultScreen(){
    const rec=S().results.find(r=>r.id===edit);
    $('mkBody').innerHTML='<article class="panel-card"><h2>MTK results</h2>'+contextHtml()+'<form id="mkResultForm" class="form-grid"><label>Pan<input id="mkResultPan" required value="'+h(rec?.pan||'')+'"></label><label>Jodi / related number<input id="mkRelated" value="'+h(rec?.jodi||'')+'" placeholder="Enter verified value"></label><div class="form-actions span-two"><button class="button primary">Save result</button><button type="button" class="button subtle" id="mkResetResult">Reset</button></div></form><p class="muted-text">Related number is entered manually. The original lookup procedure is unavailable.</p></article><article class="panel-card section-gap"><label>Search date<input type="date" id="mkResultFilter"></label><div id="mkResults"></div></article>';
    if(!['Open','Close'].includes(context.mode)){context.mode='Open';$('mkMode').value='Open';}
    function list(){const date=$('mkResultFilter').value;const rs=S().results.filter(r=>!date||r.date===date);$('mkResults').innerHTML=table(['Date','Market','Mode','Pan','Jodi','Actions'],rs.map(r=>'<tr><td>'+h(r.date)+'</td><td>'+h(r.market)+'</td><td>'+h(r.mode)+'</td><td>'+h(r.pan)+'</td><td>'+h(r.jodi)+'</td><td><button class="button subtle small" data-result-edit="'+h(r.id)+'">Edit</button> <button class="button subtle small" data-result-del="'+h(r.id)+'">Delete</button></td></tr>').join(''));
      root.querySelectorAll('[data-result-edit]').forEach(b=>b.onclick=()=>{const r=S().results.find(x=>x.id===b.dataset.resultEdit);edit=r.id;Object.assign(context,{date:r.date,market:r.market,mode:r.mode});render();});
      root.querySelectorAll('[data-result-del]').forEach(b=>b.onclick=()=>{if(confirm('Delete this MTK result?')){S().results=S().results.filter(r=>r.id!==b.dataset.resultDel);audit('delete result',b.dataset.resultDel);persist();list();}});}
    $('mkResultFilter').onchange=list;list();$('mkResetResult').onclick=()=>{edit=null;render();};
    $('mkResultForm').onsubmit=e=>{e.preventDefault();const pan=$('mkResultPan').value.trim(),jodi=$('mkRelated').value.trim();if(!context.market||!['Open','Close'].includes(context.mode)||!pan){toast('Select market, Open or Close, and enter Pan.');return;}const existing=S().results.find(r=>r.date===context.date&&r.market===context.market&&r.mode===context.mode);if(existing&&existing.id!==edit&&!confirm('A result exists for this selection. Update it?'))return;const r={id:existing?.id||rec?.id||id(),...context,pan,jodi};if(existing)Object.assign(existing,r);else if(rec)Object.assign(rec,r);else S().results.push(r);audit('save result',r.id);edit=null;persist();toast('Result saved.');render();};
  }
  async function credential(password,salt){
    const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:Uint8Array.from(salt),iterations:210000,hash:'SHA-256'},key,256);
    return Array.from(new Uint8Array(bits));
  }
  function adminScreen(){
    const settings=S().settings, configured=!!settings.adminHash;
    $('mkBody').innerHTML='<article class="panel-card"><h2>Clear Data</h2><p>Clearing removes MTK entries, results, members, cuttings and the patti inbox. HAMULAL MAHARAJ records are kept. The audit log is retained.</p>'+
      '<form id="mkAdminForm" class="form-grid"><label>Administrator password<input id="mkPassword" type="password" required minlength="8" autocomplete="current-password"></label>'+
      (!configured?'<label>Confirm new password<input id="mkPassword2" type="password" required minlength="8" autocomplete="new-password"></label>':'')+
      '<div class="form-actions span-two"><button class="button primary">'+(configured?'Verify and continue':'Set administrator password')+'</button></div></form>'+
      '<label><input type="checkbox" id="mkLegacy" '+(settings.legacy?'checked':'')+'> Use legacy integer truncation for percentage deductions</label></article>';
    $('mkLegacy').onchange=()=>{settings.legacy=$('mkLegacy').checked;persist();};
    $('mkAdminForm').onsubmit=async e=>{e.preventDefault();const pw=$('mkPassword').value;
      try{
        if(!configured){if(pw!==$('mkPassword2').value){toast('Passwords do not match.');return;}const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));settings.adminHash=await credential(pw,salt);settings.salt=salt;persist();toast('Administrator password set.');render();return;}
        const hash=await credential(pw,settings.salt);if(hash.some((v,i)=>v!==settings.adminHash[i])){toast('Incorrect password.');return;}
        const actions=document.createElement('div');actions.className='nf-toolbar';actions.innerHTML='<button class="button subtle" id="mkBackup">Download full backup</button><button class="button primary" id="mkClear">Clear MTK records</button>'; $('mkAdminForm').after(actions);
        $('mkBackup').onclick=()=>$('downloadBackup').click();
        $('mkClear').onclick=()=>{if(!confirm('Permanently clear all MTK entries, members, results, cuttings and inbox on this device?'))return;audit('clear MTK',{entries:S().entries.length,members:S().members.length,results:S().results.length});for(const k of ['entries','members','results','cuttings','inbox'])S()[k]=[];draft=[];persist();toast('MTK records cleared.');render();};
      }catch{toast('Secure password storage is unavailable in this browser.');}
    };
  }
  document.addEventListener('mtk-paste-route',e=>{const list=e.detail;if(!Array.isArray(list)||!list.length)return;S().inbox.push(...list);audit('route pasted patti',list.length);persist();});
  render();
  return render;
}
