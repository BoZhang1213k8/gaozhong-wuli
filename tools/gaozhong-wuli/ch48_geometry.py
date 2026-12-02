"""Read native SVG geometry and visible text; expected science comes from a separate rational reference, never product data attributes."""
import math,re
from ch48_science import state
CAPTURE=r'''()=>{const s=document.querySelector('#ch48-geometry');const visible=e=>{const c=getComputedStyle(e);return c.display!=='none'&&c.visibility!=='hidden'&&c.opacity!=='0'};const a=e=>Object.fromEntries([...e.attributes].map(x=>[x.name,x.value]));const b=e=>{const q=e.getBBox();return {x:q.x,y:q.y,width:q.width,height:q.height}};const items=t=>[...s.querySelectorAll(t)].filter(visible).map(e=>({...a(e),box:b(e)}));return {viewBox:s.getAttribute('viewBox'),paths:items('path'),rects:items('rect'),circles:items('circle'),ellipses:items('ellipse'),lines:items('line'),polygons:items('polygon'),texts:[...s.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,attrs:a(e),box:b(e)})),status:document.querySelector('#ch48-live-status').textContent}}'''
def numbers(text):return [float(x)for x in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?',text)]
# Validator will be completed against the rendered primitive IDs/axis placement, without changing scientific expectations or the planned SI ranges.
def validate(mode,value,j,d):
 s=state(mode,value,j);present=mode=='voltage'or value>0;checks=0;readouts=[]
 def eq(a,b):
  nonlocal checks
  a=float(a);assert math.isfinite(a)and abs(a-b)<=2e-7+abs(b)*2e-12,(a,b);checks+=1
 def item(rows,id):
  rr=[r for r in rows if r.get('id')=='ch48-'+id];assert len(rr)==1,(id,rr);return rr[0]
 def absent(rows,id):assert not[r for r in rows if r.get('id')=='ch48-'+id],id
 def text(id):
  rr=[r for r in d['texts']if r['attrs'].get('id')=='ch48-'+id];assert len(rr)==1,(id,[r['text']for r in d['texts']]);return rr[0]['text']
 def scalar(id,label,want):
  line=text(id);match=re.search(re.escape(label)+r'([-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?)',line);assert match,(id,label,line);actual=float(match.group(1));assert math.isfinite(actual)
  if want==0:assert actual==0 and math.copysign(1,actual)>0,(id,actual,want)
  else:assert actual*want>0 and abs(actual-want)<=abs(want)*.01,(id,actual,want)
  readouts.append(dict(id=id,label=label,value=actual,expected=want))
 def vector(id,x,y,dx,color):
  if dx is None or dx==0:absent(d['lines'],id+'-shaft');absent(d['paths'],id+'-head');return
  line=item(d['lines'],id+'-shaft');head=item(d['paths'],id+'-head')
  for k,v in [('x1',x),('y1',y),('x2',x+dx),('y2',y)]:eq(line[k],v)
  assert line['stroke']==color and head['fill']==color
  h=min(9,abs(dx)/3);sign=1 if dx>0 else-1;want=[x+dx-sign*h,y-h*.65,x+dx,y,x+dx-sign*h,y+h*.65];got=numbers(head['d']);assert len(got)==len(want)
  for a,b in zip(got,want):eq(a,b)
 assert d['viewBox']=='0 0 1200 700'
 assert f'j={j} · t={j/5:g} s'in text('sample-time')
 scalar('macro-values','U=',s['U_V']);scalar('macro-values','I=',s['I_A'])
 if s['E_x_V_per_m']is None:assert 'E=null（不适用）'in text('macro-values')
 else:scalar('macro-values','E=',s['E_x_V_per_m'])
 if s['R_material_ohm']is None:assert 'R材料=null（不适用）'in text('resistance-values')
 else:scalar('resistance-values','R材料=',s['R_material_ohm'])
 if s['R_from_UI_ohm']is None:assert 'U/I=未定义（null）'in text('resistance-values')
 else:scalar('resistance-values','U/I=',s['R_from_UI_ohm'])
 vector('current',320,128,s['I_A']*50,'#d1741a')
 if present:
  area=1 if mode=='voltage'else value;h=24*area;x=320+100000*s['x_mean_m'];body=item(d['rects'],'section-body');ellipse=item(d['ellipses'],'cross-section');electron=item(d['circles'],'mean-electron')
  for k,v in [('x',65),('y',190-h/2),('width',510),('height',h)]:eq(body[k],v)
  for k,v in [('cx',560),('cy',190),('rx',12),('ry',h/2)]:eq(ellipse[k],v)
  for k,v in [('cx',x),('cy',190),('r',6)]:eq(electron[k],v)
  track=item(d['paths'],'mean-track');vv=numbers(track['d']);assert len(vv)==3
  for a,b in zip(vv,[320,190,x]):eq(a,b)
  scalar('mean-position','平均 x=',s['x_mean_m']);scalar('mean-position','S=',area)
  for id,y,dx,color,label,key in [('velocity',95,s['vx_mean_m_per_s']*1e6,'#d1741a','平均 vx=','vx_mean_m_per_s'),('electric-force',155,s['F_electric_x_N']*1.25e20,'#c8402f','电场力 Fx=','F_electric_x_N'),('collision-force',215,s['F_collision_x_N']*1.25e20,'#1f8a5f','平均碰撞力 Fx=','F_collision_x_N')]:
   vector(id,920,y,dx,color);scalar({'velocity':'velocity-value','electric-force':'electric-value','collision-force':'collision-value'}[id],label,s[key])
  assert '平均合力 = 0 N'in text('net-value')and '平均 ax = 0 m/s²'in text('acceleration-value')
  absent(d['paths'],'open-gap')
 else:
  for rows,id in [(d['rects'],'section-body'),(d['ellipses'],'cross-section'),(d['circles'],'mean-electron'),(d['paths'],'mean-track')]:absent(rows,id)
  for id in ['velocity','electric-force','collision-force']:vector(id,920,0,None,'unused')
  assert 'null（不适用）'in text('open-null')and '未建模隙场'in text('open-note')and '开路X不是力箭头'in text('null-vectors')
  item(d['paths'],'open-gap')
 axis=item(d['lines'],'position-axis')
 for k,v in [('x1',80),('y1',275),('x2',560),('y2',275)]:eq(axis[k],v)
 assert text('position-unit')=='x / m'
 for i,v in enumerate([-.0024,-.0012,0,.0012,.0024]):
  tick=item(d['lines'],f'position-tick-{i}');eq(tick['x1'],320+v*100000);eq(tick['x2'],320+v*100000);assert float(text(f'position-label-{i}'))==v
 energy=item(d['rects'],'energy-dissipated');scale=item(d['rects'],'energy-scale')
 for k,v in [('x',650),('y',325),('width',470),('height',20)]:eq(scale[k],v)
 for k,v in [('x',650),('y',325),('width',470*s['W_dissipated_J']/288),('height',20)]:eq(energy[k],v)
 scalar('energy-label','耗散 W=',s['W_dissipated_J']);assert 'W不是漂移动能K'in text('energy-note')
 # The plot maps are derived from measured native axis endpoints, while expected SI domains and tick values are independent.
 from ch48_science import SEQUENCES
 def plotmap(id,xmin,xmax,ymin,ymax,xticks,yticks,xunit,yunit):
  xa=item(d['lines'],id+'-x-axis');ya=item(d['lines'],id+'-y-axis');x0=float(xa['x1']);x1=float(xa['x2']);y0=float(ya['y1']);y1=float(ya['y2']);assert x1>x0 and y0>y1
  assert text(id+'-x-unit')==xunit and text(id+'-y-unit')==yunit
  px=lambda v:x0+(x1-x0)*(v-xmin)/(xmax-xmin);py=lambda v:y0-(y0-y1)*(v-ymin)/(ymax-ymin)
  eq(xa['y1'],py(0));eq(xa['y2'],py(0));eq(ya['x1'],px(0));eq(ya['x2'],px(0))
  for ii,v in enumerate(xticks):
   tick=item(d['lines'],f'{id}-x-tick-{ii}');eq(tick['x1'],px(v));eq(tick['x2'],px(v));assert float(text(f'{id}-x-label-{ii}'))==v
  for ii,v in enumerate(yticks):
   tick=item(d['lines'],f'{id}-y-tick-{ii}');eq(tick['y1'],py(v));eq(tick['y2'],py(v));assert float(text(f'{id}-y-label-{ii}'))==v
  return px,py
 a=mode=='voltage';px,py=plotmap('parameter',-12 if a else 0,12 if a else 4,-1.2 if a else 0,1.2 if a else 2.4,[-12,-6,0,6,12]if a else[0,1,2,3,4],[-1.2,-.6,0,.6,1.2]if a else[0,.6,1.2,1.8,2.4],'U / V'if a else'S / mm²','I / A')
 for ii,v in enumerate(SEQUENCES[mode]):
  circ=item(d['circles'],f'parameter-trial-{ii}');eq(circ['cx'],px(v));eq(circ['cy'],py(state(mode,v,0)['I_A']));eq(circ['r'],4)
 circ=item(d['circles'],'parameter-current');eq(circ['cx'],px(value));eq(circ['cy'],py(s['I_A']));eq(circ['r'],6)
 expected=[]
 for v in sorted(SEQUENCES[mode]+[value]):expected.extend([px(v),py(state(mode,v,0)['I_A'])])
 actual=numbers(item(d['paths'],'parameter-curve')['d']);assert len(actual)==len(expected)
 for av,w in zip(actual,expected):eq(av,w)
 tx,qy=plotmap('charge',0,20,-24 if a else 0,24 if a else 48,[0,5,10,15,20],[-24,-12,0,12,24]if a else[0,12,24,36,48],'t / s','有向 Q / C')
 expected=[]
 for k in range(j+1):ss=state(mode,value,k);expected.extend([tx(ss['t_s']),qy(ss['Q_signed_C'])])
 actual=numbers(item(d['paths'],'charge-curve')['d']);assert len(actual)==len(expected),(len(actual),len(expected),j)
 for av,w in zip(actual,expected):eq(av,w)
 circ=item(d['circles'],'charge-current');eq(circ['cx'],tx(s['t_s']));eq(circ['cy'],qy(s['Q_signed_C']));scalar('charge-note','本次 Q=',s['Q_signed_C'])
 # Layout checks are observations, kept distinct from scientific equality.
 issues=[]
 for r in d['texts']:
  box=r['box']
  if box['x']<-.5 or box['y']<-.5 or box['x']+box['width']>1200.5 or box['y']+box['height']>700.5:issues.append(dict(kind='svg-text-outside',text=r['text'],box=box))
 return dict(mode=mode,parameter=value,sample_index=j,t_s=j/5,checks=checks,visible_scalars=len(readouts),readouts=readouts,layout_issues=issues,frame=d)
