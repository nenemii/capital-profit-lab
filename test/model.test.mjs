import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults, solve, evaluate, scenarios} from '../dist/model.mjs';
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);

test('inverse target reconciles independently with all income and cost components',()=>{
  const p={...defaults},r=solve(p);assert.equal(r.ok,true);
  const netRate=.06/1.13-6*.0006;
  const nonSelf=20000*.024/1.13+30000*.4*.011+5000*.0065-30000*.0095-50000*.0211-1000-120-20000*2*.0006;
  near(r.self,(1000-nonSelf)/netRate);
  near(r.profit,1000);
  near(r.source,110000);near(r.margin,12000);
  near(r.cash,110000-(r.self+20000+12000+5000+0));
  assert.equal(r.fundingOK,true);assert.equal(r.leverageOK,null);assert.equal(r.allOK,false);
});
test('funding shortage is visible and does not add phantom borrowing',()=>{
  const p={...defaults,bills:0,loans:0,target:2500},r=solve(p);
  assert.equal(r.ok,true);assert.equal(r.fundingOK,false);assert.equal(r.financingCost,0);near(r.profit,2500);
  assert.ok(r.cash<0);near(r.idleIncome,0);
});
test('point ratio is independent from annual average borrowing; limit is an upper bound',()=>{
  const p={...defaults,pointAssets:100000,pointDebt:75000};
  const a=solve(p),b=solve({...p,leverageLimit:.7}),c=solve({...p,capital:40000});
  assert.equal(a.leverageOK,true);assert.equal(b.leverageOK,false);near(a.self,b.self);near(a.self,c.self);near(c.pointRatio,.75);near(c.cash-a.cash,10000);
  assert.equal(solve({...defaults,pointAssets:100000,pointDebt:0}).leverageOK,true);
});
test('idle interest is included before capacity, absent after capacity',()=>{
  const p={...defaults,capital:80000,idleRate:.0065};const r=solve(p);
  near(r.profit,p.target);assert.ok(r.idleIncome>0);
  const a=evaluate(p,r.self-1),b=evaluate(p,r.self+1);assert.ok(a.profit<p.target&&b.profit>p.target);
  const short=solve({...p,capital:10000,target:2500});near(short.profit,2500);near(short.idleIncome,0);assert.equal(short.fundingOK,false);
});
test('existing income can cover target without negative self-operated business',()=>{
  const r=solve({...defaults,target:0,bills:0,loans:0,staff:0,otherCost:0});assert.equal(r.self,0);assert.ok(r.profit>=0);
});
test('nonpositive business contribution cannot reach a higher target',()=>{
  const r=solve({...defaults,selfRate:0});assert.equal(r.ok,false);assert.equal(r.reason,'margin');
});
test('invalid required inputs, invalid point data and zero divisor stay visible',()=>{
  for(const p of [{...defaults,capital:NaN},{...defaults,loans:-1},{...defaults,taxDivisor:0},{...defaults,pointAssets:0},{...defaults,leverageLimit:1}])assert.equal(solve(p).ok,false);
  assert.equal(solve({...defaults,internal:0,external:0,reserve:0,pointAssets:null,pointDebt:null}).ok,true);
});
test('all 60 combinations are evaluated with unchanged manual financing',()=>{
  const rows=scenarios({...defaults});assert.equal(rows.length,60);assert.equal(new Set(rows.map(x=>[x.target,x.capital,x.leverageLimit].join('-'))).size,60);
  for(const {target,result}of rows){assert.equal(result.ok,true);near(result.profit,target);near(result.financingCost,defaults.bills*defaults.billRate+defaults.loans*defaults.loanRate);}
});
test('round-trip sweep reconciles targets across different funding and cash regimes',()=>{
  for(const capital of [10000,30000,80000])for(const idleRate of [0,.0065,.08])for(const target of [0,1000,5000]){
    const p={...defaults,capital,idleRate,target},r=solve(p);assert.equal(r.ok,true);
    assert.ok(r.profit>=target-1e-7);if(r.self>0)near(r.profit,target);
    near(r.source,r.self+r.fixedUse+r.cash);near(r.turnover,r.selfTurnover+p.internal*p.internalTurns+p.external*p.externalTurns);
  }
});
