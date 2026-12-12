import {solve,scenarios} from './model.mjs';
export const capitalLevels=[20000,25000,30000,35000,40000];
export const targetLevels=[1000,1500,2000,2500];
export const scaleLevels=[.5,.75,1,1.25,1.5];
export function buildAnalysis(p){
 if(p.mode!=='forward')return scenarios(p).map(s=>({...s,plan:p.plan}));
 const rows=[],limits=p.considerLeverage===false?[p.leverageLimit]:[.7,.75,.8];
 for(const capital of capitalLevels)for(const factor of scaleLevels)for(const leverageLimit of limits){
   const plan={...p.plan,rows:p.plan.rows.map(e=>e.type==='selfActual'?{...e,value:e.value*factor}:{...e})};
   const result=solve({...p,capital,leverageLimit,plan});
   rows.push({capital,factor,leverageLimit,target:p.target,plan,result});
 }
 return rows;
}
export function analysisStatus(r){
 if(!r.ok)return {kind:'invalid',label:'参数无效'};
 const issues=[];
 if(!r.fundingOK)issues.push('资金不足');
 if(r.control&&r.leverageOK!==true)issues.push('年末负债率'+(r.pointRatio===null?'待定':'超限'));
 return {kind:issues.length?(r.fundingOK?'leverage':'funding'):'pass',label:(issues.join(' · ')||'可行')+(r.profit<0?' · 预计亏损':'')};
}
export function analysisValue(r,key){
 if(!r.ok)return null;
 return {self:r.self,profit:r.profit,turnover:r.selfTurnover,cash:r.worst.cash,ratio:r.pointRatio}[key]??null;
}

