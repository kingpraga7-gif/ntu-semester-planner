const {test}=require('node:test'),assert=require('node:assert/strict');
global.window={};global.document={addEventListener(){}};
require('../venue-official.js');require('../venue-data.js');require('../venue-guide.js');
test('official directory has 232 source rows; exact matching never confuses LT1 with LT100',()=>{assert.equal(window.NTU_OFFICIAL_VENUES.rooms.length,232);assert.equal(window.findVenue('LT1').facility,'LT1');assert.equal(window.findVenue('LT100'),null);});
test('new public and private timetable labels show as unverified, without invented exact addresses',()=>{window.NTU_PUBLIC_VENUES=['NEW-SPECIAL-ROOM'];window.getPlannerState=()=>({items:[{type:'class',location:'PRIVATE-ROOM'}]});for(const name of ['NEW-SPECIAL-ROOM','PRIVATE-ROOM']){let v=window.findVenue(name);assert.equal(v.facility,name);assert.equal(v.verified,false);assert.match(v.address,/not verified/);}});
