"""Actual static CSV controls independently recomputed; field/force units, zero and undefined ratio are never conflated."""
import math
FIELDS=['field_model','Q_C','Q_uC','r_m','probe_x_m','q_C','q_nC','Ex_N_per_C','E_abs_N_per_C','Fx_N','F_abs_N','Fx_over_q_N_per_C','quotient_defined','quotient_status','E_direction','F_direction']
def close(a,b):assert math.isfinite(a)and abs(a-b)<=max(1e-14,1e-12*abs(b)),(a,b)
def expected(mode,value):
 probe=mode=='probe';q=value if probe else 2;ex=2000 if probe else 25000*value;fx=2e-6*value if probe else 5e-5*value;defined=q!=0
 direction=lambda x:'none'if x==0 else'right'if x>0 else'left'
 return dict(field_model='uniform'if probe else'point-charge',Q_C=None if probe else value*1e-6,Q_uC=None if probe else value,r_m=None if probe else .6,probe_x_m=.6,q_C=q*1e-9,q_nC=q,Ex_N_per_C=ex,E_abs_N_per_C=abs(ex),Fx_N=fx,F_abs_N=abs(fx),Fx_over_q_N_per_C=ex if defined else None,quotient_defined=defined,quotient_status='defined'if defined else'undefined-at-q=0',E_direction=direction(ex),F_direction=direction(fx))
def validate(rows,mode,values):
 assert len(rows)==len(values)and rows;strict=wide=nulls=bools=0
 for r,value in zip(rows,values):
  assert len(r)==24 and None not in r and None not in r.values()and r['mode']==mode and float(r['control'])==value
  assert r['control_unit']==('nC'if mode=='probe'else'μC')and float(r['k_N_m2_C2'])==9e9
  assert r['summary_policy']=='latest-session-summary; not contemporaneous per trial'and 'static external field'in r['model_scope']and 'not net force'in r['model_scope']
  for key,want in expected(mode,value).items():
   actual=r[key]
   if want is None:assert actual=='';nulls+=1
   elif type(want)is bool:assert actual==str(want).lower();bools+=1
   elif isinstance(want,str):assert actual==want
   else:
    num=float(actual);close(num,want);strict+=1;assert abs(num-want)<=max(1e-8,.01*abs(want));wide+=1
    assert not actual.startswith("'")
    if want==0:assert num==0
    else:assert(num>0)==(want>0)
  assert float(r['E_abs_N_per_C'])>=0 and float(r['F_abs_N'])>=0
 assert len({r['trial']for r in rows})==len(rows)
 return{'mode':mode,'passed':True,'rows':len(rows),'columns':24,'complete_static_trials':len(rows),'strict_SI_checks':strict,'legacy_C3_comparisons':wide,'exact_null_checks':nulls,'exact_boolean_checks':bools,'not_apparatus_measurements':True}
