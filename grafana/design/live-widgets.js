function bindHomeWidget(context,live,home) {
  const element=context.element;
  const stored=(context.panelData?.series??[]).flatMap(frame=>
    Array.from(frame.fields[0]?.values??[]).map((_,i)=>
      Object.fromEntries(frame.fields.map(f=>[f.name,f.values[i]]))));
  if(element.querySelector('.sh-light'))live.offerLights?.(stored);
  if(element.__homeWidgetBinding) {
    element.__homeWidgetBinding.stored=stored;
    element.__homeWidgetBinding.draw();return element.__homeWidgetBinding.release;
  }
  const binding={stored};element.__homeWidgetBinding=binding;
  const ids=['kitchen','bathroom','bedroom','livingroom'];
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const write=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value;};
  function draw() {
    if(!element.isConnected){dispose();return;}
    const rows=[...binding.stored,...ids.map(id=>live.latest(id)).filter(Boolean)];
    const card=element.querySelector('[data-home-room]');
    if(card) {
      const climate=home.climate(home.latest(rows,card.dataset.homeRoom));
      write(card.querySelector('.sh-room__fresh'),climate.label);
      for(const [i,metric] of ['temperature','humidity'].entries()) {
        const value=climate[metric];
        const number=card.querySelectorAll('.sh-room__number')[i];
        // Keep the unit/icon nodes; update only the existing text node.
        if(number?.firstChild?.nodeType===3)number.firstChild.textContent=value;
      }
    } else {
      const states=home.lightRows(rows);
      element.querySelectorAll('tbody tr').forEach((tr,i)=>{
        const cells=tr.querySelectorAll('td'),row=states[i];if(!row)return;
        write(cells[1]?.querySelector('.sh-state-badge'),row['Threshold state']);
        const t=row['Last sample'];
        const parts=t==null?null:Object.fromEntries(format.formatToParts(new Date(t)).map(p=>[p.type,p.value]));
        write(cells[2],row.raw);
        write(cells[3],parts?`${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`:'No sample');
      });
      const count=states.filter(r=>['Above threshold','Below threshold'].includes(r['Threshold state'])).length;
      const badge=element.querySelector('.sh-light-v2__head .sh-state-badge');
      const text=count?`${count} of 4 rooms have fresh readings`:'Waiting for fresh readings';
      if(badge?.lastChild?.nodeType===3)badge.lastChild.textContent=text;
    }
  }
  binding.draw=draw;
  const off=live.subscribe(draw),timer=setInterval(draw,1000);let closed=false;
  function dispose(){if(closed)return;closed=true;off();clearInterval(timer);delete element.__homeWidgetBinding;}
  binding.release=()=>{if(!element.isConnected)dispose();};
  draw();return binding.release;
}
