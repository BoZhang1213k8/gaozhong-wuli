"""Actual browser download structural/physical checks; independent oracle is a separate review."""
import math

def close(a,b):assert math.isfinite(a) and abs(a-b)<=1e-9*max(1,abs(b)),(a,b)
def validate(rows,mode,values):
 assert rows and all(len(r)==51 and None not in r and None not in r.values() for r in rows)
 groups={}
 for r in rows:
  assert r['mode']==mode and r['valid']=='true';groups.setdefault(r['trial'],[]).append(r)
 assert len(groups)==len(values)
 for group,value in zip(groups.values(),values):
  A=value if mode=='path' else 1;Z=0 if mode=='path' else value;turn=2*(1-.5625/A) if A>.5625 else None
  ts=[float(z['t_s']) for z in group];assert ts==sorted(set(ts)) and ts[0]==0 and ts[-1]==4
  assert group[0]['sample_kind']=='initial' and group[-1]['sample_kind']=='final'
  if turn is None:assert not any(z['sample_kind']=='turning' for z in group)
  else:
   events=[z for z in group if z['sample_kind']=='turning'];assert len(events)==1;close(float(events[0]['t_s']),turn);assert events[0]['vy_m_s']=='0' and float(events[0]['v_m_s'])==1
  for r in group:
   t=float(r['t_s']);u=t/4;y=4-9*u*u+6*u**3+16*A*u*u*(1-u)**2;vy=((-18+32*A)*u+(18-96*A)*u*u+64*A*u**3)/4;ay=((-18+32*A)+2*(18-96*A)*u+192*A*u*u)/16
   close(float(r['control_value']),value);close(float(r['A_m']),A);close(float(r['Z_m']),Z);close(float(r['x_m']),t);close(float(r['y_m']),y);close(float(r['vy_m_s']),vy);close(float(r['ay_m_s2']),ay);close(float(r['v_m_s']),math.hypot(1,vy))
   for k,b in [('vx_m_s',1),('ax_m_s2',0),('G_x_N',0),('G_y_N',-20),('D_x_N',0),('D_y_N',20+2*ay),('Fnet_x_N',0),('Fnet_y_N',2*ay),('Ep0_J',20*(4-Z)),('Ep_J',20*(y-Z)),('delta_Ep_J',20*(y-4)),('W_gravity_J',20*(4-y)),('W_drive_J',vy*vy-20*(4-y)),('W_net_J',vy*vy),('K_J',1+vy*vy),('delta_K_J',vy*vy)]:close(float(r[k]),b)
   assert r['m_kg']=='2' and r['g_m_s2']=='10' and r['T_s']=='4'
  close(float(group[-1]['W_gravity_J']),60);close(float(group[-1]['delta_Ep_J']),-60)
 return {'mode':mode,'trials':len(groups),'rows':len(rows),'columns':51,'physical_columns':45}
