"""Offline precision checks of actual captured SVG text; no browser/product rerun, scientific nulls never treated as zero."""
import hashlib,json,os,re
from pathlib import Path
from ch42_csv_checks import expected,metadata
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH42_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch42-interaction-pilot')))
def nums(text):return[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',text.replace('−','-'),re.I)]
results=[]
for suite in json.loads((O/'svg-results.json').read_text()):
 n=zero=undefined=0
 for s in suite['states']:
  z=expected(s['mode'],s['control'],s['u']);md=metadata(s['mode'],s['control']);actual=nums(s['readout'])
  if s['mode']=='path':
   want=[s['control'],s['u'],z['s_m'],md['S_m']];second=[t['text']for t in s['texts']if t['text'].startswith('x=')];assert len(second)==1;actual+=nums(second[0].split('；')[0]);want += [z['x_m'],z['y_m']]
  else:
   want=[s['control'],.2,0,400,z['Ep_J']];second=[t['text']for t in s['texts']if t['text'].startswith('Ep/q=')];assert len(second)==1
   if s['control']==0:assert second[0].startswith('Ep/q=未定义（q=0，不能作0/0）');undefined+=1
   else:actual+=nums(second[0].split('；')[0]);want+=[400]
  assert len(actual)==len(want),(actual,want)
  for a,w in zip(actual,want):
   if w==0:assert a==0;zero+=1
   else:assert abs(a-w)<=.01*abs(w)and(a>0)==(w>0),(a,w,s['readout'])
   n+=1
 assert n==611 and undefined==1
 results.append(dict(browser=suite['browser'],passed=True,additional_textual_readings=n,exact_zero_readings=zero,zero_charge_undefined_ratio_texts=undefined,geometry_suite_readings=suite['counts']['visible_readouts'],combined_readings=n+suite['counts']['visible_readouts'],source_hashes=suite['source_hashes'],captured_input_sha256=hashlib.sha256((O/'svg-results.json').read_bytes()).hexdigest(),scope=__doc__))
(O/'readout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps(results,ensure_ascii=False))
