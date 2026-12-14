const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const d=JSON.parse(fs.readFileSync(path.join(__dirname,'../smart-home-dashboard.styled.json'),'utf8'));
const listeners=new Set(),timers=new Map();let next=0,frames=[],disposed=false,updated=0,lastOption;
const nativeSet=global.setInterval,nativeClear=global.clearInterval;
const nativeNow=Date.now;let wall=nativeNow();Date.now=()=>wall;
global.setInterval=fn=>{timers.set(++next,fn);return next;};global.clearInterval=id=>timers.delete(id);
globalThis.__bca152HomeLiveV1={frames:()=>frames,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
try {
 const t=Date.now(),chart={on(){},off(){},dispatchAction(){},setOption(o){updated++;lastOption=o;},
  isDisposed:()=>disposed,getDom:()=>({isConnected:!disposed})};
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
  assert.equal(chart.__shSelectedWindow[1],Math.floor(wall/1000)*1000,'The displayed timestamp must follow every new light reading');
 }
 assert.equal(updated,90,'The visible history must keep updating throughout a slow SQL refresh');
 assert(lastOption.series[0].data.some(row=>row[1]===Math.floor(wall/1000)*1000));
 build(context);assert.equal(listeners.size,1,'SQL completion must replace context without duplicating listeners');
 disposed=true;for(const fn of [...timers.values()])fn();
 assert.equal(listeners.size,0,'A removed chart must release its Live listener');
 assert.equal(timers.size,0,'A removed chart must release its lifecycle timer');
 console.log('Refresh lifecycle: 90 Live updates survive SQL cleanup; context replacement and unmount cleanup passed.');
} finally {Date.now=nativeNow;global.setInterval=nativeSet;global.clearInterval=nativeClear;delete globalThis.__bca152HomeLiveV1;}
