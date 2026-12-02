"""Offline check of actual browser-captured visible scalar readouts and vector labels; relative <=1%, exact signs/zeros. Not device readability certification."""
import hashlib,json,re,sys
from pathlib import Path
from ch43_csv_checks import expected,metadata
D=Path(sys.argv[1]);reports=[]
num=r'([-−+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?)'
for browser in json.loads((D/'svg-results.json').read_text()):
 count=zero=0
 def check(actual,want):
  global count,zero
  count+=1
  assert actual==0 if want==0 else actual*want>0 and abs(actual-want)<=.01*abs(want),(actual,want)
  if want==0:zero+=1
 for state in browser['states']:
  m=metadata(state['mode'],state['parameter']);s=expected(state['mode'],state['parameter'],state['u'])
  vals=[state['parameter']] if state['mode']=='reference' else [state['parameter'],state['u']]
  vals += [m[k] for k in ['phiA_V','phiB_V','U_AB_V','U_BA_V','EpA_J','EpB_J','W_AB_J','W_BA_J','delta_Ep_AB_J','Ex_N_per_C','Fx_N']]
  if state['mode']=='equipotential': vals += [s[k]for k in ['x_m','y_m','s_m','phi_V','Ep_J','W_A_to_u_J','delta_Ep_J']]
  text=state['readout'].replace('−','-');got=[float(x)for x in re.findall(r'=\s*'+num,text)]
  assert len(got)==len(vals),(len(got),len(vals),text)
  for a,w in zip(got,vals):check(a,w)
  for v in state['vectors']:
   a=re.search(r'=\s*'+num,v['label'].replace('−','-'));assert a
   check(float(a.group(1)),m['Ex_N_per_C'if v['kind']=='E'else'Fx_N'])
 reports.append(dict(browser=browser['browser'],passed=True,visible_scalar_checks=count,exact_zero_checks=zero,captured_states=len(browser['states'])))
(D/'visible-readout-results.json').write_text(json.dumps(dict(passed=True,scope=__doc__,captured_input_sha256=hashlib.sha256((D/'svg-results.json').read_bytes()).hexdigest(),results=reports),ensure_ascii=False,indent=2)+'\n');print(reports)
