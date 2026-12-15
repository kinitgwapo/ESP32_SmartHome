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
  const watchdog=[...timers.values()].find(t=>t.ms===45000);assert(watchdog);
  watchdog.fn();assert(socket.closed,'A half-open stream must reconnect');
  socket.close();
  const reconnect=[...timers.values()].find(t=>t.ms===1000);assert(reconnect);
  reconnect.fn();await new Promise(setImmediate);assert.equal(sockets.length,2);
  off();assert(!sockets[1].closed,'Another widget still owns the connection');
  off2();
  const idle=[...timers.values()].find(t=>t.ms===2000);assert(idle);idle.fn();
  assert(sockets[1].closed,'Final widget cleanup must close its socket');
  console.log('Live client: nonblocking startup, shared socket, room frames, heartbeat, recovery and cleanup passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
