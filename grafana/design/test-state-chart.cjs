// Isolated fixtures test time semantics; they are never uploaded to InfluxDB.
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const source = fs.readFileSync(path.join(__dirname,'state-chart.js'),'utf8')
  .replace('__ROOM_ICONS__','[]').replace('__IS_LIGHT__','false').replace('__TITLE__','Motion history');
const build = new Function('context',source);
const t = Date.UTC(2026,11,13,15,59); // 23:59 Singapore, followed by midnight.
const times = [t,t+60000,t+120000,t+180000];
const fields = [{name:'time',type:'time',values:times},
  {name:'Kitchen',type:'number',values:[0,1,null,null]},
  {name:'Bathroom',type:'number',values:[null,0,1,null]},
  {name:'Bedroom',type:'number',values:[null,null,null,null]},
  {name:'Living room',type:'number',values:[null,null,null,null]}];
const calls=[], handlers = new Map();
const chart = {on:(name,fn)=>handlers.set(name,fn),off:(name,fn)=>{if(handlers.get(name)===fn)handlers.delete(name);},
  setOption:option=>calls.push(option),dispatchAction:action=>calls.push(action)};
const context = {panel:{chart,data:{series:[{fields}]}},
  grafana:{replaceVariables:name=>String(name.includes('__from')?t-300000:t+480000)},
  echarts:{graphic:{clipRectByRect:rect=>rect}}};
const option = build(context), rows=option.series[0].data;
assert.equal(rows.length,4,'Unknown states must not become clear intervals');
assert(rows.some(v=>v[0]===0&&v[3]===0),'A recorded zero must survive');
assert(rows.every(v=>v[2]>v[1]&&v[2]-v[1]===60000),'Bars must use the observed bucket width');
const first = rows[0];
const tooltip=option.tooltip.formatter({value:first});
assert(tooltip.includes('13 Dec 2026, 23:59:00'));
assert(tooltip.includes('14 Dec 2026, 00:00:00'));
assert(tooltip.includes('Aggregated window, not an exact event duration.'));
handlers.get('click')({componentType:'series',value:first,dataIndex:0});
assert.deepEqual(chart.__shSelectedWindow,first);
assert(calls.some(x=>x.type==='highlight'));
const pinned=calls.find(x=>x.graphic)?.graphic[0].style.text;
assert(pinned.includes('13 Dec 2026')&&pinned.includes('14 Dec 2026')&&pinned.includes('SGT'));
const rendered=option.series[0].renderItem({coordSys:{}},{value:i=>first[i],coord:value=>value,size:()=>[1,40]});
assert.equal(rendered.children[0].style.stroke,'#fff');
const fitBefore=chart.__shFitRecorded;
option.graphic.find(x=>x.id==='fit-control').children[0].onclick();
assert.notEqual(chart.__shFitRecorded,fitBefore);
assert(calls.some(x=>x.type==='dataZoom'&&x.startValue<x.endValue));
const firstListener=handlers.get('click');
build(context);
assert.notEqual(handlers.get('click'),firstListener);
assert.equal(handlers.size,2,'Refresh must retain only the owned click and zoom listeners');
assert.deepEqual(chart.__shSelectedWindow,first,'Selection must persist while its data is present');
context.panel.data.series=[];
const empty=build(context);
assert.equal(empty.series[0].data.length,0);
assert.equal(chart.__shSelectedWindow,null);
assert(empty.graphic[0].style.text.includes('No samples'));
console.log('Passed: Singapore midnight, zero/null states, window widths, pinned selection, zoom toggle, listener cleanup and empty data.');

// Reuse one chart instance as Grafana does on auto-refresh: history arrives
// first, then the powered-up kitchen starts sending live points hours later.
const liveChart = { on(){}, off(){}, setOption(){}, dispatchAction(){} };
const rangeStart = t - 3600000, rangeStop = t + 3600000;
const liveContext = { panel: { chart: liveChart, data: { series: [{ fields: [
  { name: 'time', type: 'time', values: [t] },
  { name: 'Kitchen', type: 'number', values: [0] }
] }] } }, grafana: { replaceVariables: name => String(name.includes('__from') ? rangeStart : rangeStop) },
echarts: { graphic: { clipRectByRect: rect => rect } } };
build(liveContext);
assert.equal(liveChart.__shFitRecorded, true, 'Sparse old history initially fits its recorded activity');
const fresh = rangeStop - 1000;
liveContext.panel.data.series[0].fields[0].values.push(fresh);
liveContext.panel.data.series[0].fields[1].values.push(1);
const refreshed = build(liveContext);
assert.equal(liveChart.__shFitRecorded, false, 'New live samples must release an automatic historical fit');
assert.equal(liveChart.__shSelectedWindow[1], fresh, 'An automatic selection must follow new samples');
assert(refreshed.dataZoom.every(z => z.startValue === rangeStart && z.endValue === rangeStop),
  'Both inside and slider zoom must follow the same live range');
console.log('Passed: auto-refresh transitions from historical fit to new live kitchen data.');
liveChart.getOption = () => ({ dataZoom: [{ startValue: t, endValue: t + 10000 }] });
liveChart.__shZoomChanged();
const manualRefresh = build(liveContext);
assert(manualRefresh.dataZoom.every(z => z.startValue === t && z.endValue === t + 10000),
  'An intentional user zoom must survive refresh');
manualRefresh.graphic.find(g => g.id === 'fit-control').children[0].onclick();
const follow = build(liveContext);
assert(follow.dataZoom.every(z => z.startValue === rangeStart && z.endValue === rangeStop),
  'Follow live must release the user zoom on both controls');
liveChart.__shZoomChanged();
liveContext.grafana.replaceVariables = name => String(name.includes('__from') ? fresh - 60000 : rangeStop);
const changedRange = build(liveContext);
assert.equal(liveChart.__shZoomChoice, 'full', 'Changing dashboard duration must release an obsolete manual zoom');
assert(changedRange.dataZoom.every(z => z.startValue === fresh - 60000));
console.log('Passed: manual zoom retention, follow-live reset and dashboard range changes.');
