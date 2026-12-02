"""Finite checks of actual SVG baseVal geometry, not self-reported data attributes. No browser/state mutation."""
from ch51_science import EXPECT,number
import math,re,struct
CAPTURE=r'''() => {
 const nodes=Array.from(document.querySelectorAll('svg [id^="ch51-"]'));
 return {nodes:nodes.map(e=>{
 const v={id:e.id,tag:e.tagName.toLowerCase(),text:e.textContent,attributes:Object.fromEntries(Array.from(e.attributes).map(a=>[a.name,a.value])),transforms:[]};
 for(let p=e;p&&p.tagName.toLowerCase()!=='svg';p=p.parentElement)if(p.hasAttribute('transform'))v.transforms.push({id:p.id,value:p.getAttribute('transform')});
 for(const k of ['x','y','x1','x2','y1','y2','cx','cy','r','width','height'])if(e[k]&&e[k].baseVal){const b=e[k].baseVal,n=typeof b.value==='number'?b.value:b.numberOfItems?b.getItem(0).value:null;if(n!==null){v.native=v.native||{};v.native[k]=n;}}
 if(e.tagName.toLowerCase()==='path'){const l=e.getTotalLength();v.path_length=l;v.path_samples=Array.from({length:21},(_,i)=>{const p=e.getPointAtLength(l*i/20);return [p.x,p.y]});}
 if(e.tagName.toLowerCase()==='text'){const b=e.getBBox();v.bbox={x:b.x,y:b.y,width:b.width,height:b.height};}
 return v;})};
}'''
def near(a,b):return math.isclose(a,b,rel_tol=1e-10,abs_tol=2e-6)
def validate(core,slot,capture,completed=6):
 nodes=capture['nodes'];ids=[e['id']for e in nodes];assert len(ids)==len(set(ids)),'duplicate scientific DOM IDs'
 es={e['id']:e for e in nodes};checks=1
 def native(key,tag,**expected):
  nonlocal checks
  e=es[key];assert e['tag']==tag and not e['transforms'],(key,'tag/transform')
  for k,v in expected.items():
   # SVGLength.baseVal is float32 in these browsers; validate the original
   # attribute at full precision, then the exact native quantization separately.
   raw=float(e['attributes'][k]);assert near(raw,v),(key,k,'attribute',raw,v)
   quantized=struct.unpack('f',struct.pack('f',raw))[0]
   assert e['native'][k]==quantized,(key,k,'native quantization',e['native'][k],quantized)
   checks+=2
  return e
 def path(key,start,end,length):
  nonlocal checks
  e=es[key];assert e['tag']=='path'and not e['transforms'];assert all(near(a,b)for a,b in zip(e['path_samples'][0],start))and all(near(a,b)for a,b in zip(e['path_samples'][-1],end));assert near(e['path_length'],length),(key,e['path_length'],length);checks+=6
 exp={k:number(v)for k,v in EXPECT[core+f'{slot:02d}'].items()}
 native('ch51-meter-dial','circle',cx=780,cy=450,r=160)
 native('ch51-meter-needle','line',x1=780,y1=450,x2=exp['needle_x2'],y2=exp['needle_y2'])
 if core=='A':
  native('ch51-a-source','circle',cx=120,cy=390,r=30);native('ch51-a-r-source','rect',x=108,y=280,width=24,height=50);native('ch51-a-rload','rect',x=258,y=350,width=24,height=90);native('ch51-a-meter-rv','circle',cx=420,cy=395,r=40)
  native('ch51-a-wire-load-top','line',x1=270,y1=240,x2=270,y2=350);native('ch51-a-wire-load-bottom','line',x1=270,y1=440,x2=270,y2=550)
  path('ch51-a-wire-source-top',[120,280],[270,240],190);path('ch51-a-wire-source-mid',[120,330],[120,360],30);path('ch51-a-wire-source-bottom',[120,420],[270,550],280)
  path('ch51-a-lead-red',[270,240],[420,355],265);path('ch51-a-lead-black',[270,550],[420,435],265)
  native('ch51-a-node-high','circle',cx=270,cy=240,r=4);native('ch51-a-node-low','circle',cx=270,cy=550,r=4)
  ticks=[(str(j),j/10,str(j))for j in range(11)];prefix='ch51-dc';xmax=500;xkey='F_V'
  assert not any(k.startswith('ch51-ohm-tick-')for k in es)
 else:
  native('ch51-b-source','circle',cx=120,cy=390,r=30);native('ch51-b-rint','rect',x=108,y=280,width=24,height=50);native('ch51-b-rx','rect',x=408,y=350,width=24,height=90)
  path('ch51-b-lead-top',[120,240],[420,350],410);path('ch51-b-lead-bottom',[120,550],[420,440],410)
  ticks=[('inf',0,'∞'),('100',1/6,'100'),('50',2/7,'50'),('20',.5,'20'),('10',2/3,'10'),('5',.8,'5'),('0',1,'0')];prefix='ch51-ohm';xmax=4000;xkey='Rx_ohm'
  assert not any(k.startswith('ch51-dc-tick-')for k in es)
 for label,q,text in ticks:
  theta=math.radians(-150+120*q)
  native(prefix+'-tick-'+label,'line',x1=780+156*math.cos(theta),y1=450+156*math.sin(theta),x2=780+170*math.cos(theta),y2=450+170*math.sin(theta))
  native(prefix+'-label-'+label,'text',x=780+190*math.cos(theta),y=450+190*math.sin(theta)+5)
  assert es[prefix+'-label-'+label]['text']==text;checks+=1
 native('ch51-plot-x-axis','line',x1=160,y1=790,x2=1100,y2=790);native('ch51-plot-y-axis','line',x1=160,y1=790,x2=160,y2=665)
 points=[e for k,e in es.items()if k.startswith('ch51-plot-point-')];assert len(points)==completed
 wanted=[(160+940*number(EXPECT[core+f'{i:02d}'][xkey])/xmax,790-125*number(EXPECT[core+f'{i:02d}']['q_valid']))for i in range(1,completed+1)]
 got=[]
 for p in points:
  pair=[]
  for k in ['cx','cy']:
   raw=float(p['attributes'][k]);quantized=struct.unpack('f',struct.pack('f',raw))[0]
   assert p['native'][k]==quantized,(p['id'],k,'native quantization')
   pair.append(raw)
  got.append(tuple(pair))
 for x,y in wanted:
  index=next((i for i,(a,b)in enumerate(got)if near(a,x)and near(b,y)),None);assert index is not None,('missing original plotted point',x,y);got.pop(index);checks+=2
 return {'core':core,'slot':slot,'points':len(points),'checks':checks,'needle_expected':[exp['needle_x2'],exp['needle_y2']],'scope':__doc__}
