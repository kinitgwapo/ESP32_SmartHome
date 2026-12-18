function homeLive(host=globalThis) {
  const rooms=['kitchen','bathroom','bedroom','livingroom'],listeners=new Set();
  const historyFields=new Map(),schemas=new Map(),records=new Map(),pending=new Map();
  let watchdog=null,socket=null,namespace=null,retry=null,idle=null,failures=0,serial=1,starting=false;
  const now=()=>host.Date.now();
  // Share immutable field arrays across panels. Rebuild only the room that changed.
  const cache=new Map(),latest=new Map(),lastLight=new Map();
  // Room light already queries the latest observation per room. Use it
  // to bridge delayed Live packets without advancing motion or climate.
  const table=new Map();
  function offerLights(rows) {
    let changed=false;
    for(const row of rows) {
      const {room,time,light,light_raw,light_valid}=row;
      if(!rooms.includes(room)||!Number.isFinite(time)||time>now()+5000||time<now()-30000)continue;
      if(time<=Math.max(lastLight.get(room)??0,table.get(room)?.time??0))continue;
      if(light_valid!==false&&(![0,1].includes(light)||!Number.isInteger(light_raw)
        ||light_raw<0||light_raw>4095))continue;
      table.set(room,{time,light,light_raw,light_valid,labels:'room='+room,fromStore:true});
      changed=true;
    }
    if(changed)emit();
  }
  function frames(metric) {
    const result=rooms.flatMap(room=>{
      if(cache.has(room))return [cache.get(room)];
      const rows=[...(records.get(room)?.values()??[])].sort((a,b)=>a.time-b.time);
      if(!rows.length)return [];
      const fields=[...(historyFields.get(room)?.values()??[])];
      const frame={refId:'Live_'+room,fields:fields.map(f=>({...f,values:rows.map(r=>r[f.name]??null)}))};
      cache.set(room,frame);return [frame];
    });
    if(metric==='light')for(const [room,row] of table) {
      if(row.time<now()-30000||row.time<=(lastLight.get(room)??0))continue;
      result.push({refId:'Table_'+room,fields:Object.entries(row).map(([name,value])=>({
        name,type:name==='time'?'time':typeof value,values:[value]}))});
    }
    return result;
  }
  function emit() {
    const data=frames();
    for(const listener of listeners)try{listener(data);}catch{/* One detached widget cannot stop the others. */}
  }
  function ingest(room,payload,stored=false) {
    if(!room||!payload)return;
    if(Array.isArray(payload.schema?.fields)) {
      // Optional sensors may disappear for one frame. Decode using the wire
      // schema, but retain columns needed to draw earlier valid readings.
      if(!stored)schemas.set(room,payload.schema);
      const columns=historyFields.get(room)??new Map();
      for(const field of payload.schema.fields)columns.set(field.name,field);
      historyFields.set(room,columns);
    }
    const fields=(stored?payload.schema:schemas.get(room))?.fields,values=payload.data?.values;
    if(!fields||!values?.length)return;
    const rows=records.get(room)??new Map();
    for(let i=0;i<(values[0]?.length??0);i++) {
      const row=Object.fromEntries(fields.map((f,j)=>[f.name,values[j]?.[i]??null]));
      if(!Number.isFinite(row.time)||row.time>now()+5000||row.time<now()-900000)continue;
      // A slow SQL response cannot roll back a more recent device sample.
      if(stored&&rows.has(row.time)&&rows.get(row.time).light!=null)continue;
      rows.set(row.time,row);
      if(row.time>=(latest.get(room)?.time??0))latest.set(room,row);
      if(row.light!=null||row.light_valid===false)
        lastLight.set(room,Math.max(lastLight.get(room)??0,row.time));
    }
    const cutoff=now()-900000;
    for(const time of rows.keys())if(time<cutoff)rows.delete(time);
    while(rows.size>900)rows.delete(Math.min(...rows.keys()));
    records.set(room,rows);cache.delete(room);
    if(!stored)emit();
  }
  // Heartbeats and other rooms can keep a WebSocket alive while samples stop.
  // Recover only from recorded observations, keeping their acquisition times.
  let recoveryTimer=null,recovering=false,lastRetry=0;
  const startedAt=now();
  async function recover() {
    if(!listeners.size||recovering||host.document?.hidden)return;
    const end=now();
    const stale=rooms.filter(room=>end-(lastLight.get(room)??startedAt)>6500);
    if(!stale.length)return;
    // A powered-off node does not need continuous polling.
    const recent=stale.some(room=>end-(lastLight.get(room)??startedAt)<30000);
    if(end-lastRetry<(recent?5000:30000))return;
    lastRetry=end;recovering=true;
    try {
      const rawSql="SELECT time, room, sequence, temperature, humidity, dht_valid, dht_partial, motion, light, light_raw, light_valid, servo_ready, servo_unlocked, mqtt_ready FROM environment WHERE time > now() - INTERVAL '2 minutes' AND time <= now() ORDER BY time DESC LIMIT 520";
      const q={refId:'backup',datasource:{type:'influxdb',uid:'ag6n7vyl2sbnka'},dataset:'iox',
        format:'table',rawQuery:true,rawSql,maxDataPoints:520};
      const res=await host.fetch('/api/ds/query',{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},signal:host.AbortSignal.timeout(8000),
        body:JSON.stringify({from:String(end-120000),to:String(end),queries:[q]})});
      if(!res.ok)return;
      const data=await res.json();
      if(!listeners.size)return;
      for(const frame of data.results?.backup?.frames??[]) {
        const fields=frame.schema.fields,values=frame.data.values;
        const labels=values[fields.findIndex(f=>f.name==='room')];
        if(!labels)continue;
        for(const room of stale) {
          const indices=labels.flatMap((name,i)=>name===room?[i]:[]);
          if(!indices.length)continue;
          ingest(room,{schema:{fields:[...fields,{name:'labels',type:'string'},{name:'fromStore',type:'boolean'}]},
            data:{values:[...values.map(col=>indices.map(i=>col[i])),indices.map(()=>'room='+room),
              indices.map(()=>true)]}},true);
        }
      }
      emit();
    } catch { /* The regular Grafana queries continue independently. */ }
    finally {recovering=false;}
  }
  function send(value){socket?.send(JSON.stringify(value));}
  function schedule() {
    if(!listeners.size||retry)return;
    const delay=Math.min(8000,1000*2**Math.min(failures++,3));
    retry=host.setTimeout(()=>{retry=null;start();},delay);
  }
  async function start() {
    if(socket||starting||!listeners.size)return;
    starting=true;
    try {
      if(namespace===null) {
        const response=await host.fetch('/api/frontend/settings',{
          credentials:'same-origin',signal:host.AbortSignal.timeout(5000)});
        if(!response.ok)throw new Error('Live settings unavailable');
        namespace=(await response.json()).namespace??'';
      }
      if(!listeners.size)return;
      const url=new host.URL('/api/live/ws',host.location.href);
      url.protocol=url.protocol==='https:'?'wss:':'ws:';
      const ws=new host.WebSocket(url.href);socket=ws;pending.clear();serial=1;
      // A sleeping laptop or a lost hotspot can leave a half-open socket
      // without a close event. Bound both the handshake and idle period.
      let quietMs=45000;
      const arm=ms=>{
        host.clearTimeout(watchdog);
        watchdog=host.setTimeout(()=>{
          if(socket!==ws)return;
          socket=null;ws.close();schedule();
        },ms);
      };
      arm(15000);
      ws.onopen=()=>{if(socket===ws)send({id:1,connect:{name:'bca152-dashboard'}});};
      ws.onmessage=event=>{
        if(socket!==ws)return;
        for(const line of String(event.data).split('\n')) {
          let message;try{message=JSON.parse(line);}catch{continue;}
          if(!message||typeof message!=='object')continue;
          if(message.connect?.ping>0)quietMs=Math.max(15000,message.connect.ping*2000+5000);
          arm(quietMs);
          if(!Object.keys(message).length){send({});continue;}
          if(message.error){if(message.id===1||message.error.temporary)ws.close();continue;} // SQL remains available if a channel is denied.
          if(message.id===1&&message.connect) {
            failures=0;
            for(const room of rooms) {
              const channel=(namespace?namespace+'/':'')+'stream/bca152-283a51e93b711411-'+room+'/environment';
              pending.set(++serial,room);send({id:serial,subscribe:{channel}});
            }
          }
          if(message.subscribe)ingest(pending.get(message.id),message.subscribe.data);
          if(message.push?.pub) {
            const room=rooms.find(r=>message.push.channel?.endsWith('-'+r+'/environment'));
            ingest(room,message.push.pub.data);
          }
          if(message.disconnect||message.push?.unsub)ws.close();
        }
      };
      ws.onerror=()=>ws.close();
      ws.onclose=()=>{if(socket===ws){host.clearTimeout(watchdog);socket=null;schedule();}};
    } catch {
      host.console?.warn('Live unavailable; stored dashboard readings remain active.');schedule();
    } finally {starting=false;}
  }
  function stop() {
    if(listeners.size)return;
    if(recoveryTimer!=null)host.clearInterval(recoveryTimer);
    recoveryTimer=null;
    host.clearTimeout(watchdog);host.clearTimeout(retry);retry=null;
    const ws=socket;socket=null;ws?.close();
  }
  return {
    frames,offerLights,
    latest:room=>latest.get(room)??null,
    subscribe(listener) {
      host.clearTimeout(idle);idle=null;listeners.add(listener);start();
      if(recoveryTimer==null&&host.setInterval)recoveryTimer=host.setInterval(recover,2500);
      return ()=>{listeners.delete(listener);if(!listeners.size&&!idle)idle=host.setTimeout(()=>{idle=null;stop();},2000);};
    },
  };
}
