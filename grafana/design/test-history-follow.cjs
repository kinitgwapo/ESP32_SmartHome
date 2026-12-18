const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=__dirname,t=Date.now(),nativeNow=Date.now;let now=t;Date.now=()=>now;
function source(light){
 let code=fs.readFileSync(path.join(base,'state-chart.js'),'utf8');
 for(const [key,file] of [['__HOME_DATA__','live-data.js'],['__CHART_ZOOM__','chart-zoom.js'],['__STATE_BANDS__','state-bands.js']])
  code=code.replace(key,fs.readFileSync(path.join(base,file),'utf8'));
 return code.replace('__ROOM_ICONS__','[]').replace('__IS_LIGHT__',String(light)).replace('__TITLE__','State history');
}
try {
 for(const light of [false,true]) {
  now=t;const draw=new Function('context',source(light));
  const chart={on(){},off(){},setOption(){},dispatchAction(){}};
  const frame={fields:[{name:'labels',type:'string',values:[]},{name:'time',type:'time',values:[]},
   {name:light?'light':'motion',type:'number',values:[]}]};
  const context={panel:{chart,data:{series:[frame],request:{range:{raw:{to:'now'}},intervalMs:1000}}},
   grafana:{replaceVariables:s=>String(s.includes('__from')?t-900000:t)},echarts:{graphic:{clipRectByRect:r=>r}}};
  for(let second=0;second<=360;second++) {
   now=t+second*1000;
   frame.fields[0].values.push('room=livingroom');frame.fields[1].values.push(now);frame.fields[2].values.push(second<20?0:1);
   const option=draw(context),window=option.dataZoom[0];
   if(second===2)chart.__shWindowClick({componentType:'series',value:option.series[0].data[0]});
   assert.equal(window.endValue-window.startValue,120000);
   assert(window.endValue>=now,'Live edge must continue advancing');
   if(second>125) {
    assert(!chart.__shPinned,'A live selection must expire after leaving the two-minute viewport');
    assert(chart.__shSelectedWindow[2]>=window.startValue,'The displayed sample must remain in view');
   }
  }
  chart.getOption=()=>({dataZoom:[{startValue:now-300000,endValue:now-200000}]});
  chart.__shZoomChanged();const inspected=draw(context).dataZoom[0];
  now+=10000;const held=draw(context).dataZoom[0];
  assert.equal(held.startValue,inspected.startValue,'Deliberate historical inspection stays fixed');
  chart.__homeZoom.follow();assert.equal(draw(context).dataZoom[0].endValue,now);
 }
 console.log('History follow: six minutes, expired selections, manual inspection and resume passed for motion/light.');
 const bind=new Function('return ('+fs.readFileSync(path.join(base,'live-chart.js'),'utf8')+')')();
 const dom=new EventTarget(),doc=new EventTarget(),win=new EventTarget();
 dom.ownerDocument=doc;dom.isConnected=true;doc.defaultView=win;
 let disposed=false,paints=0,listener;
 const chart={getDom:()=>dom,isDisposed:()=>disposed,setOption(){paints++;}};
 const result=bind({panel:{chart,data:{series:[]}}},()=>({series:[]}),
  {frames:()=>[],subscribe:fn=>{listener=fn;return()=>{};}});
 try {
  dom.dispatchEvent(new Event('pointerdown'));listener();
  assert.equal(paints,0,'Redraw must pause during a slider gesture');
  win.dispatchEvent(new Event('blur'));
  assert.equal(paints,1,'A lost pointer-up must recover when the browser loses focus');
  listener();assert.equal(paints,2,'Readings must continue without reloading the page');
 } finally {disposed=true;result.unsubscribe();}
 console.log('Gesture recovery: a lost pointer-up cannot leave live history permanently paused.');
} finally {Date.now=nativeNow;}
