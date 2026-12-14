function homePanelTools(context,panelId,kind='text') {
  const chart=context.panel?.chart;
  const element=kind==='chart'?chart.getDom?.()?.parentElement:context.element;
  if(!element?.ownerDocument)return ()=>{};
  const doc=element.ownerDocument;
  // A native expanded history has no dashboard heading to install shared CSS.
  if(!doc.getElementById('bca152-chart-tools-style')) {
    const style=doc.createElement('style');style.id='bca152-chart-tools-style';
    style.textContent='.sh-chart-tools{position:absolute;left:18px;top:61px;z-index:5;display:flex;gap:6px;padding:0;background:transparent;font:12px Inter,sans-serif}.sh-chart-tools--state{top:76px}.sh-chart-tools button,.sh-chart-tools a{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:32px;min-height:32px;padding:5px 9px;border:1px solid #738aa4;border-radius:6px;background:#23364b;color:#f4f8ff;font:inherit;text-decoration:none;cursor:pointer}.sh-chart-tools button[data-view="in"],.sh-chart-tools button[data-view="out"]{font-size:20px;padding:0 6px}.sh-chart-tools :focus-visible{outline:2px solid #ffd174;outline-offset:2px}';
    doc.head.appendChild(style);
  }
  let toolbar=element.querySelector(':scope > .sh-panel-tools');
  let viewport=element.querySelector(':scope > .sh-panel-viewport');
  if(!toolbar) {
    toolbar=doc.createElement('div');toolbar.className='sh-panel-tools'+(kind==='chart'?' sh-chart-tools':'');
    if([130,141].includes(panelId))toolbar.classList.add('sh-chart-tools--state');
    toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Panel view controls');
    toolbar.innerHTML='<button type="button" data-view="out" aria-label="Zoom out" title="Zoom out">−</button>'+
      '<button type="button" data-view="reset" title="'+(kind==='chart'?'Resume the full live time range':'Reset text size')+'">'+
      (kind==='chart'?'Follow live':'100%')+'</button>'+
      '<button type="button" data-view="in" aria-label="Zoom in" title="Zoom in">+</button>'+
      '<a data-view="expand" title="Open this panel in a larger view">Expand</a>';
    if(kind==='text') {
      element.classList.add('sh-readable');viewport=doc.createElement('div');viewport.className='sh-panel-viewport';
      while(element.firstChild)viewport.appendChild(element.firstChild);
      element.append(toolbar,viewport);
    } else {element.style.position='relative';element.appendChild(toolbar);}
  }
  const key='bca152-view-scale-'+panelId;
  let scale=1;try{scale=Number(sessionStorage.getItem(key))||1;}catch{}
  const apply=()=>{
    if(kind==='chart')return;
    scale=Math.max(.75,Math.min(2,scale));
    if(viewport?.firstElementChild)viewport.firstElementChild.style.zoom=String(scale);
    toolbar.querySelector('[data-view="reset"]').textContent=Math.round(scale*100)+'%';
    toolbar.querySelector('[data-view="in"]').disabled=scale>=2;
    toolbar.querySelector('[data-view="out"]').disabled=scale<=.75;
    try{sessionStorage.setItem(key,String(scale));}catch{}
  };
  const expanded=()=>{
    const url=new URL(location.href),current=url.searchParams.get('viewPanel');
    if(current==='panel-'+panelId||current===String(panelId))url.searchParams.delete('viewPanel');
    else url.searchParams.set('viewPanel','panel-'+panelId);
    return url;
  };
  if(new URL(location.href).searchParams.has('viewPanel'))toolbar.querySelector('[data-view="expand"]').textContent='Back';
  toolbar.querySelector('[data-view="expand"]').href=expanded().href;
  const click=event=>{
    const action=event.target.closest('[data-view]')?.dataset.view;if(!action)return;
    if(action==='expand') {
      toolbar.querySelector('[data-view="expand"]').href=expanded().href;return;
    }
    if(kind==='chart') {
      if(action==='reset')chart.__homeZoom?.follow();else chart.__homeZoom?.change(action==='in'?.5:2);
    } else {scale=action==='reset'?1:scale+(action==='in'?.25:-.25);apply();}
  };
  apply();toolbar.addEventListener('click',click);
  return ()=>{toolbar.removeEventListener('click',click);if(kind==='chart')toolbar.remove();};
}
