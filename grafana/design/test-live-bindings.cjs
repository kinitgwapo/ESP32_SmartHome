const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const d=JSON.parse(fs.readFileSync(path.join(__dirname,'../smart-home-dashboard.styled.json'),'utf8'));
const listeners=new Set();let streams=[];
globalThis.__bca152HomeLiveV1={frames:()=>streams,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
try {
  const t=Date.now()-2000;
  for(const id of [120,121,130,141]) {
    streams=[];const metric={120:'temperature',121:'humidity',130:'motion',141:'light'}[id];
    const fields=[{name:'time',type:'time',values:[t]},
      {name:'Kitchen',type:'number',values:[0]}];
    let disposed=false;
    const calls=[],chart={on(){},off(){},setOption:option=>calls.push(option),dispatchAction(){},isDisposed:()=>disposed};
    const context={panel:{chart,data:{series:[{fields}],request:{range:{raw:{to:'now'}}}}},
      grafana:{replaceVariables:v=>String(v.includes('__from')?t-900000:t+1000)},
      echarts:{graphic:{clipRectByRect:r=>r}}};
    const result=new Function('context',d.panels.find(p=>p.id===id).options.getOption)(context);
    assert.equal(result.version,2);assert(result.option.series.length,'SQL must paint before any Live emission');
    streams=[{fields:[{name:'labels',type:'string',values:['room=kitchen']},
      {name:'time',type:'time',values:[t+1500]},{name:metric,type:'number',values:[1]}]}];
    for(const listener of listeners)listener(streams);
    const latest=calls.at(-1);assert(latest,'A stream event must redraw without a SQL refresh');
    if(id<130)assert.equal(latest.series[0].data.at(-1)[1],1);
    else assert(latest.series[0].data.some(row=>row[0]===0&&row[3]===1));
    result.unsubscribe();assert.equal(listeners.size,1,'Visible chart must stay live during SQL refresh');
    disposed=true;result.unsubscribe();assert.equal(listeners.size,0,'Unmount must release its listener');
  }
  console.log('Bindings: SQL first paint, immediate stream redraw and chart cleanup passed for all histories.');
} finally {delete globalThis.__bca152HomeLiveV1;}
