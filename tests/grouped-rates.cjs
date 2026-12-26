const assert=require('node:assert/strict');require('../patti-table.js');require('../mtk.js');require('../engine.js');require('../paste.js');
const text=['98=02=05=08','11=14=17=20.','23=26=29=32','All 50rs','ಮಿಲನ್ ಡೇ','01.31.22.13.25.07.16.25.34.43.52.61.rs.25','Milana day','25/16/07/55/','46/37/28/19/','10/','All.125'].join('\n');
const r=MtkRules.mixed(text),p=SheetPaste.parse(r.other);
assert.deepEqual(p.errors,[]);
for(const k of ['98','02','05','08','11','14','17','20','23','26','29','32'])assert.ok(p.entries.some(e=>e.key===k&&e.value===50),k);
for(const k of ['01','31','22','13','25','07','16','34','43','52','61'])assert.ok(p.entries.some(e=>e.key===k&&e.value===25),k);
for(const k of ['25','16','07','55','46','37','28','19','10'])assert.ok(p.entries.some(e=>e.key===k&&e.value===125),k);
console.log('Grouped rates and Kannada heading checks passed.');
