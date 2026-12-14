const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dashboard=JSON.parse(fs.readFileSync(path.join(__dirname,'../smart-home-dashboard.styled.json'),'utf8'));
for(const p of dashboard.panels.filter(p=>[101,102,103,104,120,121,130,140,141].includes(p.id))) {
  assert.notEqual(p.datasource.type,'mixed',`Panel ${p.id}: a never-ending Live query must not gate SQL first paint`);
  assert(p.targets.length && p.targets.every(t=>typeof t.rawSql==='string'),`Panel ${p.id}: finite SQL queries required`);
}
console.log('Loading: every sensor panel can finish its initial SQL query independently of Live.');
for(const p of dashboard.panels) {
  if([120,121,130,141].includes(p.id))assert(p.options.getOption.includes('homePanelTools'));
  else assert(!p.options.afterRender?.includes('homePanelTools'),`Panel ${p.id}: only histories need zoom controls`);
}
console.log('Scope: zoom/expand controls appear only on the four history charts.');
