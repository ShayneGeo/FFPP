// Optional Cloudflare Worker. Deploy only if direct browser access is blocked.
// Restrict this to your actual Pages origin; no credentials or generic proxy.
const ORIGIN='https://shaynegeo.github.io';
const PATHS=new Set(['/api/ext-climatology/download-nfdr-daily-summary/','/api/ext-climatology/download-wx-daily-summary/','/api/ext-climatology/download-nfdr','/api/ext-climatology/download-weather']);
export default {async fetch(req){
 const headers={'Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const respond=(m,s)=>new Response(m,{status:s,headers});
 if(req.headers.get('Origin')!==ORIGIN)return respond('Origin not allowed',403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, OPTIONS'}});
 if(req.method!=='GET')return respond('GET only',405);
 let u;try{u=new URL(new URL(req.url).searchParams.get('url'))}catch{return respond('Invalid URL',400)}
 const fems=u.hostname==='fems.fs2c.usda.gov'&&PATHS.has(u.pathname);
 const fod=u.hostname==='apps.fs.usda.gov'&&u.pathname==='/arcx/rest/services/EDW/EDW_FireOccurrenceCurrentEdition_01/MapServer/0/query';
 if(u.protocol!=='https:'||u.port||u.username||u.password||!(fems||fod)||u.href.length>4000)return respond('Target not allowed',403);
 if(fems){const ids=u.searchParams.get('stationIds')||'';if(!/^\d+(,\d+){0,9}$/.test(ids))return respond('Invalid stations',400);const a=Date.parse(u.searchParams.get('startDate')),b=Date.parse(u.searchParams.get('endDate'));if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||b-a>367*86400000)return respond('Invalid date window',400);if(u.searchParams.get('dataFormat')!=='csv')return respond('CSV only',400)}
 if(fod&&(u.searchParams.get('f')!=='json'||(!u.searchParams.has('returnCountOnly')&&u.searchParams.get('resultRecordCount')!=='1000')||!['10','25','50','100'].includes(u.searchParams.get('distance'))))return respond('Invalid fire query',400);
 try{const r=await fetch(u.href,{method:'GET',redirect:'manual',headers:{Accept:fems?'text/csv':'application/json'}});if(r.status>=300&&r.status<400)return respond('Upstream redirected; verify the endpoint before permitting redirects.',502);return new Response(r.body,{status:r.status,headers:{...headers,'Content-Type':fems?'text/csv; charset=utf-8':'application/json; charset=utf-8'}})}catch{return respond('Upstream unavailable',502)}
}};
