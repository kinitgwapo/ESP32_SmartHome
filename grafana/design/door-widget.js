function bindHomeDoor(context,live,home,host=globalThis) {
  const element=context.element,uid='bca152-servo-control';
  const stored=(context.panelData?.series??[]).flatMap(frame=>
    Array.from(frame.fields[0]?.values??[]).map((_,i)=>Object.fromEntries(frame.fields.map(f=>[f.name,f.values[i]]))));
  if(element.__homeDoorBinding) {
    element.__homeDoorBinding.stored=stored;element.__homeDoorBinding.draw();
    return element.__homeDoorBinding.release;
  }
  const command=host.__bca152DoorCommandV1??={pending:false,until:0,message:'Returns automatically after 5 seconds.'};
  const binding={stored,canControl:false};element.__homeDoorBinding=binding;
  const now=()=>host.Date.now(),node=name=>element.querySelector('[data-door-'+name+']');
  const write=(name,value)=>{const target=node(name);if(target&&target.textContent!==value)target.textContent=value;};
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  function reading() {
    const row=home.latest([...binding.stored,live.latest('livingroom')].filter(Boolean),'livingroom');
    const time=home.epoch(row?.time),fresh=Number.isFinite(time)&&time>=now()-10000&&time<=now()+5000;
    return {row,time,ready:fresh&&row?.servo_ready===true&&typeof row.servo_unlocked==='boolean'};
  }
  function draw() {
    if(!element.isConnected){dispose();return;}
    const {row,time,ready}=reading(),online=ready&&row.mqtt_ready===true;
    const open=ready&&row.servo_unlocked===true;
    if(command.watch && ready && time>command.baseline) {
      if(open)command.sawOpen=true;
      else if(command.sawOpen) {
        command.watch=false;
        command.message='S3 reported unlock and return to the locked target.';
      }
    }
    if(command.watch&&!command.pending&&now()>=command.expires) {
      command.watch=false;
      command.message=command.sawOpen?'Return report missing. Check the servo.':'No unlock report. Check the S3 before retrying.';
    }
    if(binding.alert) {
      const state=element.querySelector('.sh-alert-state'),note=element.querySelector('.sh-alert-note');
      if(state&&state.textContent!==binding.alert)state.textContent=binding.alert;
      const text=binding.alert==='status unavailable'?'Rule status unavailable':'Rule is '+binding.alert;
      if(note&&note.textContent!==text)note.textContent=text;
    }
    write('state',!ready?'No fresh servo report':open?'Unlocked target':'Locked target');
    write('connection',!ready?'Waiting for S3':online?'MQTT ready':'MQTT disconnected');
    write('sample',Number.isFinite(time)?'Latest report '+clock.format(new Date(time))+' SGT':'Waiting for living-room telemetry');
    write('feedback',!binding.canControl?'Grafana Admin access is required to unlock.':command.message);
    const badge=node('connection');if(badge)badge.dataset.ready=String(online);
    const button=node('unlock');
    if(button) {
      button.disabled=!binding.canControl||!online||open||command.pending||now()<command.until;
      button.setAttribute('aria-busy',String(command.pending));
      button.textContent=command.pending?'Sending…':open?'Unlocked · returning…':now()<command.until?'Please wait…':'Unlock for 5 seconds';
    }
  }
  async function unlock() {
    const {row,ready}=reading();
    if(!binding.canControl||!ready||row.mqtt_ready!==true||row.servo_unlocked||command.pending||now()<command.until)return;
    Object.assign(command,{watch:true,baseline:home.epoch(row.time),sawOpen:false,expires:now()+15000});
    command.pending=true;command.until=now()+8000;command.message='Sending unlock command…';draw();
    const query={refId:'unlock',datasource:{type:'yesoreyeram-infinity-datasource',uid},
      type:'json',source:'url',format:'table',parser:'backend',
      url:'https://f76822b7.ala.asia-southeast1.emqxsl.com:8443/api/v5/publish',
      url_options:{method:'POST',body_type:'raw',body_content_type:'application/json',
        data:JSON.stringify({topic:'bca152/283a51e93b711411/livingroom/door/set',payload:'UNLOCK',qos:1,retain:false})},
      root_selector:'',columns:[]};
    try {
      const response=await host.fetch('/api/ds/query',{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},signal:host.AbortSignal.timeout(8000),
        body:JSON.stringify({from:'now-1m',to:'now',queries:[query]})});
      if(!response.ok)throw new Error('Request not confirmed. Check the reported state before trying again.');
      const answer=(await response.json()).results?.unlock;
      if(!answer||answer.error||answer.status>=400)throw new Error('Request not confirmed. Check the reported state before trying again.');
      const fields=(answer.frames??[]).flatMap(frame=>frame.schema.fields.map((field,i)=>
        ({name:field.name,values:frame.data.values[i]})));
      if(fields.some(field=>field.name==='reason_code'&&field.values.includes(16)))
        throw new Error('No MQTT command subscriber is connected. Check the S3.');
      if(!fields.some(field=>field.name==='id'&&field.values.some(Boolean)))
        throw new Error('Delivery not confirmed. Check the reported state before trying again.');
      if(command.watch)command.message='Command sent. Waiting for S3 report.';
    } catch(error) {
      command.watch=false;
      command.message=error?.name==='AbortError'||error?.name==='TimeoutError'
        ?'Request timed out. Check the reported state before trying again.'
        :error?.message?.startsWith('No MQTT')?error.message:'Request not confirmed. Check the reported state before trying again.';
    } finally {command.pending=false;draw();}
  }
  const click=event=>{if(event.target.closest?.('[data-door-unlock]'))void unlock();};
  element.addEventListener('click',click);
  // This is a read-only permission check. Rendering/timers never publish commands.
  host.fetch('/api/access-control/user/permissions',{credentials:'same-origin'})
    .then(response=>response.ok?response.json():{})
    .then(permissions=>{
      const scopes=permissions['datasources:write']??[];
      binding.canControl=scopes.some(scope=>['*','datasources:*','datasources:uid:*','datasources:uid:'+uid].includes(scope));draw();
    }).catch(()=>draw());
  async function checkAlert() {
    try {
      const response=await host.fetch('/api/v1/provisioning/alert-rules/bca152-high-temperature',
        {credentials:'same-origin',signal:host.AbortSignal.timeout(8000)});
      const rule=response.ok?await response.json():null;
      binding.alert=typeof rule?.isPaused!=='boolean'?'status unavailable':rule.isPaused?'paused':'enabled';
    } catch {binding.alert='status unavailable';}
    if(!closed)draw();
  }
  const alertTimer=host.setInterval(checkAlert,60000);
  const off=live.subscribe(draw),timer=host.setInterval(draw,1000);let closed=false;
  function dispose(){if(closed)return;closed=true;off();host.clearInterval(timer);host.clearInterval(alertTimer);
    element.removeEventListener('click',click);delete element.__homeDoorBinding;}
  binding.draw=draw;binding.release=()=>{if(!element.isConnected)dispose();};
  void checkAlert();draw();return binding.release;
}
