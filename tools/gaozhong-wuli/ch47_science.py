"""Main independent equations for ch47: ideal finite-capacity regulated load and homogeneous steady mean transport; not apparatus data."""
import math,json
VALUES={mode:[k/2 for k in range(9)]for mode in ['capacity','section']}
SEQUENCES={mode:[0,.5,1,2,4,1]for mode in VALUES}
MODEL_FIELDS='mode parameter_value parameter_unit t_end_s t_cutoff_s cutoff_in_window event source_voltage_V capacity_C commanded_current_A n_per_m3 S_m2 e_C carrier_q_C drift_vx_m_per_s L_m E_x_V_per_m electron_electric_Fx_N electron_collision_Fx_N mean_net_Fx_N mean_ax_m_per_s2'.split()
SAMPLE_FIELDS='t_s phase I_A Q_passed_C N_passed Q_remaining_C voltage_V W_delivered_J E_remaining_J x_mean_m vx_mean_m_per_s ax_mean_m_per_s2 E_x_V_per_m F_electric_x_N F_collision_x_N F_net_x_N carrier_displacement_volume_m3'.split()
COLUMNS='trial_id sequence mode parameter_value parameter_unit prediction_choice prediction_reason ui_started_iso ui_completed_iso event t_end_s t_cutoff_s'.split()+SAMPLE_FIELDS+['latest_session_summary','summary_scope']
def expected_model(mode,value):
 a=mode=='capacity';cut=7200/value if a and value else None;window=cut is not None and cut<=7200;present=not a and value>0
 return dict(zip(MODEL_FIELDS,[mode,value,'A'if a else'mm^2',7200 if a else 20,cut,window,('no-load'if value==0 else'cutoff'if window else'still-powered')if a else('steady-transport'if present else'open-gap'),6 if a else .01,7200 if a else None,value if a else None,None if a else 6.25e28,None if a else value*1e-6,1.6e-19,None if a else-1.6e-19,-1e-4 if present else None,None if a else .01,1 if present else None,-1.6e-19 if present else None,1.6e-19 if present else None,0 if present else None,0 if present else None]))
def state(mode,value,t):
 end=7200 if mode=='capacity'else 20;assert 0<=t<=end
 if mode=='capacity':
  cut=7200/value if value else None;off=cut is not None and t>=cut;q=7200 if off else value*t;remaining=0 if off else 7200-q
  out=dict(zip(SAMPLE_FIELDS,[t,'no-load'if value==0 else'cutoff-right-limit'if off else'active',0 if off else value,q,q/1.6e-19,remaining,0 if off else 6,6*q,6*remaining,*([None]*8)]))
 else:
  exists=value>0;q=value*t;x=-t/10000 if exists else None;volume=value*1e-10*t
  out=dict(zip(SAMPLE_FIELDS,[t,'steady'if exists else'open-gap',value,q,q/1.6e-19,None,.01,q/100,None,x,-1e-4 if exists else None,0 if exists else None,1 if exists else None,-1.6e-19 if exists else None,1.6e-19 if exists else None,0 if exists else None,volume]))
 return {k:0 if isinstance(v,(float,int))and v==0 else v for k,v in out.items()}
def times(mode,value):
 end=7200 if mode=='capacity'else 20;ts=[end*(i/100)for i in range(101)];ts[-1]=end
 if mode=='capacity'and value:
  cut=7200/value
  if 0<cut<end:ts.append(cut)
 return sorted(set(ts))
# Unit-specific absolute scales frozen before product reads, plus relative2e-11.
# Exact mathematical zeros/nulls/strings are separate; microscopic force is never given charge-scale tolerance.
SCALES={'t_s':14400,'t_end_s':7200,'t_cutoff_s':14400,'parameter_value':4,'source_voltage_V':6,'capacity_C':7200,'commanded_current_A':4,'n_per_m3':6.25e28,'S_m2':4e-6,'e_C':1.6e-19,'carrier_q_C':1.6e-19,'drift_vx_m_per_s':1e-4,'L_m':.01,'E_x_V_per_m':1,'electron_electric_Fx_N':1.6e-19,'electron_collision_Fx_N':1.6e-19,'mean_net_Fx_N':1.6e-19,'mean_ax_m_per_s2':1e-4,'I_A':4,'Q_passed_C':7200,'N_passed':4.5e22,'Q_remaining_C':7200,'voltage_V':6,'W_delivered_J':43200,'E_remaining_J':43200,'x_mean_m':.002,'vx_mean_m_per_s':1e-4,'ax_mean_m_per_s2':1e-4,'F_electric_x_N':1.6e-19,'F_collision_x_N':1.6e-19,'F_net_x_N':1.6e-19,'carrier_displacement_volume_m3':8e-9}
def verify(actual,expected):
 assert list(actual)==list(expected),(list(actual),list(expected))
 for key,want in expected.items():
  got=actual[key]
  if want is None or isinstance(want,(str,bool)):assert type(got)is type(want)and got==want,(key,got,want)
  else:
   assert type(got)in(int,float)and math.isfinite(got),(key,got)
   if want==0:assert got==0,(key,got,want)
   else:
    assert got*want>0,(key,got,want)
    assert abs(got-want)<=SCALES[key]*2e-12+abs(want)*2e-11,(key,got,want)
def selfcheck():
 assert len(MODEL_FIELDS)==21 and len(SAMPLE_FIELDS)==17 and len(COLUMNS)==31
 out=[]
 for mode,values in VALUES.items():
  for value in values:
   m=expected_model(mode,value);ts=times(mode,value);samples=[state(mode,value,t)for t in ts]
   assert ts[0]==0 and ts[-1]==m['t_end_s']and len(ts)==len(set(ts))
   for s in samples:
    assert list(s)==SAMPLE_FIELDS and s['Q_passed_C']>=0 and s['W_delivered_J']>=0
    if mode=='capacity':
     assert abs(s['Q_passed_C']+s['Q_remaining_C']-7200)<1e-10
     assert abs(s['W_delivered_J']+s['E_remaining_J']-43200)<1e-9
     assert all(s[k]is None for k in SAMPLE_FIELDS[9:])
     if s['phase']=='cutoff-right-limit':assert s['I_A']==s['voltage_V']==s['Q_remaining_C']==s['E_remaining_J']==0
    elif value:
     assert s['vx_mean_m_per_s']<0 and s['I_A']>0 and s['F_electric_x_N']<0<s['F_collision_x_N']and s['F_net_x_N']==s['ax_mean_m_per_s2']==0
     assert abs(s['Q_passed_C']-1e10*s['carrier_displacement_volume_m3'])<1e-11
    else:assert all(s[k]is None for k in SAMPLE_FIELDS[9:16])and s['Q_passed_C']==s['I_A']==0
   out.append(dict(model=m,times=ts,samples=samples))
 assert len(out)==18 and sum(len(r['samples'])for r in out)==1821
 assert sum(len(times(mode,v))for mode,seq in SEQUENCES.items()for v in seq)==1212
 return dict(parameter_states=18,scientific_samples=1821,designated_trial_rows=1212,raw_columns=31,models=out,scales=SCALES,relative_tolerance=2e-11,scale_absolute_multiplier=2e-12,exact_zeros_and_nulls=True,scope=__doc__)
if __name__=='__main__':
 d=selfcheck();print(d['parameter_states'],d['scientific_samples'],d['designated_trial_rows']);open('/tmp/ch47-main-science-reference.draft.json','w').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
