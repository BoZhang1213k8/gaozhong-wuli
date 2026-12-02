"""Independent main equation reference; classical educational ion and ideal hard-edge first arrival, not apparatus measurements."""
import math,json
Q=1.6e-19;M=3.2e-26;V=1e4;L=.1;D=.1;GAP=.02;K0=.5*M*V*V
VALUES={'longitudinal':[2*k for k in range(-5,11)],'transverse':[k/5 for k in range(-8,9)]}
SEQUENCES={'longitudinal':[0,8,10,12,-10,8],'transverse':[-1.6,-.8,-.4,0,.4,.8,1.6,.4]}
def reference(mode,U):
 if mode=='longitudinal':
  a=-5e7*U;turn=None if U<=0 else -V/a
  if U<10:
   v=math.sqrt(V*V-2*5e6*U);end=2*L/(V+v);event='exit';xe=L
  elif U==10:end=2*L/V;event='arrive-rest';v=0;xe=L
  else:end=-2*V/a;event='return-entry';v=-V;xe=0
  return dict(mode=mode,U=U,q=Q,m=M,v0=V,L=L,d=None,D=None,K0=K0,Ex=-U/L,Ey=0,Fx=-Q*U/L,Fy=0,ax=a,ay=0,Ucrit=10,event=event,t_end=end,t_exit=end if U<10 else None,t_turn=turn if U>=10 else None,x_turn=10*L/U if U>=10 else None,x_end=xe,y_end=0,vx_end=v,vy_end=0,y_exit=None,y_screen=None)
 ay=2.5e8*U;tL=L/V
 if abs(U)>=.8:
  end=math.sqrt(GAP/abs(ay));xe=V*end;ye=math.copysign(GAP/2,U);event='plate-hit';te=None;yl=None;ys=None
 else:
  end=(L+D)/V;xe=L+D;yl=.5*ay*tL*tL;ye=yl+ay*tL*(D/V);event='screen';te=tL;ys=ye
 return dict(mode=mode,U=U,q=Q,m=M,v0=V,L=L,d=GAP,D=D,K0=K0,Ex=0,Ey=U/GAP,Fx=0,Fy=Q*U/GAP,ax=0,ay=ay,Ucrit=.8,event=event,t_end=end,t_exit=te,t_turn=None,x_turn=None,x_end=L if abs(U)==.8 else xe,y_end=ye,vx_end=V,vy_end=ay*(end if te is None else te),y_exit=yl,y_screen=ys)
def state(m,t):
 assert 0<=t<=m['t_end'];a=m['mode']=='longitudinal';U=m['U'];end=t==m['t_end']
 if a:
  x=V*t+.5*m['ax']*t*t;vx=V+m['ax']*t;y=vy=0;phase='inside';Ex=m['Ex'];Ey=0;ax=m['ax'];ay=0;phi=U*x/L
  if t==m['t_turn']:x=m['x_turn'];vx=0;phi=U*x/L
  if end:x=m['x_end'];vx=m['vx_end'];phase='inner-limit';phi=U*x/L
  W=-Q*phi
 else:
  te=m['t_exit'];inside=te is None or t<te;ts=t if inside else te;x=V*t;vy=m['ay']*ts;y=.5*m['ay']*ts*ts+(0 if inside else vy*(t-te));vx=V;Ex=0;Ey=m['Ey'] if inside else 0;ax=0;ay=m['ay'] if inside else 0;phase='inside' if inside else 'outside'
  if end:x=m['x_end'];y=m['y_end'];vy=m['vy_end'];phase='inside-limit' if te is None else 'outside'
  phi=-m['Ey']*y if inside else None;W=Q*m['Ey']*(y if inside else m['y_exit'])
 if t==0:x=y=vy=0;vx=V;W=0;phi=0
 K=.5*M*(vx*vx+vy*vy)
 return dict(t_s=t,x_m=x,y_m=y,vx_m_per_s=vx,vy_m_per_s=vy,speed_m_per_s=math.hypot(vx,vy),ax_m_per_s2=ax,ay_m_per_s2=ay,Fx_N=M*ax,Fy_N=M*ay,Ex_N_per_C=Ex,Ey_N_per_C=Ey,K_J=K,W_electric_J=W,delta_Ep_J=-W if W else 0,phi_V=phi,phase=phase)
def times(m):
 out=[m['t_end']*i/100 for i in range(101)];out[-1]=m['t_end']
 for t in [m['t_turn'],m['t_exit']]:
  if t is not None and 0<t<m['t_end'] and t not in out:out.append(t)
 return sorted(out)
def close(a,b):
 assert type(a)in(int,float) and math.isfinite(a)
 if b==0:assert a==0,(a,b)
 else:assert a*b>0 and abs((a-b)/b)<1e-11,(a,b)
def selfcheck():
 rows=[]
 for mode,values in VALUES.items():
  for U in values:
   m=reference(mode,U);ts=times(m);ss=[state(m,t)for t in ts]
   assert len(ts)==len(set(ts)) and ts[0]==0 and ts[-1]==m['t_end']
   assert all(abs((s['K_J']-K0-s['W_electric_J'])/K0)<1e-13 for s in ss)
   assert all(s['W_electric_J']+s['delta_Ep_J']==0 for s in ss)
   last=ss[-1];close(last['x_m'],m['x_end']);close(last['y_m'],m['y_end']);close(last['vx_m_per_s'],m['vx_end']);close(last['vy_m_per_s'],m['vy_end'])
   if mode=='longitudinal' and U>=10:
    st=state(m,m['t_turn']);assert st['vx_m_per_s']==0 and st['Fx_N']<0
   if mode=='transverse' and abs(U)<.8:
    ex=state(m,m['t_exit']);assert ex['Fx_N']==ex['Fy_N']==ex['ax_m_per_s2']==ex['ay_m_per_s2']==0
   rows.append(dict(model=m,times=ts,samples=ss))
 return dict(parameter_states=len(rows),scientific_samples=sum(len(r['samples'])for r in rows),models=rows,scope=__doc__)
if __name__=='__main__':
 d=selfcheck();print(d['parameter_states'],d['scientific_samples']);open('/tmp/ch46-main-science-reference.draft.json','w').write(json.dumps(d,indent=2)+'\n')

# Mechanical field-name binding only; equations above were written before product read.
def expected_model(mode,U):
 m=reference(mode,U);a=mode=='longitudinal';passed=m['event']in('exit','screen')
 return dict(mode=mode,U_V=U,q_C=Q,m_kg=M,v0_m_per_s=V,L_m=L,d_m=None if a else GAP,D_m=None if a else D,K0_J=K0,Ex_N_per_C=m['Ex'],Ey_N_per_C=m['Ey'],Fx_N=m['Fx'],Fy_N=m['Fy'],ax_m_per_s2=m['ax'],ay_m_per_s2=m['ay'],Ucrit_V=m['Ucrit'],event=m['event'],t_end_s=m['t_end'],t_exit_s=m['t_exit'],t_turn_s=m['t_turn'],x_turn_m=m['x_turn'],exit_x_m=L if passed else None,exit_y_m=(0 if a else m['y_exit'])if passed else None,exit_vx_m_per_s=m['vx_end']if passed else None,exit_vy_m_per_s=(0 if a else m['vy_end'])if passed else None,exit_angle_rad=(0 if a else math.atan2(m['vy_end'],V))if passed else None,screen_x_m=L+D if m['event']=='screen'else None,screen_y_m=m['y_screen'],hit_x_m=m['x_end']if m['event']=='plate-hit'else None,hit_y_m=m['y_end']if m['event']=='plate-hit'else None)

def verify(actual,expected):
 assert set(actual)==set(expected),(set(actual)^set(expected))
 counts={'numeric':0,'zero':0,'null':0,'text':0}
 for key,want in expected.items():
  got=actual[key]
  if want is None:assert got is None,(key,got);counts['null']+=1
  elif isinstance(want,str):assert got==want,(key,got,want);counts['text']+=1
  else:
   try:close(got,want)
   except AssertionError as e:raise AssertionError((key,got,want))from e
   counts['numeric']+=1;counts['zero']+=want==0
 return counts
