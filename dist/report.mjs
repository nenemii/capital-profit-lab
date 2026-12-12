import {endOf,names} from './plan.mjs';
import {solve, scenarios} from './model.mjs';

export function createReportCSV(p) {
  const r=solve(p);
  if(!r.ok) throw new Error('Invalid calculation inputs');
  const labels={capital:'注册资本',extraEquity:'其他自有资金',target:'年度目标利润',leverageLimit:'负债率上限',bills:'票据日均规模',loans:'贷款日均规模',billRate:'票据综合年成本',loanRate:'贷款年成本',marginRatio:'保证金比例',marginRate:'保证金年利率',internal:'内部债权日均规模',external:'外部债权日均规模',selfRate:'自营含税年化收益率',internalRate:'内部债权含税年化收益率',externalRate:'外部债权含税年化收益率',selfTurns:'自营年周转次数',internalTurns:'内部债权年周转次数',externalTurns:'外部债权年周转次数',reserve:'日常备付资金',reserveRate:'备付年利率',occupied:'其他资金占用',idleRate:'剩余资金年收益率',staff:'人工成本',otherCost:'其他费用',stampRate:'印花税综合测算系数',taxDivisor:'含税折算系数',pointAssets:'时点总资产',pointDebt:'时点总负债'};
  const rows=[['盈策业务规模测算','金额单位：万元；利率为小数；利润为年度税前'],['注意','融资缺口未自动融资，新增融资成本未计入。时点数据独立于日均规模。'],[],['输入参数','值']];
  if(p.plan){
    rows[1]=['测算年度',p.plan.year,p.plan.auto?'自营按可用资金分配':'自营按手动权重分配','起日计入，到期日不计，日终核验'];
    rows.push(['类型','开始','结束','金额或权重'],...p.plan.rows.filter(e=>!p.plan.auto||e.type!=="self").map(e=>[names[e.type],e.start,endOf(e),e.value]));
    rows.push([],['开始','截至','天数','票据','贷款','来源','保证金','内部债权','外部债权','自营','总占用','日终余缺'],...r.spans.map(s=>[s.start,s.end,s.days,s.bills,s.loans,s.source,s.margin,s.internal,s.external,s.scale,s.use,s.cash]));
    rows.push(['最低结余',r.worst.cash],['最紧区间起日',r.worst.start],['日均投放上限',r.limit<0?'固定占用超限':r.limit]);
  }
  for(const k of Object.keys(labels)){
    const v=p.plan?({...r.q,pointAssets:r.pointAssets,pointDebt:r.pointDebt})[k]:p[k];
    rows.push([labels[k],v===null?'未填写':v]);
  }
  rows.push([],['当前测算','结果'],['自营业务日均规模',r.self],['自营全年周转业务量',r.selfTurnover],['三类业务合计日均规模',r.totalBusiness],['年度利润',r.profit],['业务收益',r.businessIncome],['存放收益',r.depositIncome],['融资成本',r.financingCost],['人工及其他费用',r.fixedCost],['印花税',r.stamp],['资金来源',r.source],['资金占用',r.self+r.fixedUse],['资金结余（负数为缺口）',r.cash],['资金是否充足',r.fundingOK?'是':'否'],['时点负债率',r.pointRatio??'待填写'],['时点负债率是否达标',r.leverageOK===null?'待校验':r.leverageOK?'是':'否'],[],['全部60种场景：融资及其他参数沿用当前输入'],['目标利润','注册资本','负债率上限','自营日均规模','自营全年业务量','年度利润','资金结余（负数为缺口）','资金状态','时点负债率','时点校验']);
  for(const s of scenarios(p)){const q=s.result;rows.push([s.target,s.capital,s.leverageLimit,q.ok?q.self:'无有效结果',q.ok?q.selfTurnover:'',q.ok?q.profit:'',q.ok?q.cash:'',q.ok?(q.fundingOK?'充足':'缺口'):'参数异常',q.ok?(q.pointRatio??'待填写'):'',q.ok?(q.leverageOK===null?'待校验':q.leverageOK?'达标':'超限'):'']);}
  if(p.plan){
    const head=rows.findIndex(a=>a[0]==='目标利润');
    rows[head].push('最低日终结余','最紧区间起日');
    scenarios(p).forEach(({result},i)=>rows[head+1+i].push(result.worst?.cash??'',result.worst?.start??''));
    for(const a of rows)for(let i=0;i<a.length;i++)if(typeof a[i]==='string')a[i]=a[i].replaceAll('时点','年末').replaceAll('待填写','年末缺资').replaceAll('待校验','年末缺资').replaceAll('资金结余（','日均资金结余（');
  }
  const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  return csv;
}
