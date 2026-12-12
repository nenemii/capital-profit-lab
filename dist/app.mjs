import {buildAnalysis,analysisStatus,analysisValue,capitalLevels,targetLevels,scaleLevels} from './analysis.mjs';
import {sample,endOf,names,term,planAverage,setPlanAverage} from './plan.mjs';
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

state.financeProfile=true;state.mode='reverse';state.considerLeverage=true;state.occupied=0;state.separateRates=true;state.selfScale=0;
try{const old=JSON.parse(localStorage.getItem(storageKey));if(old?.parameters?.financeProfile){state.mode=old.parameters.mode||'reverse';state.considerLeverage=old.parameters.considerLeverage!==false;state.occupied=old.parameters.occupied??0;state.idleRate=old.parameters.separateRates?old.parameters.idleRate:state.reserveRate}}catch{}
state.plan=sample(state);
try{const old=JSON.parse(localStorage.getItem(storageKey));if(old?.parameters?.plan)state.plan=old.parameters.plan}catch{}
const invalidDaily=new Set();
const planBox=$('#plan');
function drawPlan(){
 const {year,rows}=state.plan;
 const forward=state.mode==='forward',visible=e=>e.type!==(forward?'self':'selfActual')&&(!state.plan.auto||forward||e.type!=='self');
 planBox.innerHTML=`<h2 class="plan-heading">${year} 年融资与投放计划 <small>${rows.filter(visible).length} 笔</small></h2>
 <div class="editor"><label>测算年度 <select id="year">${Array.from({length:21},(_,i)=>2020+i).map(y=>'<option '+(year===y?'selected':'')+'>'+y+'</option>').join('')}</select></label>
 <p>起日计入，到期或回收日不计。票据 6 个月，贷款 1 年。跨年存量填原起日。切换年度保留原日期。</p>
 ${forward?'':'<label><input type="checkbox" id="autoPlan"'+(state.plan.auto?' checked':'')+'> 按各期可用资金比例安排自营投放</label>'}
 ${forward?'<p>自营、内部债权和外部债权均填写实际投放金额。</p>':state.plan.auto?'<p>自营权重改用各期可用资金正余额，手动权重暂停。</p>':'<p>自营权重 1 表示基准投放，2 表示两倍。重叠相加，空档为零。其他金额单位为万元。</p>'}
 <div class="table-scroll"><table><thead><tr><th>类型</th><th>起日</th><th>到期 / 回收日</th><th>金额 / 权重</th><th></th></tr></thead><tbody>${rows.map((e,i)=>!visible(e)?"":`<tr data-idx="${i}"><td><select aria-label="类型" data-key="type">${Object.entries(names).map(([k,v])=>'<option value="'+k+'" '+(k===e.type?'selected':'')+'>'+v+'</option>').join('')}</select></td>
 <td><input aria-label="起日" type="date" data-key="start" value="${e.start}"></td><td><input aria-label="到期或回收日" type="date" data-key="end" value="${endOf(e)||''}" ${term[e.type]?'disabled':''}></td>
 <td><input aria-label="金额或权重" type="number" min="0" step="any" data-key="value" value="${e.value??''}"></td><td><button data-del="${i}">删除</button></td></tr>`).join('')}</tbody></table></div>
 ${Object.entries(names).filter(([k])=>k!==(forward?"self":"selfActual")&&(!state.plan.auto||forward||k!=="self")).map(([k,v])=>'<button data-add="'+k+'">＋ '+v+'</button>').join('')}</div>`;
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
 const cols={days:'天数',bills:'票据',loans:'贷款',source:'总来源',margin:'保证金',internal:'内部债权',external:'外部债权',scale:'自营',reserve:'实际备付',assetTotal:'资产合计',source:'资金来源',cash:'超额备付',equalityError:'左右差额'};
 return `<div class="table-scroll"><table><thead><tr><th>余额区间</th>${Object.values(cols).map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${r.spans.map(s=>'<tr class="'+(s.cash< -1e-7?'shortfall':'')+'"><td>'+s.start.slice(5)+' 至 '+s.end.slice(5)+'</td>'+Object.keys(cols).map(k=>'<td>'+(['self','days'].includes(k)?n(s[k]):m(s[k]))+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
}


syncDaily();drawPlan();
function field(key, label, { unit = '万元', help = '', percent = false, presets = null, nullable = false, step = 'any',readonly=false } = {}) {
  const value = state[key] === null ? '' : Number((state[key] * (percent ? 100 : 1)).toFixed(8));
  const choices = presets ? `<div class="presets">${presets.map(([v,t])=>`<button type="button" data-preset="${key}" data-value="${v}" class="${state[key]===v?'selected':''}" aria-pressed="${state[key]===v}">${t}</button>`).join('')}</div>` : '';
  return `<div class="field"><label for="input-${key}">${label}</label><div class="input-wrap"><input id="input-${key}" type="number" inputmode="decimal" min="0" step="${step}" ${readonly?'readonly aria-readonly="true"':''} data-field="${key}" data-percent="${percent}" value="${value}" ${nullable?'placeholder="填写时点余额"':''} aria-describedby="error-${key}"><span class="input-unit">${unit}</span></div>${choices}<div class="field-error" id="error-${key}" hidden></div></div>`;
}
const row = (a,b) => `<div class="field-row">${a}${b}</div>`;
const rateField = (key,label,help='')=>field(key,label,{percent:true,unit:'%',help});
const divider = title => `<div class="divider"></div><h3 class="group-title">${icon('wallet')}${title}</h3>`;

function renderParameters() {
  syncDaily();
  const sections = {
    goal: () => field('capital','注册资本（实缴）',{help:'第一版暂按全部实缴计入自有资金，可另填其他自有资金。',presets:[[20000,'2亿'],[25000,'2.5亿'],[30000,'3亿'],[35000,'3.5亿'],[40000,'4亿']]}) +
      field('target','年度税前目标利润',{help:'暂按税前利润总额测算。',presets:[[1000,'1000万'],[1500,'1500万'],[2000,'2000万'],[2500,'2500万']]}) +
      field('leverageLimit','年末资产负债率上限',{percent:true,unit:'%',help:'作为独立时点约束，不按上限自动增加融资。',presets:[[.7,'70%'],[.75,'75%'],[.8,'80%']]}) +
      field('extraEquity','其他自有资金')+
      divider('时点数据核对')+row(field('pointAssets','手工时点总资产',{nullable:true}),field('pointDebt','手工时点总负债',{nullable:true}))+
      '<p class="parameter-hint">仅约束 12 月 31 日日终负债率，年中和日均不设负债率上限。手工数据仅用于对照年末余额。年末管控结果按排期计算。</p>',
    funding: () =>
      field('bills','票据融资日均规模')+field('loans','贷款日均规模')+
      '<p class="parameter-hint">日均金额与排期联动，修改金额保留原有日期节奏。</p>'+row(rateField('billRate','票据综合年成本'),rateField('loanRate','贷款年成本')) +
      divider('开票配套保证金') + row(rateField('marginRatio','保证金比例'),rateField('marginRate','保证金年利率')) +
      '',
    business: () => '<h3 class="group-title">'+icon('chart')+'自营业务</h3>' + field('selfScale',state.mode==='forward'?'自营业务日均规模':'自营日均规模（倒算结果）',{readonly:state.mode!=='forward'})+
      row(rateField('selfRate','含税年化收益率'),field('selfTurns','年周转次数',{unit:'次'})) +
      divider('内部债权') + field('internal','内部债权日均规模')+row(rateField('internalRate','含税年化收益率'),field('internalTurns','年周转次数',{unit:'次'})) +
      divider('外部债权') + field('external','外部债权日均规模')+row(rateField('externalRate','含税年化收益率'),field('externalTurns','年周转次数',{unit:'次'})) +
      '',
    cost: () => row(field('staff','年度人工成本'),field('otherCost','年度其他费用')) +
      rateField('stampRate','印花税综合测算系数','沿用原表0.06%，按业务日均规模 × 年周转次数计算，仅作可调测算参数。') +
      field('taxDivisor','含税收益折算系数',{unit:'倍',help:'沿用原表1.13，暂统一用于三类业务收益；不代表已核实的各业务税务处理。'}) +
      divider('最低备付要求') + row(field('reserve','最低备付要求'),rateField('reserveRate','备付资金年利率')) + field('occupied','其他资金占用') + rateField('idleRate','剩余资金年收益率') +
      '',
  };
  const titles={goal:'基础条件',funding:'融资条件',business:'业务条件',cost:'费用与备付'};
  $('#parameterBody').innerHTML=Object.entries(sections).map(([key,render])=>'<section class="parameter-section" aria-labelledby="section-'+key+'"><h3 id="section-'+key+'">'+titles[key]+'</h3>'+render()+'</section>').join('');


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
function zeroStamp(p){return (p.internal*p.internalTurns+p.external*p.externalTurns)*p.stampRate}
function renderResults(){
 const r=solve(state),out=$('#resultsColumn');
 showErrors(r);$('#exportBtn').disabled=!r.ok||invalidDaily.size>0;
 if(invalidDaily.size){
   for(const key of invalidDaily){const e=$('#error-'+key),i=$('#input-'+key);if(e){e.hidden=false;e.textContent='请填写不小于 0 的有效规模'}if(i)i.setAttribute('aria-invalid','true')}
   out.innerHTML='<section class="panel empty-state"><h2>请补全有效的日均规模</h2></section>';return;
 }

 if(!r.ok){out.innerHTML='<section class="panel empty-state"><h2>请调整测算条件</h2>'+r.errors.map(e=>'<p>'+e.message+'</p>').join('')+'</section>';return}
 const p=r.q,w=r.worst,d=r.dec,forward=state.mode==='forward';
 const n=x=>Number.isFinite(x)?x.toLocaleString('zh-CN',{maximumFractionDigits:precise?12:6}):'—';
 const m=x=>precise?n(x):fmt(x),rate=x=>n(x*100)+'%';
 const line=(label,calc,value)=>'<div class="calc"><span>'+label+'</span><code>'+calc+'</code><b>= '+(typeof value==='number'?m(value):value)+'</b></div>';
 const sum=(label,...xs)=>line(label,xs.map(n).join(' + '),xs.reduce((a,b)=>a+b,0));
 const product=(label,x,y)=>line(label,n(x)+' × '+rate(y),x*y);
 const step=(id,title,value,body)=>'<details data-step="'+id+'" '+(expanded.has(id)?'open':'')+'><summary><i>0'+id+'</i>'+title+'<strong>'+value+'</strong></summary>'+body+'</details>';
 const avg=r.spans.reduce((v,s)=>v+s.cash*s.share,0);
 const ratio=r.pointComplete?rate(r.pointRatio):'年末备付为负，待调整';
 const pass=r.allOK;
 const status=!r.fundingOK?'不可执行 · 存在资金缺口':r.control&&r.leverageOK!==true?'不可执行 · 年末负债率不达标':'计划通过';
 const join=(a,b)=>n(a)+' − '+n(b);
 const curve=r.spans.map((s,i)=>'<rect x="'+(i*680/r.spans.length)+'" y="'+(s.cash>=0?30:85)+'" width="'+Math.max(1,680/r.spans.length-2)+'" height="35" fill="'+(s.cash>=0?'#238b78':'#bd4d31')+'"><title>'+s.start+' 至 '+s.end+'，超额备付 '+m(s.cash)+'万元</title></rect>').join('');
 out.innerHTML=`<section class="audit panel">
 <div class="answer"><div>${forward?'预计年度税前利润':'所需自营日均规模'}（万元）<h2>${m(forward?r.profit:r.self)}</h2></div><div><b class="${pass?'':'bad'}">${status}</b><br>自营日均 ${m(r.self)} · 税前利润 ${m(r.profit)}<br>${r.pointComplete?'年末负债率 ':''}${ratio}${r.control?' / 上限 '+rate(state.leverageLimit):' · 不参与约束'}</div></div>
 <div class="calc"><span>全年最紧区间</span><code>${w.start} 至 ${w.end}</code><b>${w.cash<0?'缺口 '+m(-w.cash):'超过最低备付 '+m(w.cash)}</b></div>
 <div style="padding:12px 22px"><svg viewBox="0 0 680 120" role="img" aria-label="全年资金校验，各余额区间绿色代表充足，红色代表缺口" style="width:100%;height:90px">${curve}</svg><small>各余额区间的资金检查，绿色充足，红色缺口。具体日期与金额见下表。</small></div>
 <div class="tools"><b>逐步核验 · 万元</b><button id="digits">${precise?'保留两位':'高精度'}</button><button id="expand">${expanded.size===5?'全部收起':'全部展开'}</button></div>
 ${step(1,'从排期算出日均数',r.days+' 天',
 ledger(r,n,m)+
 ['bills','loans','internal','external'].map(k=>line(names[k]+'日均','('+r.spans.map(s=>n(s[k])+' × '+s.days).join(' + ')+') ÷ '+r.days,r.avg[k])).join('')+
 line('自营投放日均','各区间自营余额 × 天数求和 ÷ '+r.days,r.self)+
 line('实际备付日均','各区间备付余额 × 天数求和 ÷ '+r.days,r.reserveAvg))}
 ${step(2,'先核对资金等式',r.fundingOK?'全年充足':'存在缺口',
 sum('日均资金来源',p.capital,...(p.extraEquity?[p.extraEquity]:[]),p.bills,p.loans)+
 sum('日均资产占用',r.totalBusiness,r.margin,r.reserveAvg,...(p.occupied?[p.occupied]:[]))+
 line('日均左右差额',join(r.assetsAvg,r.source),Math.abs(r.assetsAvg-r.source)<1e-7?0:r.assetsAvg-r.source)+
 line('最紧区间实际备付',n(w.source)+' − '+n(w.business)+' − '+n(w.margin)+(p.occupied?' − '+n(p.occupied):''),w.reserve)+
 line('实际备付 − 最低备付',join(w.reserve,p.reserve),w.cash)+
 (w.cash<0?'<p class="bad">该区间未满足最低备付，计划不可执行。负的备付余额代表尚未解决的资金缺口。</p>':''))}
 ${step(3,forward?'按投放规模预测利润':'从目标利润倒算规模',m(forward?r.profit:r.self),
 forward?line('自营日均规模','('+r.spans.map(s=>n(s.scale)+' × '+s.days).join(' + ')+') ÷ '+r.days,r.self):
 line('自营净贡献率',rate(p.selfRate)+' ÷ '+n(p.taxDivisor)+' − '+n(p.selfTurns)+' × '+rate(p.stampRate),rate(r.contribution))+
 line('基础利润',n(r.internalIncome)+' + '+n(r.externalIncome)+' + '+n(r.marginIncome)+' + '+n(p.reserve*p.reserveRate)+' − '+n(r.financingCost)+' − '+n(r.fixedCost)+' − '+n(zeroStamp(p)),r.base)+
 product('超过最低备付部分利息',r.idleAvg,p.idleRate)+
 line('所需自营贡献',n(p.target)+' − ('+n(r.base)+') − '+n(r.idleIncome),p.target-r.base-r.idleIncome)+
 (r.self===0?line('无需新增自营','零投放利润已达到目标',0):line('自营日均规模',n(p.target-r.base-r.idleIncome)+' ÷ '+rate(r.contribution),r.self))+
 '<p style="padding:0 22px">备付利息随投放变化，系统联立求解。倒算不会自动增加融资。</p>')}
 ${step(4,'代入收入与成本复核',m(r.profit),
 ['self','internal','external'].map(k=>line({self:'自营',internal:'内部债权',external:'外部债权'}[k]+'收益',n(k==='self'?r.self:p[k])+' × '+rate(p[k+'Rate'])+' ÷ '+n(p.taxDivisor),r[k+'Income'])).join('')+
 product('保证金利息',r.margin,p.marginRate)+product('最低备付部分利息',r.minimumReserveAvg,p.reserveRate)+product('超过最低备付部分利息',r.idleAvg,p.idleRate)+
 product('票据融资成本',p.bills,p.billRate)+product('贷款融资成本',p.loans,p.loanRate)+
 line('年度业务发生额',n(r.self)+' × '+n(p.selfTurns)+' + '+n(p.internal)+' × '+n(p.internalTurns)+' + '+n(p.external)+' × '+n(p.externalTurns),r.turnover)+
 product('印花税',r.turnover,p.stampRate)+sum('固定费用',p.staff,p.otherCost)+
 line('总收入 − 总成本',join(r.businessIncome+r.depositIncome,r.financingCost+r.stamp+r.fixedCost),r.profit)+
 (!forward?line('正算利润 − 目标利润',join(r.roundtripProfit,p.target),Math.abs(r.roundtripError)<1e-7?0:r.roundtripError):'')+
 '<div class="tools"><button id="crosscheck" '+(forward&&r.profit<0?'disabled':'')+'>'+(forward?(r.profit<0?'预计亏损，调整后可倒算':'将预测利润带入倒算'):'将倒算排期带入利润预测')+'</button></div>')}
 ${step(5,'年末资产负债率',r.control?ratio+' / '+rate(state.leverageLimit):'不参与约束',
 line('唯一管控时点',r.yearEndDate+' 日终','年中、日均不约束负债率')+sum('年末负债 = 票据 + 贷款',d.bills,d.loans)+
 sum('年末资产 = 保证金 + 实际备付 + 业务投放',d.margin,d.reserve,d.business)+
 (r.pointComplete?line('年末负债 ÷ 年末资产',n(r.pointDebt)+' ÷ '+n(r.pointAssets),ratio):'<p class="bad">年末实际备付为负，先解决缺口后再核验负债率。</p>')+
 '<p style="padding:0 22px">开关仅决定年末负债率是否影响可行性，全年资金校验始终开启。其他资金占用参与资金检查，不计入本次负债率分母。当前为本金资金计划。实缴资本固定，利润留存、收入到账和费用支付的具体时点未纳入余额排期。同日回收与续作按日终净额处理。</p>'+(state.pointAssets!==null&&state.pointDebt!==null&&state.pointAssets>0?line('手工参考负债率',n(state.pointDebt)+' ÷ '+n(state.pointAssets),rate(state.pointDebt/state.pointAssets))+line('排期年末资产 − 手工资产',join(r.pointAssets??NaN,state.pointAssets),(r.pointAssets??NaN)-state.pointAssets)+line('排期年末负债 − 手工负债',join(r.pointDebt,state.pointDebt),r.pointDebt-state.pointDebt):'')+line('本次是否纳入约束',r.control?'开启':'关闭',r.control?(r.leverageOK===true?'达标':'不达标'):'仅供查看，不影响通过判定')+
 (r.limit>=0?line('当前排期资金可支撑的自营日均上限','每个投放区间可用额 ÷ 投放倍数，取最小值',r.limit)+line('资金约束下最高利润','比较零投放与满额投放',r.maxFunded):'<p class="bad">零自营投放也存在资金不足。</p>'))}
 </section>`;
 out.querySelectorAll('details').forEach(el=>el.ontoggle=()=>{if(!el.isConnected)return;expanded[el.open?'add':'delete'](+el.dataset.step);$('#expand').textContent=expanded.size===5?'全部收起':'全部展开'});
 $('#digits').onclick=()=>{precise=!precise;renderResults()};
 $('#expand').onclick=()=>{expanded=new Set(expanded.size===5?[]:[1,2,3,4,5]);renderResults()};
 $('#crosscheck').onclick=()=>{
   if(!forward){
     state.plan.rows=state.plan.rows.filter(e=>e.type!=='selfActual');
     state.plan.rows.push(...r.spans.map(s=>({type:'selfActual',start:s.start,end:new Date(Date.parse(s.end)+86400000).toISOString().slice(0,10),value:s.scale})));
     state.mode='forward';
   }else{
     state.target=Math.max(0,r.profit);
     state.plan.rows=state.plan.rows.filter(e=>e.type!=='self');
     state.plan.rows.push(...r.spans.map(s=>({type:'self',start:s.start,end:new Date(Date.parse(s.end)+86400000).toISOString().slice(0,10),value:s.scale})));
     state.plan.auto=false;state.mode='reverse';
     if(r.profit<0){toast('预计亏损，已将目标设为 0。');}
   }
   renderParameters();drawPlan();refresh();route();toast('已带入排期，展开计算过程即可交叉核验');
 };
}


function scenarioState(r){
 if(!r.ok)return {cls:'over',label:'参数需调整'};
 if(!r.fundingOK)return {cls:'short',label:'缺口 '+fmt(-r.worst.cash)+'万'};
 if(r.control&&r.leverageOK!==true)return {cls:'over',label:'年末负债率超限'};
 return {cls:'good',label:r.control?'两项校验通过':'资金充足 · 未约束负债率'};
}
let analysisMetric=null,analysisRows=[];
function renderScenarios(){
 const forward=state.mode==='forward',control=state.considerLeverage!==false;
 const groups=forward?scaleLevels:targetLevels,limits=control?[.7,.75,.8]:[null];
 const metrics={self:'自营日均规模',profit:'预计年度利润',turnover:'自营年度发生额',cash:'最低超额备付（负数缺口）',ratio:'年末资产负债率'};
 const metric=analysisMetric||(forward?'profit':'self');
 const current=solve(state),baseline=current.ok?current.self:0;
 analysisRows=invalidDaily.size?[]:buildAnalysis(state);
 const count=analysisRows.length,passed=analysisRows.filter(s=>s.result.allOK).length;
 const funding=analysisRows.filter(s=>s.result.ok&&!s.result.fundingOK).length;
 const leverage=analysisRows.filter(s=>s.result.ok&&s.result.control&&s.result.leverageOK!==true).length;
 const losses=analysisRows.filter(s=>s.result.ok&&s.result.profit<0).length;
 const invalid=analysisRows.filter(s=>!s.result.ok).length;
 const money=v=>Number.isFinite(v)?fmt(v):'—';
 const display=v=>v===null?'—':metric==='ratio'?pct(v):money(v);
 const cell=(capital,group,limit)=>{
   const idx=analysisRows.findIndex(s=>s.capital===capital&&(forward?s.factor===group:s.target===group)&&(!control||s.leverageLimit===limit));
   if(idx<0)return '<td class="matrix-invalid">请补全参数</td>';
   const s=analysisRows[idx],r=s.result,st=analysisStatus(r);
   const full=r.ok?'自营日均 '+money(r.self)+'万元，预计利润 '+money(r.profit)+'万元，最低超额备付 '+money(r.worst.cash)+'万元，年末负债率 '+(r.pointRatio===null?'待定':pct(r.pointRatio))+'，'+st.label:r.errors.map(e=>e.message).join('，');
   return '<td class="matrix-'+st.kind+'"><button type="button" data-analysis-apply="'+idx+'" title="'+full+'" aria-label="应用资本'+capital+'万元，'+(forward?'投放'+group+'倍':'目标利润'+group+'万元')+'，'+full+'"><strong>'+display(analysisValue(r,metric))+'</strong><small>'+st.label+'</small></button></td>';
 };
 const html=`<section class="panel analysis-panel">
 <div class="analysis-heading"><div><h2>不同场景结果分析矩阵</h2><p>${forward?'当前自营日均 '+money(baseline)+' 万元，以相同日期节奏比较不同投放比例。':'比较不同注册资本、目标利润和年末负债率上限。'}融资及内部、外部债权排期沿用当前输入。</p></div>
 <label>查看指标 <select data-analysis-metric aria-label="矩阵展示指标">${Object.entries(metrics).map(([k,v])=>'<option value="'+k+'" '+(k===metric?'selected':'')+'>'+v+'</option>').join('')}</select></label></div>
 <div class="analysis-counts"><span><b>${count}</b> 个场景</span><span class="ok"><b>${passed}</b> 个可行</span><span><b>${funding}</b> 个资金不足</span><span><b>${leverage}</b> 个年末未达标</span><span><b>${losses}</b> 个预计亏损</span>${invalid?'<span>'+invalid+' 个参数无效</span>':''}</div>
 ${forward&&baseline===0?'<p class="analysis-note">当前自营投放为零，各投放比例结果相同。填写自营规模后即可比较。</p>':''}
 <div class="table-scroll analysis-table"><table><caption>${metrics[metric]} · ${metric==='ratio'?'百分比':'万元'} · 点击单元格可带入场景核验</caption><thead>
 <tr><th rowspan="${control?2:1}">注册资本</th>${groups.map(g=>'<th colspan="'+limits.length+'">'+(forward?g+' 倍投放':g+' 万元目标利润')+'</th>').join('')}</tr>
 ${control?'<tr>'+groups.map(()=>limits.map(l=>'<th>负债率上限 '+pct(l)+'</th>').join('')).join('')+'</tr>':''}
 </thead><tbody>${capitalLevels.map(c=>'<tr><th scope="row">'+fmt(c/10000,1)+' 亿元</th>'+groups.map(g=>limits.map(l=>cell(c,g,l)).join('')).join('')+'</tr>').join('')}</tbody></table></div>
 <p class="analysis-note">资金校验始终开启，${control?'仅 12 月 31 日日终负债率参与约束':'年末负债率不参与约束'}。绿色表示资金及已启用的负债率约束通过，利润盈亏以数值为准。橙色资金不足，红色年末超限。资金不足与年末未达标可能同时出现，统计可重叠。改变上限不会自动调整融资。</p>
 </section>`;
 $('#analysisInline').innerHTML=html;
 $('#scenariosView').innerHTML=html;
}


function hydrateIcons(){document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);el.removeAttribute('data-icon');});}
function route(){
  const requested=location.hash.slice(1);activeView=['calculator','scenarios'].includes(requested)?requested:'calculator';
  $('#pageTitle').textContent=activeView==='calculator'?(state.mode==='forward'?'业务规模预测利润':'目标利润倒算规模'):'场景对比';
  for(const view of ['calculator','scenarios'])$('#'+view+'View').hidden=view!==activeView;
  document.querySelectorAll('[data-nav]').forEach(el=>{el.classList.toggle('active',el.dataset.nav===activeView);if(el.dataset.nav===activeView)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  if(activeView==='scenarios')renderScenarios();
  document.querySelectorAll('[data-mode]').forEach(e=>{e.classList.toggle('active',e.dataset.mode===state.mode);e.setAttribute('aria-pressed',String(e.dataset.mode===state.mode))});
  $('#leverageToggle').checked=state.considerLeverage;
  hydrateIcons();
}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({version:1,parameters:state}));}catch{}}
let toastTimer;
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3200);}
function syncDaily(){
 for(const key of ['bills','loans','internal','external'])state[key]=planAverage(state.plan,key);
 const solved=solve(state);
 if(solved.ok)state.selfScale=solved.self;
 for(const key of ['bills','loans','internal','external','selfScale']){
   const input=$('#input-'+key);
   if(input&&input!==document.activeElement&&!invalidDaily.has(key))input.value=Number(state[key].toFixed(8));
 }
}
function refresh(){syncDaily();renderResults();renderScenarios();persist();}

document.addEventListener('input',e=>{
  if(e.target.matches('[data-analysis-metric]')){analysisMetric=e.target.value;renderScenarios();return}

  if(e.target.id==='leverageToggle'){state.considerLeverage=e.target.checked;renderParameters();refresh();return}
  const el=e.target.closest('[data-field]');if(!el)return;
  const key=el.dataset.field,nullable=defaults[key]===null;
  state[key]=el.value.trim()===''?(nullable?null:NaN):Number(el.value)/(el.dataset.percent==='true'?100:1);
  if(['bills','loans','internal','external','selfScale'].includes(key)){
    if(setPlanAverage(state.plan,key==='selfScale'?'selfActual':key,state[key])){invalidDaily.delete(key);drawPlan()}else invalidDaily.add(key);
  }
  refresh();
  document.querySelectorAll(`[data-preset="${key}"]`).forEach(btn=>{btn.classList.toggle('selected',Number(btn.dataset.value)===state[key]);btn.setAttribute('aria-pressed',String(Number(btn.dataset.value)===state[key]));});
});
document.addEventListener('click',e=>{
  const matrixCell=e.target.closest('[data-analysis-apply]');
  if(matrixCell){
    const chosen=analysisRows[+matrixCell.dataset.analysisApply];
    if(!chosen)return;
    state.capital=chosen.capital;
    if(state.considerLeverage)state.leverageLimit=chosen.leverageLimit;
    if(state.mode==='forward')state.plan=structuredClone(chosen.plan);
    else state.target=chosen.target;
    invalidDaily.clear();drawPlan();renderParameters();refresh();
    location.hash='calculator';$('#resultsColumn').scrollIntoView({behavior:'smooth',block:'start'});
    toast('已带入所选场景');return;
  }

  const mode=e.target.closest('[data-mode]');
  if(mode){state.mode=mode.dataset.mode;drawPlan();renderParameters();refresh();route();return}

  const preset=e.target.closest('[data-preset]');if(preset){state[preset.dataset.preset]=Number(preset.dataset.value);renderParameters();refresh();return;}
  const switchTab=e.target.closest('[data-switch-tab]');if(switchTab){e.preventDefault();activeTab=switchTab.dataset.switchTab;renderParameters();$('#input-bills')?.focus();return;}
  const target=e.target.closest('[data-target]');if(target){selectedTarget=Number(target.dataset.target);renderScenarios();return;}
  const scene=e.target.closest('[data-scenario-capital]');if(scene){state.capital=Number(scene.dataset.scenarioCapital);state.leverageLimit=Number(scene.dataset.scenarioLimit);state.target=Number(scene.dataset.sceneTarget);activeTab='goal';renderParameters();refresh();location.hash='calculator';window.scrollTo({top:0,behavior:'smooth'});toast('已应用所选场景，融资配置保持当前输入');return;}
});
$('#resetBtn').addEventListener('click',()=>$('#resetDialog').showModal());
$('#resetDialog').addEventListener('close',()=>{if($('#resetDialog').returnValue!=='confirm')return;invalidDaily.clear();state={...defaults,occupied:0,financeProfile:true,separateRates:true,selfScale:0,mode:'reverse',considerLeverage:true,plan:sample(defaults)};drawPlan();activeTab='goal';renderParameters();refresh();route();toast('已恢复初始示例参数');});

function exportCSV(){
  const r=solve(state);if(!r.ok){toast('请先补全有效参数');return;}
  const csv=createReportCSV(state);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='盈策-测算与场景分析矩阵.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已导出当前测算及场景分析矩阵');
}
$('#exportBtn').addEventListener('click',exportCSV);
window.addEventListener('hashchange',route);
renderParameters();renderResults();renderScenarios();route();hydrateIcons();
