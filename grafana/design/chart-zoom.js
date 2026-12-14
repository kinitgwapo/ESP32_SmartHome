function homeZoom(chart,start,stop,step=1000,given,defaultWindow=0) {
  const span=stop-start;
  if(!chart.__shZoomChoice||Math.abs((chart.__shRangeSpan??span)-span)>1000) {
    chart.__shZoomChoice=defaultWindow&&span>defaultWindow?'follow':'full';
    chart.__shLiveWindowMs=defaultWindow?Math.min(span,defaultWindow):null;
    chart.__shManualRange=null;
  }
  chart.__shRangeSpan=span;
  if(chart.__shManualRange&&(chart.__shManualRange[1]<=start||chart.__shManualRange[0]>=stop)) {
    chart.__shManualRange=null;chart.__shZoomChoice='full';
  }
  const bounds=given??(chart.__shZoomChoice==='manual'&&chart.__shManualRange
    ||chart.__shZoomChoice==='follow'&&[Math.max(start,stop-chart.__shLiveWindowMs),stop]||[start,stop]);
  let current=[...bounds];
  function apply(next) {
    current=next;
    // Use one owner for a zoom change: a redraw already applies both windows.
    // Dispatching and rebuilding simultaneously can fight a slider gesture.
    if(chart.__homeRedraw)chart.__homeRedraw();
    else for(const index of [0,1])chart.dispatchAction({type:'dataZoom',dataZoomIndex:index,
      startValue:next[0],endValue:next[1]},{silent:true});
  }
  return {bounds,
    change(factor) {
      if(!(span>0))return;
      const width=Math.min(span,Math.max(step,(current[1]-current[0])*factor));
      const follows=chart.__shZoomChoice!=='manual'&&Math.abs(stop-current[1])<=10000;
      const left=follows?stop-width:Math.max(start,Math.min(stop-width,(current[0]+current[1]-width)/2));
      chart.__shZoomChoice=follows?'follow':'manual';chart.__shFitRecorded=false;
      chart.__shLiveWindowMs=follows?width:null;chart.__shManualRange=follows?null:[left,left+width];
      apply([left,left+width]);
    },
    follow() {
      chart.__shZoomChoice=defaultWindow&&span>defaultWindow?'follow':'full';
      chart.__shFitRecorded=false;chart.__shManualRange=null;
      chart.__shLiveWindowMs=defaultWindow?Math.min(span,defaultWindow):null;
      chart.__shWindowPinned=false;apply([Math.max(start,stop-(defaultWindow||span)),stop]);
    },
    capture() {
      const z=chart.getOption?.().dataZoom?.[0];
      if(!Number.isFinite(z?.startValue)||!Number.isFinite(z?.endValue))return;
      const follow=Math.abs(stop-z.endValue)<=10000;
      chart.__shZoomChoice=follow?'follow':'manual';chart.__shLiveWindowMs=follow?z.endValue-z.startValue:null;
      chart.__shManualRange=follow?null:[z.startValue,z.endValue];
    },
  };
}
