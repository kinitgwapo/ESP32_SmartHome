function homeLive(host=globalThis) {
  const rooms=['kitchen','bathroom','bedroom','livingroom'],listeners=new Set();
  const historyFields=new Map(),schemas=new Map(),records=new Map(),pending=new Map();
  let watchdog=null,socket=null,namespace=null,retry=null,idle=null,failures=0,serial=1,starting=false;
  const now=()=>host.Date.now();
  function frames() {
    return rooms.flatMap(room=>{
      const rows=[...(records.get(room)?.values()??[])].sort((a,b)=>a.time-b.time);
      if(!rows.length)return [];
      const fields=[...(historyFields.get(room)?.values()??[])];
      return [{refId:'Live_'+room,fields:fields.map(f=>({...f,values:rows.map(r=>r[f.name]??null)}))}];
    });
  }
  function emit() {
    const data=frames();
    for(const listener of listeners)try{listener(data);}catch{/* One detached widget cannot stop the others. */}
  }
  function ingest(room,payload) {
    if(!room||!payload)return;
    if(Array.isArray(payload.schema?.fields)) {
      // Optional sensors may disappear for one frame. Decode using the wire
      // schema, but retain columns needed to draw earlier valid readings.
      schemas.set(room,payload.schema);
      const columns=historyFields.get(room)??new Map();
      for(const field of payload.schema.fields)columns.set(field.name,field);
      historyFields.set(room,columns);
    }
    const fields=schemas.get(room)?.fields,values=payload.data?.values;
    if(!fields||!values?.length)return;
    const rows=records.get(room)??new Map();
    for(let i=0;i<(values[0]?.length??0);i++) {
      const row=Object.fromEntries(fields.map((f,j)=>[f.name,values[j]?.[i]??null]));
      if(Number.isFinite(row.time)&&row.time<=now()+5000)rows.set(row.time,row);
    }
    const cutoff=now()-900000;
    for(const time of rows.keys())if(time<cutoff)rows.delete(time);
    while(rows.size>900)rows.delete(Math.min(...rows.keys()));
    records.set(room,rows);emit();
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
    host.clearTimeout(watchdog);host.clearTimeout(retry);retry=null;
    const ws=socket;socket=null;ws?.close();
  }
  return {
    frames,
    latest(room) {
      const rows=[...(records.get(room)?.values()??[])];
      return rows.reduce((best,row)=>!best||row.time>best.time?row:best,null);
    },
    subscribe(listener) {
      host.clearTimeout(idle);idle=null;listeners.add(listener);start();
      return ()=>{listeners.delete(listener);if(!listeners.size&&!idle)idle=host.setTimeout(()=>{idle=null;stop();},2000);};
    },
  };
}
