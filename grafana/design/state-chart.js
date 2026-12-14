const rooms = ['Kitchen', 'Bathroom', 'Bedroom', 'Living room'];
const colors = ['#F5A623', '#38BDF8', '#B39DDB', '#8DBF9B'];
const icons = __ROOM_ICONS__;
const isLight = __IS_LIGHT__;
const chart = context.panel.chart;
const home = (__HOME_DATA__)();
const values = field => Array.from(field?.values ?? []);
const [start,stop] = home.range(context,Number(context.grafana.replaceVariables('${__from}')),
  Number(context.grafana.replaceVariables('${__to}')));
const frame = home.series(context.panel.data.series,isLight?'light':'motion',start,stop);
const time = values(frame.fields.find(f => f.type === 'time'));
const differences = time.slice(1).map((t, i) => t - time[i]).filter(x => x > 0);
const step = differences.length ? Math.min(...differences) : 60000;
const format = options => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Singapore', hourCycle: 'h23', ...options });
const clock = format({ hour: '2-digit', minute: '2-digit' });
const dateTime = format({ year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const data = [];
rooms.forEach((room, row) => {
  const states = values(frame?.fields.find(f => f.name === room));
  states.forEach((state, i) => {
    if (state == null) return;
    const end = Math.min(time[i] + step, time[i + 1] ?? time[i] + step, stop || Infinity);
    if (end > time[i]) data.push([row, time[i], end, Number(state)]);
  });
});
const validSelection = data.find(v => v[0] === chart.__shSelectedWindow?.[0] && v[1] === chart.__shSelectedWindow?.[1]);
const newestWindow = data.reduce((latest, v) => !latest || v[2] > latest[2] ? v : latest, null);
if (!validSelection) chart.__shWindowPinned = false;
chart.__shSelectedWindow = chart.__shWindowPinned && validSelection ? validSelection : newestWindow;
const selected = chart.__shSelectedWindow;
const stateLabel = value => isLight ? (value ? 'Above threshold' : 'Below threshold') : (value ? 'Motion detected' : 'Clear');
const selectedText = value => value
  ? `${rooms[value[0]]}  |  ${dateTime.format(new Date(value[1]))} → ${dateTime.format(new Date(value[2]))} SGT  |  ${stateLabel(value[3])}  |  bucket window`
  : 'No samples in this time range. Missing data remains unknown.';
const selectedGraphic = value => ({ id: 'selected-window', type: 'text', left: 28, top: 132,
  style: { text: selectedText(value), fill: '#eef4fb', fontSize: 12, fontFamily: 'Inter, sans-serif' } });
const latestBounds = data.length ? [Math.min(...data.map(v => v[1])), Math.max(...data.map(v => v[2]))] : [start, stop];
const padding = Math.max(step, (latestBounds[1] - latestBounds[0]) * .04);
const fitted = [Math.max(start, latestBounds[0] - padding), Math.min(stop, latestBounds[1] + padding)];
if (chart.__shManualRange && (Math.abs((chart.__shRangeSpan ?? stop - start) - (stop - start)) > 1000
  || chart.__shManualRange[1] <= start || chart.__shManualRange[0] >= stop)) {
  chart.__shManualRange = null;
  chart.__shZoomChoice = 'full';
}
chart.__shRangeSpan = stop - start;
// Recompute automatic fit on every refresh: a node may begin sending data
// hours after this chart first displayed a historical-only dataset.
const automaticFit = data.length > 0 && stop - latestBounds[1] > Math.max(30000, step * 2)
  && latestBounds[1] - latestBounds[0] < (stop - start) / 2;
chart.__shFitRecorded = chart.__shZoomChoice === 'fit' || (!chart.__shZoomChoice && automaticFit);
const fitMode = chart.__shFitRecorded === true && data.length > 0;
const manual = chart.__shZoomChoice === 'manual' && chart.__shManualRange;
const followingZoom = chart.__shZoomChoice === 'follow' && chart.__shLiveWindowMs;
const bounds = manual || (followingZoom ? [Math.max(start, stop - followingZoom), stop]
  : fitMode ? fitted : [start, stop]);
chart.__homeZoom = (__CHART_ZOOM__)(chart,start,stop,Math.max(1000,step),bounds);
const modeText = () => `${chart.__shWindowPinned ? 'Inspecting pinned window' : chart.__shZoomChoice === 'manual'
  ? 'Inspecting zoomed history' : chart.__shFitRecorded ? 'Fitted to recorded history'
  : 'LIVE · following latest'} · Singapore time (SGT) · click a bar to inspect`;
const fitButton = fittedMode => ({ id: 'fit-control', type: 'group', right: 18, top: 14,
  children: [{ type: 'rect', shape: { x: 0, y: 0, width: 184, height: 33, r: 7 },
    style: { fill: '#233142', stroke: '#718096', lineWidth: 1 }, onclick: toggleFit },
  { type: 'text', style: { x: 92, y: 17, text: chart.__shZoomChoice === 'follow' ? 'Full live range'
    : fittedMode || chart.__shZoomChoice === 'manual' || chart.__shWindowPinned ? 'Follow live' : 'Fit recorded activity',
    textAlign: 'center', textVerticalAlign: 'middle', fill: '#f2f6fa', fontSize: 12 }, onclick: toggleFit }] });
function toggleFit() {
  if (!data.length) return;
  chart.__shFitRecorded = ['manual','follow'].includes(chart.__shZoomChoice) || chart.__shWindowPinned
    ? false : !chart.__shFitRecorded;
  chart.__shZoomChoice = chart.__shFitRecorded ? 'fit' : 'full';
  chart.__shManualRange = null;
  chart.__shLiveWindowMs = null;
  chart.__shWindowPinned = false;
  chart.__shSelectedWindow = newestWindow;
  const bounds = chart.__shFitRecorded ? fitted : [start, stop];
  for (const index of [0, 1]) chart.dispatchAction({ type: 'dataZoom', dataZoomIndex: index,
    startValue: bounds[0], endValue: bounds[1] }, { silent: true });
  chart.dispatchAction({ type: 'downplay', seriesIndex: 0 }, { silent: true });
  chart.setOption({ graphic: [selectedGraphic(newestWindow), fitButton(chart.__shFitRecorded)],
    title: { subtext: modeText() },
    xAxis: { axisPointer: { value: newestWindow?.[1], status: newestWindow ? 'show' : 'hide' } } });
}
// Replace only our own listener; auto-refresh must not accumulate click handlers.
if (chart.__shWindowClick) chart.off('click', chart.__shWindowClick);
chart.__shWindowClick = params => {
  if (params.componentType !== 'series' || !Array.isArray(params.value)) return;
  chart.__shSelectedWindow = params.value;
  chart.__shWindowPinned = true;
  chart.setOption({ graphic: [selectedGraphic(params.value), fitButton(fitMode)],
    title: { subtext: modeText() }, xAxis: { axisPointer: { value: params.value[1], status: 'show' } } });
  chart.dispatchAction({ type: 'downplay', seriesIndex: 0 });
  chart.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: params.dataIndex });
};
chart.on('click', chart.__shWindowClick);
if (chart.__shZoomChanged) chart.off('datazoom', chart.__shZoomChanged);
chart.__shZoomChanged = () => {
  const zoom = chart.getOption?.().dataZoom?.[0];
  if (!Number.isFinite(zoom?.startValue) || !Number.isFinite(zoom?.endValue)) return;
  // Dragging/zooming at the latest edge means keep this window width and
  // slide it on refresh. Only an older historical range remains stationary.
  const follow = Math.abs(stop - zoom.endValue) <= 10000;
  chart.__shZoomChoice = follow ? 'follow' : 'manual';
  chart.__shLiveWindowMs = follow ? Math.max(step, zoom.endValue - zoom.startValue) : null;
  chart.__shManualRange = follow ? null : [zoom.startValue, zoom.endValue];
  chart.setOption({ graphic: [fitButton(false)], title: { subtext: modeText() } });
};
chart.on('datazoom', chart.__shZoomChanged);
const rich = {};
rooms.forEach((name, i) => {
  rich['icon' + i] = { height: 18, width: 18, backgroundColor: { image: icons[i] } };
  rich['name' + i] = { color: colors[i], fontSize: 13, fontWeight: 600, padding: [0, 0, 0, 6] };
});
return {
  animation: false,
  aria: { enabled: true, description: `${isLight ? 'Light threshold' : 'Motion'} history. Click a bar to keep its Singapore time window highlighted. Gaps are unknown.` },
  backgroundColor: { type: 'radial', x: 1, y: 0, r: 1.3,
    colorStops: [{ offset: 0, color: '#413626' }, { offset: 1, color: '#111d2a' }] },
  textStyle: { fontFamily: 'Inter, sans-serif' },
  title: { text: '__TITLE__', subtext: modeText(),
    left: 20, top: 14, textStyle: { color: '#f3f7fb', fontFamily: 'Inter, sans-serif', fontSize: 20, fontWeight: 600 },
    subtextStyle: { color: '#c4d2e0', fontSize: 12 } },
  grid: { left: 148, right: 26, top: 172, bottom: 88 },
  dataZoom: [{ id: 'state-inside', type: 'inside', xAxisIndex: 0, filterMode: 'weakFilter',
    rangeMode: ['value', 'value'], startValue: bounds[0], endValue: bounds[1],
    zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false },
  { id: 'state-slider', type: 'slider', xAxisIndex: 0, filterMode: 'weakFilter', bottom: 35, height: 14,
    rangeMode: ['value', 'value'], startValue: bounds[0], endValue: bounds[1],
    showDetail: false, showDataShadow: false, borderColor: '#4c6075', backgroundColor: '#182633',
    fillerColor: '#8ba7c02e', handleStyle: { color: '#bdd5eb' } }],
  tooltip: { trigger: 'item', triggerOn: 'mousemove|click', confine: true,
    backgroundColor: '#132338', borderColor: '#a8c1d9', padding: 12,
    textStyle: { color: '#f2f6fa', fontSize: 13 },
    formatter: params => {
      const [row, from, to, state] = params.value;
      return `<strong>${rooms[row]} · ${stateLabel(state)}</strong><br>Window start: ${dateTime.format(new Date(from))} SGT<br>Window end: ${dateTime.format(new Date(to))} SGT<br><span style="color:#c0cfdd">Aggregated window, not an exact event duration.</span>`;
    } },
  xAxis: { type: 'time', min: start || undefined, max: stop || undefined, splitNumber: 8,
    axisPointer: { show: true, type: 'line', snap: false, value: selected?.[1], status: selected ? 'show' : 'hide',
      lineStyle: { color: '#f4c36b', width: 1.5, type: 'dashed' },
      label: { show: true, color: '#fff', backgroundColor: '#8a5512', padding: [6, 8],
        formatter: params => `${dateTime.format(new Date(params.value))} SGT` } },
    axisLabel: { color: '#d3dfeb', fontSize: 12, margin: 12, hideOverlap: true, formatter: value => clock.format(new Date(value)) },
    axisLine: { lineStyle: { color: '#7a8b9f' } }, splitLine: { show: true, lineStyle: { color: '#ffffff12' } } },
  yAxis: { type: 'category', data: rooms, inverse: true,
    axisLabel: { rich, formatter: name => `{icon${rooms.indexOf(name)}|}{name${rooms.indexOf(name)}|${name}}`, margin: 16 },
    axisTick: { show: false }, axisLine: { show: false } },
  graphic: [selectedGraphic(selected), fitButton(fitMode),
    { type: 'text', left: 22, bottom: 8, style: {
      text: isLight ? 'Room color = above threshold     Gray = below threshold     Gap = unknown' : 'Room color = motion     Gray = clear     Gap = unknown',
      fill: '#d1dce8', fontSize: 12 } }],
  series: [{ type: 'custom', name: isLight ? 'Light threshold' : 'Motion', data, encode: { x: [1, 2], y: 0 },
    renderItem: (params, api) => {
      const row = api.value(0), fromTime = api.value(1), toTime = api.value(2);
      const from = api.coord([fromTime, row]), to = api.coord([toTime, row]);
      const height = Math.min(28, api.size([0, 1])[1] * .62);
      const shape = context.echarts.graphic.clipRectByRect({ x: from[0], y: from[1] - height / 2,
        width: to[0] - from[0], height }, params.coordSys);
      if (!shape) return null;
      const chosen = chart.__shSelectedWindow?.[0] === row && chart.__shSelectedWindow?.[1] === fromTime;
      const fill = api.value(3) ? { type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
        colorStops: [{ offset: 0, color: colors[row] + 'A6' }, { offset: 1, color: colors[row] }] } : '#526275';
      const children = [{ type: 'rect', shape, style: { fill, stroke: chosen ? '#fff' : 'transparent', lineWidth: chosen ? 2 : 0 },
        emphasis: { style: { stroke: '#fff', lineWidth: 2 } } }];
      if (shape.width > 110) children.push({ type: 'text', silent: true, style: {
        x: shape.x + shape.width / 2, y: shape.y + height / 2,
        text: `${clock.format(new Date(fromTime))}–${clock.format(new Date(toTime))}`,
        textAlign: 'center', textVerticalAlign: 'middle', fill: '#fff', fontSize: 11, fontWeight: 600 } });
      return { type: 'group', children };
    } }],
};
