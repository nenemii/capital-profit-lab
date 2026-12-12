import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,solve} from '../dist/model.mjs';
import {sample} from '../dist/plan.mjs';
import {createReportCSV} from '../dist/report.mjs';
const f=()=>({...defaults,financeProfile:true,separateRates:true,considerLeverage:true,mode:'forward',plan:sample(defaults,2026)});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
test('Year-end denominator contains exactly margin, actual reserves and deployed business',()=>{
 const p=f();p.occupied=10000;
 p.plan.rows.push({type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:50000});
 const r=solve(p);
 near(r.pointDebt,80000);near(r.dec.margin,12000);near(r.dec.reserve,18000);near(r.dec.business,70000);
 near(r.pointAssets,100000);near(r.pointRatio,.8);assert.equal(r.leverageOK,false);
 near(r.pointAssets,r.dec.margin+r.dec.reserve+r.dec.business);
 near(r.source,110000);
 const csv=createReportCSV(p);assert.ok(csv.includes('年末保证金 + 年末实际备付 + 年末业务投放'));
});
test('Temporary high leverage does not fail the plan when December leverage passes',()=>{
 const p=f();p.leverageLimit=.7;
 p.plan.rows=[{type:'bills',start:'2026-01-01',value:100000},{type:'internal',start:'2026-01-01',end:'2027-01-01',value:20000},{type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:5000}];
 const r=solve(p);
 assert.ok(100000/(30000+100000)>.7);
 assert.ok(r.q.bills>0);near(r.dec.bills,0);near(r.pointRatio,0);
 assert.equal(r.yearEndDate,'2026-12-31');assert.equal(r.allOK,true);
});
test('Leverage toggle changes compliance only while keeping annual profit, scale and cash identical',()=>{
 const p=f();p.mode='reverse';p.leverageLimit=.7;
 const a=solve(p),b=solve({...p,considerLeverage:false});
 near(a.self,b.self);near(a.profit,b.profit);near(a.worst.cash,b.worst.cash);near(a.pointRatio,b.pointRatio);
 assert.equal(a.allOK,false);assert.equal(b.allOK,true);
 assert.equal(b.leverageOK,null);assert.equal(b.q.leverageLimit,.7);
 p.plan.rows[1].start='2026-07-02';
 const c=solve({...p,considerLeverage:false});assert.equal(c.fundingOK,false);assert.equal(c.allOK,false);
});
test('A minimum reserve shortfall does not conceal a computable December leverage ratio',()=>{
 const p=f();p.plan.rows=[{type:'internal',start:'2026-01-01',end:'2027-01-01',value:20000},{type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:9000}];
 const r=solve(p);near(r.dec.reserve,1000);near(r.pointAssets,30000);near(r.pointRatio,0);
 assert.equal(r.leverageOK,true);assert.equal(r.fundingOK,false);assert.equal(r.allOK,false);
});
