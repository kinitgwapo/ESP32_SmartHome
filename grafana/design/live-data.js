function homeData() {
  const ids=['kitchen','bathroom','bedroom','livingroom'];
  const names=['Kitchen','Bathroom','Bedroom','Living room'];
  const canonical=value=>value==='living_room'?'livingroom':ids.includes(value)?value:ids[names.indexOf(value)];
  const epoch=value=>value==null?NaN:typeof value==='number'?value:new Date(value).valueOf();
  function room(row) {
    const value=row.room ?? row.Room ?? /(?:^|,)\s*room\s*=\s*([^,]+)/.exec(row.labels ?? '')?.[1];
    return canonical(typeof value==='string'?value.trim():value);
  }
  function rows(input) {
    return (Array.isArray(input)?input.flat(Infinity):[]).filter(r=>r&&typeof r==='object');
  }
  function latest(input,id) {
    return rows(input).filter(r=>room(r)===id&&Number.isFinite(epoch(r.time ?? r['Last sample']))).reduce((best,r)=>
      !best||epoch(r.time ?? r['Last sample'])>=epoch(best.time ?? best['Last sample'])?r:best,null);
  }
  function climate(row,now=Date.now()) {
    const time=epoch(row?.time);
    const fresh=Number.isFinite(time)&&time>=now-30000&&time<=now+5000;
    const present=key=>fresh&&row[key]!=null&&Number.isFinite(Number(row[key]));
    const temp=present('temperature'),rh=present('humidity');
    const both=temp&&rh&&row.dht_valid!==false;
    const partial=row?.dht_partial===true&&temp!==rh;
    return {label:!fresh?'No recent data':both?'Receiving data':!partial?'DHT unavailable':
        temp?'Humidity invalid':'Temperature invalid',
      temperature:both||partial&&temp?Number(row.temperature).toFixed(1):'—',
      humidity:both||partial&&rh?Number(row.humidity).toFixed(1):'—'};
  }
  function lightRows(input,now=Date.now()) {
    return ids.map((id,i)=>{
      const row=latest(input,id),time=epoch(row?.time ?? row?.['Last sample']);
      const fresh=Number.isFinite(time)&&time>=now-30000&&time<=now+5000;
      const state=!fresh?'No recent data':row.light_valid===false?'Unknown':row.light!=null
        ?Number(row.light)?'Above threshold':'Below threshold':row['Threshold state']??'Unknown';
      const raw=row?.light_raw;
      return {Room:names[i],'Threshold state':state,'Last sample':Number.isFinite(time)?time:null,
        raw:fresh&&row.light_valid!==false&&Number.isInteger(raw)&&raw>=0&&raw<=4095?String(raw):'—'};
    });
  }
  function series(frames,metric,from,to) {
    const points=new Map();
    const ensure=t=>{if(!points.has(t))points.set(t,Array(4).fill(null));return points.get(t);};
    // SQL history is the backfill. Stream frames overwrite its most recent
    // second without duplicating buckets or replacing valid zero with a gap.
    const ordered=[...frames].sort((a,b)=>Number(a.fields.some(f=>f.name===metric))-Number(b.fields.some(f=>f.name===metric)));
    for(const frame of ordered) {
      const fields=frame.fields,tf=fields.find(f=>f.type==='time');
      if(!tf)continue;
      const times=Array.from(tf.values??[]), column=name=>fields.find(f=>f.name===name);
      times.forEach((value,i)=>{
        const raw=epoch(value),t=Math.floor(raw/1000)*1000;
        if(!Number.isFinite(t)||raw<from||raw>to)return;
        const point=ensure(t);
        if(column(metric)) {
          const label=column('labels')?.values?.[i]??'';
          const id=room({labels:label,room:column(metric).labels?.room});
          const index=ids.indexOf(id);
          if(index<0)return;
          const dht=column('dht_valid')?.values?.[i], light=column('light_valid')?.values?.[i];
          const partial=column('dht_partial')?.values?.[i]===true;
          const valid=!(['temperature','humidity'].includes(metric)&&dht===false&&!partial)
            &&!(metric==='light'&&light===false);
          const v=column(metric).values?.[i];
          point[index]=valid&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
        } else names.forEach((name,index)=>{
          const v=column(name)?.values?.[i];
          if(v!=null&&Number.isFinite(Number(v)))point[index]=Number(v);
        });
      });
    }
    const times=[...points.keys()].sort((a,b)=>a-b);
    return {fields:[{name:'time',type:'time',values:times},...names.map((name,i)=>
      ({name,type:'number',values:times.map(t=>points.get(t)[i])}))]};
  }
  function range(context,from,to) {
    const {data,chart}=context.panel,wall=Date.now();
    const rawTo=data.request?.range?.raw?.to??data.timeRange?.raw?.to;
    // A panel below the fold can first mount long after Grafana resolved
    // the range. Prefer explicit range metadata, then the dashboard URL.
    const previous=chart?.__homeRange;
    const search=rawTo==null?context.grafana?.locationService?.getSearchObject?.():null;
    const target=rawTo??search?.to??(globalThis.location?.search?
      new URLSearchParams(globalThis.location.search).get('to'):null);
    const rolling=target!=null?target==='now':
      previous&&previous.to===to?previous.rolling:Math.abs(wall-to)<15000;
    if(chart)chart.__homeRange={rolling,to};
    if(rolling) {
      const newest=context.panel.data.series.filter(s=>s.fields.some(f=>f.name==='labels'))
        .flatMap(s=>Array.from(s.fields.find(f=>f.type==='time')?.values??[]))
        .map(epoch).filter(t=>Number.isFinite(t)&&t<=wall+5000);
      // A small device/browser clock offset must not hide the newest frame.
      const now=newest.reduce((end,t)=>Math.max(end,t+1),Math.max(to,wall));
      return [now-(to-from),now];
    }
    return [from,to];
  }
  return {rows,latest,climate,lightRows,series,range,epoch,room};
}
