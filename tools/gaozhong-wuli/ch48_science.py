"""Independent main exact-rational reference: ch48 finite steady ohmic families; no product import or evaluation."""
from fractions import Fraction as F
import json,math
VALUES={'voltage':list(range(-12,13,3)),'section':[k/2 for k in range(9)]}
SEQUENCES={'voltage':[-6,0,3,6,12,6],'section':[0,.5,1,2,4,1]}
MODEL_FIELDS='mode parameter_value parameter_unit event t_end_s sample_count rho_ohm_m L_m S_m2 n_per_m3 e_C carrier_q_C voltage_V resistance_material_ohm conductance_S current_A E_x_V_per_m drift_vx_m_per_s F_electric_x_N F_collision_x_N F_net_x_N ax_mean_m_per_s2 power_W'.split()
SAMPLE_FIELDS='sample_index t_s phase U_V I_A R_material_ohm R_from_UI_ohm G_S E_x_V_per_m Q_signed_C W_dissipated_J x_mean_m vx_mean_m_per_s ax_mean_m_per_s2 F_electric_x_N F_collision_x_N F_net_x_N'.split()
COLUMNS='trial_id sequence mode parameter_value parameter_unit prediction_choice prediction_reason ui_started_iso ui_completed_iso event t_end_s sample_step_s'.split()+SAMPLE_FIELDS+['latest_session_summary','summary_scope']
def rational_model(mode,value):
 assert mode in VALUES and value in VALUES[mode]
 s=F(1,10**6)if mode=='voltage'else F(str(value))/10**6;u=F(str(value))if mode=='voltage'else F(6);rho=F(1,200000);length=F(2);n=F(625*10**26);e=F(16,10**20)
 resistance=rho*length/s if s else None;g=1/resistance if s else F(0);current=u*g;field=u/length if s else None;velocity=-current/(n*e*s)if s else None;fe=-e*field if s else None;fc=-fe if s else None
 return dict(zip(MODEL_FIELDS,[mode,F(str(value)),'V'if mode=='voltage'else'mm^2','ohmic'if mode=='voltage'else'steady'if s else'open-gap',20,101,rho,length,s,n,e,-e,u,resistance,g,current,field,velocity,fe,fc,F(0)if s else None,F(0)if s else None,u*current]))
def rational_state(mode,value,j):
 assert type(j)is int and 0<=j<=100
 m=rational_model(mode,value);t=F(j,5);v=m['drift_vx_m_per_s'];current=m['current_A']
 return dict(zip(SAMPLE_FIELDS,[j,t,m['event'],m['voltage_V'],current,m['resistance_material_ohm'],m['voltage_V']/current if current else None,m['conductance_S'],m['E_x_V_per_m'],current*t,m['power_W']*t,None if v is None else v*t,v,m['ax_mean_m_per_s2'],m['F_electric_x_N'],m['F_collision_x_N'],m['F_net_x_N']]))
def floating(d):return {k:(float(v)if isinstance(v,F)else v)for k,v in d.items()}
def expected_model(mode,value):return floating(rational_model(mode,value))
def state(mode,value,j):return floating(rational_state(mode,value,j))
def verify(actual,expected):
 assert list(actual)==list(expected),(list(actual),list(expected))
 for k,w in expected.items():
  a=actual[k]
  if w is None or isinstance(w,str):assert type(a)is type(w)and a==w,(k,a,w)
  else:
   assert type(a)in(int,float)and math.isfinite(a),(k,a)
   if w==0:assert a==0 and math.copysign(1,a)>0,(k,a,'+0')
   else:assert a*w>0 and abs(a-w)<=abs(w)*1e-12,(k,a,w)
def selfcheck():
 assert len(MODEL_FIELDS)==23 and len(SAMPLE_FIELDS)==17 and len(COLUMNS)==31
 cases=[];maxw=F(0);maxx=F(0)
 for mode,values in VALUES.items():
  for v in values:
   m=rational_model(mode,v);ss=[rational_state(mode,v,j)for j in range(101)]
   for s in ss:
    assert s['W_dissipated_J']>=0 and s['Q_signed_C']==m['current_A']*s['t_s']
    assert s['t_s']==F(s['sample_index'],5)
    if m['S_m2']:
     assert s['F_electric_x_N']+s['F_collision_x_N']==s['F_net_x_N']==s['ax_mean_m_per_s2']==0
     assert m['current_A']==-m['n_per_m3']*m['e_C']*m['S_m2']*s['vx_mean_m_per_s']
     assert s['x_mean_m']==s['vx_mean_m_per_s']*s['t_s']
     assert s['R_material_ohm']==m['rho_ohm_m']*m['L_m']/m['S_m2']
     maxx=max(maxx,abs(s['x_mean_m']))
    else:
     assert all(s[k]is None for k in ['R_material_ohm','R_from_UI_ohm','E_x_V_per_m','x_mean_m','vx_mean_m_per_s','ax_mean_m_per_s2','F_electric_x_N','F_collision_x_N','F_net_x_N'])
     assert s['I_A']==s['G_S']==s['Q_signed_C']==s['W_dissipated_J']==0 and s['U_V']==6
    maxw=max(maxw,s['W_dissipated_J'])
   assert ss[0]['Q_signed_C']==ss[0]['W_dissipated_J']==0
   cases.append(dict(model=floating(m),samples=[floating(s)for s in ss]))
 assert maxw==288 and maxx==F(3,1250)
 assert rational_model('voltage',0)['resistance_material_ohm']==10 and rational_state('voltage',0,0)['R_from_UI_ohm']is None
 return dict(models=18,scientific_samples=1818,designated_trials=12,designated_rows=1212,columns=31,max_W_J=float(maxw),max_abs_x_m=float(maxx),relative_tolerance=1e-12,zeros='+0 exact',nulls='domain exact',model_generated_not_apparatus_data=True,cases=cases)
if __name__=='__main__':
 from pathlib import Path
 import sys
 p=Path(sys.argv[1]);assert not p.exists();p.write_text(json.dumps(selfcheck(),ensure_ascii=False,indent=2)+'\n');print('main mathematical reference only:18 models/1818 samples; no product executed')
