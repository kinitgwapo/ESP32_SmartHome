function bindHomeChart(context,render,live,tools=()=>()=>{},panelId=0) {
  const chart=context.panel.chart;
  const existing=chart.__homeLiveBinding;
  if(existing) {
    existing.context=context;existing.render=render;
    return {version:2,option:existing.show(),notMerge:false,unsubscribe:existing.release};
  }
  const binding={context,render};chart.__homeLiveBinding=binding;
  // The last panel may briefly leave the DOM while scrolling or resizing.
  // Skip off-screen paints but keep this binding until disposal or unmount.
  let detachedSince=null,closed=false;
  const ready=()=>{
    if(closed)return false;
    if(chart.isDisposed?.()){dispose();return false;}
    if(chart.getDom?.()?.isConnected===false) {
      detachedSince??=Date.now();
      if(typeof chart.isDisposed!=='function'&&Date.now()-detachedSince>=30000)dispose();
      return false;
    }
    detachedSince=null;
    return true;
  };
  binding.show=()=>{
    const {panel}=binding.context,frames=live.frames(panelId===141?'light':undefined);
    return binding.render({...binding.context,panel:{...panel,
      data:{...panel.data,series:[...(panel.data.series??[]),...frames]}}});
  };
  let failed=false,lastPaint=0,scheduled=null;
  let dragging=false,lastPointer=0;
  const draw=()=>{
    if(!ready())return;
    // A pointer can leave an iframe without any release event.
    if(dragging&&Date.now()-lastPointer<3000)return;
    dragging=false;
    try {
      // Rebuild the option model after a failed merge instead of indefinitely
      // reusing a damaged canvas state. The time window lives on the chart.
      chart.setOption(binding.show(),failed?{notMerge:true}:{notMerge:false,replaceMerge:['series','graphic']});
      failed=false;lastPaint=Date.now();
    }
    catch {if(!failed)console.warn('History redraw failed; retrying without interrupting live reception.');failed=true;}
  };
  const dom=chart.getDom?.(),doc=dom?.ownerDocument,win=doc?.defaultView;
  const down=()=>{dragging=true;lastPointer=Date.now();},up=()=>{if(dragging){dragging=false;draw();}};
  const hover=event=>{
    if(!dragging)return;
    if(event.buttons===0)up();else lastPointer=Date.now();
  };
  const visibility=()=>{dragging=false;if(!doc.hidden)draw();};
  dom?.addEventListener?.('pointerdown',down);
  // Capture release before canvas handlers can stop propagation. Losing focus
  // or returning without a pressed button must also release a stranded gesture.
  doc?.addEventListener?.('pointerup',up,true);doc?.addEventListener?.('pointercancel',up,true);
  doc?.addEventListener?.('pointermove',hover,true);doc?.addEventListener?.('visibilitychange',visibility);
  win?.addEventListener?.('blur',up);win?.addEventListener?.('pointerup',up,true);
  chart.__homeRedraw=draw;
  const removeTools=tools(context,panelId,'chart');
  // Four rooms arrive separately. Coalesce bursts but always paint the tail.
  const update=()=>{
    if(scheduled!=null)return;
    const delay=400-(Date.now()-lastPaint);
    if(delay<=0||!win?.setTimeout)draw();
    else scheduled=win.setTimeout(()=>{scheduled=null;draw();},delay);
  };
  const off=live.subscribe(update);
  // Grafana may enter Loading and invoke effect cleanup before replacement
  // SQL arrives. Keep the visible chart subscribed during that wait.
  const timer=setInterval(()=>{if(ready()&&Date.now()-lastPaint>=1500)draw();},1000);
  function dispose() {
    if(closed)return;closed=true;off();clearInterval(timer);removeTools();delete chart.__homeRedraw;
    if(scheduled!=null)win.clearTimeout(scheduled);
    dom?.removeEventListener?.('pointerdown',down);
    doc?.removeEventListener?.('pointerup',up,true);doc?.removeEventListener?.('pointercancel',up,true);
    doc?.removeEventListener?.('pointermove',hover,true);doc?.removeEventListener?.('visibilitychange',visibility);
    win?.removeEventListener?.('blur',up);win?.removeEventListener?.('pointerup',up,true);
    if(chart.__homeLiveBinding===binding)delete chart.__homeLiveBinding;
  }
  binding.release=()=>{if(chart.isDisposed?.())dispose();};
  return {version:2,option:binding.show(),notMerge:false,unsubscribe:binding.release};
}
