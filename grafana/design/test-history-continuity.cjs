// Exercise the generated Grafana panels with delayed SQL and real-time frames.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const dashboard=JSON.parse(fs.readFileSync(path.join(__dirname,'../smart-home-dashboard.styled.json'),'utf8'));
const base=Date.now(),nativeNow=Date.now;
let now=base,frames=[];
const listeners=new Set(),failures=[];
const live={frames:()=>frames,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
globalThis.__bca152HomeLiveV1=live;
Date.now=()=>now;
function sample(value) {
  frames=[{fields:[{name:'labels',type:'string',values:['room=livingroom']},
    {name:'time',type:'time',values:[now-350]},
    {name:'motion',type:'number',values:[0]},
    {name:'light',type:'number',values:[value]},
    {name:'light_raw',type:'number',values:[value?3056:1252]}]}];
  for(const listener of [...listeners])listener(frames);
}
function check(name,action) {
  const dom=new EventTarget();
  dom.isConnected=true;dom.ownerDocument=new EventTarget();dom.ownerDocument.defaultView=new EventTarget();
  const chart={getDom:()=>dom,isDisposed:()=>chart.disposed,on(){},off(){},setOption:o=>chart.option=o};
  const ctx={panel:{chart,data:{series:[],request:{intervalMs:1000,range:{raw:{to:'now'}}}}},
    grafana:{replaceVariables:v=>String(v.includes('__from')?base-900000:base)},
    echarts:{graphic:{clipRectByRect:r=>r}}};
  const build=new Function('context',dashboard.panels.find(p=>p.id===141).options.getOption);
  now=base;sample(1);
  const start=()=>{const result=build(ctx);chart.option=result.option;return result;};
  const first=start();
  try {action(ctx,chart,dom,start);console.log('PASS',name);}
  catch(e){failures.push(name+' '+e.message.slice(0,160));}
  finally {chart.disposed=true;first.unsubscribe();}
}
try {
 check('light panel first appears late on a relative dashboard',({panel,grafana},chart,dom,start)=>{
   now+=180000;
   delete chart.__homeRange;
   panel.data.request={};
   grafana.locationService={getSearchObject:()=>({from:'now-15m',to:'now'})};
   start();sample(0);
   assert(chart.option.dataZoom[0].endValue>=now,'A late panel treated a rolling dashboard as historical');
   assert.equal(chart.__shSelectedWindow?.[3],0);
   panel.data.request.range={raw:{to:base}};start();
   assert.equal(chart.option.dataZoom[0].endValue,base,'An explicitly fixed query must win');
 });
 check('each room shows its own acquisition, including unchanged states',(_,chart)=>{
   now+=2000;sample(0);
   const stamp=()=>chart.option.yAxis.axisLabel.formatter('Living room');
   const before=stamp();
   assert.match(before,/1252.*\d\d:\d\d:\d\d/);
   now+=1000;sample(0);assert.notEqual(stamp(),before);
   now+=31000;chart.__homeRedraw();
   assert.doesNotMatch(stamp(),/1252/,'Do not keep displaying stale readings as current');
 });
 check('missing raw range during slow SQL',({panel},chart,dom,start)=>{
   panel.data.request={};start();
   for(let i=1;i<=150;i++){now=base+1000*i;sample(i<120?1:0);}
   assert(chart.option.dataZoom[0].endValue>=now,'clock froze during an incomplete request');
   assert.equal(chart.__shSelectedWindow?.[3],0);
 });
 check('four rooms keep advancing past the 15-minute cache boundary',(_,chart)=>{
   const ids=['kitchen','bathroom','bedroom','livingroom'];
   const names=['Kitchen','Bathroom','Bedroom','Living room'];
   const stamps=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',
     hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
   // Twenty minutes of one-second readings. Check every five seconds.
   // Only motion changes frequently. Flat light bands must still show
   // the most recent acquisition for each independent sensor clock.
   for(let sec=5;sec<=1200;sec+=5) {
     now=base+sec*1000;
     const count=Math.min(sec,900);
     frames=ids.map((id,i)=>{
       const times=Array.from({length:count},(_,n)=>now-100*(i+1)-(count-1-n)*1000);
       return {fields:[
         {name:'time',type:'time',values:times},
         {name:'labels',type:'string',values:Array(count).fill('room='+id)},
         {name:'light',type:'number',values:times.map(t=>Number(t>=base+1100000))},
         {name:'motion',type:'number',values:times.map((_,n)=>n%2)},
         {name:'light_raw',type:'number',values:times.map(t=>t<base+1100000?1000+i:4000+i)}
       ]};
     });
     for(const listener of listeners)listener(frames);
     const opt=chart.option;
     assert.equal(opt.dataZoom[0].endValue,now);
     assert.equal(opt.dataZoom[0].startValue,now-120000);
     names.forEach((room,i)=>{
       const label=opt.yAxis.axisLabel.formatter(room);
       assert(label.includes(stamps.format(now-100*(i+1))),room+' sample time stopped');
       assert(label.includes(String((sec<=1100?1000:4000)+i)),room+' raw reading stopped');
       assert(opt.series[0].data.some(v=>v[0]===i&&v[2]===now&&v[3]===Number(sec>1100)));
     });
   }
 });
 check('same state still reports fresh light and actual sample time',(_,chart)=>{
   now+=1000;sample(1);
   const before=chart.option.title.subtext;
   assert(before.includes('3056 / 4095'));
   now+=1000;sample(1);
   assert.notEqual(chart.option.title.subtext,before);
   now+=1000;sample(0);
   assert(chart.option.title.subtext.includes('1252 / 4095'));
   assert.equal(chart.__shSelectedWindow[3],0);
 });
 check('detached then restored panel',(_,chart,dom)=>{
   dom.isConnected=false;now+=1000;sample(1);
   dom.isConnected=true;now+=1000;sample(0);
   assert.equal(chart.__shSelectedWindow?.[3],0,'reused chart lost its subscription');
 });
 check('interrupted pointer gesture',(_,chart,dom)=>{
   dom.dispatchEvent(new Event('pointerdown'));now+=12000;sample(0);
   assert.equal(chart.__shSelectedWindow?.[3],0,'redraw stayed suspended');
 });
 check('absolute history remains fixed',({panel},chart,dom,start)=>{
   panel.data.request.range.raw.to=base;start();now+=60000;sample(0);
   assert.equal(chart.option.dataZoom[0].endValue,base);
 });
 check('an invalid light sample clears the room value while motion continues',(_,chart)=>{
   now+=2000;sample(1);
   frames[0].fields.push({name:'light_valid',values:[false]});
   chart.__homeRedraw();
   assert.match(chart.option.yAxis.axisLabel.formatter('Living room'),/Unknown/);
   assert(!chart.option.title.subtext.includes('3056'));
   assert.equal(chart.__shSelectedWindow,null);
 });
 check('absent Light field does not erase stored value',({panel},chart,dom,start)=>{
   frames[0].fields=frames[0].fields.filter(f=>!f.name.startsWith('light'));
   panel.data.series=[{fields:[{name:'time',type:'time',values:[now-350]},
     {name:'Living room',type:'number',values:[1]}]}];start();
   assert.equal(chart.__shSelectedWindow?.[3],1,'live motion masked valid stored light');
 });
} finally {Date.now=nativeNow;delete globalThis.__bca152HomeLiveV1;}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
