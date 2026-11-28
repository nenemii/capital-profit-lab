import { createReportCSV } from './report.mjs';
import { defaults, solve, evaluate, scenarios } from './model.mjs';

const icons = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5h7m-3.5-3.5v7"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
  spark: '<path d="m13 2-9 12h7l-1 8 10-12h-8z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  warn: '<path d="m10.3 4-8 14a1.8 1.8 0 0 0 1.6 2.6h16.2a1.8 1.8 0 0 0 1.6-2.6l-8-14a2 2 0 0 0-3.4 0zM12 9v5m0 3h.01"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M17 11h4v5h-4a2.5 2.5 0 0 1 0-5M5 5V3h13"/>',
  chart: '<path d="M3 3v18h18M7 16v-4m5 4V7m5 9v-6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.info}</svg>`;
const $ = s => document.querySelector(s);
const fmt = (n, digits = 2) => Number.isFinite(n) ? n.toLocaleString('zh-CN', {minimumFractionDigits:digits, maximumFractionDigits:digits}) : '—';
const pct = n => fmt(n * 100, 1) + '%';
const compact = n => Math.abs(n) >= 10000 ? fmt(n/10000, 2) + '亿' : fmt(n, 0) + '万';
const signed = n => (n > 0 ? '+' : '') + fmt(n);
const storageKey = 'capital-lab:parameters:v1';
let state = { ...defaults }, activeTab = 'goal', activeView = 'calculator', selectedTarget = 1000;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.version === 1) for (const k of Object.keys(defaults))
    if (typeof saved.parameters[k] === 'number' && Number.isFinite(saved.parameters[k]) || saved.parameters[k] === null && defaults[k] === null) state[k] = saved.parameters[k];
} catch { /* A fresh session starts from the displayed example. */ }

function field(key, label, { unit = '万元', help = '', percent = false, presets = null, nullable = false, step = 'any' } = {}) {
  const value = state[key] === null ? '' : Number((state[key] * (percent ? 100 : 1)).toFixed(8));
  const choices = presets ? `<div class="presets">${presets.map(([v,t])=>`<button type="button" data-preset="${key}" data-value="${v}" class="${state[key]===v?'selected':''}" aria-pressed="${state[key]===v}">${t}</button>`).join('')}</div>` : '';
  return `<div class="field"><label for="input-${key}">${label}${nullable?'<small>独立输入</small>':''}</label><div class="input-wrap"><input id="input-${key}" type="number" inputmode="decimal" min="0" step="${step}" data-field="${key}" data-percent="${percent}" value="${value}" ${nullable?'placeholder="填写时点余额"':''} aria-describedby="help-${key} error-${key}"><span class="input-unit">${unit}</span></div>${choices}<div class="help" id="help-${key}">${help}</div><div class="field-error" id="error-${key}" hidden></div></div>`;
}
const row = (a,b) => `<div class="field-row">${a}${b}</div>`;
const rateField = (key,label,help='')=>field(key,label,{percent:true,unit:'%',help});
const divider = title => `<div class="divider"></div><h3 class="group-title">${icon('wallet')}${title}</h3>`;

function renderParameters() {
  const sections = {
    goal: () => field('capital','注册资本',{help:'第一版暂按全部实缴计入自有资金，可另填其他自有资金。',presets:[[20000,'2亿'],[25000,'2.5亿'],[30000,'3亿'],[35000,'3.5亿'],[40000,'4亿']]}) +
      field('target','年度目标利润',{help:'暂按税前利润总额测算。',presets:[[1000,'1000万'],[1500,'1500万'],[2000,'2000万'],[2500,'2500万']]}) +
      field('leverageLimit','资产负债率上限',{percent:true,unit:'%',help:'作为独立时点约束，不按上限自动增加融资。',presets:[[.7,'70%'],[.75,'75%'],[.8,'80%']]}) +
      divider('自有资金补充') + field('extraEquity','其他自有资金',{help:'仅填净资产性质的补充资金。原表额外5000万元尚待确认，默认不计入。'}) +
      '<div class="inline-note">内部、外部债权及融资手动配置，自营业务日均规模由目标利润倒算。</div>',
    funding: () => '<div class="inline-note">票据和贷款按实际需求分别填写日均融资规模，不锁定比例。</div><div style="height:18px"></div>' +
      field('bills','票据融资日均规模') + field('loans','贷款日均规模') +
      row(rateField('billRate','票据综合年成本'),rateField('loanRate','贷款年成本')) +
      divider('开票配套保证金') + row(rateField('marginRatio','保证金比例'),rateField('marginRate','保证金年利率')) +
      '<div class="inline-note">保证金按票据日均规模计提，占用资金并计息；不包含独立大额存单业务。</div>',
    business: () => '<h3 class="group-title">'+icon('chart')+'自营业务 · 规模自动倒算</h3>' +
      row(rateField('selfRate','含税年化收益率'),field('selfTurns','年周转次数',{unit:'次'})) +
      divider('内部债权') + field('internal','内部债权日均规模') +
      row(rateField('internalRate','含税年化收益率'),field('internalTurns','年周转次数',{unit:'次'})) +
      divider('外部债权') + field('external','外部债权日均规模') +
      row(rateField('externalRate','含税年化收益率'),field('externalTurns','年周转次数',{unit:'次'})) +
      '<div class="inline-note">收益率暂按年化口径。周转次数用于计算全年业务量及印花税，不再重复放大年收益。</div>',
    cost: () => row(field('staff','年度人工成本'),field('otherCost','年度其他费用')) +
      rateField('stampRate','印花税综合测算系数','沿用原表0.06%，按业务日均规模 × 年周转次数计算，仅作可调测算参数。') +
      field('taxDivisor','含税收益折算系数',{unit:'倍',help:'沿用原表1.13，暂统一用于三类业务收益；不代表已核实的各业务税务处理。'}) +
      divider('备付资金与其他占用') + row(field('reserve','日常备付资金'),rateField('reserveRate','备付资金年利率')) +
      field('occupied','其他资金占用') + rateField('idleRate','剩余资金年收益率','资金有结余时计息，默认0%；资金缺口不计收益。') +
      '<div class="inline-note">运输仓储费暂视为已在业务收益率中扣除，避免重复列支。</div>',
  };
  $('#parameterBody').innerHTML = sections[activeTab]();
  $('#parameterBody').setAttribute('aria-labelledby','tab-'+activeTab);
  document.querySelectorAll('[data-input-tab]').forEach(el=>el.setAttribute('aria-selected',String(el.dataset.inputTab===activeTab)));
  showErrors(solve(state));
}

function showErrors(r) {
  document.querySelectorAll('[data-field]').forEach(input=>{
    const e = r.errors?.find(x=>x.key===input.dataset.field);
    input.setAttribute('aria-invalid',String(!!e));
    const label = $('#error-'+input.dataset.field);
    if (label) { label.hidden = !e; label.textContent = e?.message || ''; }
  });
}

function profitChart(r) {
  const W=620,H=225,L=62,R=25,T=26,B=43;
  const xmax = Math.max(r.self * 1.5, r.capacity * 1.25, 10000);
  const points = [0, Math.max(0,r.capacity), r.self, xmax].filter(x=>x<=xmax).sort((a,b)=>a-b);
  const ys = [...points.map(x=>evaluate(state,x).profit), state.target, 0];
  let ymin=Math.min(...ys),ymax=Math.max(...ys); const span=Math.max(ymax-ymin,100); ymin-=span*.12; ymax+=span*.17;
  const x=v=>L+v/xmax*(W-L-R),y=v=>H-B-(v-ymin)/(ymax-ymin)*(H-T-B);
  const path=points.map((v,i)=>`${i?'L':'M'}${x(v).toFixed(2)},${y(evaluate(state,v).profit).toFixed(2)}`).join(' ');
  const grids = Array.from({length:4},(_,i)=>{const v=ymin+(ymax-ymin)*i/3;return `<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e9eff2" stroke-dasharray="3 5"/><text x="${L-12}" y="${y(v)+4}" text-anchor="end" fill="#93a4af" font-size="10">${fmt(v,0)}</text>`}).join('');
  const ticks = [0,.25,.5,.75,1].map(t=>`<text x="${x(xmax*t)}" y="${H-19}" text-anchor="middle" fill="#93a4af" font-size="10">${fmt(xmax*t/10000,1)}</text>`).join('');
  const targetY=y(state.target), pointX=x(r.self), pointY=y(r.profit);
  const labelX=Math.min(Math.max(pointX,113),W-105);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="自营日均规模与年度利润关系。达到目标利润${fmt(state.target)}万元，需要自营日均规模${fmt(r.self)}万元。"><defs><linearGradient id="curveFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#39a88b" stop-opacity=".13"/><stop offset="1" stop-color="#39a88b" stop-opacity="0"/></linearGradient></defs>${grids}<path d="${path} L${x(xmax)},${H-B} L${L},${H-B}Z" fill="url(#curveFade)"/><line x1="${L}" x2="${W-R}" y1="${targetY}" y2="${targetY}" stroke="#d8b273" stroke-dasharray="5 5"/><text x="${W-R-4}" y="${targetY-8}" text-anchor="end" fill="#b18e58" font-size="10">目标 ${fmt(state.target,0)}万</text><path d="${path}" fill="none" stroke="#329e84" stroke-width="2.5"/><line x1="${pointX}" x2="${pointX}" y1="${pointY}" y2="${H-B}" stroke="#99cbbd" stroke-dasharray="3 5"/><circle cx="${pointX}" cy="${pointY}" r="8" fill="#319a7f" fill-opacity=".13"/><circle cx="${pointX}" cy="${pointY}" r="4" fill="#fff" stroke="#25957a" stroke-width="2.5"/><rect x="${labelX-75}" y="${Math.max(1,pointY-38)}" width="150" height="25" rx="5" fill="#eff7f4"/><text x="${labelX}" y="${Math.max(1,pointY-38)+17}" text-anchor="middle" fill="#38836f" font-size="10">所需规模 ${fmt(r.self/10000,2)}亿元</text>${ticks}<text x="${W-R}" y="${H-1}" text-anchor="end" fill="#a1afb8" font-size="9">自营日均规模 / 亿元</text></svg>`;
}

function bridge(r) {
  const data=[['业务收益',r.businessIncome],['存放收益',r.depositIncome],['融资成本',-r.financingCost],['运营费用',-r.fixedCost-r.stamp],['利润总额',r.profit]];
  let total=0;const bars=data.map(([name,v],i)=>{const start=i===4?0:total;total=i===4?v:total+v;return {name,v,start,end:total,i};});
  const vals=[0,...bars.flatMap(b=>[b.start,b.end])];let lo=Math.min(...vals),hi=Math.max(...vals);const pad=Math.max(hi-lo,100)*.22;lo-=pad*.35;hi+=pad;
  const y=v=>158-(v-lo)/(hi-lo)*133;
  return `<svg viewBox="0 0 350 200" role="img" aria-label="年度利润构成：业务收益${fmt(r.businessIncome)}，存放收益${fmt(r.depositIncome)}，融资成本${fmt(r.financingCost)}，运营费用含印花税${fmt(r.fixedCost+r.stamp)}，利润${fmt(r.profit)}万元。"><line x1="14" x2="337" y1="${y(0)}" y2="${y(0)}" stroke="#e8eef1"/>${bars.map(b=>{const x=21+b.i*65;const h=Math.max(2,Math.abs(y(b.start)-y(b.end)));const top=Math.min(y(b.start),y(b.end));const color=b.i===4?'#234a60':b.v>=0?'#6eb9a1':'#d4aa7b';return `<rect x="${x}" y="${top}" width="43" height="${h}" rx="3" fill="${color}"/><text x="${x+21.5}" y="${top-8}" text-anchor="middle" fill="#758d9c" font-size="10">${b.i===4?fmt(b.v,0):(b.v>=0?'+':'−')+fmt(Math.abs(b.v),0)}</text><text x="${x+21.5}" y="183" text-anchor="middle" fill="#8298a5" font-size="9">${b.name}</text>${b.i<3?`<line x1="${x+43}" x2="${x+65}" y1="${y(b.end)}" y2="${y(b.end)}" stroke="#cddae1" stroke-dasharray="2 3"/>`:''}`;}).join('')}</svg>`;
}

function balance(r) {
  const src=[['自有资金',state.capital+state.extraEquity,'#214b61'],['票据',state.bills,'#559eae'],['贷款',state.loans,'#92c8bb']];
  const use=[['自营业务',r.self,'#315d73'],['债权业务',state.internal+state.external,'#68a7a8'],['保证金',r.margin,'#a1cbbb'],['备付及占用',state.reserve+state.occupied,'#d5b78c']];
  const used=r.fixedUse+r.self,denom=Math.max(r.source,used,1);
  const bar=a=>a.map(([label,v,c])=>`<span style="width:${v/denom*100}%;background:${c}" title="${label} ${fmt(v)}万元"></span>`).join('');
  return `<div class="balance-body"><div class="bar-row"><div class="bar-title"><span>资金来源</span><strong>${fmt(r.source,0)}</strong></div><div class="stack-bar">${bar(src)}</div></div><div class="bar-row"><div class="bar-title"><span>资金占用</span><strong>${fmt(used,0)}</strong></div><div class="stack-bar">${bar(use)}</div></div><div class="balance-legend">${use.map(([l,v,c])=>`<span><i class="legend-dot" style="background:${c}"></i>${l}</span>`).join('')}</div><div class="balance-total ${r.fundingOK?'':'warning'}"><span>${r.fundingOK?'剩余可用资金':'待补资金缺口'}</span><strong>${fmt(Math.abs(r.cash))} 万</strong></div></div>`;
}

function status(r) {
  if(!r.fundingOK) return `<div class="status-band"><span>${icon('warn')}</span><div><strong>达到目标尚缺 ${fmt(-r.cash)} 万元资金</strong><p>当前融资配置无法支撑所需规模。请调整融资后重新测算，新增融资成本尚未计入。</p></div><a href="#" data-switch-tab="funding">调整融资</a></div>`;
  if(r.leverageOK===false) return `<div class="status-band bad">${icon('warn')}<div><strong>日均资金充足，时点负债率超过上限</strong><p>时点负债率${pct(r.pointRatio)}，高于${pct(state.leverageLimit)}上限。需要调整考核时点资产负债。</p></div></div>`;
  if(r.leverageOK===true) return `<div class="status-band good">${icon('check')}<div><strong>当前方案通过资金与时点负债率校验</strong><p>目标利润已覆盖，日均资金结余${fmt(r.cash)}万元，时点负债率${pct(r.pointRatio)}。</p></div></div>`;
  return `<div class="status-band good">${icon('check')}<div><strong>日均资金可支撑目标，时点负债率待校验</strong><p>当前资金结余${fmt(r.cash)}万元。填写下方时点资产负债后，可完成上限检查。</p></div></div>`;
}

function pointMarkup(r) {
  let display='待填写', note='填写独立的考核时点数据',meter='';
  if(r.pointComplete){display=pct(r.pointRatio);note=r.leverageOK?'未超过负债率上限':'超过负债率上限';meter=`<div class="ratio-track"><span style="width:${Math.min(100,r.pointRatio*100)}%;background:${r.leverageOK?'#4caa92':'#c47c64'}"></span><i class="ratio-limit" style="left:${state.leverageLimit*100}%" title="上限${pct(state.leverageLimit)}"></i></div>`;}
  return `<div class="panel point-panel"><div class="panel-heading"><h2>时点负债率校验</h2><span class="subtle-tag">上限 ${pct(state.leverageLimit)}</span></div><div class="chart-subtitle">与日均规模分开填写，可使用年末或其他考核时点。</div><div class="point-content"><div class="point-inputs">${field('pointAssets','时点总资产',{nullable:true})}${field('pointDebt','时点总负债',{nullable:true})}</div><div class="point-status"><strong style="color:${r.leverageOK===false?'#b46b55':'#385e71'}">${display}</strong>${meter}<span>${note}${r.pointComplete?' · 按现有资产计算的负债额度余量 '+fmt(r.pointHeadroom)+'万':''}</span></div></div></div>`;
}

function renderResults() {
  const r=solve(state);showErrors(r);
  if(!r.ok){
    $('#resultsColumn').innerHTML=`<section class="panel empty-state">${icon('warn')}<h2>${r.reason==='input'?'请补全有效的测算参数':'当前收益条件无法通过增加自营规模达到目标'}</h2><p>${r.reason==='input'?'请检查标红字段；未填写的数据不会按零计算。':'自营业务的边际净收益不足。请调整收益率、周转次数或费用系数。'}</p></section>`;
    if(r.errors?.length && r.errors.every(x=>x.key==='pointAssets'||x.key==='pointDebt')) $('#resultsColumn').insertAdjacentHTML('beforeend',pointMarkup({pointComplete:false}));
    showErrors(r);
    $('#exportBtn').disabled=true; return;
  }
  $('#exportBtn').disabled=false;
  const tableRows=[['自营业务收益',r.selfIncome,'日均规模 × 含税年化收益率 ÷ 折算系数'],['内部债权收益',r.internalIncome,'手动配置内部债权'],['外部债权收益',r.externalIncome,'手动配置外部债权'],['保证金及资金存放收益',r.depositIncome,'保证金、备付及剩余资金利息'],['票据融资成本',-r.billCost,'含手续费综合年成本'],['贷款融资成本',-r.loanCost,'贷款日均规模 × 年成本'],['人工及其他费用',-r.fixedCost,'固定年度费用'],['印花税',-r.stamp,'全年周转业务量 × 综合测算系数']];
  $('#resultsColumn').innerHTML=`<div class="kpi-grid"><div class="kpi primary-kpi"><div class="kpi-label">所需自营业务日均规模</div><div class="kpi-number" data-result="self">${fmt(r.self)}<small>万元</small></div><div class="kpi-desc">约 <strong>${fmt(r.self/10000)} 亿元</strong> · ${r.self===0?'现有其他收益已覆盖目标':'按年度目标利润倒算'}</div></div><div class="kpi"><div class="kpi-label">自营全年周转业务量</div><div class="kpi-number">${fmt(r.selfTurnover/10000)}<small>亿元</small></div><div class="kpi-desc">日均规模 × 年周转 ${fmt(state.selfTurns,1)} 次</div></div><div class="kpi"><div class="kpi-label">测算年度利润总额</div><div class="kpi-number" data-result="profit">${fmt(r.profit)}<small>万元</small></div><div class="kpi-desc">目标 ${fmt(state.target,0)} 万元 · 税前口径</div><span class="kpi-mini">${r.self===0 && r.profit>state.target+1e-6?'现有收益已覆盖':'目标利润倒算值'}</span></div></div>${status(r)}<section class="panel chart-panel"><div class="panel-heading"><h2>业务规模与利润</h2><span class="subtle-tag">年度利润 / 万元</span></div><div class="chart-subtitle">在当前融资与收益条件下，查看自营规模变化的利润影响</div><div class="chart">${profitChart(r)}</div><div class="chart-legend"><span><i class="legend-dot" style="background:#329e84"></i>测算年度利润</span><span><i class="legend-dot" style="background:#d8b273"></i>目标利润</span><span>曲线不代表相应规模均有充足资金</span></div></section><div class="chart-grid"><section class="panel"><div class="panel-heading"><h2>利润构成</h2><span class="subtle-tag">万元</span></div><div class="chart">${bridge(r)}</div></section><section class="panel"><div class="panel-heading"><h2>日均资金平衡</h2><span class="subtle-tag">万元</span></div>${balance(r)}</section></div><div id="pointSlot"></div><section class="panel detail-panel"><div class="panel-heading"><h2>收益与成本明细</h2><span class="subtle-tag">年度 / 万元</span></div><div class="table-scroll"><table><thead><tr><th>项目</th><th>收益 / 成本</th></tr></thead><tbody>${tableRows.map(([l,v,h])=>`<tr><td title="${h}">${l}</td><td class="${v>=0?'positive':'negative'}">${signed(v)}</td></tr>`).join('')}<tr class="summary-row"><td>利润总额</td><td>${fmt(r.profit)}</td></tr></tbody></table></div><div class="detail-caption">资金可支撑的最高年度利润：${r.maxFunded===null?'固定资金占用已超过资金来源':fmt(r.maxFunded)+' 万元'}；融资配置不变。</div></section>`;
  $('#pointSlot').outerHTML=pointMarkup(r);
  hydrateIcons();showErrors(r);
}

function updatePointStatus(r){
  const old=$('.point-status');
  const temp=document.createElement('div');temp.innerHTML=pointMarkup(r);
  if(old) old.replaceWith(temp.querySelector('.point-status'));
}

function scenarioState(r){
  if(!r.ok)return {cls:'over',label:'参数需调整'};
  if(!r.fundingOK)return {cls:'short',label:'缺口 '+compact(-r.cash)};
  if(r.leverageOK===false)return {cls:'over',label:'时点负债率超限'};
  return {cls:'good',label:r.leverageOK===true?'两项校验通过':'资金充足 · 时点待校验'};
}
function renderScenarios(){
  const all=scenarios(state),valid=all.filter(x=>x.result.ok&&x.result.fundingOK),passed=all.filter(x=>x.result.ok&&x.result.allOK);
  const cells=all.filter(x=>x.target===selectedTarget);
  $('#scenariosView').innerHTML=`<div class="scenario-stats"><div class="panel scenario-stat"><span>交叉测算场景</span><strong>60 <small style="font-size:12px;font-weight:400">种</small></strong></div><div class="panel scenario-stat"><span>日均资金充足</span><strong>${valid.length} <small style="font-size:12px;font-weight:400">种</small></strong></div><div class="panel scenario-stat"><span>资金与时点校验均通过</span><strong>${passed.length} <small style="font-size:12px;font-weight:400">种</small></strong></div></div><section class="panel"><div class="scenario-intro"><div><h2>资本与负债率场景矩阵</h2><p>单元格为所需自营业务日均规模，单位：万元</p></div><div class="target-switch" role="group" aria-label="选择目标利润">${[1000,1500,2000,2500].map(t=>`<button data-target="${t}" class="${selectedTarget===t?'active':''}" aria-pressed="${selectedTarget===t}">${t}万</button>`).join('')}</div></div><div class="table-scroll matrix"><table><thead><tr><th>注册资本 / 上限</th>${[.7,.75,.8].map(l=>`<th>${pct(l)} 负债率</th>`).join('')}</tr></thead><tbody>${[20000,25000,30000,35000,40000].map(c=>`<tr><td class="rowhead">${fmt(c/10000,1)} 亿元<small>注册资本</small></td>${[.7,.75,.8].map(l=>{const r=cells.find(x=>x.capital===c&&x.leverageLimit===l).result;const s=scenarioState(r);return `<td class="${s.cls}"><button data-scenario-capital="${c}" data-scenario-limit="${l}" aria-label="应用${c/10000}亿元资本、${l*100}%负债率上限、${selectedTarget}万元利润场景"><strong>${r.ok?fmt(r.self):'—'}</strong><span>自营日均规模</span><small>${s.label}</small></button></td>`;}).join('')}</tr>`).join('')}</tbody></table></div><div class="scenario-note">票据、贷款、债权配置及收益费用沿用当前参数，时点资产负债沿用手动输入。改变资本会影响资金结余与缺口；改变负债率上限只影响时点校验，不自动调整融资。剩余资金收益率为0时，不同资本下所需业务规模可能相同。点击任一场景可应用到测算页。</div></section>`;
}

function renderMethod(){
  $('#methodView').innerHTML=`<div class="method-grid"><section class="panel method-card wide"><h2>${icon('target')}从利润目标到业务规模</h2><p>在手动配置的融资和债权业务下，倒算满足年度税前利润目标的最小非负自营业务日均规模。资金不足的结果仅表示目标所需规模，不表示方案可以直接执行。</p><div class="process"><div><strong>设置目标</strong><span>注册资本、利润、负债率上限</span></div><div><strong>手动配置</strong><span>票据、贷款、内部及外部债权</span></div><div><strong>倒算规模</strong><span>自营业务日均规模与全年业务量</span></div><div><strong>独立校验</strong><span>日均资金平衡、时点负债率</span></div></div></section><section class="panel method-card"><h2>${icon('chart')}收益与成本</h2><div class="formula">业务收益 = 各业务日均规模 × 含税年化收益率 ÷ 折算系数<br>全年周转业务量 = 各业务日均规模 × 年周转次数<br>印花税 = 全年周转业务量 × 综合测算系数</div><p>年度利润 = 业务收益 + 存放收益 − 票据及贷款成本 − 人工及其他费用 − 印花税。</p><p>存放收益包括开票保证金、日常备付资金和剩余资金利息。自营收益率为年化口径，不再乘周转次数。</p></section><section class="panel method-card"><h2>${icon('wallet')}资金如何平衡</h2><div class="formula">来源 = 注册资本 + 其他自有资金 + 票据 + 贷款<br>占用 = 自营 + 内外部债权 + 保证金 + 备付 + 其他占用<br>结余 / 缺口 = 资金来源 − 资金占用</div><p>注册资本暂按全部实缴。保证金 = 票据日均融资规模 × 保证金比例；保证金已作为资产占用计算，不再额外从票据融资来源扣减。</p><p>资金缺口不会被自动补齐。补充融资后需重新计算融资成本、保证金及所需业务规模。</p></section><section class="panel method-card"><h2>${icon('grid')}日均与时点分别计算</h2><div class="formula">时点负债率 = 手动输入的时点总负债 ÷ 时点总资产<br>达标条件：时点负债率 ≤ 所选上限</div><p>总负债须包含票据、贷款及其他负债。时点数据不由日均规模推导，也不随注册资本场景自动变动；输入时应保证该时点数据与场景匹配。</p><p>“按现有资产计算的负债额度余量”仅指总资产不变时，上限 × 总资产 − 现有总负债，不代表可直接新增的融资额度。</p></section><section class="panel method-card"><h2>${icon('info')}第一版的可调假设</h2><ul><li>目标利润暂按年度税前利润总额。</li><li>收益率暂按含税年化收益率，三类业务统一沿用原表1.13折算系数。</li><li>印花税综合测算系数沿用原表0.06%，待业务口径核对。</li><li>票据综合年成本0.95%，贷款2.11%，保证金年利率采用原表下方的1.10%。</li><li>人工1000万、其他费用120万，均可调整。</li><li>原表自有资金额外5000万来源未明，默认0；其他占用与备付各5000万。</li><li>不包含独立大额存单业务；运输仓储费暂视为已从业务收益中扣除。</li></ul></section><section class="panel method-card wide"><h2>${icon('book')}数据与使用方式</h2><p>初始示例参考用户提供的测算表，补充了可编辑的融资配置与收益参数，用于核对模型。外部债权示例收益率3.5%、外部债权周转2次属于初始假设，外部规模默认0。所有输入仅保存于当前浏览器；可导出当前参数、计算明细与全部60种场景的CSV文件。数据不会上传至业务数据库。</p></section></div>`;
}

function hydrateIcons(){document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);el.removeAttribute('data-icon');});}
function route(){
  const requested=location.hash.slice(1);activeView=['calculator','scenarios','method'].includes(requested)?requested:'calculator';
  const info={calculator:['利润倒算','利润目标测算','设定目标与融资配置，推演所需自营业务规模。'],scenarios:['场景对比','多场景，一目了然','交叉比较5档资本、3档负债率上限与4档利润目标。'],method:['计算口径','把计算逻辑说清楚','查看资金关系、收益计算与第一版采用的假设。']}[activeView];
  $('#breadcrumb').textContent=info[0];$('#pageTitle').textContent=info[1];$('#pageSubtitle').textContent=info[2];
  for(const view of ['calculator','scenarios','method'])$('#'+view+'View').hidden=view!==activeView;
  document.querySelectorAll('[data-nav]').forEach(el=>{el.classList.toggle('active',el.dataset.nav===activeView);if(el.dataset.nav===activeView)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  if(activeView==='scenarios')renderScenarios();if(activeView==='method')renderMethod();
  hydrateIcons();
}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({version:1,parameters:state}));$('#saveState').textContent='已保存于当前浏览器';}catch{$('#saveState').textContent='浏览器存储不可用';}}
let toastTimer;
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3200);}
function refresh(){renderResults();if(activeView==='scenarios')renderScenarios();persist();}

document.addEventListener('input',e=>{
  const el=e.target.closest('[data-field]');if(!el)return;
  const key=el.dataset.field,nullable=defaults[key]===null;
  state[key]=el.value.trim()===''?(nullable?null:NaN):Number(el.value)/(el.dataset.percent==='true'?100:1);
  const inPoint=key==='pointAssets'||key==='pointDebt';
  if(inPoint){
    // Point inputs update only the independent ratio check, preserving focus and cursor.
    const result=solve(state);showErrors(result);$('#exportBtn').disabled=!result.ok;
    if(result.ok){
      updatePointStatus(result);
      if($('.status-band'))$('.status-band').outerHTML=status(result);
      else renderResults();
    }else{
      const ps=$('.point-status');if(ps)ps.innerHTML='<strong>待校验</strong><span>请填写有效的时点资产负债</span>';
      if($('.status-band'))$('.status-band').outerHTML=`<div class="status-band">${icon('warn')}<div><strong>时点数据有误，负债率暂无法校验</strong><p>年度利润和日均资金结果保持当前配置，请修正下方时点输入。</p></div></div>`;
    }
    persist();return;
  }
  refresh();
  document.querySelectorAll(`[data-preset="${key}"]`).forEach(btn=>{btn.classList.toggle('selected',Number(btn.dataset.value)===state[key]);btn.setAttribute('aria-pressed',String(Number(btn.dataset.value)===state[key]));});
});
document.addEventListener('click',e=>{
  const tab=e.target.closest('[data-input-tab]');if(tab){activeTab=tab.dataset.inputTab;renderParameters();return;}
  const preset=e.target.closest('[data-preset]');if(preset){state[preset.dataset.preset]=Number(preset.dataset.value);renderParameters();refresh();return;}
  const switchTab=e.target.closest('[data-switch-tab]');if(switchTab){e.preventDefault();activeTab=switchTab.dataset.switchTab;renderParameters();$('#input-bills')?.focus();return;}
  const target=e.target.closest('[data-target]');if(target){selectedTarget=Number(target.dataset.target);renderScenarios();return;}
  const scene=e.target.closest('[data-scenario-capital]');if(scene){state.capital=Number(scene.dataset.scenarioCapital);state.leverageLimit=Number(scene.dataset.scenarioLimit);state.target=selectedTarget;activeTab='goal';renderParameters();refresh();location.hash='calculator';window.scrollTo({top:0,behavior:'smooth'});toast('已应用所选场景，融资配置保持当前输入');return;}
});
document.addEventListener('keydown',e=>{
  const tab=e.target.closest('[data-input-tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();const tabs=[...document.querySelectorAll('[data-input-tab]')];let idx=tabs.indexOf(tab);
  idx=e.key==='Home'?0:e.key==='End'?3:(idx+(e.key==='ArrowRight'?1:3))%4;tabs[idx].click();tabs[idx].focus();
});
$('#resetBtn').addEventListener('click',()=>$('#resetDialog').showModal());
$('#resetDialog').addEventListener('close',()=>{if($('#resetDialog').returnValue!=='confirm')return;state={...defaults};activeTab='goal';renderParameters();refresh();toast('已恢复初始示例参数');});

function exportCSV(){
  const r=solve(state);if(!r.ok){toast('请先补全有效参数');return;}
  const csv=createReportCSV(state);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='盈策-测算与60场景.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已导出当前测算与全部60种场景');
}
$('#exportBtn').addEventListener('click',exportCSV);
window.addEventListener('hashchange',route);
renderParameters();renderResults();route();hydrateIcons();
