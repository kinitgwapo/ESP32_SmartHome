const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=__dirname,t=Date.UTC(2026,11,14,7,0);
const load=file=>new Function('return ('+fs.readFileSync(path.join(base,file),'utf8')+')')();
const bands=load('state-bands.js'),home=load('live-data.js')();
const sql={fields:[{name:'time',type:'time',values:[t,t+5000,t+10000]},
 {name:'Kitchen',type:'number',values:[0,0,0]}]};
const live={fields:[{name:'labels',type:'string',values:Array(3).fill('room=kitchen')},
 {name:'time',type:'time',values:[t+11000,t+12000,t+13000]},
 {name:'light',type:'number',values:[0,0,0]},{name:'light_valid',type:'boolean',values:[true,true,true]}]};
const build=(end=t+14000)=>bands([sql,live],'light',t-1000,end,home,5000);
let rows=build();
assert.equal(rows.length,1,'Equal SQL buckets and Live readings must form one continuous band, not tiny ticks');
assert.deepEqual(rows[0].slice(0,4),[0,t,t+14000,0]);
live.fields.find(f=>f.name==='light_valid').values[1]=false;
rows=build();
assert.equal(rows.length,2,'Invalid Live data must cut a gap even when SQL has an aggregated value');
assert.equal(rows[0][2],t+12000);assert.equal(rows[1][1],t+13000);
live.fields[1].values=[t+11000,t+18000,t+19000];
live.fields.find(f=>f.name==='light_valid').values=[true,true,true];
rows=build(t+20000);
assert(rows.some(r=>r[1]===t+18000),'Readings must resume after a missing interval');
assert(!rows.some(r=>r[1]<t+16000&&r[2]>t+17000),'A missing interval must remain unknown');
const invalid={fields:[{name:'time',type:'time',values:[t+5000]},
 {name:'labels',type:'string',values:['room=kitchen']},
 {name:'light_valid',type:'boolean',values:[false]}]};
rows=bands([sql,invalid],'light',t,t+15000,home,5000);
assert(!rows.some(r=>r[1]<t+6000&&r[2]>t+5000),
 'An omitted invalid metric must still cut an unknown interval through SQL');
const bathroom={fields:[{name:'time',type:'time',values:[t+5000]},
 {name:'labels',type:'string',values:['room=bathroom']},
 {name:'light',type:'number',values:[1]}]};
rows=bands([sql,bathroom],'light',t,t+15000,home,5000);
assert.deepEqual(rows.filter(r=>r[0]===0),[[0,t,t+15000,0]],'Another room cannot overwrite kitchen');
assert.deepEqual(rows.filter(r=>r[0]===1),[[1,t+5000,t+6000,1]]);
console.log('State bands: mixed resolutions, coalescing, invalid overlays and real missing intervals passed.');
