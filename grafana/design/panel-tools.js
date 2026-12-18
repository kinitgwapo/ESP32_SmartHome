function homePanelTools(context,panelId) {
  const element=context.panel.chart.getDom?.()?.parentElement;
  if(!element?.ownerDocument)return ()=>{};
  const doc=element.ownerDocument;
  // Expanded histories do not include the heading that installs shared CSS.
  if(!doc.getElementById('bca152-chart-tools-style')) {
    const style=doc.createElement('style');style.id='bca152-chart-tools-style';
    style.textContent='.sh-chart-tools{position:absolute;left:18px;top:61px;z-index:5;display:flex;gap:6px;padding:0;background:transparent;font:13px Inter,sans-serif}.sh-chart-tools--state{top:76px}.sh-chart-tools button,.sh-chart-tools a{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:34px;min-height:34px;padding:5px 10px;border:1px solid #738aa4;border-radius:6px;background:#23364b;color:#f4f8ff;font:inherit;text-decoration:none;cursor:pointer}.sh-chart-tools button[data-view="in"],.sh-chart-tools button[data-view="out"]{font-size:20px;padding:0 7px}.sh-chart-tools :focus-visible{outline:2px solid #ffd174;outline-offset:2px}';
    doc.head.appendChild(style);
  }
  const toolbar=doc.createElement('div');toolbar.className='sh-panel-tools sh-chart-tools';
  if([130,141].includes(panelId))toolbar.classList.add('sh-chart-tools--state');
  toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','History time-range controls');
  toolbar.innerHTML='<button type="button" data-view="out" aria-label="Zoom out" title="Show a longer time range">−</button>'+
    '<button type="button" data-view="reset" title="Return to the latest live window">Follow live</button>'+
    '<button type="button" data-view="in" aria-label="Zoom in" title="Show a shorter time range">+</button>'+
    '<a data-view="expand" title="Open this history in a larger view">Expand</a>';
  element.style.position='relative';element.appendChild(toolbar);
  const destination=()=>{
    const url=new URL(location.href),current=url.searchParams.get('viewPanel');
    if(current==='panel-'+panelId||current===String(panelId))url.searchParams.delete('viewPanel');
    else url.searchParams.set('viewPanel','panel-'+panelId);
    return url;
  };
  const link=toolbar.querySelector('[data-view="expand"]');
  if(new URL(location.href).searchParams.has('viewPanel'))link.textContent='Back';
  link.href=destination().href;
  const click=event=>{
    const action=event.target.closest('[data-view]')?.dataset.view;
    if(action==='expand')link.href=destination().href;
    else if(action==='reset')context.panel.chart.__homeZoom?.follow();
    else if(action==='in'||action==='out')context.panel.chart.__homeZoom?.change(action==='in'?.5:2);
  };
  toolbar.addEventListener('click',click);
  return ()=>{toolbar.removeEventListener('click',click);toolbar.remove();};
}
