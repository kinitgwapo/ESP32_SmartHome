// These isolated fixtures are never uploaded as device measurements.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function source(light){return fs.readFileSync(path.join(__dirname,'state-chart.js'),'utf8')
 .replace('__HOME_DATA__',fs.readFileSync(path.join(__dirname,'live-data.js'),'utf8'))
 .replace('__CHART_ZOOM__',fs.readFileSync(path.join(__dirname,'chart-zoom.js'),'utf8'))
 .replace('__STATE_BANDS__',fs.readFileSync(path.join(__dirname,'state-bands.js'),'utf8'))
 .replace('__ROOM_ICONS__','[]').replace('__IS_LIGHT__',String(light)).replace('__TITLE__','State history');}
const t=Date.UTC(2026,11,13,15,59),calls=[],handlers=new Map();
const chart={on:(n,f)=>handlers.set(n,f),off:n=>handlers.delete(n),setOption:o=>calls.push(o),dispatchAction:a=>calls.push(a)};
const fields=[{name:'time',type:'time',values:[t,t+60000,t+120000,t+180000]},
 {name:'Kitchen',type:'number',values:[0,1,null,null]},
 {name:'Bathroom',type:'number',values:[null,0,1,null]}];
const c={panel:{chart,data:{series:[{fields}],request:{intervalMs:60000,range:{raw:{to:t+480000}}}}},
 grafana:{replaceVariables:v=>String(v.includes('__from')?t-300000:t+480000)},echarts:{graphic:{clipRectByRect:r=>r}}};
const build=new Function('context',source(false));let option=build(c),rows=option.series[0].data;
assert.equal(rows.length,4);assert(rows.some(r=>r[3]===0));
assert(rows.every(r=>r[2]>r[1]&&r[2]-r[1]===60000));
const tooltip=option.tooltip.formatter({value:rows[0]});
assert(tooltip.includes('13 Dec 2026, 23:59:00')&&tooltip.includes('14 Dec 2026, 00:00:00'));
assert(tooltip.includes('not an exact event duration'));
handlers.get('click')({componentType:'series',value:rows[0]});build(c);
assert.equal(chart.__shWindowPinned,true);assert.equal(chart.__shSelectedWindow[0],0);
chart.convertFromPixel=()=>t+30000;
handlers.get('click')({componentType:'series',value:rows[0],event:{offsetX:100}});
assert.equal(chart.__shPinned.at,t+30000,'A click pins the clicked time, not the beginning of a long band');
assert.equal(handlers.size,2,'Redraw replaces owned handlers');
chart.__homeZoom.follow();build(c);assert.equal(chart.__shWindowPinned,false);
c.panel.data.series=[];option=build(c);assert.equal(option.series[0].data.length,0);
assert.equal(chart.__shSelectedWindow,null);assert(option.graphic[0].style.text.includes('No samples'));
console.log('State history: midnight, zero/null, sampled intervals, pinning, listener replacement and empty data passed.');
for(const light of [false,true]) {
 const now=Date.now(),draw=new Function('context',source(light));
 const p={on(){},off(){},setOption(){},dispatchAction(){}};
 const raw={fields:[{name:'labels',type:'string',values:['room=kitchen','room=kitchen']},
  {name:'time',type:'time',values:[now-2000,now-1000]},{name:light?'light':'motion',type:'number',values:[0,0]}]};
 const context={panel:{chart:p,data:{series:[raw],request:{intervalMs:1000,range:{raw:{to:'now'}}}}},
  grafana:{replaceVariables:v=>String(v.includes('__from')?now-900000:now)},echarts:c.echarts};
 option=draw(context);assert.equal(option.series[0].data.length,1,'Unchanged sampled states must form a continuous band');
 assert.equal(option.dataZoom[0].moveOnMouseMove,false,'A canvas drag must not silently pause following');
 if(light) {
  raw.fields.push({name:'light_raw',type:'number',values:[4,0]},{name:'fromStore',type:'boolean',values:[false,true]});
  assert.match(JSON.stringify(draw(context)),/InfluxDB/);
  raw.fields.at(-1).values[1]=false;
  assert.match(JSON.stringify(draw(context)),/Latest/);
 }
 assert.equal(option.dataZoom[0].endValue-option.dataZoom[0].startValue,120000,'Live view starts at two minutes');
 p.__homeZoom.change(.5);option=draw(context);assert.equal(option.dataZoom[0].endValue-option.dataZoom[0].startValue,60000);
 p.getOption=()=>({dataZoom:[{startValue:now-500000,endValue:now-400000}]});p.__shZoomChanged();
 option=draw(context);assert.equal(option.dataZoom[0].startValue,now-500000,'Historical zoom survives redraw');
 p.__homeZoom.follow();option=draw(context);assert.equal(option.dataZoom[0].endValue-option.dataZoom[0].startValue,120000);
 assert(option.title.subtext.includes('LIVE'));assert(!option.graphic.some(g=>g.id==='fit-control'));
}
console.log('State history: continuous unchanged states, two-minute default, zoom persistence and follow-live passed.');
