const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const d=JSON.parse(fs.readFileSync(path.join(__dirname,'../smart-home-dashboard.styled.json'),'utf8'));
const listeners=new Set(),timers=new Map();let next=0,frames=[],disposed=false,updated=0,lastOption;
const nativeSet=global.setInterval,nativeClear=global.clearInterval;
const nativeNow=Date.now;let wall=nativeNow();Date.now=()=>wall;
global.setInterval=fn=>{timers.set(++next,fn);return next;};global.clearInterval=id=>timers.delete(id);
globalThis.__bca152HomeLiveV1={frames:()=>frames,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
try {
 const tail=new Map(),win={
  setTimeout(fn,ms){tail.set(++next,{fn,ms});return next;},clearTimeout(id){tail.delete(id);}
 };
 const t=Date.now(),chart={on(){},off(){},dispatchAction(){},setOption(o){updated++;lastOption=o;},
  isDisposed:()=>disposed,getDom:()=>({isConnected:!disposed,ownerDocument:{defaultView:win}})};
 const context={panel:{chart,data:{series:[],request:{range:{raw:{to:'now'}}}}},
  grafana:{replaceVariables:v=>String(v.includes('__from')?t-900000:t)},echarts:{graphic:{clipRectByRect:r=>r}}};
 const build=new Function('context',d.panels.find(p=>p.id===141).options.getOption);
 const first=build(context);
 // Business Charts invokes effect cleanup when SQL enters Loading; the
 // existing visible chart must continue consuming Live until replacement.
 first.unsubscribe();
 assert.equal(listeners.size,1,'SQL refresh cleanup must not freeze a connected light chart');
 for(let i=1;i<=90;i++) {
  wall=t+i*1000;
  frames=[{fields:[{name:'labels',type:'string',values:['room=kitchen']},
   {name:'time',type:'time',values:[t+i*1000]},{name:'light',type:'number',values:[i%2]}]}];
  for(const listener of listeners)listener(frames);
  assert.equal(chart.__shSelectedWindow[1],wall,'The displayed timestamp must preserve every new acquisition time');
 }
 assert.equal(updated,90,'The visible history must keep updating throughout a slow SQL refresh');
 assert(lastOption.series[0].data.some(row=>row[1]===wall));
 build(context);assert.equal(listeners.size,1,'SQL completion must replace context without duplicating listeners');
 const update=[...listeners][0];
 for(let i=0;i<4;i++){wall+=50;frames[0].fields[1].values[0]=wall;update();}
 assert.equal(tail.size,1,'One paint handles a burst from the room streams');
 const pending=[...tail.values()][0];tail.clear();
 assert.equal(pending.ms,350);
 wall+=200;pending.fn();
 assert.equal(updated,91);
 assert.equal(chart.__shSelectedWindow[1],wall-200,'The last acquisition survives coalescing');
 const modes=[],warn=console.warn;
 chart.setOption=(_,mode)=>{modes.push(mode.notMerge);if(modes.length===1)throw Error('fixture merge failure');};
 try {
  console.warn=()=>{};
  for(let i=0;i<3;i++){wall+=1000;update();}
 } finally {console.warn=warn;}
 assert.deepEqual(modes,[false,true,false],'A failed merge gets one full rebuild before incremental redraws resume');
 update();assert.equal(tail.size,1);
 disposed=true;for(const fn of [...timers.values()])fn();
 assert.equal(tail.size,0,'Dispose cancels the final scheduled paint');
 assert.equal(listeners.size,0,'A removed chart must release its Live listener');
 assert.equal(timers.size,0,'A removed chart must release its lifecycle timer');
 console.log('Refresh lifecycle: 90 Live updates survive SQL cleanup; context replacement and unmount cleanup passed.');
} finally {Date.now=nativeNow;global.setInterval=nativeSet;global.clearInterval=nativeClear;delete globalThis.__bca152HomeLiveV1;}
