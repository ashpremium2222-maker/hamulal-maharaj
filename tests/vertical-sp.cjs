const assert=require('node:assert/strict');require('../patti-table.js');require('../mtk.js');require('../engine.js');require('../paste.js');
const text=['SNC','4','2','SP 5','2.sp=200','2.dp=100','1---dp50','5---sp50','','114..50','277','330','448','466','556..50','Snc','259...100','268','349','358','367','457','790...100'].join('\n');
const r=MtkRules.mixed(text),p=SheetPaste.parse(r.other);
assert.deepEqual(p.errors,[]);
for(const ank of [4,2])assert.equal(r.triples.filter(x=>x.ank===ank&&x.category==='SP'&&x.amount===5).length,MtkRules.ankEntries(ank,'SP',5).length);
assert.equal(r.triples.filter(x=>x.ank===2&&x.category==='SP'&&x.amount===200).length,MtkRules.ankEntries(2,'SP',200).length);
assert.ok(r.triples.some(x=>x.number==='114'&&x.amount===50));
assert.ok(r.triples.some(x=>x.number==='790'&&x.amount===100));
console.log('Vertical SP and explicit SP/DP checks passed.');
