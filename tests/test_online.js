const assert=require('node:assert/strict');
const {csvParse}=require('../data.js');global.csvParse=csvParse;global.today='2026-12-02';
const api=require('../online.js');
(async()=>{
 const jobs=api.plan('nfdr',['52301'],'Y','2025-12-31',2024,today);assert.equal(jobs.length,2);assert.equal(new URL(jobs[0].target).searchParams.get('startDate'),'2024-01-01');assert.equal(new URL(jobs[1].target).searchParams.get('endDate'),'2025-12-31');
 const winds=api.plan('wind',['52301'],'Y','2024-02-01',2005,today);assert.equal(winds.length,3);assert.equal(new URL(winds[2].target).searchParams.get('endDate'),'2024-02-29T23:59:59Z');
 const hours=api.plan('hourly',['52301'],'Y','2024-07-01',2005,today);assert.equal(hours.length,1);assert.equal(new URL(hours[0].target).searchParams.get('dataset'),'observation');
 let calls=0;global.fetch=async target=>{calls++;const u=new URL(target);const yr=u.searchParams.get('startDate').slice(0,4);return new Response(`StationId,ObservationTime,ERC\n52301,${yr}-07-01T13:00:00Z,20\n`)};
 const rows=await api.fetchCsv('nfdr',['52301'],'Y','2025-12-31',2024);assert.equal(rows.length,2);await api.fetchCsv('nfdr',['52301'],'Y','2025-12-31',2024);assert.equal(calls,2);
 global.fetch=async()=>new Response('<html>login</html>');await assert.rejects(api.fetchCsv('weather',['52301'],'Y','2025-12-31',2025),/non-CSV/);
 const q=new URLSearchParams({lat:40,lon:-105,radius:10,start:2024,end:2024});global.fetch=async target=>{const p=new URL(target).searchParams;return Response.json(p.has('returnCountOnly')?{count:1}:{features:[{attributes:{objectid:1,discovery_date:Date.UTC(2024,6,1),fire_size:25}}]})};const fires=await api.fireOccurrence(q);assert.equal(fires.count,1);assert.equal(fires.records[0].date,'2024-07-01');
 global.fetch=async target=>Response.json(new URL(target).searchParams.has('returnCountOnly')?{count:2}:{features:[]});await assert.rejects(api.fireOccurrence(q),/Incomplete/);
 console.log('Browser transport: date windows, leap month, session cache, CSV rejection, fire pagination and incomplete-page rejection PASS');
})().catch(e=>{console.error(e);process.exit(1)});
