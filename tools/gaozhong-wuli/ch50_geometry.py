"""Read actual SVG coordinates/text, never product model metadata; limited native geometry checks, not real-device certification."""
import math,re
from ch50_science import reference,FIELDS,SEQUENCES
CAPTURE = r'''() => {
 const svg=document.querySelector('#ch50-geometry');
 return {viewBox:svg.getAttribute('viewBox'),elements:[...svg.querySelectorAll('*')].map(e=>({id:e.id,tag:e.tagName,attrs:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),text:e.textContent})),box:{width:svg.getBoundingClientRect().width,height:svg.getBoundingClientRect().height}};
}'''
def validate(mode,setting,drawing):
 want=reference(mode,setting);els={e['id']:e for e in drawing['elements']};checks=0
 def eq(a,b):
  nonlocal checks
  assert abs(float(a)-float(b))<=1e-6,(mode,setting,a,b);checks+=1
 def get(key):
  nonlocal checks
  assert key in els,(mode,setting,'missing',key);checks+=1;return els[key]
 def num(key,attr):return float(get(key)['attrs'][attr])
 assert drawing['viewBox']=='0 0 1200 760'
 lines=[]
 for e in drawing['elements']:
  if e['tag']=='line':
   a=e['attrs'];lines.append(tuple(float(a[k])for k in['x1','y1','x2','y2']))
 def wire(x1,y1,x2,y2):
  nonlocal checks
  assert (x1,y1,x2,y2)in lines or(x2,y2,x1,y1)in lines,('wire missing',mode,setting,x1,y1,x2,y2);checks+=1
 if mode=='series':
  for coords in[(90,130,230,130),(320,130,440,130),(530,130,610,130),(610,130,610,360),(610,360,90,360),(90,130,90,230),(90,260,90,360)]:wire(*coords)
  # There must not be a vertical conductive wire bridging the source plates.
  assert not any(x1==x2==90 and min(y1,y2)<=230 and max(y1,y2)>=260 for x1,y1,x2,y2 in lines)
 else:
  for coords in[(80,110,600,110),(600,385,80,385),(80,110,80,230),(80,260,80,385),(285,110,285,235),(285,305,285,385)]:wire(*coords)
  assert not any(x1==x2==80 and min(y1,y2)<=230 and max(y1,y2)>=260 for x1,y1,x2,y2 in lines)
  if setting=='open':
   wire(515,110,515,230);wire(515,285,515,385)
   assert not any(x1==x2==515 and min(y1,y2)<=230 and max(y1,y2)>=285 for x1,y1,x2,y2 in lines)
  else:wire(515,110,515,235);wire(515,305,515,385)
 scalar=[]
 for key in FIELDS:
  txt=get('ch50-value-'+key)['text'];value=want[key]
  if value is None:assert 'null'in txt
  elif isinstance(value,str):assert str(value)in txt
  else:
   found=re.findall(r'(?<![A-Za-z0-9_])[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?',txt,re.I)
   assert found,(key,txt)
   # Labels may themselves contain subscript numbers; data numbers occur last.
   assert any(abs(float(x)-float(value))<=max(1e-8,abs(float(value))*1e-7) for x in found),(key,txt,str(value))
  scalar.append(key)
 for key in['I0','I1','I2','I3']:
  value=want[key+'_A'];eid='ch50-current-'+key
  if not value:assert eid not in els,(key,'zero current arrow must be absent');checks+=1
  else:
   e=get(eid);a=e['attrs'];eq(math.hypot(float(a['x2'])-float(a['x1']),float(a['y2'])-float(a['y1'])),20*value)
 for name,key,scale in[('voltage-U1','U1_V',20),('voltage-U2','U2_V',20),('power-P1','P1_W',2),('power-P2','P2_W',2),('power-Psource','Psource_W',2)]:eq(num('ch50-'+name,'width'),scale*want[key])
 for key in['high','mid','low']:
  text=get('ch50-potential-'+key)['text'];assert str(float(want['phi_'+key+'_V']))[:3]in text or str(int(want['phi_'+key+'_V']))in text
 if mode=='series':
  assert ('ch50-r2-bypass'in els)==(setting==0)
  assert ('ch50-r2-body'in els)==(setting!=0)
  assert 'ch50-potential-step'in els
 else:
  assert ('ch50-r2-open-top'in els)==(setting=='open')
  assert ('ch50-r2-open-bottom'in els)==(setting=='open')
  assert ('ch50-r2-body'in els)==(setting!='open')
  for k in['r1-top','r1-bottom','r2-top','r2-bottom']:get('ch50-node-'+k)
  eq(num('ch50-node-r1-top','cy'),num('ch50-node-r2-top','cy'))
  eq(num('ch50-node-r1-bottom','cy'),num('ch50-node-r2-bottom','cy'))
 get('ch50-source-positive');get('ch50-source-negative');get('ch50-wire-upper');get('ch50-wire-return')
 points=[e for e in drawing['elements']if e['id'].startswith('ch50-point-')]
 assert len(points)==6
 for point,value in zip(points,SEQUENCES[mode]):
  r=reference(mode,value);x=r['I1_A'] if mode=='series' else r['G2_S'];y=r['U1_V'] if mode=='series' else r['I0_A']
  eq(point['attrs']['cx'],100+x/(3 if mode=='series' else .35)*475)
  eq(point['attrs']['cy'],705-y/(12 if mode=='series' else 7)*180)
  assert point['id'][len('ch50-point-'):] in point['text']
 return dict(mode=mode,setting=setting,checks=checks,visible_scalars=len(scalar),points=[e for e in drawing['elements']if e['id'].startswith('ch50-point-')],scope=__doc__)
