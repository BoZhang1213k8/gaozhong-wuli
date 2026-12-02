"""Main equation recomputation: prescribed route parameter u (not time) and static charge, not apparatus data."""
import math
FIELDS=['u', 's_m', 'x_m', 'y_m', 't_s', 'vx_mps', 'vy_mps', 'ax_mps2', 'ay_mps2', 'K_J', 'phi_V', 'Ep_J', 'W_A_to_u_J', 'delta_Ep_J', 'Ep_over_q_V', 'F_x_N', 'F_y_N', 'E_direction', 'F_direction', 'at_end', 'phase']
COLUMNS=['trial', 'mode', 'control', 'control_name', 'control_unit', 'h_m', 'q_nC', 'q_C', 'E_x_N_per_C', 'E_y_N_per_C', 'A_x_m', 'A_y_m', 'B_x_m', 'B_y_m', 'M_x_m', 'M_y_m', 'P_x_m', 'P_y_m', 'x_ref_m', 'phi_A_V', 'phi_B_V', 'phi_P_V', 'Ep_A_J', 'Ep_B_J', 'Ep_P_J', 'W_AB_J', 'delta_Ep_AB_J', 'segment_length_m', 'S_m', 'u', 's_m', 'x_m', 'y_m', 't_s', 'vx_mps', 'vy_mps', 'ax_mps2', 'ay_mps2', 'K_J', 'phi_V', 'Ep_J', 'W_A_to_u_J', 'delta_Ep_J', 'Ep_over_q_V', 'F_x_N', 'F_y_N', 'E_direction', 'F_direction', 'at_end', 'phase', 'model_scope', 'summary_policy', 'learning_summary']
def close(a,b):
 assert math.isfinite(a) and abs(a-b)<=max(1e-14,1e-12*abs(b)),(a,b)
 if b==0:assert a==0
 elif a:assert (a>0)==(b>0)
def expected(mode,c,u=None):
 d=dict.fromkeys(FIELDS);q=2 if mode=='path'else c;f=q*1e-6 if q else 0
 d.update(F_x_N=f,F_y_N=0,E_direction='positive-x',F_direction='none'if q==0 else'positive-x'if q>0 else'negative-x')
 if mode=='charge':
  d.update(phi_V=400,Ep_J=4e-7*q if q else 0,Ep_over_q_V=400 if q else None,at_end=True,phase='static-at-P');return d
 x=.6*u;phi=1000*(.6-x);w=2e-6*x
 d.update(u=u,s_m=2*math.sqrt(.09+c*c)*u,x_m=x,y_m=0 if c==0 or u in[0,1]else 2*c*u if u<=.5 else 2*c*(1-u),phi_V=phi,Ep_J=2e-9*phi,W_A_to_u_J=w,delta_Ep_J=-w if w else 0,Ep_over_q_V=phi,at_end=u==1,phase='at-A'if u==0 else'at-M'if u==.5 else'at-B'if u==1 else'A-to-M'if u<.5 else'M-to-B');return d
def metadata(mode,c):
 a=mode=='path';q=2 if a else c;w=6e-7*q if q else 0;ell=math.sqrt(.09+c*c)if a else None
 return dict(control=c,control_name='h_m'if a else'q_nC',control_unit='m'if a else'nC',h_m=c if a else None,q_nC=q,q_C=q*1e-9 if q else 0,E_x_N_per_C=1000,E_y_N_per_C=0,A_x_m=0,A_y_m=0,B_x_m=.6,B_y_m=0,M_x_m=.3 if a else None,M_y_m=c if a else None,P_x_m=None if a else .2,P_y_m=None if a else 0,x_ref_m=.6,phi_A_V=600,phi_B_V=0,phi_P_V=None if a else 400,Ep_A_J=w,Ep_B_J=0,Ep_P_J=None if a else 4e-7*q if q else 0,W_AB_J=w,delta_Ep_AB_J=-w if w else 0,segment_length_m=ell,S_m=2*ell if a else None)
def validate(rows,mode,values):
 assert rows and list(rows[0])==COLUMNS;groups=[]
 for r in rows:
  assert len(r)==53 and None not in r and None not in r.values()and r['mode']==mode
  if not groups or groups[-1][0]['trial']!=r['trial']:groups.append([])
  groups[-1].append(r)
 assert len(groups)==len(values)and len({g[0]['trial']for g in groups})==len(values)
 counts=dict(strict_SI_checks=0,legacy_C3_comparisons=0,exact_null_checks=0,exact_boolean_checks=0,exact_strings=0)
 for group,c in zip(groups,values):
  a=mode=='path';assert len(group)==(81 if a else 1)
  for i,r in enumerate(group):
   want={**metadata(mode,c),**expected(mode,c,i/80 if a else None)}
   for k,w in want.items():
    v=r[k]
    if w is None:assert v=='' ,(k,v);counts['exact_null_checks']+=1
    elif type(w)is bool:assert v==str(w).lower();counts['exact_boolean_checks']+=1
    elif isinstance(w,str):assert v==w;counts['exact_strings']+=1
    else:
     n=float(v);close(n,w);counts['strict_SI_checks']+=1;assert abs(n-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_comparisons']+=1;assert not v.startswith("'")
   assert r['summary_policy']=='latest-session-summary; not contemporaneous per trial'and'externally guided'in r['model_scope']
 return dict(passed=True,mode=mode,complete_trials=len(values),rows=len(rows),columns=53,**counts,not_apparatus_measurements=True)
