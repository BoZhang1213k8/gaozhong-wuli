"""Offline verification of actual captured SVG readout text; no new browser/product execution and no fake numerical values for static null fields."""
import hashlib,json,os,re
from pathlib import Path
from ch41_csv_checks import expected
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH41_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch41-interaction-pilot')))
def nums(text):return[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',text.replace('−','-'),re.I)]
results=[]
for suite in json.loads((O/'svg-results.json').read_text()):
 n=zero=0
 for s in suite['states']:
  z=expected(s['mode'],s['control'],s['sample']['t_s']);texts=s['readouts']
  if s['mode']=='shield':want=[z['E_applied_x_N_per_C'],z['E_induced_x_N_per_C'],0,0,0]
  else:want=[z['t_s'],z['x_m'],z['y_m'],s['control'],z['vx_mps'],z['vy_mps'],z['ay_mps2'],-1000]
  actual=nums(texts[0])+nums(texts[1]);assert len(actual)==len(want),(actual,want)
  for a,w in zip(actual,want):
   if w==0:assert a==0;zero+=1
   else:assert abs(a-w)<=.01*abs(w)and(a>0)==(w>0),(a,w,texts)
   n+=1
 assert n==765;results.append(dict(browser=suite['browser'],passed=True,additional_textual_readings=n,exact_zero_readings=zero,geometry_suite_readings=suite['counts']['visible_numerical_readouts'],combined_readings=n+suite['counts']['visible_numerical_readouts'],source_hashes=suite['source_hashes'],captured_input_sha256=hashlib.sha256((O/'svg-results.json').read_bytes()).hexdigest(),scope=__doc__))
(O/'readout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps(results,ensure_ascii=False))
