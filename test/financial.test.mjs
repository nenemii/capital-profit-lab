import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,solve,scenarios} from '../dist/model.mjs';
import {sample} from '../dist/plan.mjs';
import {createReportCSV} from '../dist/report.mjs';
const f=()=>({...defaults,financeProfile:true,mode:'reverse',considerLeverage:true,plan:sample(defaults,2026)});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
test('Business projection independently reconciles interest, costs, taxes and funding equality',()=>{
 const p=f();p.mode='forward';p.plan.rows.push({type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:50000});
 const r=solve(p);
 const manual=(50000*.06+20000*.024)/1.13+12000*.011+28000*.0065-30000*.0095-50000*.0211-1120-(50000*6+20000*2)*.0006;
 near(r.profit,manual);near(r.reserveAvg,28000);
 r.spans.forEach(s=>{near(s.business+s.margin+s.reserve,s.source);assert.ok(s.reserve>=p.reserve)});
 near(r.totalBusiness+r.margin+r.reserveAvg,r.source);
});
test('Reverse to actual projection and back preserves target and schedule',()=>{
 const p=f(),a=solve(p);near(a.profit,1000);
 const next={...p,mode:'forward',plan:{...p.plan,rows:p.plan.rows.concat(a.spans.map(s=>({type:'selfActual',start:s.start,end:new Date(Date.parse(s.end)+86400000).toISOString().slice(0,10),value:s.scale})))}};
 const b=solve(next);near(a.self,b.self);near(b.profit,1000);
 p.plan.rows[1].start='2026-07-02';
 const c=solve(p);assert.equal(c.fundingOK,false);assert.equal(c.worst.start,'2026-07-01');
 p.plan.auto=true;const d=solve(p);assert.ok(d.fundingOK);near(d.profit,1000);
});
test('Ignoring year-end leverage never disables liquidity checks',()=>{
 const p=f();p.leverageLimit=.7;
 assert.equal(solve(p).allOK,false);
 p.considerLeverage=false;p.leverageLimit=NaN;
 assert.equal(solve(p).allOK,true);assert.equal(scenarios(p).length,20);
 p.plan.rows[1].start='2026-07-02';assert.equal(solve(p).allOK,false);
});
test('Other occupation defaults to zero and reduces cash without disappearing from assets',()=>{
 const p=f();assert.equal(p.occupied,0);p.occupied=6000;p.mode='forward';
 p.plan.rows.push({type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:50000});
 const r=solve(p);near(r.reserveAvg,22000);near(r.assetsAvg,r.source);
 r.spans.forEach(s=>near(s.business+s.margin+s.reserve+6000,s.source));
 const csv=createReportCSV(p);assert.ok(csv.includes('业务规模预测利润'));assert.ok(csv.includes('6000'));assert.ok(csv.includes('等式差额'));
});
test('Oversized business remains infeasible and does not invent borrowing or negative deposit income',()=>{
 const p=f();p.mode='forward';p.considerLeverage=false;
 p.plan.rows.push({type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:150000});
 const r=solve(p);assert.equal(r.allOK,false);near(r.source,110000);near(r.interestReserveAvg,0);near(r.depositIncome,r.marginIncome);
});
