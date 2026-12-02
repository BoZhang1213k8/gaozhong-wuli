"""Main equation recomputation, static reference endpoints and externally guided dimensionless-u scan; no scientific motion time."""
import math
MODEL_FIELDS=['mode','parameter_name','parameter_value','c_V','theta_deg','cos_theta','sin_theta','Ex_N_per_C','Ey_N_per_C','q_C','Ax_m','Ay_m','Bx_m','By_m','L_m','x_ref_m','phiA_V','phiB_V','U_AB_V','U_BA_V','Fx_N','Fy_N','EpA_J','EpB_J','W_AB_J','W_BA_J','delta_Ep_AB_J','scan_kind','sample_count']
FIELDS=['u','s_m','x_m','y_m','phi_V','U_A_to_u_V','Ep_J','W_A_to_u_J','delta_Ep_J','Ex_N_per_C','Ey_N_per_C','Fx_N','Fy_N','t_s','vx_m_per_s','vy_m_per_s','ax_m_per_s2','ay_m_per_s2','K_J']
COLUMNS=['trial_id', 'complete', 'sample_index', 'mode', 'parameter_name', 'parameter_value', 'c_V', 'theta_deg', 'cos_theta', 'sin_theta', 'Ex_N_per_C', 'Ey_N_per_C', 'q_C', 'Ax_m', 'Ay_m', 'Bx_m', 'By_m', 'L_m', 'x_ref_m', 'phiA_V', 'phiB_V', 'U_AB_V', 'U_BA_V', 'Fx_N', 'Fy_N', 'EpA_J', 'EpB_J', 'W_AB_J', 'W_BA_J', 'delta_Ep_AB_J', 'scan_kind', 'sample_count', 'u', 's_m', 'x_m', 'y_m', 'phi_V', 'U_A_to_u_V', 'Ep_J', 'W_A_to_u_J', 'delta_Ep_J', 't_s', 'vx_m_per_s', 'vy_m_per_s', 'ax_m_per_s2', 'ay_m_per_s2', 'K_J', 'ui_started_iso', 'ui_completed_iso', 'summary_scope', 'learning_summary']
def close(a,b):
 assert math.isfinite(a) and abs(a-b)<=max(1e-14,1e-12*abs(b)),(a,b)
 if b==0:assert a==0
 elif a:assert (a>0)==(b>0)
def metadata(mode,c):
 a=mode=='reference';shift=c if a else 0;q=-2e-9 if a else 2e-9
 co=None if a else 0 if abs(c)==90 else 1 if c==0 else math.cos(math.radians(c));si=None if a else 1 if c==90 else -1 if c==-90 else 0 if c==0 else math.sin(math.radians(c))
 pa=100+shift;pb=50+shift if a else 100-50*co;voltage=50 if a else 50*co;w=q*voltage
 return dict(mode=mode,parameter_name='c_V'if a else'theta_deg',parameter_value=c,c_V=shift,theta_deg=None if a else c,cos_theta=co,sin_theta=si,Ex_N_per_C=100,Ey_N_per_C=0,q_C=q,Ax_m=0,Ay_m=0,Bx_m=.5 if a else .5*co,By_m=0 if a else .5*si,L_m=None if a else .5,x_ref_m=1+shift/100,phiA_V=pa,phiB_V=pb,U_AB_V=voltage,U_BA_V=-voltage if voltage else 0,Fx_N=q*100,Fy_N=0,EpA_J=q*pa,EpB_J=q*pb,W_AB_J=w,W_BA_J=-w if w else 0,delta_Ep_AB_J=-w if w else 0,scan_kind='static-endpoints'if a else'guided-path-parameter',sample_count=1 if a else 81)
def expected(mode,c,u=None):
 d=dict.fromkeys(FIELDS);m=metadata(mode,c);d.update(Ex_N_per_C=100,Ey_N_per_C=0,Fx_N=m['Fx_N'],Fy_N=0)
 if mode=='reference':return d
 x=m['Bx_m']*u;y=m['By_m']*u;phi=100-100*x;voltage=100*x;w=2e-9*voltage
 d.update(u=u,s_m=.5*u,x_m=x,y_m=y,phi_V=phi,U_A_to_u_V=voltage,Ep_J=2e-9*phi,W_A_to_u_J=w,delta_Ep_J=-w if w else 0);return d
def validate(rows,mode,values):
 assert COLUMNS is not None,'actual revised kernel-ready columns not bound';assert rows and list(rows[0])==COLUMNS;groups=[]
 for row in rows:
  assert len(row)==len(COLUMNS)and None not in row and None not in row.values()and row['mode']==mode
  if not groups or groups[-1][0]['trial_id']!=row['trial_id']:groups.append([])
  groups[-1].append(row)
 assert len(groups)==len(values)and len({g[0]['trial_id']for g in groups})==len(values)
 counts=dict(strict_SI_checks=0,legacy_C3_comparisons=0,exact_null_checks=0,exact_boolean_checks=0,exact_strings=0)
 for group,c in zip(groups,values):
  a=mode=='reference';assert len(group)==(1 if a else 81)
  for i,r in enumerate(group):
   want={**metadata(mode,c),**expected(mode,c,None if a else i/80),'complete':True,'sample_index':i}
   for key,w in want.items():
    v=r[key]
    if w is None:assert v=='' ,(key,v);counts['exact_null_checks']+=1
    elif type(w)is bool:assert v==str(w).lower();counts['exact_boolean_checks']+=1
    elif isinstance(w,str):assert v==w;counts['exact_strings']+=1
    else:
     n=float(v);close(n,w);counts['strict_SI_checks']+=1;assert abs(n-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_comparisons']+=1;assert not v.startswith("'")
   assert r['summary_scope']=='latest-session-summary; not contemporaneous per trial'
 return dict(passed=True,mode=mode,complete_trials=len(values),rows=len(rows),columns=len(COLUMNS),**counts,not_apparatus_measurements=True)
