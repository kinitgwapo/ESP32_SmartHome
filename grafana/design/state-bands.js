function homeStateBands(frames,metric,from,to,home,intervalMs=1000) {
  const names=['Kitchen','Bathroom','Bedroom','Living room'];
  const ids=['kitchen','bathroom','bedroom','livingroom'];
  const layers=ids.map(()=>({sql:[],live:[]}));
  for(const frame of frames) {
    const fields=frame.fields,time=fields.find(f=>f.type==='time');if(!time)continue;
    const times=Array.from(time.values??[]).map(home.epoch);
    const column=name=>fields.find(f=>f.name===name);
    const raw=column(metric),isLive=Boolean(raw||column('labels'));
    const diffs=times.slice(1).map((t,i)=>t-times[i]).filter(d=>d>0);
    const step=isLive?1000:diffs.length?Math.min(...diffs):Math.max(1000,intervalMs);
    times.forEach((t,i)=>{
      if(!Number.isFinite(t))return;
      const next=times[i+1];
      // Raw readings support the short interval until the next acquisition.
      // A missed acquisition cannot hold a state across an arbitrary gap.
      const end=isLive&&next>t&&next-t<=1500?next:Math.min(t+step,next>t?next:Infinity);
      const a=Math.max(from,t),b=Math.min(to,end);if(b<=a)return;
      if(isLive) {
        const room=home.room({room:raw?.labels?.room,labels:column('labels')?.values?.[i]??''});
        const index=ids.indexOf(room);if(index<0)return;
        const valid=metric!=='light'||column('light_valid')?.values?.[i]!==false;
        const value=raw?.values?.[i];
        // Only an explicit invalid flag may cut a hole in stored history.
        // A frame containing just another sensor cannot override this one.
        if(valid&&value!==0&&value!==1)return;
        layers[index].live.push([a,b,valid?value:null]);
      } else names.forEach((name,index)=>{
        const value=column(name)?.values?.[i];
        if(value===0||value===1)layers[index].sql.push([a,b,value]);
      });
    });
  }
  const result=[];
  layers.forEach(({sql,live},room)=>{
    sql.sort((a,b)=>a[0]-b[0]);live.sort((a,b)=>a[0]-b[0]);
    const boundaries=[...new Set([...sql,...live].flatMap(v=>[v[0],v[1]]))].sort((a,b)=>a-b);
    let s=0,l=0,previous=null;
    for(let i=0;i<boundaries.length-1;i++) {
      const a=boundaries[i],b=boundaries[i+1];
      while(s<sql.length&&sql[s][1]<=a)s++;
      while(l<live.length&&live[l][1]<=a)l++;
      const value=l<live.length&&live[l][0]<=a?live[l][2]
        :s<sql.length&&sql[s][0]<=a?sql[s][2]:null;
      if(value==null){previous=null;continue;}
      if(previous&&previous[3]===value&&previous[2]===a)previous[2]=b;
      else {previous=[room,a,b,value];result.push(previous);}
    }
  });
  return result;
}
