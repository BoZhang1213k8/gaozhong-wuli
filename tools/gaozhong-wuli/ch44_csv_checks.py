"""Main independent equation recomputation for static projection and scientific-time acceleration; no apparatus-data claim."""
import math
MODEL_FIELDS=['mode', 'parameter_name', 'parameter_value', 'theta_deg', 'd_m', 'cos_theta', 'sin_theta', 'Ex_N_per_C', 'Ey_N_per_C', 'q_C', 'm_kg', 'Ax_m', 'Ay_m', 'Bx_m', 'By_m', 'L_m', 'delta_x_m', 'x_ref_m', 'phiA_V', 'phiB_V', 'U_AB_V', 'U_BA_V', 'U_over_L_V_per_m', 'U_over_delta_x_V_per_m', 'Fx_N', 'Fy_N', 'EpA_J', 'EpB_J', 'W_AB_J', 'W_BA_J', 'delta_Ep_AB_J', 'vx0_m_per_s', 'vy0_m_per_s', 't_hit_s', 'vx_hit_m_per_s', 'vy_hit_m_per_s', 'K_hit_J', 'energy_total_J', 'scan_kind', 'sample_count']
FIELDS=['tau', 't_s', 'x_m', 'y_m', 'phi_V', 'U_A_to_x_V', 'Ep_J', 'W_A_to_x_J', 'delta_Ep_J', 'Ex_N_per_C', 'Ey_N_per_C', 'Fx_N', 'Fy_N', 'vx_m_per_s', 'vy_m_per_s', 'ax_m_per_s2', 'ay_m_per_s2', 'K_J']
COLUMNS=['trial_id', 'complete', 'sample_index', 'mode', 'parameter_name', 'parameter_value', 'theta_deg', 'd_m', 'cos_theta', 'sin_theta', 'Ex_N_per_C', 'Ey_N_per_C', 'q_C', 'm_kg', 'Ax_m', 'Ay_m', 'Bx_m', 'By_m', 'L_m', 'delta_x_m', 'x_ref_m', 'phiA_V', 'phiB_V', 'U_AB_V', 'U_BA_V', 'U_over_L_V_per_m', 'U_over_delta_x_V_per_m', 'Fx_N', 'Fy_N', 'EpA_J', 'EpB_J', 'W_AB_J', 'W_BA_J', 'delta_Ep_AB_J', 'vx0_m_per_s', 'vy0_m_per_s', 't_hit_s', 'vx_hit_m_per_s', 'vy_hit_m_per_s', 'K_hit_J', 'energy_total_J', 'scan_kind', 'sample_count', 'tau', 't_s', 'x_m', 'y_m', 'phi_V', 'U_A_to_x_V', 'Ep_J', 'W_A_to_x_J', 'delta_Ep_J', 'vx_m_per_s', 'vy_m_per_s', 'ax_m_per_s2', 'ay_m_per_s2', 'K_J', 'ui_started_iso', 'ui_completed_iso', 'summary_scope', 'learning_summary']

def close(a,b):
 assert type(a)in(int,float) and math.isfinite(a) and abs(a-b)<=max(1e-14,1e-12*abs(b)),(a,b)
 if b==0:assert a==0
 else:assert a*b>0,(a,b)

def metadata(mode,c):
 a=mode=='projection';co=(1 if c==0 else 0 if c==90 else -1 if c==180 else math.cos(math.radians(c)))if a else None;si=(0 if c in[0,180]else 1 if c==90 else math.sin(math.radians(c)))if a else None
 dx=.4*co if a else c;U=40*co if a else 200;w=8e-8*co if a else 1.6e-12;E=100 if a else 200/c;pb=100-U if a else 0
 return dict(mode=mode,parameter_name='theta_deg'if a else'd_m',parameter_value=c,theta_deg=c if a else None,d_m=None if a else c,cos_theta=co,sin_theta=si,Ex_N_per_C=E,Ey_N_per_C=0,q_C=2e-9 if a else 8e-15,m_kg=None if a else 2e-15,Ax_m=0,Ay_m=0,Bx_m=dx,By_m=.4*si if a else 0,L_m=.4 if a else c,delta_x_m=dx,x_ref_m=1 if a else c,phiA_V=100 if a else 200,phiB_V=pb,U_AB_V=U,U_BA_V=-U if U else 0,U_over_L_V_per_m=100*co if a else E,U_over_delta_x_V_per_m=None if a and c==90 else E,Fx_N=2e-7 if a else 1.6e-12/c,Fy_N=0,EpA_J=2e-7 if a else 1.6e-12,EpB_J=2e-9*pb if a else 0,W_AB_J=w,W_BA_J=-w if w else 0,delta_Ep_AB_J=-w if w else 0,vx0_m_per_s=None if a else 0,vy0_m_per_s=None if a else 0,t_hit_s=None if a else c/20,vx_hit_m_per_s=None if a else 40,vy_hit_m_per_s=None if a else 0,K_hit_J=None if a else 1.6e-12,energy_total_J=None if a else 1.6e-12,scan_kind='static-endpoints'if a else'uniform-field-acceleration-first-arrival',sample_count=1 if a else 81)

def expected(mode,c,t=None):
 m=metadata(mode,c);s=dict.fromkeys(FIELDS);s.update({f:m[f]for f in['Ex_N_per_C','Ey_N_per_C','Fx_N','Fy_N']})
 if mode=='projection':assert t is None;return s
 h=c/20;u=0 if t==0 else 1 if t==h else t/h;z=u*u;W=1.6e-12*z
 s.update(tau=u,t_s=t,x_m=c if u==1 else c*z,y_m=0,phi_V=200*(1-z),U_A_to_x_V=200*z,Ep_J=1.6e-12*(1-z),W_A_to_x_J=W,delta_Ep_J=-W if W else 0,vx_m_per_s=40*u,vy_m_per_s=0,ax_m_per_s2=800/c,ay_m_per_s2=0,K_J=W)
 return s

def normalized(s,c):
 u=s['t_s']/(c/20);z=u*u
 wants=[(s['tau'],u),(s['x_m']/c,z),(s['vx_m_per_s']/40,u),(s['t_s']/(c/20),u),(s['K_J']/1.6e-12,z),(s['W_A_to_x_J']/1.6e-12,z),(s['Ep_J']/1.6e-12,1-z),((s['K_J']+s['Ep_J'])/1.6e-12,1),(s['ax_m_per_s2']*c/800,1),(s['Ex_N_per_C']*c/200,1),(s['Fx_N']*c/1.6e-12,1)]
 for a,w in wants:close(a,w)
 return len(wants)

def validate(rows,mode,values):
 assert rows and list(rows[0])==COLUMNS;groups=[]
 for r in rows:
  assert len(r)==len(COLUMNS)and None not in r and None not in r.values()and r['mode']==mode
  if not groups or groups[-1][0]['trial_id']!=r['trial_id']:groups.append([])
  groups[-1].append(r)
 assert len(groups)==len(values)and len({g[0]['trial_id']for g in groups})==len(values)
 counts=dict(strict_SI_checks=0,legacy_C3_comparisons=0,exact_null_checks=0,exact_boolean_checks=0,exact_strings=0,normalized_strict_SI_checks=0)
 for g,c in zip(groups,values):
  a=mode=='projection';assert len(g)==(1 if a else 81)
  for i,r in enumerate(g):
   t=None if a else c/20 if i==80 else(c/20)*i/80;want={**metadata(mode,c),**expected(mode,c,t),'complete':True,'sample_index':i}
   for key,w in want.items():
    v=r[key]
    if w is None:assert v=='' ,(key,v);counts['exact_null_checks']+=1
    elif type(w)is bool:assert v==str(w).lower();counts['exact_boolean_checks']+=1
    elif isinstance(w,str):assert v==w;counts['exact_strings']+=1
    else:
     n=float(v);close(n,w);counts['strict_SI_checks']+=1;assert abs(n-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_comparisons']+=1;assert not v.startswith("'")
   if not a:counts['normalized_strict_SI_checks']+=normalized({f:float(r[f])for f in FIELDS},c)
   assert r['summary_scope']=='latest-session-summary; not contemporaneous per trial'
 return dict(passed=True,mode=mode,complete_trials=len(values),rows=len(rows),columns=len(COLUMNS),**counts,not_apparatus_measurements=True)
