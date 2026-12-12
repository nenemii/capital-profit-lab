import {sample,endOf,names,term} from './plan.mjs';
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

state.plan=sample(state);
try{const old=JSON.parse(localStorage.getItem(storageKey));if(old?.parameters?.plan)state.plan=old.parameters.plan}catch{}
const planBox=$('#plan');
function drawPlan(){
 const {year,rows}=state.plan;
 planBox.innerHTML=`<summary>${year} 年融资与投放计划 · ${rows.filter(e=>!state.plan.auto||e.type!=="self").length} 笔　<span>编辑排期</span></summary>
 <div class="editor"><label>测算年度 <select id="year">${Array.from({length:21},(_,i)=>2020+i).map(y=>'<option '+(year===y?'selected':'')+'>'+y+'</option>').join('')}</select></label>
 <p>起日计入，到期或回收日不计。票据 6 个月，贷款 1 年。跨年存量填原起日。切换年度保留原日期。</p>
 <label><input type="checkbox" id="autoPlan" ${state.plan.auto?'checked':''}> 按各期可用资金比例安排自营投放</label>
 ${state.plan.auto?'<p>自营权重改用各期可用资金正余额，手动权重暂停。</p>':'<p>自营权重 1 表示基准投放，2 表示两倍。重叠相加，空档为零。其他金额单位为万元。</p>'}
 <div class="table-scroll"><table><thead><tr><th>类型</th><th>起日</th><th>到期 / 回收日</th><th>金额 / 权重</th><th></th></tr></thead><tbody>${rows.map((e,i)=>state.plan.auto&&e.type==="self"?"":`<tr data-idx="${i}"><td><select aria-label="类型" data-key="type">${Object.entries(names).map(([k,v])=>'<option value="'+k+'" '+(k===e.type?'selected':'')+'>'+v+'</option>').join('')}</select></td>
 <td><input aria-label="起日" type="date" data-key="start" value="${e.start}"></td><td><input aria-label="到期或回收日" type="date" data-key="end" value="${endOf(e)||''}" ${term[e.type]?'disabled':''}></td>
 <td><input aria-label="金额或权重" type="number" min="0" step="any" data-key="value" value="${e.value??''}"></td><td><button data-del="${i}">删除</button></td></tr>`).join('')}</tbody></table></div>
 ${Object.entries(names).filter(([k])=>!state.plan.auto||k!=="self").map(([k,v])=>'<button data-add="'+k+'">＋ '+v+'</button>').join('')}</div>`;
}
planBox.oninput=e=>{
 const el=e.target,k=el.dataset.key;
 if(el.id==='autoPlan'){state.plan.auto=el.checked;drawPlan();refresh();return}
 if(el.id==='year'){state.plan.year=+el.value;drawPlan();refresh();return}
 if(!k)return;
 const tr=el.closest('tr'),entry=state.plan.rows[tr.dataset.idx];
 entry[k]=k==='value'?el.valueAsNumber:el.value;
 if(k==='type'){entry.value=entry.type==='self'?1:0;drawPlan()}
 else if(k==='start'&&term[entry.type])tr.querySelector('[data-key=end]').value=endOf(entry)||'';
 refresh();
};
planBox.onclick=e=>{
 const {add,del}=e.target.dataset;
 if(add)state.plan.rows.push({type:add,start:state.plan.year+'-01-01',end:(state.plan.year+1)+'-01-01',value:add==='self'?1:0});
 else if(del!==undefined)state.plan.rows.splice(+del,1);
 else return;
 drawPlan();refresh();
};
function ledger(r,n,m){
 const cols={days:'天数',bills:'票据',loans:'贷款',source:'总来源',margin:'保证金',internal:'内部债权',external:'外部债权',self:'权重',scale:'自营',use:'总占用',cash:'日终余缺'};
 return `<div class="table-scroll"><table><thead><tr><th>余额区间</th>${Object.values(cols).map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${r.spans.map(s=>'<tr class="'+(s.cash< -1e-7?'shortfall':'')+'"><td>'+s.start.slice(5)+' 至 '+s.end.slice(5)+'</td>'+Object.keys(cols).map(k=>'<td>'+(['self','days'].includes(k)?n(s[k]):m(s[k]))+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
}


drawPlan();
function field(key, label, { unit = '万元', help = '', percent = false, presets = null, nullable = false, step = 'any' } = {}) {
  const value = state[key] === null ? '' : Number((state[key] * (percent ? 100 : 1)).toFixed(8));
  const choices = presets ? `<div class="presets">${presets.map(([v,t])=>`<button type="button" data-preset="${key}" data-value="${v}" class="${state[key]===v?'selected':''}" aria-pressed="${state[key]===v}">${t}</button>`).join('')}</div>` : '';
  return `<div class="field"><label for="input-${key}">${label}</label><div class="input-wrap"><input id="input-${key}" type="number" inputmode="decimal" min="0" step="${step}" data-field="${key}" data-percent="${percent}" value="${value}" ${nullable?'placeholder="填写时点余额"':''} aria-describedby="error-${key}"><span class="input-unit">${unit}</span></div>${choices}<div class="field-error" id="error-${key}" hidden></div></div>`;
}
const row = (a,b) => `<div class="field-row">${a}${b}</div>`;
const rateField = (key,label,help='')=>field(key,label,{percent:true,unit:'%',help});
const divider = title => `<div class="divider"></div><h3 class="group-title">${icon('wallet')}${title}</h3>`;

function renderParameters() {
  const sections = {
    goal: () => field('capital','注册资本（实缴）',{help:'第一版暂按全部实缴计入自有资金，可另填其他自有资金。',presets:[[20000,'2亿'],[25000,'2.5亿'],[30000,'3亿'],[35000,'3.5亿'],[40000,'4亿']]}) +
      field('target','年度税前目标利润',{help:'暂按税前利润总额测算。',presets:[[1000,'1000万'],[1500,'1500万'],[2000,'2000万'],[2500,'2500万']]}) +
      field('leverageLimit','资产负债率上限',{percent:true,unit:'%',help:'作为独立时点约束，不按上限自动增加融资。',presets:[[.7,'70%'],[.75,'75%'],[.8,'80%']]}) +
      field('extraEquity','其他自有资金',{help:'仅填净资产性质的补充资金。原表额外5000万元尚待确认，默认不计入。'}) +
      '<button type="button" class="button secondary" id="openPlan">编辑融资与投放计划</button>',
    funding: () =>
      row(rateField('billRate','票据综合年成本'),rateField('loanRate','贷款年成本')) +
      divider('开票配套保证金') + row(rateField('marginRatio','保证金比例'),rateField('marginRate','保证金年利率')) +
      '',
    business: () => '<h3 class="group-title">'+icon('chart')+'自营业务 · 规模自动倒算</h3>' +
      row(rateField('selfRate','含税年化收益率'),field('selfTurns','年周转次数',{unit:'次'})) +
      divider('内部债权') + row(rateField('internalRate','含税年化收益率'),field('internalTurns','年周转次数',{unit:'次'})) +
      divider('外部债权') + row(rateField('externalRate','含税年化收益率'),field('externalTurns','年周转次数',{unit:'次'})) +
      '',
    cost: () => row(field('staff','年度人工成本'),field('otherCost','年度其他费用')) +
      rateField('stampRate','印花税综合测算系数','沿用原表0.06%，按业务日均规模 × 年周转次数计算，仅作可调测算参数。') +
      field('taxDivisor','含税收益折算系数',{unit:'倍',help:'沿用原表1.13，暂统一用于三类业务收益；不代表已核实的各业务税务处理。'}) +
      divider('备付资金与其他占用') + row(field('reserve','日常备付资金'),rateField('reserveRate','备付资金年利率')) +
      field('occupied','其他资金占用') + rateField('idleRate','剩余资金年收益率','资金有结余时计息，默认0%；资金缺口不计收益。') +
      '',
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

let precise=false, expanded=new Set([3,5]);
function renderResults(){
  const r=solve(state),p=r.q,out=$('#resultsColumn');
  showErrors(r);$('#exportBtn').disabled=!r.ok;
  if(!r.ok){
    out.innerHTML='<section class="panel empty-state"><h2>'+(r.reason==='margin'?'自营净贡献不足，无法达到目标利润':'请修正输入')+'</h2>'+r.errors.map(x=>x.message).join(' · ')+'</section>';
    return;
  }
  const n=x=>x.toLocaleString('zh-CN',{maximumFractionDigits:precise?12:6});
  const rate=x=>n(x*100)+'%';
  const m=x=>precise?n(x):fmt(x);
  const line=(title,expr,val)=>'<div class="calc"><span>'+title+'</span><code>'+expr+'</code><b>= '+(typeof val==='number'?m(val):val)+'</b></div>';
  const step=(id,title,result,body)=>'<details data-step="'+id+'" '+(expanded.has(id)?'open':'')+'><summary><i>0'+id+'</i>'+title+'<strong>'+result+'</strong></summary>'+body+'</details>';
  const zero=evaluate({...p,idleRate:0},0),base=r.base,w=r.worst,d=r.dec;
  const start=base+r.idleIncome,slope=r.contribution;
  const income=(label,x,y,v)=>line(label,n(x)+' × '+rate(y)+' ÷ '+n(p.taxDivisor),v);
  const product=(label,x,y)=>line(label,n(x)+' × '+rate(y),x*y);
  const sum=(label,...xs)=>line(label,xs.map(n).join(' + '),xs.reduce((a,b)=>a+b,0));
  const turnover=p.internal*p.internalTurns+p.external*p.externalTurns;
  const gain=r.internalIncome+r.externalIncome+r.marginIncome+r.reserveIncome;
  const cost=r.financingCost+r.fixedCost+zero.stamp;
  const delta=r.profit-p.target;
  const gap=!r.fundingOK;
  const ratio=r.pointComplete?rate(r.pointRatio)+(r.leverageOK?' ≤ ':' > ')+rate(p.leverageLimit):'年末资金不足';
  out.innerHTML=`<section class="audit panel">
    <div class="answer"><div>所需自营日均规模（万元）<h2>${m(r.self)}</h2></div>
    <div>年度税前利润目标 <b>${m(p.target)}</b><br>
    <b class="${gap?'bad':''}">${gap?'不可执行 · 最大缺口 '+m(-w.cash):'最低结余 '+m(Math.max(0,w.cash))}</b> · ${!r.pointComplete?'年末待补资':r.leverageOK?'年末负债率达标':'年末负债率超限'}</div></div>
    <div class="calc"><span>最紧区间</span><code>${w.start} 至 ${w.end}</code><b>年末 ${ratio}</b></div>
    <div class="tools"><b>计算过程 · 万元</b><button id="digits">${precise?'保留两位':'高精度'}</button><button id="expand">${expanded.size===5?'全部收起':'全部展开'}</button></div>
    ${step(1,'日均可用资金',m(r.capacity),
      ledger(r,n,m)+
      (p.plan.auto?line('自动权重','各期总来源 − 固定占用','取正余额'):'')+
      Object.entries({...names,self:'自营权重'}).map(([k,v])=>line(v+'日均','('+r.spans.map(s=>n(s[k])+' × '+s.days).join(' + ')+') ÷ '+r.days,r.avg[k])).join('')+
      sum('资本 + 其他权益 + 票据 + 贷款',p.capital,p.extraEquity,p.bills,p.loans)+
      product('票据 × 保证金比例',p.bills,p.marginRatio)+
      sum('内部债权 + 外部债权 + 保证金 + 备付 + 其他占用',p.internal,p.external,r.margin,p.reserve,p.occupied)+
      line('资金来源 − 固定占用',n(r.source)+' − '+n(r.fixedUse),r.capacity))}
    ${step(2,'不含自营和闲置利息的利润',m(base),
      income('内部债权收益',p.internal,p.internalRate,r.internalIncome)+income('外部债权收益',p.external,p.externalRate,r.externalIncome)+
      product('保证金利息',r.margin,p.marginRate)+product('备付利息',p.reserve,p.reserveRate)+
      sum('收入小计',r.internalIncome,r.externalIncome,r.marginIncome,r.reserveIncome)+
      product('票据成本',p.bills,p.billRate)+product('贷款成本',p.loans,p.loanRate)+
      sum('人工 + 其他费用',p.staff,p.otherCost)+
      line('债权年发生额',n(p.internal)+' × '+n(p.internalTurns)+' + '+n(p.external)+' × '+n(p.externalTurns),turnover)+
      product('债权印花税',turnover,p.stampRate)+sum('成本小计',r.billCost,r.loanCost,r.fixedCost,zero.stamp)+
      line('收入 − 成本',n(gain)+' − '+n(cost),base))}
    ${step(3,'需要多少自营规模？',m(r.self),
      line('年化收益率 ÷ 折算系数 − 周转次数 × 税率',rate(p.selfRate)+' ÷ '+n(p.taxDivisor)+' − '+n(p.selfTurns)+' × '+rate(p.stampRate),rate(r.contribution))+
      (p.idleRate?line('按投放规模迭代求解，正结余日均','各区间正结余 × 天数求和 ÷ '+r.days,r.idleAvg)+product('闲置利息',r.idleAvg,p.idleRate)+line('基础利润 + 闲置利息',n(base)+' + '+n(r.idleIncome),start):'')+
      (r.self===0?line('起点已达标，所需规模',n(start)+' ≥ '+n(p.target),'0'):
      line('目标 − 起点利润',n(p.target)+' − ('+n(start)+')',p.target-start)+
      line('利润差额 ÷ 净贡献率',n(p.target-start)+' ÷ '+rate(slope),r.self)))}
    ${step(4,gap?'按所需规模试算利润':'代回核验年度利润',m(r.profit),
      sum('业务日均合计',r.self,p.internal,p.external)+
      line('自营年发生额',n(r.self)+' × '+n(p.selfTurns),r.selfTurnover)+
      sum('全年发生额',r.selfTurnover,turnover)+product('全年印花税',r.turnover,p.stampRate)+
      income('自营收益',r.self,p.selfRate,r.selfIncome)+
      product('剩余资金利息',r.idleAvg,p.idleRate)+
      sum('原收入 + 自营收益 + 剩余利息',gain,r.selfIncome,r.idleIncome)+
      sum('票据 + 贷款 + 固定费用 + 全年印花税',r.billCost,r.loanCost,r.fixedCost,r.stamp)+
      line('全年收入 − 全年成本',n(r.businessIncome+r.depositIncome)+' − '+n(r.financingCost+r.fixedCost+r.stamp),r.profit)+
      line('试算利润 − 目标',n(r.profit)+' − '+n(p.target),Math.abs(delta)<1e-8?0:delta))}
    ${step(5,'全年资金与年末负债率',gap?'存在缺口':ratio,
      line('自营投放 · 最紧区间',n(r.self)+' × '+n(w.self)+' ÷ '+n(r.avg.self),w.scale)+
      sum('自有资金 + 票据 + 贷款',p.capital+p.extraEquity,w.bills,w.loans)+
      sum('业务 + 保证金 + 备付 + 其他',w.business,w.margin,p.reserve,p.occupied)+
      line(w.start+' 至 '+w.end+' 余缺',n(w.source)+' − '+n(w.use),w.cash)+
      (gap?'<p class="bad">计划不可执行，试算未扣新增融资成本。</p>':'')+
      (r.limit<0?'<p class="bad">即使自营为零，固定占用仍超出可用资金。</p>':line('按当前节奏可投日均上限',r.spans.filter(s=>s.factor).map(s=>n(s.room)+' ÷ '+n(s.factor)).join('、')+' 取最小值',r.limit)+line('资金约束下最高利润','取较高值（'+n(r.zeroProfit)+'，'+n(r.limitProfit)+'）',r.maxFunded))+
      sum('12 月 31 日票据 + 贷款',d.bills,d.loans)+
      product('年末保证金',d.bills,p.marginRatio)+
      sum('年末自营 + 内部债权 + 外部债权',d.scale,d.internal,d.external)+
      (r.pointComplete?sum('业务 + 保证金 + 备付 + 其他 + 剩余现金',d.business,d.margin,p.reserve,p.occupied,d.cash)+line('年末负债 ÷ 年末资产',n(r.pointDebt)+' ÷ '+n(r.pointAssets),ratio):line('年末资金不足，负债率待定',n(d.source)+' − '+n(d.use),d.cash)))}

  </section>`;
  out.querySelectorAll('details').forEach(el=>el.ontoggle=()=>{if(!el.isConnected)return;expanded[el.open?'add':'delete'](+el.dataset.step);$('#expand').textContent=expanded.size===5?'全部收起':'全部展开'});
  $('#digits').onclick=()=>{precise=!precise;renderResults()};
  $('#expand').onclick=()=>{expanded=new Set(expanded.size===5?[]:[1,2,3,4,5]);renderResults()};
}

function scenarioState(r){
  if(!r.ok)return {cls:'over',label:'参数需调整'};
  if(!r.fundingOK)return {cls:'short',label:'缺口 '+fmt(-r.worst.cash)+'万'};
  if(r.leverageOK===false)return {cls:'over',label:'年末负债率超限'};
  return {cls:'good',label:r.leverageOK===true?'两项校验通过':'资金充足 · 年末待补资'};
}
function renderScenarios(){
  const all=scenarios(state),valid=all.filter(x=>x.result.ok&&x.result.fundingOK),passed=all.filter(x=>x.result.ok&&x.result.allOK);
  const cells=all.filter(x=>x.target===selectedTarget);
  $('#scenariosView').innerHTML=`<div class="scenario-stats"><div class="panel scenario-stat"><span>交叉测算场景</span><strong>60 <small style="font-size:12px;font-weight:400">种</small></strong></div><div class="panel scenario-stat"><span>全年资金充足</span><strong>${valid.length} <small style="font-size:12px;font-weight:400">种</small></strong></div><div class="panel scenario-stat"><span>资金与年末校验均通过</span><strong>${passed.length} <small style="font-size:12px;font-weight:400">种</small></strong></div></div><section class="panel"><div class="scenario-intro"><div><h2>资本与负债率场景矩阵</h2><p>单元格为所需自营业务日均规模，单位：万元</p></div><div class="target-switch" role="group" aria-label="选择目标利润">${[1000,1500,2000,2500].map(t=>`<button data-target="${t}" class="${selectedTarget===t?'active':''}" aria-pressed="${selectedTarget===t}">${t}万</button>`).join('')}</div></div><div class="table-scroll matrix"><table><thead><tr><th>注册资本 / 上限</th>${[.7,.75,.8].map(l=>`<th>${pct(l)} 负债率</th>`).join('')}</tr></thead><tbody>${[20000,25000,30000,35000,40000].map(c=>`<tr><td class="rowhead">${fmt(c/10000,1)} 亿元<small>注册资本</small></td>${[.7,.75,.8].map(l=>{const r=cells.find(x=>x.capital===c&&x.leverageLimit===l).result;const s=scenarioState(r);return `<td class="${s.cls}"><button data-scenario-capital="${c}" data-scenario-limit="${l}" aria-label="应用${c/10000}亿元资本、${l*100}%负债率上限、${selectedTarget}万元利润场景"><strong>${r.ok?fmt(r.self):'—'}</strong><span>自营日均规模</span><small>${s.label}</small></button></td>`;}).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}

function hydrateIcons(){document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);el.removeAttribute('data-icon');});}
function route(){
  const requested=location.hash.slice(1);activeView=['calculator','scenarios'].includes(requested)?requested:'calculator';
  $('#pageTitle').textContent=activeView==='calculator'?'利润倒算':'场景对比';
  for(const view of ['calculator','scenarios'])$('#'+view+'View').hidden=view!==activeView;
  document.querySelectorAll('[data-nav]').forEach(el=>{el.classList.toggle('active',el.dataset.nav===activeView);if(el.dataset.nav===activeView)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  if(activeView==='scenarios')renderScenarios();
  hydrateIcons();
}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({version:1,parameters:state}));}catch{}}
let toastTimer;
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3200);}
function refresh(){renderResults();if(activeView==='scenarios')renderScenarios();persist();}

document.addEventListener('input',e=>{
  const el=e.target.closest('[data-field]');if(!el)return;
  const key=el.dataset.field,nullable=defaults[key]===null;
  state[key]=el.value.trim()===''?(nullable?null:NaN):Number(el.value)/(el.dataset.percent==='true'?100:1);
  refresh();
  document.querySelectorAll(`[data-preset="${key}"]`).forEach(btn=>{btn.classList.toggle('selected',Number(btn.dataset.value)===state[key]);btn.setAttribute('aria-pressed',String(Number(btn.dataset.value)===state[key]));});
});
document.addEventListener('click',e=>{
  if(e.target.id==='openPlan'){planBox.open=true;planBox.scrollIntoView();return}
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
$('#resetDialog').addEventListener('close',()=>{if($('#resetDialog').returnValue!=='confirm')return;state={...defaults,plan:sample(defaults)};drawPlan();activeTab='goal';renderParameters();refresh();toast('已恢复初始示例参数');});

function exportCSV(){
  const r=solve(state);if(!r.ok){toast('请先补全有效参数');return;}
  const csv=createReportCSV(state);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='盈策-测算与60场景.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已导出当前测算与全部60种场景');
}
$('#exportBtn').addEventListener('click',exportCSV);
window.addEventListener('hashchange',route);
renderParameters();renderResults();route();hydrateIcons();
