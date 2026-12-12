import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,solve} from '../dist/model.mjs';
import {sample,planAverage,setPlanAverage} from '../dist/plan.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
test('Changing average financing scales original bills without altering issue dates',()=>{
 const p=sample(defaults,2026),dates=p.rows.map(e=>e.start);
 setPlanAverage(p,'bills',40000);near(planAverage(p,'bills'),40000);
 assert.deepEqual(p.rows.map(e=>e.start),dates);
 assert.equal(p.rows[0].value,40000);assert.equal(p.rows[1].value,40000);
});
test('Zero and missing average allocations can be set and later restored',()=>{
 const p=sample(defaults,2026);setPlanAverage(p,'internal',0);near(planAverage(p,'internal'),0);
 setPlanAverage(p,'internal',22000);near(planAverage(p,'internal'),22000);
 setPlanAverage(p,'selfActual',50000);near(planAverage(p,'selfActual'),50000);
 assert.equal(setPlanAverage(p,'bills',NaN),false);
});
test('Extra equity and separate minimum-reserve and excess-reserve interest reconcile independently',()=>{
 const p={...defaults,extraEquity:5000,idleRate:.01,reserveRate:.0065,financeProfile:true,separateRates:true,mode:'forward',plan:sample(defaults,2026)};
 setPlanAverage(p.plan,'selfActual',50000);
 const r=solve(p);
 near(r.source,115000);near(r.reserveAvg,33000);
 near(r.depositIncome,12000*.011+5000*.0065+28000*.01);
 near(r.pointRatio,80000/115000);near(r.assetsAvg,r.source);
 const deficit=solve({...p,occupied:100000});
 assert.equal(deficit.fundingOK,false);near(deficit.depositIncome,12000*.011);
});
test('Restored independent excess rate affects reverse solution and roundtrip',()=>{
 const p={...defaults,financeProfile:true,separateRates:true,plan:sample(defaults,2026)};
 const a=solve({...p,idleRate:0}),b=solve({...p,idleRate:.01});
 assert.ok(b.self<a.self);near(a.profit,1000);near(b.profit,1000);
});
