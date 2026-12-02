/* Percentile/rank/median port: FireFamilyPlus WxSet.cpp Stats methods, MIT,
   Copyright (c) 2026 RMRS Missoula Fire Sciences Lab. Full license in original/.
   Logistic fit and diagnostics below are independent implementations. */
const FFPStats=(()=>{
 const sorted=a=>a.filter(Number.isFinite).slice().sort((a,b)=>a-b);
 const percentile=(a,p)=>{const z=sorted(a);return z.length?z[Math.max(0,Math.min(z.length-1,Math.trunc(z.length*p)))]:null};
 const rank=(a,v)=>{const z=sorted(a);if(!z.length||!Number.isFinite(v))return null;if(v<z[0])return 0;if(v>=z.at(-1))return 1;for(let i=z.length-1;i>=0;i--)if(z[i]<=v)return i/z.length;return 0};
 const median=a=>{const z=sorted(a);return z.length?z[Math.floor((z.length-1)/2)]:null};
 const inSeason=(date,a,b)=>{const m=date.slice(5);return a<=b?m>=a&&m<=b:m>=a||m<=b};
 const sigmoid=x=>1/(1+Math.exp(-Math.max(-40,Math.min(40,x))));
 function fit(rows){
  const n=rows.length,hits=rows.reduce((a,r)=>a+r.y,0);if(n<5||!hits||hits===n)return null;
  const m=rows.reduce((a,r)=>a+r.x,0)/n,s=Math.sqrt(rows.reduce((a,r)=>a+(r.x-m)**2,0)/n);if(!s)return null;
  let a=Math.log(hits/(n-hits)),b=0,converged=false;
  for(let j=0;j<100;j++){let g0=0,g1=0,h0=0,h1=0,h2=0;for(const r of rows){const z=(r.x-m)/s,p=sigmoid(a+b*z),w=p*(1-p);g0+=r.y-p;g1+=(r.y-p)*z;h0+=w;h1+=w*z;h2+=w*z*z}const det=h0*h2-h1*h1;if(det<1e-12)return null;const da=(h2*g0-h1*g1)/det,db=(h0*g1-h1*g0)/det;a+=da;b+=db;if(Math.abs(a)+Math.abs(b)>40)return null;if(Math.max(Math.abs(da),Math.abs(db))<1e-8){converged=true;break}}
  if(!converged)return null;const intercept=a-b*m/s,slope=b/s,predict=x=>sigmoid(intercept+slope*x);
  const order=rows.map(r=>({p:predict(r.x),y:r.y})).sort((a,b)=>a.p-b.p);let ranks=0;for(let i=0;i<n;){let j=i+1;while(j<n&&order[j].p===order[i].p)j++;for(let k=i;k<j;k++)if(order[k].y)ranks+=(i+1+j)/2;i=j}const auc=(ranks-hits*(hits+1)/2)/(hits*(n-hits));
  const deviance=-2*rows.reduce((v,r)=>{const p=Math.max(1e-10,Math.min(1-1e-10,predict(r.x)));return v+r.y*Math.log(p)+(1-r.y)*Math.log(1-p)},0);
  return {n,hits,intercept,slope,predict,auc,brier:rows.reduce((v,r)=>v+(predict(r.x)-r.y)**2,0)/n,deviance};
 }
 function pairs(days,records,key,large,multiple,event,conditional){const map=new Map();for(const f of records){if(!map.has(f.date))map.set(f.date,[]);map.get(f.date).push(f)}return days.filter(d=>Number.isFinite(d[key])).flatMap(d=>{const f=map.get(d.date)||[];if(conditional&&!f.length)return [];return [{date:d.date,x:d[key],y:Number(event==='large'?f.some(r=>r.acres>=large):event==='multiple'?f.length>=multiple:f.length>0)}]})}
 return {sorted,percentile,rank,median,inSeason,fit,pairs};
})();
if(typeof module!=='undefined')module.exports=FFPStats;
