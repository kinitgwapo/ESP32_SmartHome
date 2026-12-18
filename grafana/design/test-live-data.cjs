const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const home=new Function('return ('+fs.readFileSync(path.join(__dirname,'live-data.js'),'utf8')+')')()();
const now=Date.now();
const sensor={room:'livingroom',time:now,temperature:0,humidity:45};
assert.equal(home.latest([{room:'livingroom',time:null},sensor],'livingroom'),sensor);
assert.equal(home.climate(sensor,now).temperature,'0.0');
assert.equal(home.climate({...sensor,dht_valid:false},now).label,'DHT unavailable');
assert.equal(home.climate({...sensor,temperature:null},now).label,'DHT unavailable');
assert.equal(home.climate(sensor,now+31000).label,'No recent data');
assert.equal(home.climate(sensor,now-6000).temperature,'—');
const sql={fields:[{name:'time',type:'time',values:[now-2000,now-1000]},
  {name:'Kitchen',type:'number',values:[20,null]}]};
const stream={fields:[{name:'labels',type:'string',values:['device_id=kitchen-01,room=kitchen']},
  {name:'time',type:'time',values:[now-300]}, {name:'temperature',type:'number',values:[31.8]},
  {name:'humidity',type:'number',values:[83]}, {name:'light',type:'number',values:[0]},
  {name:'motion',type:'number',values:[1]}, {name:'dht_valid',type:'boolean',values:[true]}]};
const merged=home.series([sql,stream],'temperature',now-15000,now);
assert.equal(merged.fields.find(f=>f.name==='Kitchen').values.at(-1),31.8);
// Grafana's native line-protocol parser separates label pairs with ", ".
stream.fields[0].values[0]='device_id=kitchen-01, room=kitchen';
assert.equal(home.series([stream],'temperature',now-15000,now).fields[1].values[0],31.8);
assert.equal(home.latest([{labels:'device_id=kitchen-01, room=kitchen',time:now,temperature:31.8}],'kitchen').temperature,31.8);
assert.equal(home.series([stream],'light',now-15000,now).fields[1].values[0],0);
const rows=home.rows([[{room:'kitchen',time:now-2000,temperature:20}],
  [{labels:'room=kitchen',time:now-300,temperature:31.8,humidity:83,light:0}]]);
assert.equal(home.latest(rows,'kitchen').temperature,31.8);
assert.equal(home.lightRows(rows,now)[0]['Threshold state'],'Below threshold');
assert.equal(home.lightRows(rows,now+31000)[0]['Threshold state'],'No recent data');
assert.equal(home.lightRows(rows,now)[1]['Threshold state'],'No recent data');
const dark={room:'kitchen',time:now,light:0,light_raw:0,light_valid:true};
assert.equal(home.lightRows([dark],now)[0].raw,'0');
assert.equal(home.lightRows([dark],now+31000)[0].raw,'—');
for(const raw of [null,undefined,-1,4096])assert.equal(home.lightRows([{...dark,light_raw:raw}],now)[0].raw,'—');
assert.equal(home.lightRows([{...dark,light_valid:false}],now)[0].raw,'—');
stream.fields.find(f=>f.name==='dht_valid').values[0]=false;
assert.equal(home.series([stream],'temperature',now-15000,now).fields[1].values[0],null);
const partial={...sensor,humidity:null,dht_valid:false,dht_partial:true};
assert.deepEqual(home.climate(partial,now),{label:'Humidity invalid',temperature:'0.0',humidity:'—'});
assert.equal(home.climate({...partial,temperature:null,humidity:65},now).humidity,'65.0');
stream.fields.push({name:'dht_partial',type:'boolean',values:[true]});
stream.fields.find(f=>f.name==='humidity').values[0]=null;
assert.equal(home.series([stream],'temperature',now-15000,now).fields[1].values[0],31.8);
assert.equal(home.series([stream],'humidity',now-15000,now).fields[1].values[0],null);
const historical=home.series([sql,stream],'temperature',now-10000,now-1000);
assert(historical.fields[0].values.every(t=>t<=now-1000));
console.log('Live data: SQL/stream merge, newest row, room isolation, zero/null, stale states and historical bounds passed.');
