/* Calculation rules transcribed into independent JavaScript from the supplied debug build. */
globalThis.SheetRules = (() => {
  const keys = Array.from({length: 100}, (_, i) => i === 99 ? '100' : String(i + 1).padStart(2, '0')).concat(Array.from({length:20},(_,i)=>String(i+101)));
  const numeric = x => Number.isFinite(Number(x)) ? Number(x) : 0;
  const blank = () => Object.fromEntries(keys.map(k=>[k,0]));
  const normalize = k => k === '00' ? '100' : k;
  function totals(map) {
    let jodi=0,haraf=0;
    for(const [key,value] of Object.entries(map)) {
      const n=numeric(value); if(Number(key)<=100)jodi+=n;else if(Number(key)<=120)haraf+=n;
    }
    return {jodi,haraf,total:jodi+haraf};
  }
  function settle(map, result, client, khaiwal=false) {
    if(!/^\d{2}$/.test(result))throw new Error('Result must contain two digits.');
    const {jodi,haraf,total}=totals(map), a=Number(result[0]), b=Number(result[1]);
    const harafKeys=[String(a===0?120:110+a),String(100+b)];
    const jodiCommission=jodi*numeric(client.pairComm)/100, harafCommission=haraf*numeric(client.inOutComm)/100;
    const winningValue=k=>khaiwal?-Math.abs(numeric(map[k])):numeric(map[k]);
    const jodiWin=numeric(client.pairRate)*winningValue(result);
    const harafWin=numeric(client.inOutRate)*harafKeys.reduce((s,k)=>s+winningValue(k),0);
    const subtotal=total-jodiCommission-harafCommission-jodiWin-harafWin;
    const final=subtotal-subtotal*numeric(client.share)/100;
    return {total,jodi,haraf,harafKeys,jodiCommission,harafCommission,jodiWin,harafWin,subtotal,final,ledgerAmount:Math.trunc(final)};
  }
  function expandHaraf(map) {
    const out={...map};
    for(let i=101;i<=120;i++) {
      const value=numeric(out[i]),amount=value>0?Math.trunc(value/10):0; if(!amount){out[i]=0;continue;}
      if(i<=110)for(let d=0;d<10;d++){const k=normalize(String(d*10+i-100).padStart(2,'0'));out[k]=numeric(out[k])+amount;}
      else for(let d=0;d<10;d++){const k=normalize(String((i===120?0:i-110)*10+d).padStart(2,'0'));out[k]=numeric(out[k])+amount;}
      out[i]=0;
    }
    return out;
  }
  function transform(map,client,opts={}) {
    let out=opts.haraf?expandHaraf(map):{...map};
    const round=n=>n<0?-Math.round(-n):Math.round(n);
    for(const k of Object.keys(out)) {
      let v=numeric(out[k]);
      if(opts.commission)v-=round(v*numeric(Number(k)<=100?client.pairComm:client.inOutComm)/100);
      if(opts.share)v=Math.max(0,v-round(v*numeric(client.share)/100));
      const pct=opts.percent??100;v=pct>=100?v:pct<=0?0:Math.trunc(v*pct/100);
      if(opts.cutDown!=null)v=Math.max(0,v-numeric(opts.cutDown));
      if(opts.cutUp!=null)v=Math.min(v,numeric(opts.cutUp));
      if(opts.hideDown!=null&&v<=numeric(opts.hideDown))v=0;
      if(opts.hideUp!=null&&v>=numeric(opts.hideUp))v=0;
      if(opts.round&&v>0){const r=v%10;v=v-r+(r<3?0:r<7?5:10);}
      out[k]=v;
    }
    return out;
  }
  return {keys,blank,normalize,totals,settle,expandHaraf,transform};
})();
