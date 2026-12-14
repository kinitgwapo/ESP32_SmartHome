const rooms = ['Kitchen', 'Bathroom', 'Bedroom', 'Living room'];
const colors = ['#F5A623', '#38BDF8', '#B39DDB', '#8DBF9B'];
const unit = '__UNIT__';
const home = (__HOME_DATA__)();
const values = field => Array.from(field?.values ?? []);
const [start,stop] = home.range(context,Number(context.grafana.replaceVariables('${__from}')),
  Number(context.grafana.replaceVariables('${__to}')));
const frame = home.series(context.panel.data.series,unit==='%'?'humidity':'temperature',start,stop);
const time = values(frame.fields.find(f => f.type === 'time'));
const chart=context.panel.chart;
const zoom=(__CHART_ZOOM__)(chart,start,stop,1000);
chart.__homeZoom=zoom;
if(chart.__shClimateZoom)chart.off('datazoom',chart.__shClimateZoom);
chart.__shClimateZoom=()=>chart.__homeZoom.capture();chart.on('datazoom',chart.__shClimateZoom);
const clock = new Intl.DateTimeFormat('en-SG', {
  timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const rgba = (hex, alpha) => {
  const c = hex.match(/[a-f0-9]{2}/gi).map(x => parseInt(x, 16));
  return `rgba(${c.join(',')},${alpha})`;
};
const series = rooms.map((name, index) => {
  const data = values(frame?.fields.find(f => f.name === name));
  return {
    name, type: 'line', showSymbol: false, connectNulls: false, smooth: false,
    lineStyle: { width: 2.2, color: colors[index], type: ['solid', 'dashed', 'dotted', 'dashed'][index] },
    itemStyle: { color: colors[index] },
    areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
      colorStops: [{ offset: 0, color: rgba(colors[index], .23) }, { offset: 1, color: rgba(colors[index], 0) }] } },
    data: time.map((t, i) => [t, data[i] == null ? null : Number(data[i])]),
    animation: false,
  };
});
return {
  animation: false,
  aria: { enabled: true, description: `${unit === '%' ? 'Humidity' : 'Temperature'} history for four rooms. Gaps indicate missing data.` },
  backgroundColor: { type: 'radial', x: 1, y: 0, r: 1.25,
    colorStops: [{ offset: 0, color: unit === '%' ? '#24463c' : '#203e50' }, { offset: 1, color: '#131b25' }] },
  textStyle: { fontFamily: 'Inter, sans-serif', color: '#d4dde8' },
  title: { text: '__TITLE__', left: 14, top: 12, textStyle: { color: '#f3f7fb', fontFamily: 'Inter, sans-serif', fontSize: 16, fontWeight: 600 } },
  grid: { left: 54, right: 20, top: 110, bottom: 78, containLabel: false },
  dataZoom: [{type:'inside',xAxisIndex:0,rangeMode:['value','value'],
    startValue:zoom.bounds[0],endValue:zoom.bounds[1],zoomOnMouseWheel:'ctrl',moveOnMouseWheel:false},
    {type:'slider',xAxisIndex:0,bottom:34,height:14,showDetail:false,showDataShadow:false,
      rangeMode:['value','value'],startValue:zoom.bounds[0],endValue:zoom.bounds[1],
      borderColor:'#4c6075',backgroundColor:'#182633',fillerColor:'#8ba7c02e'}],
  legend: { bottom: 6, left: 'center', textStyle: { color: '#d4dde8', fontSize: 11 },
    itemWidth: 17, itemHeight: 3, data: rooms, selectedMode: true },
  tooltip: { trigger: 'axis', confine: true, backgroundColor: '#182331',
    borderColor: '#526479', textStyle: { color: '#f2f6fa' },
    valueFormatter: value => value == null ? 'Unknown' : `${Number(value).toFixed(1)} ${unit}` },
  xAxis: { type: 'time', min: Number.isFinite(start) ? start : undefined,
    max: Number.isFinite(stop) ? stop : undefined, splitNumber: 5,
    axisLabel: { color: '#becbd9', fontSize: 10, hideOverlap: true, formatter: value => clock.format(new Date(value)) },
    axisLine: { lineStyle: { color: '#607083' } }, splitLine: { show: true, lineStyle: { color: '#ffffff0f' } } },
  yAxis: { type: 'value', scale: true, min: unit === '%' ? 0 : undefined,
    max: unit === '%' ? 100 : undefined,
    axisLabel: { color: '#becbd9', fontSize: 10, formatter: value => `${value} ${unit}` },
    splitLine: { lineStyle: { color: '#ffffff14' } } },
  graphic: time.length ? [] : [{ type: 'text', left: 'center', top: 'middle',
    style: { text: 'No samples in this time range', fill: '#becbd9', fontSize: 14 } }],
  series,
};
