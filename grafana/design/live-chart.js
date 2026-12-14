function bindHomeChart(context,render,live,tools=()=>()=>{},panelId=0) {
  const chart=context.panel.chart;
  const existing=chart.__homeLiveBinding;
  if(existing) {
    existing.context=context;existing.render=render;
    return {version:2,option:existing.show(),unsubscribe:existing.release};
  }
  const binding={context,render};chart.__homeLiveBinding=binding;
  const alive=()=>!chart.isDisposed?.()&&chart.getDom?.()?.isConnected!==false;
  binding.show=()=>binding.render({...binding.context,panel:{...binding.context.panel,
    data:{...binding.context.panel.data,series:[...binding.context.panel.data.series,...live.frames()]}}});
  let failed=false;
  const draw=()=>{
    if(!alive()){dispose();return;}
    try {chart.setOption(binding.show(),{notMerge:true});failed=false;}
    catch {if(!failed)console.warn('History redraw failed; retrying without interrupting live reception.');failed=true;}
  };
  chart.__homeRedraw=draw;
  const removeTools=tools(context,panelId,'chart');
  const off=live.subscribe(draw);
  // Grafana may enter Loading and invoke effect cleanup before replacement
  // SQL arrives. Keep the visible chart subscribed during that wait.
  const timer=setInterval(()=>{if(!alive())dispose();else draw();},1000);
  let closed=false;
  function dispose() {
    if(closed)return;closed=true;off();clearInterval(timer);removeTools();delete chart.__homeRedraw;
    if(chart.__homeLiveBinding===binding)delete chart.__homeLiveBinding;
  }
  binding.release=()=>{if(!alive())dispose();};
  return {version:2,option:binding.show(),unsubscribe:binding.release};
}
