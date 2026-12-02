"""Public USDA FPA FOD queries. No missing response is interpreted as zero fires."""
import json, math, subprocess, hashlib, time
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlencode
URL='https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_FireOccurrenceCurrentEdition_01/MapServer/0/query'
FIRST,LAST=1992,2024

def fetch_occurrence(q, cache, curl, env):
    def one(k): return q.get(k,[''])[0]
    lat,lon=float(one('lat')),float(one('lon'))
    radius=int(one('radius')); start=max(FIRST,int(one('start'))); end=min(LAST,int(one('end')))
    if not (-90<lat<90 and -180<=lon<=180 and radius in (10,25,50,100) and FIRST<=start<=end<=LAST):
        raise ValueError('Invalid location, radius or fire archive years.')
    cache.mkdir(parents=True,exist_ok=True)
    key=hashlib.sha256(f'v7:{lat}:{lon}:{radius}:{start}:{end}'.encode()).hexdigest()[:24]
    path=cache/f'fod_{key}.json'
    if path.exists() and time.time()-path.stat().st_mtime<86400*30:
        return json.loads(path.read_text(encoding='utf-8'))
    params={'f':'json','where':f'fire_year >= {start} AND fire_year <= {end}', 'geometry':f'{lon},{lat}', 'geometryType':'esriGeometryPoint','inSR':'4326','spatialRel':'esriSpatialRelIntersects','distance':radius,'units':'esriSRUnit_Kilometer','returnGeometry':'false'}
    def request(p):
        r=subprocess.run([curl,'--fail','--silent','--show-error','--location','--max-time','90','--retry','1',URL+'?'+urlencode(p)],env=env,capture_output=True)
        if r.returncode: raise RuntimeError('FPA FOD unavailable: '+r.stderr.decode(errors='replace')[:250])
        try: data=json.loads(r.stdout)
        except ValueError: raise RuntimeError('FPA FOD returned invalid JSON')
        if 'error' in data: raise RuntimeError('FPA FOD query error: '+str(data['error'])[:250])
        return data
    expected=request({**params,'returnCountOnly':'true'}).get('count')
    if not isinstance(expected,int) or expected<0 or expected>100000: raise RuntimeError('Fire query count unavailable or too large. Choose a smaller area.')
    records=[]; seen=set()
    for offset in range(0,expected,1000):
        data=request({**params,'outFields':'objectid,discovery_date,fire_size,nwcg_cause_classification,fire_name,latitude,longitude','orderByFields':'objectid ASC','resultOffset':offset,'resultRecordCount':1000})
        features=data.get('features')
        if not isinstance(features,list) or len(features)!=min(1000,expected-offset): raise RuntimeError('Incomplete fire archive page; no partial analysis was saved.')
        for f in features:
            a={k.lower():v for k,v in f['attributes'].items()}; oid=a['objectid']
            if oid in seen: raise RuntimeError('Duplicate fire archive page; retry query.')
            seen.add(oid)
            try: d=datetime.fromtimestamp(a['discovery_date']/1000,timezone.utc).date().isoformat(); size=float(a['fire_size'])
            except (ValueError,TypeError,OverflowError): raise RuntimeError('Invalid fire record; refusing incomplete fire-day analysis.')
            if not math.isfinite(size) or size<0 or not start<=int(d[:4])<=end: raise RuntimeError('Invalid fire size or date.')
            records.append({'id':oid,'date':d,'acres':size,'cause':a.get('nwcg_cause_classification') or 'Unknown','name':a.get('fire_name') or ''})
    out={'source':'USDA FPA FOD seventh edition (1992–2024)','start':start,'end':end,'radius':radius,'count':len(records),'records':records}
    # unique temp file avoids simultaneous cache writes
    import tempfile
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=cache,delete=False) as fp:
        json.dump(out,fp); tmp=Path(fp.name)
    tmp.replace(path)
    return out
