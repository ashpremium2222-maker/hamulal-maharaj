/* Clipboard parsing for the supported NXC entry formats. No clipboard reads occur until requested. */
globalThis.SheetPaste=(()=>{
  const R=globalThis.SheetRules;
  function key(s){const k=R.normalize(String(s).padStart(2,'0'));if(!R.keys.includes(k))throw Error(`Unknown position ${s}`);return k;}
  function simpleSeparator(s){
    // Keep explicit negative values such as 27=-10 intact.
    if(/^\d{1,4}\s*=\s*-\d{1,4}$/.test(s))return s;
    return s.replace(/^(\d{1,4})\s*[\p{P}\p{S}]+\s*(\d{1,4})$/u,'$1=$2');
  }
  function parse(text){const out=[], errors=[];const lines=text.replace(/\r/g,'').split('\n');let lastValue=null;
    function emit(keys,value,line){if(!Number.isSafeInteger(value))throw Error('Invalid value');const normalized=keys.map(key);for(const k of normalized)out.push({key:k,value,line});lastValue=value;}
    function expand(token,cross,exclude){if(/^\d{3,4}$/.test(token)&&/^(\d)\1+$/.test(token)&&Number(token)>120)return [String((token.length===3?100:110)+Number(token[0]))];
      if(token.length<=2||Number(token)<=120)return [token];
      if(token.length%2===0)return token.match(/\d{2}/g);
      if(cross){const a=[];for(let i=0;i<token.length;i++)for(let j=0;j<token.length;j++)if(!exclude||i!==j)a.push(token[i]+token[j]);return a;}
      return [...token.slice(0,-1).match(/\d{2}/g),`0${token.at(-1)}`];}
    for(let i=0;i<lines.length;i++){
      let line=lines[i].trim().replace(/\\\*/g,'*').replace(/\\+\s*$/,'').trim().replace(/^\[\d{1,2}:\d{2}\s*(?:am|pm),\s*\d{1,2}\/\d{1,2}\/\d{4}\]\s*[^:]*:\s*/i,'');
      if(!line)continue;
      // Ignore common WhatsApp market headings, dates, dividers and totals.
      if(/^\d{1,2}[-/.]+\d{1,2}[-/.]+\d{4}$/.test(line)||
         /^[\\/\s._=+*-]+$/.test(line)||/^total\s*[-=:.]*\s*\d+\s*$/i.test(line)||
         /^(?:sridevi|shridevi|seridevi|sridvei)(?:\s+(?:day|night))?$|^sd$/i.test(line))continue;
      // Dotted entries such as 12...75. use the dots as separators.
      const dotted=line.match(/^(\d{1,4})\s*\.{2,}\s*(\d+)\s*\.?$/);
      if(dotted)line=`${dotted[1]}=${dotted[2]}`;
      if(/^Input:/i.test(line)){const next=lines.slice(i+1).find(x=>x.trim());if(next&&/^\s*Total of\s*\(/i.test(next))continue;line=line.replace(/^Input:\s*/i,'');}
      try{
        // A number followed by a sign with no amount inherits the last explicit amount.
        // For example, 800-100 799- 700- 600- 788-50.
        const carryTokens=line.split(/\s+/).map(t=>t.match(/^(\d{1,4})([\p{P}\p{S}]+)(\d{1,4})?$/u));
        if(carryTokens.length&&carryTokens.every(Boolean)&&carryTokens.some(m=>m[3]===undefined)){
          for(const m of carryTokens){const value=m[3]===undefined?lastValue:Number(m[3]);
            if(value===null)throw Error('Missing value before the first amount');
            emit(expand(m[1],false,false),value,i+1);
          }
          continue;
        }
        const total=line.match(/^Total of\s*\(([^)]*)\)\s*=\s*(-?\d+)\s*$/i);
        if(total){const pairs=total[1].split(',').map(x=>x.trim().match(/^(\d{1,3})\s*=\s*(-?\d+)$/));if(pairs.some(x=>!x))throw Error('Invalid total line');
          if(pairs.reduce((n,m)=>n+Number(m[2]),0)!==Number(total[2]))throw Error('Total does not match entries');
          for(const m of pairs)emit([m[1]],Number(m[2]),i+1);continue;}
        line=simpleSeparator(line);
        const segments=line.split(/#|;|,(?=\s*\d+\s*(?:[=+*\-/]|\(|\b(?:in|into|inta|x)\b))|(?<=[\d)])\s+(?=\d+\s*(?:[\p{P}\p{S}]|\b(?:in|into|inta|x)\b))/iu).map(x=>x.trim()).filter(Boolean);
        for(let segment of segments){const cross=/\bcross(?:ing)?\b/i.test(segment),exclude=/\bcross(?:ing)?\s*(?:jodi|joda|pair)\b/i.test(segment);
          const pal=segment.match(/\b(?:palat|plt|palt|plat)\b\s*(\d+)?/i);segment=segment.replace(/\b(?:palat|plt|palt|plat)\b\s*\d*/ig,'').replace(/\bcross(?:ing)?(?:\s*(?:jodi|joda|pair))?\b/ig,'').trim();
          // A single separator between a number and its value is equivalent to '='.
          // Keep expressions such as 2/7=10 intact for the fraction parser below.
          segment=simpleSeparator(segment);
          if(/^\d{2,}$/.test(segment)){const s=segment;const cut=s.length<=3?1:2;emit([s.slice(0,cut)],Number(s.slice(cut)),i+1);continue;}
          const ab=segment.match(/^(\d)\s*ab\s*(\d+)$/i), frac=segment.match(/^(\d)\s*\/\s*(\d)\s*(?:=|\(|\binto\b)\s*(\d+)\)?$/i);
          if(ab){emit([100+Number(ab[1]),110+Number(ab[1])],Number(ab[2]),i+1);continue;}
          if(frac){emit([100+Number(frac[1]),110+Number(frac[2])],Number(frac[3]),i+1);continue;}
          const m=segment.match(/^([\d\s,./*\-=]+?|\d+\s*(?:se|to)\s*\d+)\s*(?:=+|\(|\[|\{|\b(?:in|into|inta|rs|xa)\b|x)\s*(-?\d+)\s*[)\]}]?\s*$/i);
          if(!m)throw Error('Unrecognized format');
          const value=Number(m[2]),range=m[1].match(/^(\d+)\s*(?:se|to)\s*(\d+)$/i);let keys=[];
          if(range){const a=Number(range[1]),b=Number(range[2]);if(Math.abs(a-b)>120)throw Error('Range too large');for(let n=Math.min(a,b);n<=Math.max(a,b);n++)keys.push(String(n));}
          else {const tokens=m[1].match(/\d+/g)||[];for(const token of tokens)keys.push(...expand(token,cross,exclude));}
          if(!keys.length)throw Error('No positions');emit(keys,value,i+1);
          if(pal){const pv=pal[1]?Number(pal[1]):value;emit(keys.map(k=>k.length===1?`${k}0`:[...k].reverse().join('')),pv,i+1);}
        }
      }catch(e){errors.push(`Line ${i+1}: ${e.message}`);}
    }
    return {entries:out,errors};
  }
  function format(map){const pairs=R.keys.filter(k=>Number(map[k])!==0).map(k=>`${k}=${map[k]}`);return pairs.length?`Total of (${pairs.join(',')}) = ${R.keys.reduce((n,k)=>n+Number(map[k]||0),0)}`:'';}
  function positions(text,cross=false,exclude=false){
    if(!/^\d+$/.test(text))throw Error('Use digits for the number.');
    let values;
    if(/^(\d)\1+$/.test(text)&&[3,4].includes(text.length)&&Number(text)>120)values=[String((text.length===3?100:110)+Number(text[0]))];
    else if(text.length>=3&&Number(text)>120){
      if(text.length%2===0)values=text.match(/\d{2}/g);
      else if(cross){values=[];for(let i=0;i<text.length;i++)for(let j=0;j<text.length;j++)if(!exclude||i!==j)values.push(text[i]+text[j]);}
      else values=[...text.slice(0,-1).match(/\d{2}/g),`0${text.at(-1)}`];
    }else if(text.length<=2||Number(text)<=120)values=[text];
    else values=[];
    return values.map(key);
  }
  return {parse,format,positions};
})();
