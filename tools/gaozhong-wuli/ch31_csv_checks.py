"""Numerical contracts for actual downloaded SI CSV, not proof of UI learning gates."""
import math

def near(a,b,tol=1e-10,scale=1):
 assert abs(a-b)<=tol*max(scale,abs(a),abs(b)),(a,b)

def validate(rows,mode):
 assert rows and all(len(row)==36 for row in rows);groups={};checks=0
 for row in rows:
  assert row['mode']==mode;groups.setdefault(row['trial'],[]).append(row);v=lambda k:float(row[k]);mu=v('mu_m3_s2');mass=v('mass_kg');R=v('body_radius_m');r0=v('initial_r_m');r=math.hypot(v('x_m'),v('y_up_m'));near(r,v('r_m'));near(mu,3.986004418e14);near(R,6.371e6);near(mass,1000);assert row['fixed_source_approximation']=='1'
  if row['noncontact_valid']=='0':
   assert mode=='sync' and row['phase'] in ['initial-contact','initial-overlap'];assert v('t_s')==0
   for key in ['vx_m_s','vy_up_m_s','speed_m_s','ax_m_s2','ay_up_m_s2','Fnet_x_N','Fnet_y_up_N','K_J','U_J','initial_v_m_s','nominal_period_s','measured_period_s','relative_longitude_rad']:assert row[key]=='',(key,row)
   continue
  assert r>=R*(1-1e-10);vx=v('vx_m_s');vy=v('vy_up_m_s');ax=v('ax_m_s2');ay=v('ay_up_m_s2');near(math.hypot(vx,vy),v('speed_m_s'));near(ax,-mu*v('x_m')/r**3,scale=mu/r0**2);near(ay,-mu*v('y_up_m')/r**3,scale=mu/r0**2);near(v('Fnet_x_N'),mass*ax,scale=mass*mu/r0**2);near(v('Fnet_y_up_N'),mass*ay,scale=mass*mu/r0**2);near(v('K_J'),.5*mass*(vx*vx+vy*vy));near(v('U_J'),-mu*mass/r);near(v('K_J')+v('U_J'),.5*mass*v('initial_v_m_s')**2-mu*mass/r0,scale=mu*mass/r0);near(v('x_m')*vy-v('y_up_m')*vx,r0*v('initial_v_m_s'),scale=math.sqrt(mu*r0));checks+=12
  if mode=='sync':
   near(r,r0);near(v('nominal_period_s'),2*math.pi*math.sqrt(r0**3/mu));T=v('earth_rotation_period_s');near(T,86164.0905);near(v('relative_longitude_rad'),(math.sqrt(mu/r0**3)-2*math.pi/T)*v('t_s'),scale=1)
  else:
   near(v('initial_v_m_s'),v('control_value')*v('escape_speed_at_r0_m_s'));assert row['relative_longitude_rad']==row['earth_rotation_period_s']==''
 for trial,rs in groups.items():
  first,last=rs[0],rs[-1];assert float(first['t_s'])==0;assert float(last['t_s'])==float(last['observation_end_s']);assert all(float(a['t_s'])<float(b['t_s']) for a,b in zip(rs,rs[1:]));assert len(rs)==(1 if first['noncontact_valid']=='0' else 41)
  if last['phase']=='one-period':near(float(last['measured_period_s']),float(last['t_s']));assert all(row['measured_period_s']=='' for row in rs[:-1])
  else:assert all(row['measured_period_s']=='' for row in rs)
  if last['sample_kind']=='pre-impact':near(float(last['r_m']),float(last['body_radius_m']),tol=3e-10);assert last['phase']=='pre-impact'
 return {'mode':mode,'rows':len(rows),'groups':len(groups),'physical_checks':checks,'passed':True}
