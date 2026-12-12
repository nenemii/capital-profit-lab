export const names={bills:'票据',loans:'贷款',internal:'内部债权',external:'外部债权',self:'自营权重',selfActual:'自营投放'};
export const term={bills:6,loans:12};
const day=86400000, iso=t=>new Date(t).toISOString().slice(0,10);
export function endOf(row){
  if(!term[row.type]||!row.start)return row.end;
  const [y,m,d]=row.start.split('-').map(Number),month=m-1+term[row.type];
  return iso(Math.min(Date.UTC(y,month,d),Date.UTC(y,month+1,0)));
}
export function sample(p,year=new Date().getFullYear()){
 const jan=year+'-01-01',jul=year+'-07-01',next=(year+1)+'-01-01';
 const rows=[['bills',jan,jul,p.bills],['bills',jul,next,p.bills],['loans',jan,next,p.loans],['internal',jan,next,p.internal],['external',jan,next,p.external],['self',jan,jul,1],['self',jul,next,1]];
 return {year,rows:rows.map(([type,start,end,value])=>({type,start,end,value}))};
}
export function schedule(p,evaluate,validate){
 const modern=p.financeProfile===true, forward=modern&&p.mode==='forward',control=!modern||p.considerLeverage!==false;
 if(modern)p={...p,extraEquity:0,idleRate:p.reserveRate,leverageLimit:control?p.leverageLimit:.99};
 const {year,rows}=p.plan;
 const first=Date.UTC(year,0,1),last=Date.UTC(year+1,0,1),bounds=new Set([first,last]);
 const issues=validate({...p,pointAssets:null,pointDebt:null,bills:0,loans:0,internal:0,external:0});
 if(!Number.isInteger(year)||year<2000||year>2100)issues.push({message:"测算年度无效"});
 const entries=rows.filter(row=>!modern||row.type!==(forward?'self':'selfActual')).map((row,i)=>{
   if(!Object.hasOwn(names,row.type))issues.push({message:"第 "+(i+1)+" 笔类型无效"});
   const a=Date.parse(row.start),b=Date.parse(endOf(row));
   if(!(b>a && Number.isFinite(row.value)&&row.value>=0))issues.push({message:'第 '+(i+1)+' 笔日期或金额无效'});
   for(const t of [a,b])if(first<t&&t<last)bounds.add(t);
   return {...row,a,b};
 });
 const fail=message=>({ok:false,errors:[{message}]});
 if(issues.length)return {ok:false,errors:issues};
 const times=[...bounds].sort((a,b)=>a-b),avg={bills:0,loans:0,internal:0,external:0,self:0,selfActual:0};
 const spans=times.slice(0,-1).map((t,i)=>{
   const s={start:iso(t),end:iso(times[i+1]-day),days:(times[i+1]-t)/day,bills:0,loans:0,internal:0,external:0,self:0,selfActual:0};
   for(const e of entries)if(e.a<=t&&t<e.b)s[e.type]+=e.value;
   s.share=(times[i+1]-t)/(last-first);
   for(const k in avg)avg[k]+=s[k]*s.share;
   s.margin=s.bills*p.marginRatio;
   s.source=p.capital+p.extraEquity+s.bills+s.loans;
   s.room=s.source-s.margin-s.internal-s.external-p.reserve-p.occupied;
   if(p.plan.auto&&!forward){
     s.self=Math.max(0,s.room);
   }
   return s;
 });
 if(p.plan.auto&&!forward)avg.self=spans.reduce((v,s)=>v+s.self*s.share,0);
 if(forward){
   avg.self=avg.selfActual;
   for(const s of spans)s.self=s.selfActual;
 }
 const q={...p,...avg},base=evaluate({...q,idleRate:0},0).profit;
 const contribution=p.selfRate/p.taxDivisor-p.selfTurns*p.stampRate;
 let limit=Infinity;
 for(const s of spans){
   s.factor=avg.self?s.self/avg.self:0;
   if(s.room< -1e-7)limit=-1;
   else if(s.factor)limit=Math.min(limit,Math.max(0,s.room)/s.factor);
 }
 if(!avg.self&&limit>=0)limit=0;
 const idle=x=>spans.reduce((v,s)=>v+s.share*Math.max(0,s.room-x*s.factor+(modern?p.reserve:0)),0)-(modern?p.reserve:0);
 const profit=x=>base+contribution*x+idle(x)*p.idleRate;
 let x=forward?avg.self:0;
 if(!forward&&profit(0)<p.target-1e-8){
   if(!avg.self)return fail(p.plan.auto?'没有可用于自营投放的资金，请调整融资或固定占用':'请至少为一个投放区间设置正的自营权重');
   if(contribution<=0)return fail('自营净贡献不足，无法达到目标');
   let hi=(p.target-base+(modern?p.reserve*p.reserveRate:0))/contribution,lo=0;
   for(let i=0;i<70;i++){const mid=(lo+hi)/2;if(profit(mid)>=p.target)hi=mid;else lo=mid}
   x=hi;
 }
 for(const s of spans){
   s.scale=x*s.factor;
   s.business=s.scale+s.internal+s.external;
   s.use=s.business+s.margin+p.reserve+p.occupied;
   s.cash=s.source-s.use;
   s.reserve=p.reserve+s.cash;
   s.assetTotal=s.business+s.margin+s.reserve+(modern?p.occupied:0);
   s.equalityError=s.assetTotal-s.source;
 }
 const worst=spans.reduce((a,b)=>b.cash<a.cash-1e-7?b:a);
 const dec=spans.at(-1),pointDebt=dec.bills+dec.loans;
 const pointAssets=dec.cash>=-1e-7?dec.use+dec.cash:null;
 const pointRatio=pointAssets===null?null:pointDebt/pointAssets;
 const leverageOK=pointRatio===null?null:pointRatio<=p.leverageLimit+1e-10;
 const reserveAvg=spans.reduce((v,s)=>v+s.reserve*s.share,0);
 const r=evaluate({...q,idleRate:0},x),idleIncome=idle(x)*p.idleRate,fundingOK=worst.cash>=-1e-7;
 return {...r,ok:true,errors:[],q,spans,worst,dec,base,limit,avg,days:(last-first)/day,contribution,
   reserveAvg,interestReserveAvg:p.reserve+idle(x),control,roundtripProfit:profit(x),roundtripError:forward?0:profit(x)-p.target,
   assetsAvg:spans.reduce((v,s)=>v+s.assetTotal*s.share,0),
   idleAvg:idle(x),idleIncome,depositIncome:r.depositIncome+idleIncome,profit:profit(x),
   zeroProfit:profit(0),limitProfit:limit<0?null:profit(limit),maxFunded:limit<0?null:Math.max(profit(0),profit(limit)),fundingOK,pointAssets,pointDebt,pointRatio,pointComplete:pointRatio!==null,
   leverageOK,allOK:fundingOK&&(!control||leverageOK===true),selfTurnover:x*p.selfTurns,totalBusiness:x+q.internal+q.external};
}

