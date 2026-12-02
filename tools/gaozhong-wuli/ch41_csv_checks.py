"""Main recomputation of A static superposition and B pre-contact scientific time; not an independent product run or apparatus data."""
import math
FIELDS=['t_s','x_m','y_m','vx_mps','vy_mps','E_applied_x_N_per_C','E_induced_x_N_per_C','E_net_x_N_per_C','E_metal_N_per_C','E_cavity_N_per_C','E_y_N_per_C','Fy_N','ay_mps2','K0_J','K_J','delta_K_J','W_electric_J','E_applied_direction','E_induced_direction','E_net_direction','E_direction','F_direction','at_end','phase','end_reason','plate','target_collected']
COLUMNS=['trial','mode','control','control_unit','E0_N_per_C','q_nC','q_C','m_kg','Ey_N_per_C','vx0_mps','L_m','h_m','t_exit_s','t_hit_s','t_end_s']+FIELDS+['model_scope','summary_policy','learning_summary']
def close(a,b):
 assert math.isfinite(a) and abs(a-b)<=max(1e-14,1e-12*abs(b)),(a,b)
 if b==0:assert a==0
 elif a:assert (a>0)==(b>0)
def expected(mode,c,t=None):
 a=mode=='shield';d=dict.fromkeys(FIELDS);direction=lambda n,p,m:'none'if n==0 else p if n>0 else m
 if a:
  d.update(E_applied_x_N_per_C=c,E_induced_x_N_per_C=0 if c==0 else -c,E_net_x_N_per_C=0,E_metal_N_per_C=0,E_cavity_N_per_C=0,E_applied_direction=direction(c,'right','left'),E_induced_direction=direction(-c,'right','left'),E_net_direction='none',at_end=True,phase='static-equilibrium',end_reason='static-equilibrium');return d
 hit=None if c==0 else math.sqrt(.36/abs(c));end=hit if abs(c)>1 else .6;terminal=t==end;plate=None if abs(c)<1 else 'upper-positive'if c<0 else'lower-negative';reason='plate-contact'if abs(c)>1 else'exit-plate-edge'if abs(c)==1 else'exit';ay=-c if c else 0;fy=-c*1e-6 if c else 0;vy=ay*t;y=.5*ay*t*t
 if terminal and plate:y=.18 if c<0 else -.18
 dk=.5e-6*vy*vy
 d.update(t_s=t,x_m=t,y_m=y,vx_mps=1,vy_mps=vy,E_y_N_per_C=-1000,Fy_N=fy,ay_mps2=ay,K0_J=.5e-6,K_J=.5e-6+dk,delta_K_J=dk,W_electric_J=fy*y,E_direction='negative-y',F_direction=direction(fy,'positive-y','negative-y'),at_end=terminal,phase=('at-exit'if plate is None else'immediately-before-contact')if terminal else'in-flight',end_reason=reason,plate=plate if terminal else None,target_collected=terminal and plate=='upper-positive');return d
def metadata(mode,c):
 a=mode=='shield';hit=None if a or c==0 else math.sqrt(.36/abs(c));return dict(control=c,control_unit='N/C'if a else'nC',E0_N_per_C=c if a else None,q_nC=None if a else c,q_C=None if a else c*1e-9,m_kg=None if a else 1e-6,Ey_N_per_C=None if a else -1000,vx0_mps=None if a else 1,L_m=None if a else .6,h_m=None if a else .18,t_exit_s=None if a else .6,t_hit_s=hit,t_end_s=None if a else hit if abs(c)>1 else .6)
def validate(rows,mode,values):
 assert rows and list(rows[0])==COLUMNS;groups=[]
 for r in rows:
  assert len(r)==45 and None not in r and None not in r.values() and r['mode']==mode
  if not groups or groups[-1][0]['trial']!=r['trial']:groups.append([])
  groups[-1].append(r)
 assert len(groups)==len(values) and len({g[0]['trial']for g in groups})==len(values)
 counts=dict(strict_SI_checks=0,legacy_C3_comparisons=0,exact_null_checks=0,exact_boolean_checks=0,exact_strings=0)
 for group,c in zip(groups,values):
  a=mode=='shield';assert len(group)==(1 if a else 81);md=metadata(mode,c)
  for i,r in enumerate(group):
   t=None if a else md['t_end_s'] if i==80 else md['t_end_s']*i/80;want={**md,**expected(mode,c,t)}
   for k,w in want.items():
    v=r[k]
    if w is None:assert v=='',(k,v);counts['exact_null_checks']+=1
    elif type(w)is bool:assert v==str(w).lower();counts['exact_boolean_checks']+=1
    elif isinstance(w,str):assert v==w;counts['exact_strings']+=1
    else:
     n=float(v);close(n,w);counts['strict_SI_checks']+=1;assert abs(n-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_comparisons']+=1;assert not v.startswith("'")
   assert r['summary_policy']=='latest-session-summary; not contemporaneous per trial' and 'horizontal smooth supported plane'in r['model_scope']
 return dict(passed=True,mode=mode,complete_trials=len(values),rows=len(rows),columns=45,**counts,not_apparatus_measurements=True)
