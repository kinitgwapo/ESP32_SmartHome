const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const bind=new Function('return ('+fs.readFileSync(path.join(__dirname,'door-widget.js'),'utf8')+')')();
const home=new Function('return ('+fs.readFileSync(path.join(__dirname,'live-data.js'),'utf8')+')')()();
const settle=()=>new Promise(resolve=>setImmediate(resolve));
async function fixture(options={}) {
  let now=Date.now(),row={room:'livingroom',time:now,servo_ready:true,servo_unlocked:false,mqtt_ready:true,...options.row};
  const nodes=new Map(),listeners=new Map(),timers=new Set(),subscribers=new Set(),requests=[];
  const element={isConnected:true,querySelector:selector=>{
    if(!nodes.has(selector))nodes.set(selector,{textContent:'',dataset:{},isConnected:true,setAttribute(){}});
    return nodes.get(selector);
  },addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  const host={Date:{now:()=>now},AbortSignal,
    setInterval:fn=>{timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn),
    async fetch(url,config={}) {
      requests.push({url,config});
      if(url.includes('/permissions'))return {ok:true,json:async()=>options.viewer?{}:{'datasources:write':['datasources:*']}};
      if(url.includes('/alert-rules/'))return {ok:true,json:async()=>({isPaused:true})};
      if(options.networkError)throw new TypeError('Network unavailable');
      if(options.hold)await options.hold;
      const ref=JSON.parse(config.body).queries[0].refId;
      return {ok:!options.httpError,json:async()=>({results:{[ref]:options.answer??{frames:[{
        schema:{fields:[{name:'id'}]},data:{values:[['message-id']]}}]}}})};
    }};
  const live={latest:()=>row,subscribe:fn=>{subscribers.add(fn);return()=>subscribers.delete(fn);}};
  const context={element,panelData:{series:[]}},release=bind(context,live,home,host);
  await settle();
  return {host,context,nodes,timers,subscribers,requests,release,
    button:()=>nodes.get('[data-door-unlock]'),text:name=>nodes.get('[data-door-'+name+']').textContent,
    posts:()=>requests.filter(r=>r.config.method==='POST'),
    tick(ms=1000){now+=ms;for(const fn of timers)fn();},
    change(update){row={...row,...update};for(const fn of subscribers)fn();},
    click(action='unlock'){listeners.get('click')?.({target:{closest:s=>s==='[data-door-'+action+']'}});},
    select(room){const target=nodes.get('[data-door-room]');target.value=room;listeners.get('change')({target});},
    detach(){element.isConnected=false;release();}};
}
(async()=>{
  const f=await fixture();assert.equal(f.button().disabled,false);assert.equal(f.text('state'),'Locked target');
  for(let i=0;i<20;i++){f.tick(100);bind(f.context,{latest:()=>null},home,f.host);}
  assert.equal(f.posts().length,0,'Render, SQL refresh, permission checks and timers must never actuate');
  assert.equal(f.subscribers.size,1,'SQL rerender must reuse the binding');
  f.click();f.click();await settle();assert.equal(f.posts().length,1,'Double click sends one command');
  const body=JSON.parse(f.posts()[0].config.body),q=body.queries[0];
  assert.equal(q.datasource.uid,'bca152-servo-control');
  assert.deepEqual(JSON.parse(q.url_options.data),{topic:'bca152/283a51e93b711411/livingroom/door/set',payload:'UNLOCK',qos:1,retain:false});
  assert.equal(f.posts()[0].url,'/api/ds/query');assert.equal(f.posts()[0].config.credentials,'same-origin');
  assert(!JSON.stringify(body).match(/password|secret|authorization/i),'Credentials never appear in the request body');
  assert.match(f.text('feedback'),/Command sent/);f.click();await settle();assert.equal(f.posts().length,1);
  f.change({servo_unlocked:true});assert.equal(f.text('state'),'Unlocked target');assert(f.button().disabled);
  f.change({servo_unlocked:false});f.tick(8100);assert(f.button().disabled,'A ten-second-old report disables control');
  f.change({time:f.host.Date.now()});assert.equal(f.button().disabled,false);
  f.detach();assert.equal(f.subscribers.size,0);assert.equal(f.timers.size,0);
  for(const options of [{viewer:true},{row:{mqtt_ready:false}},{row:{servo_unlocked:true}},
    {row:{servo_ready:false}},{row:{time:Date.now()-11000}},{row:{time:Date.now()+10000}}]) {
    const blocked=await fixture(options);assert(blocked.button().disabled);blocked.click();await settle();
    assert.equal(blocked.posts().length,0,'Unauthorized, stale, unknown and disconnected states reject commands');blocked.detach();
  }
  for(const options of [{networkError:true},{httpError:true},{answer:{error:'backend rejected'}},
    {answer:{frames:[]}},{answer:{frames:[{schema:{fields:[{name:'reason_code'}]},data:{values:[[16]]}}]}}]) {
    const failed=await fixture(options);failed.click();await settle();
    assert(!failed.text('feedback').startsWith('Command sent'));failed.tick(9000);await settle();
    assert.equal(failed.posts().length,1,'An uncertain result must never retry automatically');failed.detach();
  }
  const cycle=await fixture();cycle.click();await settle();
  cycle.tick(1000);cycle.change({servo_unlocked:true,time:cycle.host.Date.now()});
  cycle.tick(5000);cycle.change({servo_unlocked:false,time:cycle.host.Date.now()});
  assert.match(cycle.text('feedback'),/return to the locked target/);
  cycle.detach();
  const missing=await fixture();missing.click();await settle();missing.tick(16000);
  assert.match(missing.text('feedback'),/No unlock report/);
  assert.equal(missing.posts().length,1);missing.detach();
  let resolve;const hold=new Promise(r=>resolve=r),pending=await fixture({hold});
  pending.click();pending.click();assert.equal(pending.posts().length,1);assert(pending.button().disabled);
  pending.tick(9000);pending.change({time:pending.host.Date.now()});pending.click();
  assert.equal(pending.posts().length,1,'Cooldown expiry cannot bypass an in-flight request');resolve();await settle();pending.detach();
  console.log('Door controls: manual-only command, role/freshness guards, no retained command, cooldown, errors and cleanup passed.');
  const enabled={buzzer_ready:true,buzzer_event:0};
  for(const [index,room] of ['kitchen','bathroom','bedroom','livingroom'].entries()){
    const a=await fixture({row:enabled});
    a.select(room);a.tick();assert.equal(a.posts().length,0);
    a.click('test');a.click('test');await settle();assert.equal(a.posts().length,1);
    const q=JSON.parse(a.posts()[0].config.body).queries[0];
    assert.equal(q.refId,'simulate');
    assert.deepEqual(JSON.parse(q.url_options.data),{topic:'bca152/283a51e93b711411/alerts/temperature',
      payload:'DEMO:36:'+room,qos:1,retain:false});
    a.tick(500);a.change({buzzer_event:16<<index,time:a.host.Date.now()});
    assert.match(a.text('demo-note'),/S3 confirmed/);
    assert.equal(a.text('state'),'Locked target');
    a.tick(9000);a.change({buzzer_event:1<<index,time:a.host.Date.now()});
    assert.match(a.text('alarm'),/^Alert/);a.click('test');assert.equal(a.posts().length,1);
    a.detach();
  }
  for(const options of [{viewer:true,row:enabled},{row:{}},{row:{...enabled,time:0}},
    {row:{...enabled,buzzer_ready:false}},{row:{...enabled,buzzer_event:1}}]){
    const a=await fixture(options);a.click('test');await settle();assert.equal(a.posts().length,0);a.detach();
  }
  const timeout=await fixture({row:enabled});timeout.click('test');await settle();
  timeout.tick(9000);assert.match(timeout.text('demo-note'),/No S3/);timeout.detach();
  console.log('Alarm: four rooms, demo isolation, stale/offline guards, S3 confirmation and timeout passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
