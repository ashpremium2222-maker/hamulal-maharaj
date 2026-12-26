const assert=require('node:assert/strict');require('../patti-table.js');require('../mtk.js');require('../engine.js');require('../paste.js');
const r=MtkRules.mixed('Open \\\n7=1000\\\n47.50.53.56\\\nAll 150 rs\\\n4=9=0=1000');
const p=SheetPaste.parse(r.other);
assert.deepEqual(p.errors,[]);
for(const key of ['47','50','53','56'])assert.ok(p.entries.some(e=>e.key===key&&e.value===150),key);
for(const key of ['104','109','110'])assert.ok(p.entries.some(e=>e.key===key&&e.value===1000),key);
console.log('Mode and shared rate checks passed.');
