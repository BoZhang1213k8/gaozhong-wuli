"""Parse and check actual UI download contracts; this does not replace the independent numerical oracle."""
import json,math

def close(a,b,scale=1):assert abs(a-b)<=1e-10*max(scale,abs(b)),(a,b)
def validate(rows,mode,values):
 assert rows and all(len(r)==54 and None not in r and None not in r.values() for r in rows)
 groups={}
 for r in rows:
  assert r['mode']==mode and r['valid']=='true';groups.setdefault(r['trial'],[]).append(r)
 assert len(groups)==len(values)
 for group,value in zip(groups.values(),values):
  assert len(group)==101
  times=[float(z['t_s']) for z in group];assert times==sorted(set(times)) and times[0]==0
  assert group[0]['sample_kind']=='initial' and group[-1]['sample_kind']=='observation-end'
  for i,r in enumerate(group):
   close(float(r['control_value']),value);v=float(r['v_m_s']);t=float(r['t_s']);x=float(r['x_m'])
   close(x,v*t);close(float(r['W_F_J']),float(r['Fx_N'])*x);close(float(r['W_F_J'])+float(r['W_drive_J']),0)
   for k in ['Fnet_N','Fnet_x_N','Fnet_y_N','a_m_s2','ax_m_s2','ay_m_s2','W_net_J','W_gravity_J','W_normal_J','delta_K_J','P_net_W']:close(float(r[k]),0)
   assert (r['target_reached']=='true')==(v>0 and i==100)
   assert (r['arrival_time_s']=='')==(v==0)
   for k in ['average_P_F_W','average_P_drive_W','average_P_net_W']:assert (r[k]=='')==(i==0)
   if i:close(float(r['average_P_F_W']),float(r['W_F_J'])/t)
   close(float(r['P_F_W']),float(r['Fx_N'])*v)
   assert r['F_N']=='20' and r['m_kg']=='10' and r['g_m_s2']=='10' and r['target_distance_m']=='6'
  if mode=='speed' and value==0:assert all(float(r['x_m'])==float(r['W_F_J'])==float(r['P_F_W'])==0 for r in group)
 return {'mode':mode,'trials':len(groups),'rows':len(rows),'columns':54,'physical_columns':48}
