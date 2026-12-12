import {schedule} from './plan.mjs';
// Money is in RMB 10,000; rates in this model are decimal fractions.
export const defaults = Object.freeze({
  capital: 30000, extraEquity: 0, target: 1000, leverageLimit: .75,
  bills: 30000, loans: 50000, billRate: .0095, loanRate: .0211,
  marginRatio: .4, marginRate: .011,
  internal: 20000, external: 0, selfRate: .06, internalRate: .024, externalRate: .035,
  selfTurns: 6, internalTurns: 2, externalTurns: 2,
  reserve: 5000, reserveRate: .0065, occupied: 0, idleRate: 0,
  staff: 1000, otherCost: 120, stampRate: .0006, taxDivisor: 1.13,
  pointAssets: null, pointDebt: null,
});

export function validate(p) {
  const errors = [];
  for (const key of Object.keys(defaults)) {
    const v = p[key];
    if ((key === 'pointAssets' || key === 'pointDebt') && v === null) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) errors.push({key, message: '请填写有效数字'});
    else if (v < 0) errors.push({key, message: '不能小于 0'});
  }
  if (p.capital <= 0) errors.push({key: 'capital', message: '注册资本须大于 0'});
  if (p.taxDivisor < 1) errors.push({key: 'taxDivisor', message: '含税折算系数不能小于 1'});
  if (p.leverageLimit >= 1) errors.push({key: 'leverageLimit', message: '负债率上限须小于 100%'});
  if (p.marginRatio > 1) errors.push({key: 'marginRatio', message: '保证金比例不能超过 100%'});
  if (p.pointAssets !== null && p.pointAssets <= 0) errors.push({key: 'pointAssets', message: '时点总资产须大于 0'});
  return errors;
}

export function evaluate(p, self) {
  const source = p.capital + p.extraEquity + p.bills + p.loans;
  const margin = p.bills * p.marginRatio;
  const fixedUse = p.internal + p.external + margin + p.reserve + p.occupied;
  const capacity = source - fixedUse;
  const cash = capacity - self;
  const businessIncome = self * p.selfRate / p.taxDivisor + p.internal * p.internalRate / p.taxDivisor + p.external * p.externalRate / p.taxDivisor;
  const depositIncome = margin * p.marginRate + p.reserve * p.reserveRate + Math.max(cash, 0) * p.idleRate;
  const financingCost = p.bills * p.billRate + p.loans * p.loanRate;
  const turnover = self * p.selfTurns + p.internal * p.internalTurns + p.external * p.externalTurns;
  const stamp = turnover * p.stampRate;
  const fixedCost = p.staff + p.otherCost;
  const profit = businessIncome + depositIncome - financingCost - stamp - fixedCost;
  return { self, source, margin, fixedUse, capacity, cash, businessIncome, depositIncome, financingCost, turnover, stamp, fixedCost, profit,
    selfIncome: self * p.selfRate / p.taxDivisor,
    internalIncome: p.internal * p.internalRate / p.taxDivisor,
    externalIncome: p.external * p.externalRate / p.taxDivisor,
    marginIncome: margin * p.marginRate, reserveIncome: p.reserve * p.reserveRate,
    idleIncome: Math.max(cash, 0) * p.idleRate, billCost: p.bills * p.billRate, loanCost: p.loans * p.loanRate,
  };
}

export function solve(p) {
  if(p.plan)return schedule(p,evaluate,validate);
  const errors = validate(p);
  if (errors.length) return { ok: false, reason: 'input', errors };
  const zero = evaluate(p, 0);
  const contribution = p.selfRate / p.taxDivisor - p.selfTurns * p.stampRate;
  let self = 0;
  if (p.target > zero.profit + 1e-8) {
    const candidates = [];
    const beforeSlope = contribution - p.idleRate;
    if (zero.capacity > 0 && beforeSlope > 0) {
      const x = (p.target - zero.profit) / beforeSlope;
      if (x >= 0 && x <= zero.capacity + 1e-7) candidates.push(x);
    }
    const base = zero.profit - Math.max(zero.capacity, 0) * p.idleRate;
    if (contribution > 0) {
      const x = (p.target - base) / contribution;
      if (x >= Math.max(zero.capacity, 0) - 1e-7) candidates.push(x);
    }
    if (!candidates.length) return { ok: false, reason: 'margin', errors: [], contribution, zero };
    self = Math.max(0, Math.min(...candidates));
  }
  const r = evaluate(p, self);
  const pointComplete = p.pointAssets !== null && p.pointDebt !== null;
  const pointRatio = pointComplete ? p.pointDebt / p.pointAssets : null;
  const leverageOK = pointComplete ? pointRatio <= p.leverageLimit + 1e-10 : null;
  const fundingOK = r.cash >= -1e-7;
  const maxFunded = r.capacity >= 0 ? Math.max(evaluate(p, 0).profit, evaluate(p, r.capacity).profit) : null;
  return { ...r, ok: true, errors: [], contribution, fundingOK, pointComplete, pointRatio, leverageOK, maxFunded,
    allOK: fundingOK && leverageOK === true,
    selfTurnover: self * p.selfTurns,
    totalBusiness: self + p.internal + p.external,
    pointHeadroom: pointComplete ? p.pointAssets * p.leverageLimit - p.pointDebt : null,
  };
}

export function scenarios(p) {
  const rows = [];
  for (const target of [1000, 1500, 2000, 2500])
    for (const capital of [20000, 25000, 30000, 35000, 40000])
      for (const leverageLimit of [.7, .75, .8]) {
        const result = solve({ ...p, target, capital, leverageLimit });
        if(!p.financeProfile||p.considerLeverage!==false||leverageLimit===.75)rows.push({ target, capital, leverageLimit, result });
      }
  return rows;
}
