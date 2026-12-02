'use strict';
// Browser transport for the original V3 public data endpoints.
const FFOnline = (() => {
  const fems='https://fems.fs2c.usda.gov/api/ext-climatology/';
  const fod='https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_FireOccurrenceCurrentEdition_01/MapServer/0/query';
  const cache=new Map(); let active=0; const queue=[];
  const day=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  const min=(a,b)=>a<b?a:b, max=(a,b)=>a>b?a:b;
  function url(base,p){return base+'?'+new URLSearchParams(p).toString()}
  async function limited(fn){if(active>=4)await new Promise(resolve=>queue.push(resolve));else active++;try{return await fn()}finally{if(queue.length)queue.shift()();else active--}}
  function proxy(){const s=String(globalThis.FFPP_CONFIG?.proxyURL||'').trim();if(!s)return '';const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw Error('Configured data proxy must be an HTTPS URL.');return u.href}
  async function get(target){return limited(async()=>{
    const p=proxy(),request=p?url(p.replace(/\/$/,''),{url:target}):target;
    let response;try{response=await fetch(request,{credentials:'omit',signal:AbortSignal.timeout(120000)})}catch(e){throw Error('Cannot reach '+new URL(target).hostname+'. Browser network/CORS access failed. Check connection or configure the optional data proxy (see repository README).')}
    if(!response.ok)throw Error('Data service returned HTTP '+response.status+' ('+new URL(target).hostname+').');return response.text();
  })}
  async function chunk(target,allowEmpty,ttl){const old=cache.get(target);if(old&&Date.now()-old.time<ttl)return old.promise;
    const promise=(async()=>{const text=await get(target),head=text.replace(/^\uFEFF/,'').split(/\r?\n/,1)[0];if(!/^\s*"?station(?:id|name)"?\s*,/i.test(head))throw Error('FEMS returned a non-CSV response. No analysis was saved.');const rows=csvParse(text);if(!rows.length&&!allowEmpty)throw Error('FEMS returned no records for a requested interval.');return {head,rows}})();cache.set(target,{time:Date.now(),promise});try{return await promise}catch(e){cache.delete(target);throw e}}
  function plan(kind,ids,fuel,date,startYear,now){
    if(!['nfdr','weather','hourly','wind','hourly_por'].includes(kind)||!Array.isArray(ids)||ids.length<1||ids.length>10||ids.some(x=>!/^\d+$/.test(String(x)))||!/^([VWXYZ])$/.test(fuel))throw Error('Invalid FEMS request.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'2005-01-01'||date>day(now,7))throw Error('Date outside supported period.');
    const out=[],stationIds=ids.join(','),year=+date.slice(0,4),current=+now.slice(0,4);
    const daily=kind==='nfdr'||kind==='weather';
    const push=(endpoint,p,allowEmpty=false,historical=false)=>out.push({target:url(fems+endpoint,p),allowEmpty,ttl:(historical?24:0.5)*3600000});
    if(daily){const first=Math.max(2005,Number(startYear)||2005),end=date>=now?day(now,7):date;for(let y=first;y<=+end.slice(0,4);y++)push(kind==='nfdr'?'download-nfdr-daily-summary/':'download-wx-daily-summary/',{stationIds,startDate:y+'-01-01',endDate:min(y+'-12-31',end),dataset:y<current?'observation':'all',dataFormat:'csv',...(kind==='nfdr'?{fuelModels:fuel}:{})},true,y<current);}
    else {const wind=kind==='wind';let a,b;if(wind){a=date.slice(0,7)+'-01';const n=new Date(a+'T12:00:00Z');n.setUTCMonth(n.getUTCMonth()+1);b=min(now,day(n.toISOString().slice(0,10),-1));}else if(kind==='hourly_por'){if(year>=current)throw Error('Select a completed calendar year.');a=year+'-01-01';b=year+'-12-31';}else {const recent=date>=day(now,-5);a=max('2005-01-01',day(recent?now:date,-5));b=recent?now:min(now,day(date,2));}
      const hourly=(a,b,dataset)=>push(wind?'download-weather':'download-nfdr',{stationIds,startDate:a+'T00:00:00Z',endDate:b+'T23:59:59Z',dataset,dataFormat:'csv',...(wind?{dataIncrement:'hourly'}:{fuelModels:fuel,dateTimeFormat:'UTC'})},true,b<now);
      for(let x=a;x<=b;x=day(x,12))hourly(x,min(day(x,11),b),'observation');
      if(kind==='hourly'&&date>=day(now,-5))hourly(now,day(now,7),'forecast');
    }return out;
  }
  async function fetchCsv(kind,ids,fuel,date,startYear=2005){const jobs=plan(kind,ids,fuel,date,startYear,today);if(!jobs.length)throw Error('No eligible data interval.');const blocks=await Promise.all(jobs.map(j=>chunk(j.target,j.allowEmpty,j.ttl)));const nonempty=blocks.filter(b=>b.rows.length);if(!nonempty.length)throw Error('FEMS returned no records for the selected period.');if(nonempty.some(b=>b.head!==nonempty[0].head))throw Error('FEMS CSV columns changed between intervals.');return nonempty.flatMap(b=>b.rows)}
  async function fireOccurrence(q){const lat=Number(q.get('lat')),lon=Number(q.get('lon')),radius=Number(q.get('radius')),start=Math.max(1992,Number(q.get('start'))),end=Math.min(2024,Number(q.get('end')));if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>=90||Math.abs(lon)>180||![10,25,50,100].includes(radius)||!Number.isInteger(start)||!Number.isInteger(end)||start>end)throw Error('Invalid fire association.');
    const params={f:'json',where:`fire_year >= ${start} AND fire_year <= ${end}`,geometry:`${lon},${lat}`,geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects',distance:radius,units:'esriSRUnit_Kilometer',returnGeometry:'false'};
    async function query(p){const data=JSON.parse(await get(url(fod,{...params,...p})));if(data.error)throw Error('FPA FOD query error: '+JSON.stringify(data.error).slice(0,200));return data}
    const expected=(await query({returnCountOnly:'true'})).count;if(!Number.isInteger(expected)||expected<0||expected>100000)throw Error('Fire query count unavailable or too large.');const records=[],seen=new Set();for(let i=0;i<expected;i+=1000){const data=await query({outFields:'objectid,discovery_date,fire_size,nwcg_cause_classification,fire_name,latitude,longitude',orderByFields:'objectid ASC',resultOffset:i,resultRecordCount:1000});if(!Array.isArray(data.features)||data.features.length!==Math.min(1000,expected-i))throw Error('Incomplete fire archive page. No partial analysis was saved.');for(const f of data.features){const a=Object.fromEntries(Object.entries(f.attributes).map(([k,v])=>[k.toLowerCase(),v]));if(a.objectid==null||seen.has(a.objectid)||a.discovery_date==null||a.fire_size==null)throw Error('Invalid or duplicate fire record.');seen.add(a.objectid);const d=new Date(a.discovery_date).toISOString().slice(0,10),size=Number(a.fire_size);if(!Number.isFinite(size)||size<0||+d.slice(0,4)<start||+d.slice(0,4)>end)throw Error('Invalid fire size or date.');records.push({id:a.objectid,date:d,acres:size,cause:a.nwcg_cause_classification||'Unknown',name:a.fire_name||''});}}
    return {source:'USDA FPA FOD seventh edition (1992–2024)',start,end,radius,count:records.length,records};
  }
  return {plan,fetchCsv,fireOccurrence};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FFOnline;
