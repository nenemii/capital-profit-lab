import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,solve} from '../dist/model.mjs';
import {createReportCSV} from '../dist/report.mjs';

test('CSV includes BOM, current calculation, all inputs and 60 evaluated scenes',()=>{
  const csv=createReportCSV({...defaults});
  assert.equal(csv.charCodeAt(0),0xfeff);
  assert.ok(csv.includes('"自营业务日均规模","'+solve(defaults).self+'"'));
  assert.ok(csv.includes('"票据日均规模","30000"'));
  const lines=csv.split('\r\n');const head=lines.findIndex(x=>x.startsWith('"目标利润","注册资本"'));
  assert.equal(lines.length-head-1,60);
  assert.ok(lines.slice(head+1).every(x=>x.includes('"待填写","待校验"')));
});
test('CSV distinguishes funding shortage and failed point ratio',()=>{
  const csv=createReportCSV({...defaults,bills:0,loans:0,pointAssets:100000,pointDebt:90000});
  assert.ok(csv.includes('"资金是否充足","否"'));
  assert.ok(csv.includes('"时点负债率是否达标","否"'));
  assert.ok(csv.includes('"缺口","0.9","超限"'));
});
