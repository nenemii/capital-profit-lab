import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,solve,scenarios} from '../dist/model.mjs';
import {sample,endOf} from '../dist/plan.mjs';
import {createReportCSV} from '../dist/report.mjs';
const fixture=()=>({...defaults,plan:sample(defaults,2026)});
test('A one-day rollover gap fails despite a positive average and passing December ratio',()=>{
 const p=fixture();p.plan.rows[1].start='2026-07-02';
 const r=solve(p);
 assert.equal(r.worst.start,'2026-07-01');
 assert.equal(r.worst.end,r.worst.start);
 assert.ok(r.cash>0&&r.leverageOK&&!r.fundingOK);
 assert.equal(r.worst.margin,0);
 assert.equal(r.dec.margin,12000);
 assert.equal(r.pointDebt,80000);
 assert.equal(r.pointAssets,110000);
 p.plan.auto=true;
 const a=solve(p);
 assert.ok(a.allOK&&a.spans.every(s=>s.use<=s.source));
 assert.ok(Math.abs(a.self-r.self)<1e-6);
 assert.ok(createReportCSV(p).includes('2026-07-01'));
 assert.equal(scenarios(p).length,60);
});
test('Prior year loan, last day bill, leap year and simultaneous release',()=>{
 const p=fixture();p.plan=sample(defaults,2024);
 p.plan.rows[2].start='2023-12-31';
 p.plan.rows.push({type:'bills',start:'2024-12-31',value:100});
 const r=solve(p);
 assert.equal(r.days,366);
 assert.equal(r.dec.loans,0);
 assert.equal(r.dec.bills,30100);
 assert.equal(r.dec.margin,12040);
 assert.equal(r.pointRatio,null);
 assert.equal(endOf({type:'bills',start:'2023-08-31'}),'2024-02-29');
});
test('Interest on positive cash only, with weighted business and separate debt draws',()=>{
 const p=fixture();p.idleRate=.0065;p.plan.rows[6].value=2;p.plan.rows[4].value=100;
 const r=solve(p);
 assert.equal(r.spans[1].scale,2*r.spans[0].scale);
 assert.ok(Math.abs(r.profit-1000)<1e-7);
 assert.ok(r.idleAvg>r.cash);
 assert.ok(Math.abs(r.self-r.spans.reduce((a,s)=>a+s.scale*s.days/365,0))<1e-6);
});
test('Fixed commitments can make even zero discretionary allocation infeasible',()=>{
 const p=fixture();p.plan.rows[3].value=100000;
 const r=solve(p);assert.equal(r.maxFunded,null);assert.equal(r.fundingOK,false);
});
