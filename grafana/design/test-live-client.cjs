const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=path.join(__dirname,'live-client.js');
assert(fs.existsSync(file),'SQL rendering needs a separate, nonblocking Live client');
const factory=new Function('return ('+fs.readFileSync(file,'utf8')+')')();
(async()=>{
  const sockets=[],timers=new Map();let timerId=0,now=1700000000000;
  class Socket {
    constructor(url){this.url=url;this.sent=[];sockets.push(this);}
    send(value){this.sent.push(JSON.parse(value));}
    close(){this.closed=true;this.onclose?.();}
    message(value){this.onmessage({data:JSON.stringify(value)});}
  }
  const host={WebSocket:Socket,location:{href:'https://example.grafana.net/d/test'},
    fetch:async()=>({ok:true,json:async()=>({namespace:'stacks-test'})}),
    Date:{now:()=>now},URL,AbortSignal,
    setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},
    clearTimeout:id=>timers.delete(id),console:{warn(){}}};
  let recover,queries=0,resolveQuery;
  host.setInterval=(fn,ms)=>{assert.equal(ms,2500);recover=fn;return 101;};
  host.clearInterval=id=>{assert.equal(id,101);recover=null;};
  const live=factory(host);let events=0;
  const off=live.subscribe(()=>events++),off2=live.subscribe(()=>{});
  // SQL can render before namespace discovery or any socket message.
  assert.deepEqual(live.frames(),[]);
  await new Promise(setImmediate);
  assert.equal(sockets.length,1,'All widgets must share one socket');
  let socket=sockets[0];assert.equal(socket.url,'wss://example.grafana.net/api/live/ws');
  socket.onopen();socket.message({id:1,connect:{client:'test'}});
  assert.equal(socket.sent.filter(p=>p.subscribe).length,4);
  const sub=socket.sent.find(p=>p.subscribe?.channel.includes('-kitchen/'));
  assert.equal(sub.subscribe.channel,'stacks-test/stream/bca152-283a51e93b711411-kitchen/environment');
  const schema={fields:[{name:'labels',type:'string'},{name:'time',type:'time'},
    {name:'temperature',type:'number'},{name:'light',type:'number'}]};
  socket.message({id:sub.id,subscribe:{data:{schema,data:{values:[['room=kitchen'],[now],[31.8],[0]]}}}});
  assert.equal(live.frames()[0].fields.find(f=>f.name==='light').values[0],0);
  assert.equal(live.latest('kitchen').temperature,31.8);
  assert.equal(live.latest('bedroom'),null);
  now+=1000;
  socket.message({push:{channel:sub.subscribe.channel,pub:{data:{data:{values:[['room=kitchen'],[now],[32],[1]]}}}}});
  assert.equal(live.latest('kitchen').temperature,32);
  assert.equal(live.frames()[0].fields.find(f=>f.name==='time').values.length,2);
  socket.message({});assert.deepEqual(socket.sent.at(-1),{},'Protocol heartbeat must be answered');
  assert.doesNotThrow(()=>socket.onmessage({data:'malformed'}));
  assert(events>=2);
  now+=1000;
  socket.message({push:{channel:sub.subscribe.channel,pub:{data:{
    schema:{fields:[schema.fields[0],schema.fields[1],schema.fields[3]]},
    data:{values:[['room=kitchen'],[now],[1]]}}}}});
  assert.deepEqual(live.frames()[0].fields.find(f=>f.name==='temperature').values,[31.8,32,null]);
  assert.equal(live.latest('kitchen').light,1);
  // Keep one room and protocol heartbeats alive while another room stalls.
  host.fetch=(url,options)=>{
    assert.equal(url,'/api/ds/query');
    const {queries:[query]}=JSON.parse(options.body);
    assert.equal(query.refId,'backup');assert.match(query.rawSql,/LIMIT 520/);
    queries++;
    return new Promise(resolve=>{resolveQuery=frame=>resolve({ok:true,json:async()=>({
      results:{backup:{frames:[frame]}}
    })});});
  };
  const stored=(room,time,light,raw)=>({
    schema:{fields:['room','time','light','light_raw'].map(name=>({name}))},
    data:{values:[room,time,light,raw]}
  });
  const bath=socket.sent.find(p=>p.subscribe?.channel.includes('-bathroom/'));
  const sendBath=()=>socket.message({push:{channel:bath.subscribe.channel,pub:{data:{
    schema,data:{values:[['room=bathroom'],[now],[29],[1]]}
  }}}});
  await recover();assert.equal(queries,0);
  now+=7000;sendBath();socket.message({});
  const first=recover();await recover();assert.equal(queries,1);
  resolveQuery(stored(['kitchen','bathroom'],[now-1000,now],[0,0],[0,400]));
  await first;
  assert.equal(live.latest('kitchen').time,now-1000);
  assert.equal(live.latest('kitchen').light_raw,0);
  assert.equal(live.latest('kitchen').fromStore,true);
  assert.equal(live.latest('bathroom').light,1,'Do not replace a healthy channel');
  now+=2500;await recover();assert.equal(queries,1,'Shared backup must be rate limited');
  now+=5000;sendBath();
  const second=recover();assert.equal(queries,2);
  // Live returns before the database responds. It still uses its own wire schema.
  socket.message({push:{channel:sub.subscribe.channel,pub:{data:{data:{values:[['room=kitchen'],[now],[1]]}}}}});
  resolveQuery(stored(['kitchen','kitchen'],[now,now-1000],[0,0],[123,456]));
  await second;
  assert.equal(live.latest('kitchen').time,now);
  assert.equal(live.latest('kitchen').light,1);
  assert(!live.latest('kitchen').fromStore);
  assert(live.frames()[0].fields.find(f=>f.name==='light_raw').values.includes(456));
  assert.equal(live.latest('bedroom'),null,'A silent room stays unknown');
  now+=2000;
  const reading={room:'bathroom',time:now,light:0,light_raw:0,light_valid:true};
  const before=live.latest('bathroom');
  live.offerLights([reading,{...reading,time:now-1000,light:1,light_raw:3999}]);
  const extra=live.frames('light').filter(f=>f.refId==='Table_bathroom');
  assert.equal(extra.length,1,'History should catch up to Room light during a stream gap');
  assert.deepEqual(extra[0].fields.find(f=>f.name==='light_raw').values,[0]);
  assert.equal(live.latest('bathroom'),before,'Light-only SQL cannot replace the other sensors');
  assert(!live.frames().some(f=>f.refId==='Table_bathroom'));
  now+=1000;sendBath();
  assert(!live.frames('light').some(f=>f.refId==='Table_bathroom'),'Live catches up');
  const eventCount=events;
  live.offerLights([reading,{...reading,room:'bedroom',time:now-31000},
    {...reading,time:now+6000},{...reading,time:now+1000,light_raw:null}]);
  assert.equal(events,eventCount,'Reject old, incomplete and future table readings');
  assert(!live.frames('light').some(f=>f.refId.startsWith('Table_')));
  now+=1000;
  live.offerLights([{...reading,time:now,light_valid:false,light:null,light_raw:null}]);
  const invalid=live.frames('light').find(f=>f.refId==='Table_bathroom');
  assert.equal(invalid.fields.find(f=>f.name==='light_valid').values[0],false);
  now+=31000;
  assert(!live.frames('light').some(f=>f.refId.startsWith('Table_')),'Table observation must expire');
  const watchdog=[...timers.values()].find(t=>t.ms===45000);assert(watchdog);
  watchdog.fn();assert(socket.closed,'A half-open stream must reconnect');
  socket.close();
  const reconnect=[...timers.values()].find(t=>t.ms===1000);assert(reconnect);
  reconnect.fn();await new Promise(setImmediate);assert.equal(sockets.length,2);
  off();assert(!sockets[1].closed,'Another widget still owns the connection');
  off2();
  const idle=[...timers.values()].find(t=>t.ms===2000);assert(idle);idle.fn();
  assert(sockets[1].closed,'Final widget cleanup must close its socket');
  assert.equal(recover,null,'Stop backup checks with the last widget');
  console.log('Live client: nonblocking startup, shared socket, room frames, heartbeat, recovery and cleanup passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
