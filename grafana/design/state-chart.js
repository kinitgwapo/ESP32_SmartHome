const rooms=['Kitchen','Bathroom','Bedroom','Living room'];
const colors=['#F5A623','#38BDF8','#B39DDB','#8DBF9B'];
const icons=__ROOM_ICONS__,isLight=__IS_LIGHT__,chart=context.panel.chart;
const home=(__HOME_DATA__)();
const [start,stop]=home.range(context,Number(context.grafana.replaceVariables('${__from}')),
  Number(context.grafana.replaceVariables('${__to}')));
const relative=chart.__homeRange.rolling;
const zoom=(__CHART_ZOOM__)(chart,start,stop,1000,undefined,relative?120000:0);
chart.__homeZoom=zoom;
const bounds=zoom.bounds;
const data=(__STATE_BANDS__)(context.panel.data.series,isLight?'light':'motion',start,stop,
  home,context.panel.data.request?.intervalMs??1000);
const format=options=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hourCycle:'h23',...options});
const clock=format({hour:'2-digit',minute:'2-digit',...(bounds[1]-bounds[0]<=300000?{second:'2-digit'}:{})});
const dateTime=format({year:'numeric',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const stateLabel=value=>isLight?(value?'Above threshold':'Below threshold'):(value?'Motion detected':'Clear');
const visible=data.filter(v=>v[2]>bounds[0]&&v[1]<bounds[1]);
if(!chart.__shWindowPinned)chart.__shPinned=null;
const pinned=chart.__shPinned;
// A click must not keep displaying a timestamp that has left the live viewport.
const pinnedBand=pinned&&pinned.at>=bounds[0]&&pinned.at<=bounds[1]
  &&data.find(v=>v[0]===pinned.row&&v[1]<=pinned.at&&v[2]>=pinned.at);
if(pinned&&!pinnedBand){chart.__shWindowPinned=false;chart.__shPinned=null;}
const newest=visible.reduce((best,v)=>!best||Math.min(v[2],bounds[1])>Math.min(best[2],bounds[1])?v:best,null);
const minutes=(bounds[1]-bounds[0])/60000;
const mode=chart.__shZoomChoice==='manual'?'Inspecting history · press Follow live to resume'
  :relative?`LIVE · ${minutes<1?Math.round(minutes*60)+' sec':Number(minutes.toFixed(1))+' min'} window`:'Historical range';
// The band endpoint is an interval boundary, not an acquisition timestamp.
// Display the newest valid light sample separately even while a bar is pinned.
const byRoom=rooms.map(()=>null);
const tracking=relative&&chart.__shZoomChoice!=='manual';
if(isLight&&tracking)for(const {fields} of context.panel.data.series) {
  const column=name=>fields.find(f=>f.name===name);
  const raw=column('light_raw'),times=fields.find(f=>f.type==='time')?.values;
  if(!times?.length)continue;
  const valid=column('light_valid'),labels=column('labels');
  if(!raw&&!valid)continue;
  for(let i=times.length-1;i>=0;i--) {
    const at=home.epoch(times[i]),value=raw?.values[i],invalid=valid?.values[i]===false;
    if(!Number.isFinite(at)||at>stop||at<start)continue;
    if(!invalid&&(!Number.isInteger(value)||value<0||value>4095))continue;
    const id=home.room({room:raw?.labels?.room,labels:labels?.values[i]});
    const index=['kitchen','bathroom','bedroom','livingroom'].indexOf(id);
    if(index>=0&&at>(byRoom[index]?.at??0))
      byRoom[index]={at,value,invalid,room:rooms[index],index,stored:column('fromStore')?.values[i]===true};
    break;
  }
}
const sample=byRoom.reduce((best,row)=>row&&!row.invalid&&(!best||row.at>best.at)?row:best,null);
const readingTime=format({hour:'2-digit',minute:'2-digit',second:'2-digit'});
const recent=sample&&Date.now()-sample.at<10000;
// Several rooms may share the same bucket end. Match the displayed light
// reading to its band, unless the user explicitly selected another time.
const active=recent&&chart.__shZoomChoice!=='manual'&&visible.find(v=>
  v[0]===sample.index&&v[1]<=sample.at&&v[2]>sample.at);
const selected=pinnedBand||active||newest;
chart.__shSelectedWindow=selected;
const pointer=selected?(pinnedBand?pinned.at:Math.min(selected[2],bounds[1])):undefined;
const sampleText=sample&&chart.__shZoomChoice!=='manual'?
  `${recent?(sample.stored?'InfluxDB':'Latest'):'Waiting · last sample'} · ${sample.room} · ${sample.value} / 4095 · ${readingTime.format(sample.at)} SGT`
  :'';
const selectedGraphic=value=>({id:'selected-window',type:'text',left:24,top:132,
  style:{text:value?`${rooms[value[0]]}  |  ${stateLabel(value[3])}  |  ${dateTime.format(new Date(value[1]))} → ${dateTime.format(new Date(value[2]))} SGT`
    :'No samples in this range. Missing readings remain unknown.',fill:'#edf4fc',fontSize:13,fontFamily:'Inter, sans-serif'}});
if(chart.__shWindowClick)chart.off('click',chart.__shWindowClick);
chart.__shWindowClick=params=>{
  if(params.componentType!=='series'||!Array.isArray(params.value))return;
  const value=params.value,px=params.event?.offsetX??params.event?.event?.offsetX;
  const coordinate=Number.isFinite(px)?chart.convertFromPixel?.({xAxisIndex:0},px):NaN;
  const at=Number.isFinite(coordinate)?coordinate:value[1];
  chart.__shPinned={row:value[0],at:Math.max(value[1],Math.min(value[2],at))};
  chart.__shWindowPinned=true;chart.__shSelectedWindow=value;
  if(chart.__homeRedraw)chart.__homeRedraw();
  else chart.setOption({graphic:[selectedGraphic(value)],xAxis:{axisPointer:{value:at,status:'show'}}});
};
chart.on('click',chart.__shWindowClick);
if(chart.__shZoomChanged)chart.off('datazoom',chart.__shZoomChanged);
chart.__shZoomChanged=()=>chart.__homeZoom.capture();chart.on('datazoom',chart.__shZoomChanged);
const rich={reading:{color:'#c4d2e0',fontSize:11,lineHeight:14}};
function roomLabel(name) {
  const index=rooms.indexOf(name),row=byRoom[index];
  const label=`{icon${index}|}{name${index}|${name}}`;
  if(!isLight||!tracking)return label;
  const detail=!row||Date.now()-row.at>=30000?'No recent data':row.invalid?'Unknown':
    `${row.value} · ${readingTime.format(row.at)}`;
  return label+'\n{reading|'+detail+'}';
}
rooms.forEach((name,i)=>{
  rich['icon'+i]={height:19,width:19,backgroundColor:{image:icons[i]}};
  rich['name'+i]={color:colors[i],fontSize:14,fontWeight:600,padding:[0,0,0,7]};
});
return {
  animation:false,
  aria:{enabled:true,description:`${isLight?'Light threshold':'Motion'} history. Bands group matching sampled states. Gaps are unknown.`},
  backgroundColor:{type:'radial',x:1,y:0,r:1.3,colorStops:[{offset:0,color:'#413626'},{offset:1,color:'#111d2a'}]},
  textStyle:{fontFamily:'Inter, sans-serif'},
  title:{text:'__TITLE__',subtext:sampleText?mode+' · '+sampleText:mode+' · Singapore time (SGT)',left:20,top:14,
    textStyle:{color:'#f3f7fb',fontFamily:'Inter, sans-serif',fontSize:20,fontWeight:600},
    subtextStyle:{color:'#c4d2e0',fontSize:13}},
  grid:{left:148,right:26,top:172,bottom:88},
  dataZoom:[{id:'state-inside',type:'inside',xAxisIndex:0,filterMode:'weakFilter',rangeMode:['value','value'],
    startValue:bounds[0],endValue:bounds[1],zoomOnMouseWheel:'ctrl',moveOnMouseWheel:false,
    moveOnMouseMove:false,preventDefaultMouseMove:false},
    {id:'state-slider',type:'slider',xAxisIndex:0,filterMode:'weakFilter',bottom:35,height:16,
      rangeMode:['value','value'],startValue:bounds[0],endValue:bounds[1],showDetail:false,showDataShadow:false,
      borderColor:'#4c6075',backgroundColor:'#182633',fillerColor:'#8ba7c02e',handleStyle:{color:'#bdd5eb'}}],
  tooltip:{trigger:'item',triggerOn:'mousemove|click',confine:true,backgroundColor:'#132338',borderColor:'#a8c1d9',padding:12,
    textStyle:{color:'#f2f6fa',fontSize:13},formatter:params=>{
      const [row,from,to,state]=params.value;
      return `<strong>${rooms[row]} · ${stateLabel(state)}</strong><br>Sampled range: ${dateTime.format(new Date(from))} → ${dateTime.format(new Date(to))} SGT<br><span style="color:#c0cfdd">Transitions occur between readings; this is not an exact event duration.</span>`;
    }},
  xAxis:{type:'time',min:start,max:stop,splitNumber:7,
    axisPointer:{show:Boolean(selected),type:'line',snap:false,value:pointer,status:selected?'show':'hide',
      lineStyle:{color:'#f4c36b',width:1.5,type:'dashed'},label:{show:true,color:'#fff',backgroundColor:'#8a5512',padding:[6,8],
        formatter:params=>`${dateTime.format(new Date(params.value))} SGT`}},
    axisLabel:{color:'#d3dfeb',fontSize:12,margin:12,hideOverlap:true,formatter:value=>clock.format(new Date(value))},
    axisLine:{lineStyle:{color:'#7a8b9f'}},splitLine:{show:true,lineStyle:{color:'#ffffff12'}}},
  yAxis:{type:'category',data:rooms,inverse:true,axisLabel:{rich,formatter:roomLabel,margin:16,interval:0},
    axisTick:{show:false},axisLine:{show:false}},
  graphic:[selectedGraphic(selected),{type:'text',left:22,bottom:8,style:{text:isLight
    ?'Room color = above threshold     Gray = below threshold     Gap = unknown'
    :'Room color = motion     Gray = clear     Gap = unknown',fill:'#d1dce8',fontSize:12}}],
  series:[{type:'custom',name:isLight?'Light threshold':'Motion',data,encode:{x:[1,2],y:0},renderItem:(params,api)=>{
    const row=api.value(0),a=api.value(1),b=api.value(2),from=api.coord([a,row]),to=api.coord([b,row]);
    const height=Math.min(34,api.size([0,1])[1]*.7);
    const shape=context.echarts.graphic.clipRectByRect({x:from[0],y:from[1]-height/2,width:to[0]-from[0],height},params.coordSys);
    if(!shape)return null;
    const chosen=selected&&selected[0]===row&&selected[1]===a;
    const fill=api.value(3)?{type:'linear',x:0,y:0,x2:1,y2:0,colorStops:[{offset:0,color:colors[row]+'B8'},{offset:1,color:colors[row]}]}:'#526275';
    const children=[{type:'rect',shape,style:{fill,stroke:chosen?'#fff':'transparent',lineWidth:chosen?2:0},emphasis:{style:{stroke:'#fff',lineWidth:2}}}];
    if(shape.width>150)children.push({type:'text',silent:true,style:{x:shape.x+shape.width/2,y:shape.y+height/2,
      text:stateLabel(api.value(3)),textAlign:'center',textVerticalAlign:'middle',fill:'#fff',fontSize:13,fontWeight:600}});
    return {type:'group',children};
  }}],
};
