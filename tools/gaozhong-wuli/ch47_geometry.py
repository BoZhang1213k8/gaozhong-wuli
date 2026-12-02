"""Check actual native SVG paths, arrowheads, bars, tracks, units and visible readouts using the frozen independent equations. No product API calls."""
import math,re
from ch47_science import state,times
CAPTURE=r'''()=>{const s=document.querySelector('#ch47-geometry'),a=e=>Object.fromEntries([...e.attributes].map(x=>[x.name,x.value])),b=e=>{const r=e.getBBox();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {viewBox:s.getAttribute('viewBox'),paths:[...s.querySelectorAll('path')].map(a),rects:[...s.querySelectorAll('rect')].map(a),circles:[...s.querySelectorAll('circle')].map(a),ellipses:[...s.querySelectorAll('ellipse')].map(a),texts:[...s.querySelectorAll('text')].map(e=>({text:e.textContent,attrs:a(e),box:b(e)})),status:document.querySelector('#ch47-live-status').textContent}}'''
def nums(s):return [float(v)for v in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?',s)]
def validate(mode,value,t,d):
 s=state(mode,value,t);a=mode=='capacity';end=7200 if a else 20;checks=0;readouts=[]
 def eq(x,y):
  nonlocal checks
  x=float(x);assert math.isfinite(x)and abs(x-y)<=2e-7+abs(y)*2e-12,(x,y);checks+=1
 def shape(rows,id):
  found=[r for r in rows if r.get('id')==id];assert len(found)==1,(id,found);return found[0]
 def absent(rows,id):assert not[r for r in rows if r.get('id')==id],id
 def text(needle):
  found=[r for r in d['texts']if (r['text'].startswith(needle)if needle=='W='else needle in r['text'])];assert len(found)==1,(needle,[r['text']for r in found]);return found[0]['text']
 def scalar(needle,expected):
  line=text(needle);m=re.search(re.escape(needle)+r'([-+]?[\d.]+(?:e[-+]?\d+)?)',line);assert m,(needle,line);v=float(m.group(1));assert (v==0 if expected==0 else v*expected>0 and abs(v-expected)<=abs(expected)*6e-5),(needle,v,expected);readouts.append(dict(label=needle,value=v,expected=expected))
 assert d['viewBox']=='0 0 1200 700'
 scalar('科学时间 t = ',t)
 if a:scalar('实际 I=',s['I_A'])
 elif value:scalar('I=',s['I_A'])
 status=re.fullmatch(r't=([^ ]+) s；I=([^ ]+) A；Q=([^ ]+) C；.*',d['status']);assert status,d['status']
 for got,key in zip(status.groups(),['t_s','I_A','Q_passed_C']):eq(got,s[key]);readouts.append(dict(label='status '+key,value=float(got),expected=s[key]))
 if a:
  for id,x,w in [('ch47-energy-delivered',650,470*s['W_delivered_J']/43200),('ch47-energy-remaining',650+470*s['W_delivered_J']/43200,470*s['E_remaining_J']/43200)]:
   r=shape(d['rects'],id)
   for k,v in [('x',x),('y',115),('width',w),('height',38)]:eq(r[k],v)
  scalar('U=',s['voltage_V']);scalar('Icmd=',value);scalar('已交付 W=',s['W_delivered_J']);scalar('剩余 E=',s['E_remaining_J']);scalar('剩余电荷 ',s['Q_remaining_C']);assert text('实际 I=') .endswith(s['phase'])
  for rows,id in [(d['circles'],'ch47-mean-electron'),(d['paths'],'ch47-mean-track'),(d['ellipses'],'ch47-cross-section')]:absent(rows,id)
  assert not[r for r in d['paths']if r.get('stroke')in ['#d1741a','#c8402f','#1f8a5f']and r['d'].startswith('M920 ')]
 else:
  scalar('W=',s['W_delivered_J'])
  if value:
   body=shape(d['rects'],'ch47-section-body');ellipse=shape(d['ellipses'],'ch47-cross-section');particle=shape(d['circles'],'ch47-mean-electron');track=shape(d['paths'],'ch47-mean-track');x=510+s['x_mean_m']*200000
   for k,v in [('x',70),('y',170-12*value),('width',470),('height',24*value)]:eq(body[k],v)
   for k,v in [('cx',535),('cy',170),('rx',16),('ry',12*value)]:eq(ellipse[k],v)
   for k,v in [('cx',x),('cy',170),('r',7)]:eq(particle[k],v)
   
   for got,want in zip(nums(track['d']),[510,170,x]):eq(got,want)
   scalar('S=',value);scalar('x=',s['x_mean_m']);assert 'E=+1 V/m'in text('S=')
   for color,y,dx in [('#d1741a',112,-130),('#c8402f',177,-110),('#1f8a5f',242,110)]:
    vv=[p for p in d['paths']if p.get('stroke')==color and not p.get('data-graph')];assert len(vv)==1,(color,vv);endx=920+dx;sgn=1 if dx>0 else-1;want=[920,y,endx,endx-sgn*10,y-6,endx,y,endx-sgn*10,y+6];assert nums(vv[0]['d'])==want;checks+=len(want)
   for label in ['v̄x = −1×10⁻⁴ m/s','电场力 Fx = −1.6×10⁻¹⁹ N','平均碰撞力 Fx = +1.6×10⁻¹⁹ N','平均合力 = 0 N','平均 ax = 0 m/s²']:text(label)
   assert any(p['d']=='M110 245H510 M110 239v12 M310 239v12 M510 239v12'for p in d['paths']);text('位移 x / m');checks+=1
  else:
   for rows,id in [(d['circles'],'ch47-mean-electron'),(d['paths'],'ch47-mean-track'),(d['ellipses'],'ch47-cross-section')]:absent(rows,id)
   text('x / v / a / E / F = null');text('未建模隙场');text('两端开路电压 .01 V');assert not[r for r in d['paths']if r.get('stroke')in ['#d1741a','#c8402f','#1f8a5f']and r['d'].startswith('M920 ')]
 for key,x,w,ymax in [('I_A',85,450,4),('Q_passed_C',695,420,7200 if a else 80)]:
  pp=[p for p in d['paths']if p.get('data-graph')==key];assert len(pp)==1
  assert any(p['d']==f'M{x} 415V620H{x+w}'for p in d['paths'])
  for i in range(5):
   px=x+w*i/4;py=620-205*i/4
   assert any(nums(p['d'])==[px,620,6,x-6,py,6]and 'v6'in p['d']and 'h6'in p['d']for p in d['paths']),(key,i)
   for number,tx,ty in [(end*i/4,px-12,646),(ymax*i/4,x-43,py+5)]:assert any(float(r['attrs']['x'])==tx and float(r['attrs']['y'])==ty and float(r['text'])==number for r in d['texts']if re.fullmatch(r'[\d.]+',r['text'])),(number,tx,ty)
  visible=[tt for tt in times(mode,value)if tt<=t]
  if t not in visible:visible.append(t)
  expected=[]
  for tt in visible:
   p=state(mode,value,tt);px=x+w*tt/end
   if key=='I_A'and a and value and tt==7200/value:expected.extend([px,620-205*value/4])
   expected.extend([px,620-205*p[key]/ymax])
  actual=nums(pp[0]['d']);assert len(actual)==len(expected),(mode,value,t,key,len(actual),len(expected))
  for got,want in zip(actual,expected):eq(got,want)
  text('I / A'if key=='I_A'else'Q / C');checks+=1
 assert len([r for r in d['texts']if r['text']=='t / s'])==2
 # Layout observations are retained even when mathematical checks pass.
 issues=[]
 for r in d['texts']:
  b=r['box']
  if b['x']<-.5 or b['y']<-.5 or b['x']+b['width']>1200.5 or b['y']+b['height']>700.5:issues.append(dict(kind='svg-text-outside',text=r['text'],box=b))
 if not a:
  one=[r for r in d['texts']if r['text'].startswith('W=')][0];two=[r for r in d['texts']if r['text']=='Q / C'][0];b,c=one['box'],two['box']
  if min(b['x']+b['width'],c['x']+c['width'])>max(b['x'],c['x'])and min(b['y']+b['height'],c['y']+c['height'])>max(b['y'],c['y']):issues.append(dict(kind='energy-Q-title-overlap',one=one,two=two))
 return dict(mode=mode,parameter=value,t_s=t,checks=checks,visible_scalars=len(readouts),readouts=readouts,layout_issues=issues,frame=d)
