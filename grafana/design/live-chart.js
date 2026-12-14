function bindHomeChart(context,render,live,tools=()=>()=>{},panelId=0) {
  const chart=context.panel.chart;
  const existing=chart.__homeLiveBinding;
  if(existing) {
    existing.context=context;existing.render=render;
    return {version:2,option:existing.show(),notMerge:false,unsubscribe:existing.release};
  }
  const binding={context,render};chart.__homeLiveBinding=binding;
  const alive=()=>!chart.isDisposed?.()&&chart.getDom?.()?.isConnected!==false;
  binding.show=()=>binding.render({...binding.context,panel:{...binding.context.panel,
    data:{...binding.context.panel.data,series:[...binding.context.panel.data.series,...live.frames()]}}});
  let failed=false,lastPaint=0;
  let dragging=false;
  const draw=()=>{
    if(!alive()){dispose();return;}
    if(dragging)return; // Live reception continues while a user moves the slider.
    try {chart.setOption(binding.show(),{notMerge:false,replaceMerge:['series','graphic']});failed=false;lastPaint=Date.now();}
    catch {if(!failed)console.warn('History redraw failed; retrying without interrupting live reception.');failed=true;}
  };
  const dom=chart.getDom?.(),doc=dom?.ownerDocument;
  const down=()=>{dragging=true;},up=()=>{if(dragging){dragging=false;draw();}};
  dom?.addEventListener?.('pointerdown',down);
  doc?.addEventListener?.('pointerup',up);doc?.addEventListener?.('pointercancel',up);
  chart.__homeRedraw=draw;
  const removeTools=tools(context,panelId,'chart');
  const off=live.subscribe(draw);
  // Grafana may enter Loading and invoke effect cleanup before replacement
  // SQL arrives. Keep the visible chart subscribed during that wait.
  const timer=setInterval(()=>{if(!alive())dispose();else if(Date.now()-lastPaint>=1500)draw();},1000);
  let closed=false;
  function dispose() {
    if(closed)return;closed=true;off();clearInterval(timer);removeTools();delete chart.__homeRedraw;
    dom?.removeEventListener?.('pointerdown',down);
    doc?.removeEventListener?.('pointerup',up);doc?.removeEventListener?.('pointercancel',up);
    if(chart.__homeLiveBinding===binding)delete chart.__homeLiveBinding;
  }
  binding.release=()=>{if(!alive())dispose();};
  return {version:2,option:binding.show(),notMerge:false,unsubscribe:binding.release};
}
