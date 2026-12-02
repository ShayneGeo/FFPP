'use strict';
const $ = id => document.getElementById(id);
const today = localISO(new Date());
const maxForecastDate = addDays(today,7);
const NFDR_FIELDS = ['ERC','BI','IC','SC','FM1','FM10','FM100','FM1000','KBDI','GSI','WoodyFM','HerbFM'];
const WEATHER_FIELDS = ['Tmin','Tmax','RHmin','RHmax','Precip','WindMax','GustMax','Solar','VPD','HDWI'];
const LABELS = {ERC:'Energy Release Component',BI:'Burning Index',IC:'Ignition Component',SC:'Spread Component',FM1:'1-hour fuel moisture',FM10:'10-hour fuel moisture',FM100:'100-hour fuel moisture',FM1000:'1,000-hour fuel moisture',KBDI:'Keetch–Byram Drought Index',GSI:'Growing Season Index',WoodyFM:'Live woody fuel moisture',HerbFM:'Live herbaceous fuel moisture',Tmin:'Minimum temperature',Tmax:'Maximum temperature',RHmin:'Minimum relative humidity',RHmax:'Maximum relative humidity',Precip:'24-hour precipitation',WindMax:'Maximum wind speed',GustMax:'Maximum wind gust',Solar:'Maximum solar radiation',VPD:'Mean vapor pressure deficit',HDWI:'Mean Hot-Dry-Windy Index'};
function localISO(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function utcD(s){return new Date(String(s).slice(0,10)+'T12:00:00Z')}
function addDays(s,n){const d=utcD(s);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function isoDate(raw){const v=String(raw||'').trim();if(/^\d{4}-\d\d-\d\d/.test(v))return v.slice(0,10);const d=new Date(v);return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):null}
function safe(v){return String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))}
function num(v){if(v===null||v===undefined||String(v).trim()==='')return null;const n=Number(String(v).replace(/,/g,''));return Number.isFinite(n)?n:null}
function show(v,d=1){return v===null||v===undefined||!Number.isFinite(v)?'—':Number(v).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:d})}
function normal(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'')}
function distKm(lat1,lon1,lat2,lon2){const r=Math.PI/180,a=(lat2-lat1)*r,b=(lon2-lon1)*r,x=Math.sin(a/2)**2+Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin(b/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(x)))}
function fields(r,keys){for(const k of keys){if(r[k]!==undefined&&r[k]!=='')return r[k];const hit=Object.keys(r).find(h=>normal(h)===normal(k));if(hit&&r[hit]!=='')return r[hit]}return null}
function showTab(tab){if(!results)return;activeTab=tab;disposeCharts();$('tabNav').querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));if(tab==='overview')tabOverview();else if(tab==='climatology')tabClimatology();else if(tab==='weather')tabWeather();else if(tab==='products')tabProducts();else if(tab==='hourly')tabHourly();else if(tab==='term')tabTerm();else if(tab==='growth')tabGrowth();else tabExport()}
function csvParse(text){const out=[],row=[];let v='',quote=false;const t=text.replace(/^\uFEFF/,'');for(let i=0;i<t.length;i++){const c=t[i];if(c==='"'){if(quote&&t[i+1]==='"'){v+='"';i++}else quote=!quote}else if(!quote&&(c===','||c==='\n'||c==='\r')){row.push(v);v='';if(c!==','){if(c==='\r'&&t[i+1]==='\n')i++;if(row.some(x=>x!==''))out.push([...row]);row.length=0}}else v+=c}if(v!==''||row.length){row.push(v);out.push(row)}if(!out.length)return[];const headers=out.shift();return out.map(vals=>{const r={};headers.forEach((h,i)=>r[h.trim()]=vals[i]??'');return r})}
function normalRow(row,type){const field=(...names)=>fields(row,names);const isN=type==='nfdr',isW=type==='weather';const station=String(field('StationName','stationName')||'').trim();const stationId=String(field('StationId','stationId','station_id')||'').trim().replace(/\.0$/,'');const date=isoDate(field(isW?'Date':'ObservationTime','observationTime'));if(!date||!(station||stationId))return null;const rawType=String(field(isW?'ObservationType':'NFDRType','nfdrType')||'O').toUpperCase();let vals={};if(isN)vals={ERC:num(field('ERC','energyReleaseComponent')),BI:num(field('BI','burningIndex')),IC:num(field('IC','ignitionComponent')),SC:num(field('SC','spreadComponent')),FM1:num(field('1HrFM','oneHR_TL_FuelMoisture')),FM10:num(field('10HrFM','tenHR_TL_FuelMoisture')),FM100:num(field('100HrFM','hundredHR_TL_FuelMoisture')),FM1000:num(field('1000HrFM','thousandHR_TL_FuelMoisture')),KBDI:num(field('KBDI','kbdi')),GSI:num(field('GSI','gsi')),WoodyFM:num(field('WoodyFM','woodyLFI_fuelMoisture')),HerbFM:num(field('HerbFM','herbaceousLFI_fuelMoisture'))};
  else if(isW)vals={Tmin:num(field('TemperatureMin(F)')),Tmax:num(field('TemperatureMax(F)')),RHmin:num(field('RelativeHumidityMin(%)')),RHmax:num(field('RelativeHumidityMax(%)')),Precip:num(field('Precipitation24hr(in)')),WindMax:num(field('WindSpeedMax(mph)')),GustMax:num(field('GustSpeedMax(mph)')),Solar:num(field('MaxSolarRadiation(W/m2)')),VPD:num(field('MeanVPD(kPa)','MeanVPD')),HDWI:num(field('MeanHDWI','HDWI'))};
  else vals={ERC:num(field('energyReleaseComponent','ERC')),BI:num(field('burningIndex','BI'))};
  return{station:normal(station),stationId:normal(stationId),originalStation:station||stationId,date,time:String(field('observationTime','ObservationTime')||''),type:rawType,values:vals}
}
function pickPreferred(prev,cur){if(!prev)return cur;const score=r=>(r.type==='O'?3:r.type==='F'?2:1);return score(cur)>score(prev)?cur:prev}
function aggregate(rawRows,kind,selected){
 const byDate=new Map(),aliases=new Map(),weights=new Map();
 for(const s of selected){aliases.set(normal(s.name),s.id);aliases.set(normal(s.id),s.id);weights.set(s.id,Number.isFinite(+s.weight)&&+s.weight>0?+s.weight:1)}
 let valid=0;const seenNames=new Set();
 for(const r of rawRows){const x=normalRow(r,kind);if(!x)continue;seenNames.add(x.originalStation);const match=aliases.get(x.stationId)||aliases.get(x.station);if(!match)continue;valid++;if(!byDate.has(x.date))byDate.set(x.date,new Map());const day=byDate.get(x.date);day.set(match,pickPreferred(day.get(match),x))}
 const out=new Map();const fieldsToUse=kind==='nfdr'?NFDR_FIELDS:kind==='weather'?WEATHER_FIELDS:['ERC','BI'];
 for(const [date,stations] of byDate){
  if(stations.size!==selected.length)continue;
  const entries=Array.from(stations.entries()),rows=entries.map(x=>x[1]);
  const r={date,type:rows.every(row=>row.type==='F')?'F':rows.some(row=>row.type==='F')?'Mixed':'O',stations:rows.length};let provided=0;
  for(const f of fieldsToUse){const vals=entries.map(([id,row])=>({value:row.values[f],weight:weights.get(id)}));if(vals.every(x=>Number.isFinite(x.value))){const total=vals.reduce((s,x)=>s+x.weight,0);r[f]=vals.reduce((s,x)=>s+x.value*x.weight,0)/total;provided++}else r[f]=null}
  if(provided)out.set(date,r)
 }
 return{rows:out,valid,availableNames:Array.from(seenNames).slice(0,20)}
}
function joinDaily(nfdr,weather){const days=new Map();for(const [d,r] of nfdr.rows)days.set(d,{...r});for(const [d,r] of weather.rows){const old=days.get(d);if(old)days.set(d,{...old,...Object.fromEntries(WEATHER_FIELDS.map(k=>[k,r[k]])),weatherType:r.type});else days.set(d,{...r})}return Array.from(days.values()).sort((a,b)=>a.date.localeCompare(b.date))}
async function fetchCsv(kind,ids,fuel,date){const url=`/api/data?kind=${encodeURIComponent(kind)}&stations=${encodeURIComponent(ids.join(','))}&fuel=${encodeURIComponent(fuel)}&date=${encodeURIComponent(date)}`;const res=await fetch(url);if(!res.ok){let error='FEMS CSV download failed ('+res.status+')';try{const obj=await res.json();error=obj.error||error}catch{}if(error.includes('Unknown station identifier'))error='Station identifier rejected by server. Check station catalog.';throw Error(error)}const txt=await res.text();if(txt.trim().startsWith('<'))throw Error('FEMS returned an HTML page instead of CSV');return csvParse(txt)}

if(typeof module!=='undefined'&&module.exports){module.exports={aggregate,normalRow,joinDaily,csvParse}}
