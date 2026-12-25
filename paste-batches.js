/* Paste batches keep the exact contributions needed for a scoped reversal. */
globalThis.PasteBatches=(()=>{
  function reverse(state,batch){
    const sheet=state.sheets.find(s=>s.id===batch.sheetId);
    if(!sheet||sheet.status==='closed'||state.results.some(r=>r.sheetId===batch.sheetId&&r.declared))throw Error('Reopen or undeclare the sheet first.');
    if(batch.deletedAt)throw Error('This paste was already deleted.');
    const standard=new Map(),mtk=new Map();
    for(const e of batch.positions||[])standard.set(e.key,(standard.get(e.key)||0)+e.value);
    for(const e of batch.triples||[]){
      const ref=MtkRules.classify(e.number);if(!ref)throw Error('Invalid saved Patti.');
      const k=String(ref.display).padStart(3,'0');mtk.set(k,(mtk.get(k)||0)+e.amount);
    }
    const panel=state.panels.find(p=>p.sheetId===batch.sheetId&&p.clientId===batch.clientId&&(p.market||'')===batch.market);
    if(standard.size&&!panel)throw Error('The original panel no longer exists.');
    const matches=k=>state.mtk.entries.filter(e=>e.sheetId===batch.sheetId&&(e.clientId||'')===batch.clientId&&e.market===batch.market&&e.date===batch.mtkDate&&e.mode===batch.mtkMode&&String(MtkRules.classify(e.number)?.display).padStart(3,'0')===k);
    for(const [k,v] of standard)if(v<0||Number(panel.map[k]||0)<v)throw Error('Balance changed for position '+k+'. Review it before deleting.');
    for(const [k,v] of mtk)if(v<0||matches(k).reduce((n,e)=>n+Number(e.amount),0)+1e-8<v)throw Error('Balance changed for Patti '+k+'. Review it before deleting.');
    if(panel&&standard.size){
      for(const [k,v] of standard)panel.map[k]=Number(panel.map[k]||0)-v;
      panel.history=(panel.history||[]).filter(e=>e.batchId!==batch.id);
      Object.assign(panel,SheetRules.totals(panel.map));panel.updatedAt=new Date().toISOString();
      state.entries=state.entries.filter(e=>e.panelId!==panel.id);
      for(const [number,amount] of Object.entries(panel.map))if(amount!==0)state.entries.push({id:panel.id+'-position-'+number,panelId:panel.id,sheetId:panel.sheetId,clientId:panel.clientId,market:panel.market||'',number,amount,type:Number(number)>100?'Haraf':'Jodi',date:sheet.date,createdAt:panel.updatedAt});
    }
    for(const [k,v] of mtk){
      let left=v;
      for(const e of matches(k).sort((a,b)=>Number(b.batchId===batch.id)-Number(a.batchId===batch.id))){
        const take=Math.min(left,Number(e.amount));e.amount=Math.round((Number(e.amount)-take)*100)/100;
        e.net=MtkRules.net(e.amount,Number(e.percent)||0,state.mtk.settings.legacy);left=Math.round((left-take)*100)/100;if(left<=0)break;
      }
    }
    state.mtk.entries=state.mtk.entries.filter(e=>Number(e.amount)!==0);
    state.mtk.entryHistory=(state.mtk.entryHistory||[]).filter(e=>e.batchId!==batch.id);
    batch.deletedAt=new Date().toISOString();
    return state;
  }
  return {reverse};
})();
