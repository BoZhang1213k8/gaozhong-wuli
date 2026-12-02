"""Recompute actual downloaded static-trial records from controls, not display model; strict SI and sign/zero semantics."""
import math
NUM=['k_N_m2_C2','q1_C','q2_C','q1_uC','q2_uC','r_m','r_cm','x1_m','x2_m','q_product_C2','F_abs_N','F1x_N','F2x_N','inv_r2_m2','Fr2_N_m2','Fsum_N']
def close(actual,expected):
 tolerance=max(1e-14,1e-12*abs(expected));assert math.isfinite(actual)and abs(actual-expected)<=tolerance,(actual,expected,tolerance)
def expected(mode,value):
 r=value/100 if mode=='distance'else .6;q2=3 if mode=='distance'else value;f=.054/(r*r)if mode=='distance'else .05*q2
 return dict(k_N_m2_C2=9e9,q1_C=2e-6,q2_C=q2*1e-6,q1_uC=2,q2_uC=q2,r_m=r,r_cm=value if mode=='distance'else 60,x1_m=0,x2_m=r,q_product_C2=2*q2*1e-12,F_abs_N=abs(f),F1x_N=-f if f else 0,F2x_N=f if f else 0,inv_r2_m2=1/(r*r),Fr2_N_m2=abs(f)*r*r,Fsum_N=0,interaction='none'if not f else'repulsion'if f>0 else'attraction')
def validate(rows,mode,values):
 assert len(rows)==len(values)and rows;checks=0;wide=0
 for row,value in zip(rows,values):
  assert len(row)==24 and None not in row and None not in row.values()and row['mode']==mode and float(row['control'])==value
  assert row['control_unit']==('cm'if mode=='distance'else'μC')
  assert row['summary_policy']=='latest-session-summary; not contemporaneous per trial'
  assert 'vacuum'in row['model_scope']and 'externally fixed'in row['model_scope']and 'not net forces'in row['model_scope']
  for key,want in expected(mode,value).items():
   actual=row[key]
   if isinstance(want,str):assert actual==want
   else:
    actual=float(actual);close(actual,want);assert abs(actual-want)<=max(1e-8,.01*abs(want));wide+=1
    if want==0:assert actual==0,(key,actual)
    elif key in['F1x_N','F2x_N','q2_C','q_product_C2']:assert(actual>0)==(want>0)
    assert not row[key].startswith("'");checks+=1
  assert float(row['F_abs_N'])>=0 and float(row['F1x_N'])==-float(row['F2x_N'])and float(row['Fsum_N'])==0
 assert len({row['trial']for row in rows})==len(rows)
 return {'mode':mode,'passed':True,'rows':len(rows),'columns':24,'static_complete_trials':len(rows),'strict_SI_checks':checks,'legacy_C3_checks':wide,'legacy_not_precision_evidence':True,'not_actual_measurement':True}
