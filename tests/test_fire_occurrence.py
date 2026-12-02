import sys, unittest, tempfile, json
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
from urllib.parse import urlsplit,parse_qs
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import fire_occurrence as f
class FOD(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.cache=Path(self.tmp.name);self.q={k:[str(v)] for k,v in dict(lat=40,lon=-105,radius=50,start=2020,end=2026).items()}
    def tearDown(self): self.tmp.cleanup()
    def fake(self,args,**kwargs):
        q=parse_qs(urlsplit(args[-1]).query)
        self.assertIn('2024',q['where'][0])
        if q.get('returnCountOnly')==['true']: data={'count':1001}
        else:
            i=int(q['resultOffset'][0]); data={'features':[{'attributes':{'objectid':j,'discovery_date':1577836800000,'fire_size':5}} for j in range(i,min(i+1000,1001))]}
        return SimpleNamespace(returncode=0,stdout=json.dumps(data).encode(),stderr=b'')
    def test_paginate_and_cache(self):
        with patch.object(f.subprocess,'run',side_effect=self.fake) as run:
            result=f.fetch_occurrence(self.q,self.cache,'curl',{});self.assertEqual(result['count'],1001);self.assertEqual(result['end'],2024);self.assertEqual(run.call_count,3);self.assertEqual(f.fetch_occurrence(self.q,self.cache,'curl',{}),result);self.assertEqual(run.call_count,3)
    def test_incomplete_fails(self):
        with patch.object(f.subprocess,'run',side_effect=[SimpleNamespace(returncode=0,stdout=b'{"count": 2}'),SimpleNamespace(returncode=0,stdout=b'{"features": []}')]):
            with self.assertRaises(RuntimeError):f.fetch_occurrence(self.q,self.cache,'curl',{})
        self.assertFalse(list(self.cache.glob('*.json')))
    def test_no_reported_fires(self):
        with patch.object(f.subprocess,'run',return_value=SimpleNamespace(returncode=0,stdout=b'{"count": 0}')):
            self.assertEqual(f.fetch_occurrence(self.q,self.cache,'curl',{})['records'],[])
if __name__=='__main__':unittest.main()
