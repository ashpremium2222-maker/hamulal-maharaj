const assert=require('node:assert/strict');require('../patti-table.js');require('../mtk.js');require('../engine.js');require('../paste.js');
const sample=['Sridevi\\','113/122\\','177/339\\','366/447\\','799/889\\','500\\','Al.50'].join('\n');
const r=MtkRules.mixed(sample),p=SheetPaste.parse(r.other);
assert.deepEqual(p.errors,[]);
assert.deepEqual(r.triples.map(x=>[x.number,x.amount]),['113','122','177','339','366','447','799','889','500'].map(n=>[n,50]));
for(const heading of ['Al.50','All 50','All=50','All.50'])assert.deepEqual(MtkRules.mixed('113/122\n500\n'+heading).triples.map(x=>x.amount),[50,50,50]);
console.log('Shared value paste checks passed.');
