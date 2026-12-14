const rooms = ['Kitchen', 'Bathroom', 'Bedroom', 'Living room'];
const colors = ['#F5A623', '#38BDF8', '#B39DDB', '#8DBF9B'];
const isLight = __IS_LIGHT__;
const values = field => Array.from(field?.values ?? []);
const frame = context.panel.data.series.find(s => s.fields.some(f => f.type === 'time'));
const time = values(frame?.fields.find(f => f.type === 'time'));
const start = Number(context.grafana.replaceVariables('${__from}'));
const stop = Number(context.grafana.replaceVariables('${__to}'));
const differences = time.slice(1).map((t, i) => t - time[i]).filter(x => x > 0);
const step = differences.length ? Math.min(...differences) : 60000;
const clock = new Intl.DateTimeFormat('en-SG', {
  timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const data = [];
rooms.forEach((room, row) => {
  const states = values(frame?.fields.find(f => f.name === room));
  states.forEach((state, i) => {
    if (state == null) return;
    const end = Math.min(time[i] + step, time[i + 1] ?? time[i] + step, stop || Infinity);
    if (end > time[i]) data.push([row, time[i], end, Number(state)]);
  });
});
return {
  animation: false,
  aria: { enabled: true, description: `${isLight ? 'Light threshold' : 'Motion'} history. Room color is positive, gray is negative, and gaps are unknown.` },
  backgroundColor: { type: 'radial', x: 1, y: 0, r: 1.3,
    colorStops: [{ offset: 0, color: '#3b3529' }, { offset: 1, color: '#141d27' }] },
  textStyle: { fontFamily: 'Inter, sans-serif' },
  title: { text: '__TITLE__', left: 14, top: 12, textStyle: { color: '#f3f7fb', fontFamily: 'Inter, sans-serif', fontSize: 16, fontWeight: 600 } },
  grid: { left: 100, right: 22, top: 46, bottom: 52 },
  tooltip: { trigger: 'item', confine: true, backgroundColor: '#182331', borderColor: '#526479',
    textStyle: { color: '#f2f6fa' },
    formatter: params => {
      const [row, from, to, state] = params.value;
      const label = isLight ? (state ? 'Above threshold' : 'Below threshold') : (state ? 'Motion detected' : 'Clear');
      return `${rooms[row]}<br>${clock.format(new Date(from))}–${clock.format(new Date(to))}<br>${label}`;
    } },
  xAxis: { type: 'time', min: start || undefined, max: stop || undefined, splitNumber: 8,
    axisLabel: { color: '#becbd9', fontSize: 10, hideOverlap: true, formatter: value => clock.format(new Date(value)) },
    axisLine: { lineStyle: { color: '#607083' } }, splitLine: { show: true, lineStyle: { color: '#ffffff0f' } } },
  yAxis: { type: 'category', data: rooms, inverse: true,
    axisLabel: { color: '#e1e8f0', fontSize: 12 }, axisTick: { show: false }, axisLine: { show: false } },
  graphic: [{ type: 'text', left: 18, bottom: 6, style: {
    text: isLight ? 'Room color = above threshold     Gray = below threshold     Gap = unknown' : 'Room color = motion     Gray = clear     Gap = unknown',
    fill: '#c6d2df', fontSize: 11 } }],
  series: [{ type: 'custom', data, encode: { x: [1, 2], y: 0 },
    renderItem: (params, api) => {
      const row = api.value(0);
      const from = api.coord([api.value(1), row]);
      const to = api.coord([api.value(2), row]);
      const height = Math.min(24, api.size([0, 1])[1] * .55);
      const shape = context.echarts.graphic.clipRectByRect({ x: from[0], y: from[1] - height / 2,
        width: to[0] - from[0], height }, params.coordSys);
      const fill = api.value(3) ? { type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
        colorStops: [{ offset: 0, color: colors[row] + 'A6' }, { offset: 1, color: colors[row] }] } : '#465363';
      return shape ? { type: 'rect', shape, style: { fill } } : null;
    } }],
};
