"""Actual SVG geometry and captured visible text checks against frozen SI reference, not data attributes alone."""
import re,math
from ch46_science import reference,state,times,verify,close
CAPTURE=r'''()=>{const s=document.querySelector('#ch46-canvas[data-beat$="-observe"]');const attrs=e=>e?Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])):null;return{attrs:attrs(s),particle:attrs(s.querySelector('[data-ch46="particle"]')),trajectory:attrs(s.querySelector('[data-ch46="trajectory"]')),plates:[...s.querySelectorAll('[data-ch46="plate"]')].map(attrs),vectors:['E','F','v','a'].map(k=>{const g=s.querySelector('[data-ch46="'+k+'"]');return{key:k,attrs:attrs(g),components:[...g.querySelectorAll('[data-component]')].map(c=>({attrs:attrs(c),shaft:attrs(c.querySelector('[data-part="shaft"]')),head:attrs(c.querySelector('[data-part="head"]'))}))}}),energy:attrs(s.querySelector('[data-ch46="energy-bars"]')),bars:[...s.querySelectorAll('[data-ch46="energy-bar"]')].map(attrs),plots:['vx_m_per_s','vy_m_per_s'].map(k=>{const g=s.querySelector('[data-ch46="'+k+'-plot"]');return{key:k,attrs:attrs(g),path:attrs(g.querySelector('path')),marker:attrs(g.querySelector('circle'))}}),equations:attrs(s.querySelector('[data-ch46="equations"]')),readout:document.querySelector('#ch46-readout').textContent,scene:s.textContent}}'''
def nums(text):return [float(v)for v in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?',text)]
def validate(snapshot,drawing):
 mode=snapshot['mode'];U=snapshot['parameter_value'];t=snapshot['sample']['t_s'];m=reference(mode,U);actual_model=snapshot['model'];end=actual_model['t_end_s']
 def canonical_time(actual_t):
  if actual_t==end:return m['t_end']
  if actual_t==actual_model['t_turn_s']:return m['t_turn']
  if actual_t==actual_model['t_exit_s']:return m['t_exit']
  return actual_t
 s=state(m,canonical_time(t));expected_current={**s,'t_s':t};verify(snapshot['sample'],expected_current);n=0
 def eq(a,b):
  nonlocal n
  close(float(a),b);n+=1
 p=drawing['particle'];eq(p['cx'],140+3600*s['x_m']);eq(p['cy'],340-3600*s['y_m']);eq(p['r'],7)
 if mode=='transverse':
  assert len(drawing['plates'])==2
  for plate in drawing['plates']:
   side=float(plate['data-side']);eq(plate['x1'],140);eq(plate['x2'],500);eq(plate['y1'],340-3600*side*.01);eq(plate['y2'],340-3600*side*.01)
 else:assert drawing['plates']==[]
 schedule=[end*(i/100)if i<100 else end for i in range(101)]
 for event in [actual_model['t_turn_s'],actual_model['t_exit_s']]:
  if event is not None and 0<event<end and event not in schedule:schedule.append(event)
 schedule=sorted(set(schedule));visible=[{**state(m,canonical_time(tt)),'t_s':tt}for tt in schedule if tt<=t]
 if not visible or visible[-1]['t_s']!=t:visible.append(expected_current)
 trajectory=nums(drawing['trajectory']['d']);assert len(trajectory)==2*len(visible)
 for index,point in enumerate(visible):eq(trajectory[2*index],140+3600*point['x_m']);eq(trajectory[2*index+1],340-3600*point['y_m'])
 specs={'E':('Ex_N_per_C','Ey_N_per_C',.45,210,'N/C'),'F':('Fx_N','Fy_N',2.8125e18,440,'N'),'v':('vx_m_per_s','vy_m_per_s',.006,670,'m/s'),'a':('ax_m_per_s2','ay_m_per_s2',9e-8,890,'m/s²')}
 for vec in drawing['vectors']:
  xkey,ykey,scale,ox,unit=specs[vec['key']];assert vec['attrs']['data-unit']==unit;eq(vec['attrs']['data-px-per-unit'],scale)
  assert len(vec['components'])==2
  for component,key in zip(vec['components'],[xkey,ykey]):
   v=s[key];axis=component['attrs']['data-component'];ex=ox+(v*scale if axis=='x'else 0);ey=558-(v*scale if axis=='y'else 0);shaft=component['shaft'];eq(shaft['x1'],ox);eq(shaft['y1'],558);eq(shaft['x2'],ex);eq(shaft['y2'],ey);eq(component['attrs']['data-value'],v)
   if v==0:assert component['head']is None
   else:
    points=nums(component['head']['points']);eq(points[0],ex);eq(points[1],ey)
 for bar in drawing['bars']:
  value=s[bar['data-quantity']];eq(bar['x'],850+min(0,3e19*value));eq(bar['width'],3e19*abs(value));eq(bar['height'],12);eq(bar['data-value'],value)
 assert len(drawing['bars'])==3
 for plot in drawing['plots']:
  key=plot['key'];a=plot['attrs'];x0=140 if key=='vx_m_per_s'else 445
  for field,v in [('data-x0',x0),('data-y-top',715),('data-width',265),('data-height',113),('data-t-max-s',4e-5),('data-v-min',-15000),('data-v-max',15000)]:eq(a[field],v)
  points=nums(plot['path']['d']);assert len(points)==len(visible)*2
  for index,point in enumerate(visible):eq(points[2*index],x0+point['t_s']/4e-5*265);eq(points[2*index+1],828-(point[key]+15000)/30000*113)
  eq(plot['marker']['cx'],x0+t/4e-5*265);eq(plot['marker']['cy'],828-(s[key]+15000)/30000*113)
 text=drawing['readout'].replace('−','-');labels={'t':'t_s','x':'x_m','y':'y_m','vₓ':'vx_m_per_s','vᵧ':'vy_m_per_s','aₓ':'ax_m_per_s2','aᵧ':'ay_m_per_s2','Fₓ':'Fx_N','Fᵧ':'Fy_N','Eₓ':'Ex_N_per_C','Eᵧ':'Ey_N_per_C','K':'K_J','W电':'W_electric_J','ΔEp':'delta_Ep_J'};readouts=[]
 if s['phi_V']is not None:labels['φ']='phi_V'
 else:assert 'φ=不适用（场外）'in text
 for label,key in labels.items():
  match=re.search(r'(?:^|[\n；])'+re.escape(label)+r'=([-+]?[\d.]+(?:e[-+]?\d+)?)',text);assert match,(label,text);v=float(match.group(1));wanted=s[key]
  if wanted==0:assert v==0
  else:assert v*wanted>0 and abs((v-wanted)/wanted)<=.01,(key,v,wanted)
  readouts.append(dict(label=label,value=v,expected=wanted))
 return dict(mode=mode,U_V=U,t_s=t,checks=n,visible_scalars=len(readouts),values=readouts,frame=drawing)
