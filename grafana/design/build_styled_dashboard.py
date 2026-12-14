"""Build the approved design without publishing or including any credentials."""
import base64
import copy
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).parent
source = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'smart-home-dashboard.json'
destination = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT.parent / 'smart-home-dashboard.styled.json'
dashboard = copy.deepcopy(json.loads(source.read_text(encoding='utf-8')))
css = (ROOT / 'dashboard.css').read_text(encoding='utf-8')
icons = json.loads((ROOT / 'lucide-icons.json').read_text(encoding='utf-8'))
PLUGIN = 'marcusolsson-dynamictext-panel'


def icon(name, color):
    svg = icons[name].replace('currentColor', color)
    return 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()


def configure(panel, content, after_render=''):
    panel['type'] = PLUGIN
    panel['title'] = ''
    panel['transparent'] = False
    panel['fieldConfig'] = {'defaults': {}, 'overrides': []}
    panel['options'] = {
        'content': content, 'defaultContent': content, 'renderMode': 'everyRow',
        'editor': {'format': 'auto', 'language': 'html'},
        'editors': ['default', 'styles', 'afterRender'], 'styles': css,
        'helpers': '', 'afterRender': after_render, 'status': '',
        'externalStyles': [], 'contentPartials': [], 'wrap': False,
    }


def target(sql):
    return {'refId': 'A', 'datasource': {'type': 'influxdb', 'uid': 'ag6n7vyl2sbnka'},
            'rawQuery': True, 'rawSql': sql, 'format': 'table', 'editorMode': 'code', 'dataset': 'iox'}


rooms = [
    ('kitchen', 'Kitchen', '#F5A623', 'cooking-pot'),
    ('bathroom', 'Bathroom', '#38BDF8', 'shower-head'),
    ('bedroom', 'Bedroom', '#B39DDB', 'bed-double'),
    ('livingroom', 'Living room', '#8DBF9B', 'sofa'),
]
theme_script = '''// Styling is dashboard-scoped; no server settings or credentials are touched.
const styleId = 'bca152-room-dashboard-theme';
let style = document.getElementById(styleId);
if (!style) { style = document.createElement('style'); style.id = styleId; document.head.appendChild(style); }
style.textContent = CSS_SOURCE;
'''.replace('CSS_SOURCE', json.dumps(css))

for panel in dashboard['panels']:
    if panel['id'] == 100:
        content = '<div class="sh-brand"><h1>Smart Home Monitoring</h1><p>Four rooms · sensor readings and prototype door control</p></div>'
        panel['targets'] = [target('SELECT 1 AS ready')]
        panel['gridPos']['h'] = 3
        configure(panel, content, theme_script)
    elif panel['id'] in [101, 102, 103, 104]:
        panel['gridPos']['h'] = 4
        room, name, color, symbol = rooms[panel['id'] - 101]
        condition = "room IN ('livingroom','living_room')" if room == 'livingroom' else "room = '" + room + "'"
        panel['targets'] = [target(f'''WITH latest AS (
SELECT time, temperature, humidity FROM environment
WHERE {condition} AND time <= now() ORDER BY time DESC LIMIT 1
)
SELECT COALESCE(CAST(ROUND(MAX(CASE WHEN time >= now() - INTERVAL '30 seconds'
THEN temperature END),1) AS VARCHAR),'—') AS "temperatureText",
COALESCE(CAST(ROUND(MAX(CASE WHEN time >= now() - INTERVAL '30 seconds'
THEN humidity END),1) AS VARCHAR),'—') AS "humidityText",
CASE WHEN MAX(time) >= now() - INTERVAL '30 seconds'
THEN 'Receiving data' ELSE 'No recent data' END AS "freshLabel"
FROM latest''')]
        content = f'''<div class="sh-room sh-room--{room}">
<div class="sh-room__head"><img class="sh-room__icon" src="{icon(symbol, color)}" alt="" />
<h2 class="sh-room__name">{name}</h2><span class="sh-room__fresh">{{{{freshLabel}}}}</span></div>
<div class="sh-room__values"><div class="sh-room__metric">
<div class="sh-room__number">{{{{temperatureText}}}}<span class="sh-room__unit">°C</span></div>
<div class="sh-room__label">Temperature</div></div><div class="sh-room__metric">
<div class="sh-room__number">{{{{humidityText}}}}<span class="sh-room__unit">%</span></div>
<div class="sh-room__label">Humidity</div></div></div></div>'''
        configure(panel, content)
        panel['options']['defaultContent'] = content.replace('{{freshLabel}}', 'Data unavailable').replace('{{temperatureText}}', '—').replace('{{humidityText}}', '—')
    elif panel['id'] == 140:
        content = '''<div class="sh-light"><div class="sh-light__head"><h2>Room light</h2><span>Photoresistor threshold, not lamp power</span></div>
<table><thead><tr><th>Room</th><th>Threshold state</th><th>Last sample · SGT</th></tr></thead><tbody>
{{#each data}}<tr><td><span class="sh-light__room" style="color:{{roomColor Room}}"><img src="{{roomIcon Room}}" alt="" />{{Room}}</span></td>
<td>{{lookup this "Threshold state"}}</td><td>{{sampleTime (lookup this "Last sample")}}</td></tr>{{/each}}
</tbody></table></div>'''
        configure(panel, content)
        panel['options']['renderMode'] = 'allRows'
        panel['options']['helpers'] = '''const roomStyles = ROOM_STYLES;
context.handlebars.registerHelper('roomColor', room => roomStyles[room]?.color ?? '#e2e8f0');
context.handlebars.registerHelper('roomIcon', room => roomStyles[room]?.icon ?? '');
context.handlebars.registerHelper('sampleTime', value => {
  if (value == null) return 'No sample';
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return 'Unknown';
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const p = Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
});'''.replace('ROOM_STYLES', json.dumps({name: {'color': color, 'icon': icon(symbol, color)} for _, name, color, symbol in rooms}))
    elif panel['id'] == 150:
        panel['targets'] = [target('SELECT 1 AS ready')]
        content = f'''<div class="sh-door"><h2 class="sh-door__title">
<img src="{icon('lock-keyhole', '#F5A623')}" alt="" />Door and alerts</h2>
<div class="sh-door__line"><img src="{icon('clock-3', '#C9DBEE')}" alt="" />
<span><strong>Door telemetry:</strong> awaiting device test</span></div>
<div class="sh-door__line"><img src="{icon('clock-3', '#F5A623')}" alt="" />
<span><strong>High-temperature rule:</strong> <span class="sh-alert-state">checking status…</span></span></div>
<p class="sh-door__trigger">Trigger: &gt;35°C for 1 minute</p>
<a class="sh-door__link" href="/alerting/list">View current alert rules</a>
<p class="sh-door__note">Live readings expire after 30 seconds without new data.</p></div>'''
        script = '''// Read the current rule state using the viewer's existing Grafana session.
const state = context.element.querySelector('.sh-alert-state');
fetch('/api/v1/provisioning/alert-rules/bca152-high-temperature', {credentials: 'same-origin'})
  .then(response => { if (!response.ok) throw new Error('Status unavailable'); return response.json(); })
  .then(rule => { if (state && state.isConnected) state.textContent = rule.isPaused ? 'Paused' : 'Enabled'; })
  .catch(() => { if (state && state.isConnected) state.textContent = 'Open alert rules to check'; });'''
        configure(panel, content, script)
        panel['description'] = 'Current alert pause state is read from Grafana. No commands or notifications are sent.'

layout = {100:(0,0,24,3),101:(0,3,6,4),102:(6,3,6,4),103:(12,3,6,4),104:(18,3,6,4),
          120:(0,7,12,8),121:(12,7,12,8),130:(0,15,24,6),140:(0,21,16,7),150:(16,21,8,7),
          160:(0,28,24,1),141:(0,29,24,6)}
def compact(panels):
    for panel in panels:
        if panel['id'] in layout:
            x,y,w,h = layout[panel['id']]
            panel['gridPos'] = {'x':x,'y':y,'w':w,'h':h}
        compact(panel.get('panels', []))
compact(dashboard['panels'])

dashboard['description'] = 'Approved room-gradient design with Lucide icons and real InfluxDB readings. Business Text is required for custom layouts.'

def charts(panels):
    for panel in panels:
        if panel['id'] in [120, 121, 130, 141]:
            panel['type'] = 'volkovlabs-echarts-panel'
            if panel['id'] in [120, 121]:
                code = (ROOT / 'climate-chart.js').read_text(encoding='utf-8').replace('__UNIT__', '%' if panel['id'] == 121 else '°C')
            else:
                code = (ROOT / 'state-chart.js').read_text(encoding='utf-8').replace('__IS_LIGHT__', 'true' if panel['id'] == 141 else 'false')
            panel['options'] = {'getOption': code, 'renderer': 'canvas',
                'themeEditor': {'name': 'default', 'config': '{}'},
                'editor': {'format': 'auto'}, 'map': 'none',
                'visualEditor': {'dataset': [], 'series': [], 'code': ''}}
            titles = {120:'Temperature history',121:'Humidity history',130:'Motion history',141:'Light threshold history'}
            panel['options']['getOption'] = panel['options']['getOption'].replace('__TITLE__', titles[panel['id']])
            panel['title'] = ''
        charts(panel.get('panels', []))

charts(dashboard['panels'])
destination.write_text(json.dumps(dashboard, indent=2) + '\n', encoding='utf-8')
print('Prepared', destination, 'with', sum(p['type'] == PLUGIN for p in dashboard['panels']), 'custom panels.')
