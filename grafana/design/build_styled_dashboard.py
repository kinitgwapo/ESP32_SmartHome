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
HOME_FACTORY = (ROOT / 'live-data.js').read_text(encoding='utf-8')
LIVE_FACTORY = (ROOT / 'live-client.js').read_text(encoding='utf-8')
WIDGET_BINDING = (ROOT / 'live-widgets.js').read_text(encoding='utf-8')
DOOR_BINDING = (ROOT / 'door-widget.js').read_text(encoding='utf-8')
CHART_BINDING = (ROOT / 'live-chart.js').read_text(encoding='utf-8')
CHART_ZOOM = (ROOT / 'chart-zoom.js').read_text(encoding='utf-8')
STATE_BANDS = (ROOT / 'state-bands.js').read_text(encoding='utf-8')
PANEL_TOOLS = (ROOT / 'panel-tools.js').read_text(encoding='utf-8')
LIVE_INSTANCE = 'const live = globalThis.__bca152HomeLiveV1 ??= (' + LIVE_FACTORY + ')();\n'


def streaming(panel, room_ids):
    # Mixed buffers responses until completion. An endless Live query would
    # block SQL first paint; stream subscriptions must be outside this request.
    panel['datasource'] = {'type': 'influxdb', 'uid': 'ag6n7vyl2sbnka'}
    panel['targets'] = [t for t in panel['targets'] if 'rawSql' in t]
    panel['maxDataPoints'] = 1200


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
SELECT time, temperature, humidity, dht_valid FROM environment
WHERE {condition} AND time >= now() - INTERVAL '30 seconds' AND time <= now()
ORDER BY time DESC LIMIT 1
)
SELECT '{room}' AS room, MAX(time) AS time, MAX(temperature) AS temperature,
MAX(humidity) AS humidity, BOOL_AND(dht_valid) AS dht_valid,
(BOOL_AND(dht_valid) = false AND COUNT(temperature) + COUNT(humidity) = 1) AS dht_partial
FROM latest''')]
        content = f'''<div class="sh-room sh-room--{room}" data-home-room="{room}">
<div class="sh-room__head"><img class="sh-room__icon" src="{icon(symbol, color)}" alt="" />
<h2 class="sh-room__name">{name}</h2><span class="sh-room__fresh">{{{{freshLabel}}}}</span></div>
<div class="sh-room__values"><div class="sh-room__metric">
<div class="sh-room__number">{{{{temperatureText}}}}<span class="sh-room__unit">°C</span></div>
<div class="sh-room__label">Temperature</div></div><div class="sh-room__metric">
<div class="sh-room__number">{{{{humidityText}}}}<span class="sh-room__unit">%</span></div>
<div class="sh-room__label">Humidity</div></div></div></div>'''
        configure(panel, content)
        panel['options']['defaultContent'] = content.replace('{{freshLabel}}', 'Data unavailable').replace('{{temperatureText}}', '—').replace('{{humidityText}}', '—')
        for key in ['content', 'defaultContent']:
            panel['options'][key] = content.replace('{{temperatureText}}', '{{homeMetric data "'+room+'" "temperature"}}').replace(
                '{{humidityText}}', '{{homeMetric data "'+room+'" "humidity"}}').replace(
                '{{freshLabel}}', '{{homeFresh data "'+room+'"}}')
        panel['options']['renderMode'] = 'allData'
        panel['options']['helpers'] = 'const home = (' + HOME_FACTORY + ''')();
context.handlebars.registerHelper('homeMetric', (data,room,metric) => {
  return home.climate(home.latest(home.rows(data),room))[metric];
});
context.handlebars.registerHelper('homeFresh',(data,room) => {
  return home.climate(home.latest(home.rows(data),room)).label;
});'''
        streaming(panel, [room])
    elif panel['id'] == 140:
        # Limit each room independently so inactive rooms keep their last
        # timestamp without a full retention-period rank/sort every refresh.
        latest_lights = []
        for room, *_ in rooms:
            condition = "room IN ('livingroom','living_room')" if room == 'livingroom' else f"room = '{room}'"
            latest_lights.append(f'''SELECT '{room}' AS room, MAX(time) AS time,
MAX(light) AS light, MAX(light_raw) AS light_raw, BOOL_AND(light_valid) AS light_valid FROM (
SELECT time, light, light_raw, light_valid FROM environment WHERE {condition} AND time <= now()
ORDER BY time DESC LIMIT 1) AS last_sample''')
        panel['targets'] = [target('\nUNION ALL\n'.join(latest_lights))]
        content = '''<div class="sh-light sh-light-v2"><div class="sh-light-v2__head"><div><h2><img src="SUN_ICON" alt="" />Room light</h2><p>Photoresistor threshold · not lamp power</p></div><span class="sh-state-badge"><img src="CLOCK_ICON" alt="" />{{freshSummary data}}</span></div>
<table><thead><tr><th>Room</th><th>Latest state</th><th>Raw / 4095</th><th>Last sample · SGT</th></tr></thead><tbody>
{{#each (lightRows data)}}<tr><td><span class="sh-light__room" style="color:{{roomColor Room}}"><img src="{{roomIcon Room}}" alt="" />{{Room}}</span></td>
<td><span class="sh-state-badge">{{lookup this "Threshold state"}}</span></td><td>{{raw}}</td><td>{{sampleTime (lookup this "Last sample")}}</td></tr>{{/each}}
</tbody></table><p class="sh-light-v2__foot"><img src="INFO_ICON" alt="" />Readings expire after 30 seconds without a new sample.</p></div>'''.replace('SUN_ICON',icon('sun','#F5A623')).replace('CLOCK_ICON',icon('clock-3','#D4DFEB')).replace('INFO_ICON',icon('info','#D4DFEB'))
        configure(panel, content)
        panel['options']['renderMode'] = 'allData'
        panel['options']['helpers'] = '''const roomStyles = ROOM_STYLES;
context.handlebars.registerHelper('roomColor', room => roomStyles[room]?.color ?? '#e2e8f0');
context.handlebars.registerHelper('roomIcon', room => roomStyles[room]?.icon ?? '');
context.handlebars.registerHelper('freshSummary', rows => {
  const count = home.lightRows(home.rows(rows)).filter(row => ['Above threshold','Below threshold'].includes(row['Threshold state'])).length;
  return count ? `${count} of 4 rooms have fresh readings` : 'Waiting for fresh readings';
});
context.handlebars.registerHelper('sampleTime', value => {
  if (value == null) return 'No sample';
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return 'Unknown';
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const p = Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
});'''.replace('ROOM_STYLES', json.dumps({name: {'color': color, 'icon': icon(symbol, color)} for _, name, color, symbol in rooms}))
        panel['options']['helpers'] = 'const home = (' + HOME_FACTORY + ')();\n' + panel['options']['helpers'] + "\ncontext.handlebars.registerHelper('lightRows', data => home.lightRows(home.rows(data)));"
        streaming(panel, [r[0] for r in rooms])
    elif panel['id'] == 150:
        # A single record also works on older installations before buzzer fields exist.
        panel['targets'] = [target('''SELECT * FROM environment
WHERE room='livingroom' AND time > now()-INTERVAL '24 hours' AND time <= now()
ORDER BY time DESC LIMIT 1''')]
        content = f'''<div class="sh-door-v2"><div class="sh-door-v2__head"><h2><img src="{icon('lock-keyhole','#F5A623')}" alt="" />Door &amp; alerts</h2><span class="sh-alert-badge">Alert <span class="sh-alert-state">checking...</span></span></div>
<div class="sh-door-v2__body"><div class="sh-door-v2__device"><div class="sh-door-v2__hero"><span class="sh-door-v2__lock"><img src="{icon('lock-keyhole','#F5A623')}" alt="" /></span><h3 data-door-state>No fresh servo report</h3></div><p class="sh-door-v2__pending" data-door-connection>Waiting for S3</p><p data-door-sample>Waiting for living-room telemetry</p></div>
<div class="sh-door-v2__rule"><span>Temperature alert</span><strong>Above 35&deg;C</strong><span>for 1 minute</span><p class="sh-alert-note">Checking rule status...</p></div></div>
<div class="sh-door-control"><button type="button" data-door-unlock disabled>Unlock for 5 seconds</button><p data-door-feedback role="status" aria-live="polite">Checking operator access...</p></div>
<div class="sh-alarm-demo" data-door-demo>
<div class="sh-alarm-top"><strong>Temperature simulation</strong><span data-door-alarm role="status">Checking S3</span></div>
<div class="sh-alarm-actions"><select aria-label="Simulated room" data-door-room>
<option value="kitchen">Kitchen</option><option value="bathroom">Bathroom</option>
<option value="bedroom">Bedroom</option><option value="livingroom">Living room</option>
</select><button type="button" data-door-test disabled>Simulate 36 °C</button></div>
<p data-door-demo-note aria-live="polite">Three short beeps. Sensor readings stay live.</p>
</div>
<div class="sh-door-v2__foot"><span><img src="{icon('info','#C9DBEE')}" alt="" />PWM target reported by S3; physical position is not measured.</span><a href="/alerting/grafana/bca152-high-temperature/view">Alert rule<img src="{icon('arrow-up-right','#E3EDF7')}" alt="" /></a></div></div>'''
        script = LIVE_INSTANCE + 'const home = (' + HOME_FACTORY + ')();\nreturn (' + DOOR_BINDING + ')(context,live,home);'
        configure(panel, content, script)
        panel['options']['styles'] += (ROOT / 'alarm.css').read_text(encoding='utf-8')
        panel['description'] = 'Fresh S3 servo target and MQTT subscription status. Admin-only manual UNLOCK; auto-return after five seconds. Rendering never sends commands. Physical position is not measured.'

light_panel = next((p for row in dashboard['panels'] for p in row.get('panels',[]) if p['id']==141),None)
if light_panel:
    dashboard['panels'] = [p for p in dashboard['panels'] if p['id'] != 160] + [light_panel]
layout = {100:(0,0,24,3),101:(0,3,6,4),102:(6,3,6,4),103:(12,3,6,4),104:(18,3,6,4),
          120:(0,7,12,10),121:(12,7,12,10),130:(0,17,24,11),140:(0,28,14,16),150:(14,28,10,16),
          141:(0,44,24,11)}
def compact(panels):
    for panel in panels:
        if panel['id'] in layout:
            x,y,w,h = layout[panel['id']]
            panel['gridPos'] = {'x':x,'y':y,'w':w,'h':h}
        compact(panel.get('panels', []))
compact(dashboard['panels'])

dashboard['description'] = 'Approved room-gradient design with Lucide icons and real InfluxDB readings. Business Text is required for custom layouts.'
dashboard['time'] = {'from': 'now-15m', 'to': 'now'}
dashboard['refresh'] = '5s'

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
            panel['options']['getOption'] = panel['options']['getOption'].replace('__ROOM_ICONS__', json.dumps([icon(symbol,color) for _,_,color,symbol in rooms]))
            panel['options']['getOption'] = panel['options']['getOption'].replace('__HOME_DATA__', HOME_FACTORY)
            panel['options']['getOption'] = panel['options']['getOption'].replace('__CHART_ZOOM__', CHART_ZOOM)
            panel['options']['getOption'] = panel['options']['getOption'].replace('__STATE_BANDS__', STATE_BANDS)
            panel['title'] = ''
            streaming(panel, [r[0] for r in rooms])
            panel['interval'] = '1s'
        charts(panel.get('panels', []))

charts(dashboard['panels'])

for panel in dashboard['panels']:
    if panel['id'] in [101, 102, 103, 104, 140]:
        panel['options']['afterRender'] = LIVE_INSTANCE + 'const home = (' + HOME_FACTORY + ')();\nreturn (' + WIDGET_BINDING + ')(context,live,home);'
    elif panel['id'] in [120, 121, 130, 141]:
        render = panel['options']['getOption']
        panel['options']['getOption'] = LIVE_INSTANCE + 'const render = context => {\n' + render + '\n};\nreturn (' + CHART_BINDING + ')(context,render,live,(' + PANEL_TOOLS + '),' + str(panel['id']) + ');'
destination.write_text(json.dumps(dashboard, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print('Prepared', destination, 'with', sum(p['type'] == PLUGIN for p in dashboard['panels']), 'custom panels.')
