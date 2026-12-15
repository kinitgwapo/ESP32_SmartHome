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
  const dom=chart.getDom?.(),doc=dom?.ownerDocument,win=doc?.defaultView;
  const down=()=>{dragging=true;},up=()=>{if(dragging){dragging=false;draw();}};
  const hover=event=>{if(dragging&&event.buttons===0)up();};
  const visibility=()=>{if(doc.hidden)up();};
  dom?.addEventListener?.('pointerdown',down);
  // Capture release before canvas handlers can stop propagation. Losing focus
  // or returning without a pressed button must also release a stranded gesture.
  doc?.addEventListener?.('pointerup',up,true);doc?.addEventListener?.('pointercancel',up,true);
  doc?.addEventListener?.('pointermove',hover,true);doc?.addEventListener?.('visibilitychange',visibility);
  win?.addEventListener?.('blur',up);win?.addEventListener?.('pointerup',up,true);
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
    doc?.removeEventListener?.('pointerup',up,true);doc?.removeEventListener?.('pointercancel',up,true);
    doc?.removeEventListener?.('pointermove',hover,true);doc?.removeEventListener?.('visibilitychange',visibility);
    win?.removeEventListener?.('blur',up);win?.removeEventListener?.('pointerup',up,true);
    if(chart.__homeLiveBinding===binding)delete chart.__homeLiveBinding;
  }
  binding.release=()=>{if(!alive())dispose();};
  return {version:2,option:binding.show(),notMerge:false,unsubscribe:binding.release};
}
