import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../dist/model.mjs';
import {sample} from '../dist/plan.mjs';
import {buildAnalysis,analysisStatus,analysisValue} from '../dist/analysis.mjs';
import {createReportCSV} from '../dist/report.mjs';
const f=()=>({...defaults,financeProfile:true,separateRates:true,mode:'reverse',plan:sample(defaults,2026)});
test('Inverse matrix covers all requested capital, target and optional limit combinations',()=>{
 const p=f(),rows=buildAnalysis(p);
 assert.equal(rows.length,60);
 assert.equal(new Set(rows.map(s=>[s.capital,s.target,s.leverageLimit].join())).size,60);
 assert.ok(rows.every(s=>Math.abs(s.result.profit-s.target)<1e-6));
 p.considerLeverage=false;assert.equal(buildAnalysis(p).length,20);
});
test('Forward matrix changes business exposure without changing dates, debt, or the source plan',()=>{
 const p=f();p.mode='forward';p.plan.rows.push({type:'selfActual',start:'2026-01-01',end:'2027-01-01',value:50000});
 const snapshot=JSON.stringify(p),rows=buildAnalysis(p);
 assert.equal(rows.length,75);
 for(const s of rows){
   assert.ok(Math.abs(s.result.self-50000*s.factor)<1e-6);
   assert.equal(s.result.q.bills,30000);assert.equal(s.result.q.loans,50000);
   assert.equal(s.plan.rows.at(-1).start,'2026-01-01');
   assert.equal(analysisValue(s.result,'cash'),s.result.worst.cash);
 }
 assert.equal(JSON.stringify(p),snapshot);
 p.considerLeverage=false;assert.equal(buildAnalysis(p).length,25);
 assert.ok(createReportCSV(p).includes('结果分析矩阵'));
});
test('Matrix reports simultaneous funding and leverage failures, and disabling leverage retains liquidity',()=>{
 const r={ok:true,fundingOK:false,control:true,leverageOK:false,pointRatio:.85};
 assert.equal(analysisStatus(r).label,'资金不足 · 年末负债率超限');
 assert.equal(analysisStatus({...r,control:false}).label,'资金不足');
 assert.equal(analysisStatus({...r,control:false,fundingOK:true}).label,'可行');
});
