"""Offline actual captured visible readouts <=1%, exact zeros/signs and undefined quotient; not readability or actual-device certification."""
import hashlib,json,re,sys
from pathlib import Path
from ch44_csv_checks import expected,metadata
D=Path(sys.argv[1]);reports=[];num=r'([-−+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?)'
for browser in json.loads((D/'svg-results.json').read_text()):
 count=zero=undefined=0
 def check(a,w):
  global count,zero
  count+=1;assert a==0 if w==0 else a*w>0 and abs(a-w)<=.01*abs(w),(a,w)
  if w==0:zero+=1
 for state in browser['states']:
  a=state['mode']=='projection';c=state['parameter'];m=metadata(state['mode'],c);s=expected(state['mode'],c,None if a else state['u']*c/20)
  vals=[c,m['delta_x_m'],.4]if a else[c,200]
  vals += [m[k]for k in['phiA_V','phiB_V','U_AB_V','U_BA_V','Ex_N_per_C','Fx_N']]
  if a:
   vals +=[m['U_over_L_V_per_m']]
   if c==90:assert '0/0，未定义；E、F仍非零'in state['readout'];undefined+=1
   else:vals +=[100]
   vals +=[m[k]for k in['EpA_J','EpB_J','W_AB_J','W_BA_J','delta_Ep_AB_J']]
  else:vals +=[s['t_s'],c/20,state['u'],s['x_m'],s['vx_m_per_s'],s['ax_m_per_s2'],0,s['phi_V'],s['U_A_to_x_V'],s['K_J'],s['Ep_J'],s['W_A_to_x_J'],s['delta_Ep_J']]
  text=state['readout'].replace('−','-');got=[float(x)for x in re.findall(r'=\s*'+num,text)];assert len(got)==len(vals),(len(got),len(vals),text)
  for actual,want in zip(got,vals):check(actual,want)
  for v in state['vectors']:
   found=re.search(r'=\s*'+num,v['label'].replace('−','-'));assert found;want=m['Ex_N_per_C']if v['kind']=='E'else m['Fx_N']if v['kind']=='F'else s['vx_m_per_s']if v['kind']=='v'else s['ax_m_per_s2'];check(float(found.group(1)),want)
 reports.append(dict(browser=browser['browser'],passed=True,captured_states=len(browser['states']),visible_scalar_checks=count,exact_zero_checks=zero,undefined_quotient_checks=undefined))
out=dict(passed=True,scope=__doc__,captured_input_sha256=hashlib.sha256((D/'svg-results.json').read_bytes()).hexdigest(),results=reports);(D/'visible-readout-results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(reports)
