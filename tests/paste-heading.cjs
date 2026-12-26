const assert=require('node:assert/strict');
require('../patti-table.js');require('../mtk.js');require('../engine.js');require('../paste.js');
const sample=['S. D\\','1---dp50\\','5---sp50\\','\\','114..50\\','277\\','330\\','448\\','466\\','556..50'].join('\n');
const routed=MtkRules.mixed(sample),positions=SheetPaste.parse(routed.other);
assert.deepEqual(positions.errors,[]);
assert.ok(routed.triples.every(x=>x.market==='Sridevi Day'));
for(const n of ['114','277','330','448','466','556'])assert.ok(routed.triples.some(x=>x.number===n&&x.amount===50),n);
for(const heading of ['S.D','S . D.','s d','SD'])assert.equal(MtkRules.mixed(heading+'\n114=50').triples[0].market,'Sridevi Day');
console.log('Dotted market heading checks passed.');
