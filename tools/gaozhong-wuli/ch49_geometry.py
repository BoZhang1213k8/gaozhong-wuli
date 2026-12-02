"""Native SVG wiring/needles/scales/points and visible text, from a pre-product Fraction oracle; no product API or data-attribute oracle."""
import math,re
from ch49_science import model,curve,SEQUENCES
CAPTURE=r'''()=>{const s=document.querySelector('#ch49-geometry');const visible=e=>{const c=getComputedStyle(e);return c.display!=='none'&&c.visibility!=='hidden'&&c.opacity!=='0'};const a=e=>Object.fromEntries([...e.attributes].map(x=>[x.name,x.value]));const b=e=>{const q=e.getBBox();return {x:q.x,y:q.y,width:q.width,height:q.height}};const items=t=>[...s.querySelectorAll(t)].filter(visible).map(e=>({...a(e),box:b(e)}));return {viewBox:s.getAttribute('viewBox'),paths:items('path'),rects:items('rect'),circles:items('circle'),lines:items('line'),texts:[...s.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,attrs:a(e),box:b(e)})),trialIds:[...document.querySelectorAll('#ch49-replay-trial option')].map(e=>e.value),status:document.querySelector('#ch49-live-status').textContent}}'''
def numbers(s):return [float(x)for x in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?',s)]
def validate(mode,value,d):
 m={k:float(v)if hasattr(v,'numerator')else v for k,v in model(mode,value).items()};checks=0;scalars=[]
 def eq(a,b):
  nonlocal checks
  a=float(a);assert math.isfinite(a)
  # Native coordinates are unrounded. The 1% science limit is checked separately on visible values.
  assert abs(a-b)<=1e-8+abs(b)*2e-12,(a,b);checks+=1
 def item(tag,id):
  rows=[r for r in d[tag]if r['id']=='ch49-'+id];assert len(rows)==1,(tag,id);return rows[0]
 def text(id):
  rows=[r for r in d['texts']if r['attrs'].get('id')=='ch49-'+id];assert len(rows)==1,id;return rows[0]['text']
 def scalar(id,label,want):
  s=text(id);r=re.search(re.escape(label)+r'\s*([-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?)',s);assert r,(id,label,s);v=float(r.group(1));assert math.isfinite(v)
  if want==0:assert v==0 and math.copysign(1,v)>0
  else:assert v*want>0 and abs(v-want)<=abs(want)*.01,(id,v,want)
  scalars.append(dict(id=id,label=label,actual=v,expected=want))
 def line(id,*coords):
  r=item('lines',id)
  for k,v in zip(['x1','y1','x2','y2'],coords):eq(r[k],v)
  return r
 def path(id,want):
  r=item('paths',id);assert r['d']==want,(id,r['d'],want);assert r['fill']=='none';return r
 def circle(id,x,y,r):
  c=item('circles',id)
  for k,v in [('cx',x),('cy',y),('r',r)]:eq(c[k],v)
  return c
 def rect(id,x,y,w,h):
  c=item('rects',id)
  for k,v in [('x',x),('y',y),('width',w),('height',h)]:eq(c[k],v)
 def arrow(id,x,y,I,vertical=False):
  L=1000*I;xx=x if vertical else x+L;yy=y+L if vertical else y
  r=line('current-'+id,x,y,xx,yy);assert r['stroke']=='#d1741a';head=item('paths','current-'+id+'-head');expected=[x-2,yy-3,x,yy,x+2,yy-3]if vertical else[xx-3,y-2,xx,y,xx-3,y+2];got=numbers(head['d']);assert len(got)==len(expected)
  for a,b in zip(got,expected):eq(a,b)
 def meter(id,cx,cy,reading,full_scale):
  circle('dial-'+id,cx,cy,80);theta=math.radians(-145+110*reading/full_scale);line('needle-'+id,cx,cy,cx+70*math.cos(theta),cy+70*math.sin(theta));circle('needle-'+id+'-pivot',cx,cy,4)
  for i in range(6):
   theta=math.radians(-145+110*i/5);c,s=math.cos(theta),math.sin(theta);line(f'dial-{id}-tick-{i}',cx+61*c,cy+61*s,cx+78*c,cy+78*s);eq(float(text(f'dial-{id}-label-{i}')),full_scale*i/5)
  scalar('dial-'+id+'-reading','',reading);assert text('dial-'+id+'-unit')==('V'if id=='voltage'else'A')
 def axes(id,x,y,w,h,xmax,ymax,xunit,yunit):
  line(id+'-x-axis',x,y,x+w,y);line(id+'-y-axis',x,y,x,y-h);assert text(id+'-x-title')==xunit and text(id+'-y-title')==yunit
  for i in range(5):
   line(f'{id}-x-tick-{i}',x+w*i/4,y,x+w*i/4,y+5);line(f'{id}-y-tick-{i}',x-5,y-h*i/4,x,y-h*i/4);eq(float(text(f'{id}-x-label-{i}')),xmax*i/4);eq(float(text(f'{id}-y-label-{i}')),ymax*i/4)
  return lambda v:x+v/xmax*w,lambda v:y-v/ymax*h
 assert d['viewBox']=='0 0 1200 720';ids=d['trialIds'];assert len(ids)==6 and len(set(ids))==6
 if mode=='topology':
  outer=value=='outer';path('wire-source-positive','M90 240V110H170');path('wire-source-return','M90 270V405H480'if outer else'M90 270V405H330');line('source-positive',69,240,111,240);line('source-negative',78,270,102,270);assert text('source-polarity')=='+';scalar('source-E','E =',2);rect('resistor-Rs',170,99,70,22);scalar('Rs-label','Rs =',20)
  if outer:
   path('wire-Rs-A','M240 110H306');circle('meter-A',330,110,24);path('wire-A-node','M354 110H480');path('wire-Rx-upper','M480 110V215');path('wire-Rx-lower','M480 295V405');rect('resistor-Rx',468,215,24,80);path('wire-V-upper','M480 110H620V236');path('wire-V-lower','M620 284V405H480');circle('node-upper',480,110,3);circle('node-lower',480,405,3);assert 'V仅跨Rx'in text('topology-caption')and '分流前'in text('topology-caption')
  else:
   path('wire-Rs-node','M240 110H330');path('wire-node-A','M330 110H480V151');circle('meter-A',480,175,24);path('wire-A-Rx','M480 199V265');rect('resistor-Rx',468,265,24,70);path('wire-Rx-lower','M480 335V405');path('wire-V-upper','M330 110V85H620V236');path('wire-V-lower','M620 284V405H330');circle('node-Rx-return',480,405,3);circle('node-upper',330,110,3);circle('node-lower',330,405,3);assert 'V跨A+Rx'in text('topology-caption')and '导线电流'in text('topology-caption')
  circle('meter-V',620,260,24);assert text('meter-A-label')=='A'and text('meter-V-label')=='V';scalar('Rx-label','Rx =',10)
  Is=m['I_A_A']if outer else m['I_A_A']+m['I_V_A'];arrow('total',245,135,Is);arrow('wire',516,192 if outer else 275,m['I_wire_A'],True);arrow('voltmeter',651,200,m['I_V_A'],True)
  scalar('current-total-label','IA ='if outer else'I源 =',Is);scalar('current-wire-label','Iwire =',m['I_wire_A']);scalar('current-voltmeter-label','IV =',m['I_V_A']);assert '1000 px/A'in text('current-scale')
  meter('voltage',820,140,m['U_V_V'],1);meter('current',1040,140,m['I_A_A'],.1)
  for id,label,key in [('app-value','Rapp =','R_app_ohm'),('corr-value','Rcorr =','R_corr_ohm'),('rho-app-value','ρapp =','rho_app_ohm_m'),('rho-corr-value','ρcorr =','rho_corr_ohm_m'),('wire-voltage-value','Uwire =','U_wire_V')]:scalar(id,label,m[key])
  line('R-x-axis',760,650,1140,650);line('R-y-axis',760,650,760,475);assert 'R / Ω'in text('R-y-title')and '分类轴'in text('R-category-note')
  for i,v in enumerate([0,3,6,9,12]):line('R-tick-'+str(i),755,650-v/12*175,760,650-v/12*175);eq(float(text('R-label-'+str(i))),v)
  assert text('R-category-outer')=='outer'and text('R-category-inner')=='inner'
  for id,setting in zip(ids,SEQUENCES[mode]):
   v=model(mode,setting);x=860 if setting=='outer'else 1050;circle('R-app-'+id,x-9,650-float(v['R_app_ohm'])/12*175,5);circle('R-corr-'+id,x+9,650-float(v['R_corr_ohm'])/12*175,5)
 else:
  for prefix,reading,y in [('raw-scale',41,85),('zero-scale',1,325)]:
   rect(prefix+'-sleeve',45,y,280,110);rect(prefix+'-thimble',325,y-20,130,150);line(prefix+'-reference',65,y+55,455,y+55);line(prefix+'-main-zero',100,y+20,100,y+55);assert text(prefix+'-main-label')=='0 mm'
   for i in range(-4,5):
    yy=y+55+i*18;line(prefix+'-tick-'+str(i+4),325,yy,365 if i==0 else 355,yy);eq(float(text(prefix+'-tick-label-'+str(i+4))),(reading-i)%50)
   assert ('41×0.01 mm = 0.410 mm'if reading==41 else'1×0.01 mm = 0.010 mm')in text(prefix+'-reading')
  for prefix in ['raw-scale','zero-scale']:
   labels=sorted([r['box']for r in d['texts']if r['attrs'].get('id','').startswith('ch49-'+prefix+'-tick-label-')],key=lambda b:b['y']);assert len(labels)==9
   assert all(a['y']+a['height']<=b['y']+.5 for a,b in zip(labels,labels[1:])),('crowded-ruler-labels',prefix,labels)
  assert '0.410 / 0.410 / 0.410 mm'in text('raw-three')and '+0.010 mm'in text('zero-fixed-label')
  scalar('zero-use','z_use =',m['z_use_mm']);scalar('diameter-corrected','z_use =',m['d_corr_mm']);scalar('area-value','area =',m['area_m2']);scalar('rho-value','ρcorr =',m['rho_corr_ohm_m']);scalar('zero-fixed-circuit','UV=',m['U_V_V']);scalar('zero-fixed-circuit','IA=',m['I_A_A']);scalar('zero-R-values','Rapp=',m['R_app_ohm']);scalar('zero-R-values','Rcorr=',10)
  circle('section-real',600,280,80);circle('section-inferred',900,290,200*m['d_corr_mm']);line('diameter-line',900-200*m['d_corr_mm'],290,900+200*m['d_corr_mm'],290);assert '真实丝未变'in text('section-inferred-note')
  line('diameter-scale',800,405,1000,405)
  for i in range(6):line('diameter-scale-tick-'+str(i),800+40*i,400,800+40*i,410);eq(float(text('diameter-scale-label-'+str(i))),i/10)
  assert '400 px/mm'in text('diameter-scale-unit');px,py=axes('rho',700,650,440,175,1.8e-7,2.8e-6,'d_corr² / m²','ρcorr / Ω·m');unique={}
  for id,setting in zip(ids,SEQUENCES[mode]):
   v=model(mode,setting);x=float(v['d_corr_mm']/1000)**2;y=float(v['rho_corr_ohm_m']);circle('rho-point-'+id,px(x),py(y),5);unique[x]=y
  want=[]
  for x,y in sorted(unique.items()):want.extend([px(x),py(y)])
  got=numbers(item('paths','rho-curve')['d']);assert len(got)==len(want)
  for a,b in zip(got,want):eq(a,b)
 issues=[]
 for row in d['texts']:
  b=row['box']
  if b['x']<-.5 or b['y']<-.5 or b['x']+b['width']>1200.5 or b['y']+b['height']>720.5:issues.append(dict(kind='svg-text-outside',text=row['text'],box=b))
 return dict(mode=mode,setting=value,checks=checks,visible_scalars=len(scalars),readouts=scalars,layout_issues=issues)

CAPTURE_PRESET=CAPTURE.replace("querySelector('#ch49-geometry')","querySelector('#ch49-preset-geometry')")
def validate_preset(d):
 checks=0
 def eq(a,b):
  nonlocal checks
  a=float(a);assert math.isfinite(a)and abs(a-b)<=1e-8+abs(b)*2e-12,(a,b);checks+=1
 def item(tag,id):
  rows=[r for r in d[tag]if r['id']=='ch49-'+id];assert len(rows)==1,(tag,id);return rows[0]
 def text(id):
  rr=[r for r in d['texts']if r['attrs'].get('id')=='ch49-'+id];assert len(rr)==1,id;return rr[0]['text']
 assert d['viewBox']=='0 0 1200 720'and '独立三点'in text('preset-title')and '固定E'in text('preset-title')
 for name,x0,key in [('IA',110,'I_A_A'),('Iwire',700,'I_wire_A')]:
  id='preset-'+name
  for suffix,want in [('x-axis',[x0,575,x0+430,575]),('y-axis',[x0,575,x0,225])]:
   line=item('lines',id+'-'+suffix)
   for k,v in zip(['x1','y1','x2','y2'],want):eq(line[k],v)
  assert text(id+'-x-title')==name+' / A'and text(id+'-y-title')=='UV / V';want=[]
  for i in range(5):
   eq(float(text(f'{id}-x-label-{i}')),.07*i/4);eq(float(text(f'{id}-y-label-{i}')),.7*i/4)
   for suffix,coords in [('x-tick',[x0+430*i/4,575,x0+430*i/4,580]),('y-tick',[x0-5,575-350*i/4,x0,575-350*i/4])]:
    line=item('lines',f'{id}-{suffix}-{i}')
    for k,v in zip(['x1','y1','x2','y2'],coords):eq(line[k],v)
  for p in curve():
   x=x0+float(p[key])/.07*430;y=575-float(p['U_V_V'])/.7*350;c=item('circles',id+'-'+p['preset_id'])
   for k,v in [('cx',x),('cy',y),('r',5)]:eq(c[k],v)
   want.extend([x,y])
  got=numbers(item('paths',id+'-curve')['d']);assert len(got)==len(want)
  for a,b in zip(got,want):eq(a,b)
 issues=[]
 for r in d['texts']:
  b=r['box']
  if b['x']<-.5 or b['y']<-.5 or b['x']+b['width']>1200.5 or b['y']+b['height']>720.5:issues.append(dict(text=r['text'],box=b))
 return dict(checks=checks,points=6,layout_issues=issues,scope='Separate teacher preset UI native geometry, not fixed E trials')

CAPTURE_BOUNDARY=CAPTURE.replace("querySelector('#ch49-geometry')","querySelector('#ch49-boundary-geometry')")
def validate_boundary(kind,d,raw,explained):
 def line(id,coords):
  rows=[r for r in d['lines']if r['id']=='ch49-'+id];assert len(rows)==1,id
  for k,v in zip(['x1','y1','x2','y2'],coords):assert float(rows[0][k])==v
 assert d['viewBox']=='0 0 780 170'and 'null'in explained and not d['circles']and not d['rects']
 if kind=='no-excitation':
  for id,c in [('boundary-zero-U-scale',[80,100,280,100]),('boundary-zero-U-needle',[80,100,80,55]),('boundary-zero-I-scale',[410,100,610,100]),('boundary-zero-I-needle',[410,100,410,55])]:line(id,c)
  assert 'E=0 V'in raw and 'UV=0 V'in raw and 'IA=0 A'in raw and '真实Rx仍10 Ω'in explained and 'zero_excitation'in explained
 else:
  line('boundary-jaw-left',[180,30,180,110]);line('boundary-jaw-right',[190,30,190,110]);assert 'd_raw=0.010 mm'in raw and 'd_corr=0 mm'in explained and 'area=0 m²'in explained and 'not_a_wire_measurement'in explained
 return dict(kind=kind,passed=True,scope='Native invalid-measurement card; never a trial or dynamics critical-state certification')

CAPTURE_MEDIA=CAPTURE.replace("()=>{","(bid)=>{",1).replace("document.querySelector('#ch49-geometry')","document.querySelector(bid==='micrometer'?'#ch49-example-title':'#ch49-vernier-title').closest('svg')").replace("document.querySelector('#ch49-live-status').textContent","null")
def validate_media(id,d):
 def item(tag,id):
  rr=[r for r in d[tag]if r['id']=='ch49-'+id];assert len(rr)==1,id;return rr[0]
 def text(id):
  rr=[r for r in d['texts']if r['attrs'].get('id')=='ch49-'+id];assert len(rr)==1,id;return rr[0]['text']
 if id=='micrometer':
  main=[item('lines','example-main-tick-'+str(i))for i in range(13)];x=[float(v['x1'])for v in main];step=x[1]-x[0];assert step>0 and all(abs(x[i]-x[0]-i*step)<1e-9 for i in range(13));half=item('lines','halfmm');hx=float(half['x1']);assert hx==x[0]+13*step;edge=float(item('rects','example-thimble')['x']);assert hx<edge<x[0]+14*step,(hx,edge,x[0]+14*step)
  # Sleeve6.5mm and exactly halfway between rotating22/23 divisions.
  y22=float(item('lines','example-thimble-tick-2')['y1']);y23=float(item('lines','example-thimble-tick-3')['y1']);ref=float(item('lines','example-reference')['y1']);assert abs(ref-(y22+y23)/2)<1e-9;assert '6.5 mm + (22.5 × 0.01 mm) = 6.725 mm'in text('example-multiply')and '估读'in text('example-estimation')
  return dict(id=id,passed=True,sleeve_mm=6.5,rotating_division=22.5,total_mm=6.725,visible_halfmm_x=hx,next_hidden_mm_x=x[0]+14*step,thimble_edge=edge)
 assert id=='error';xs=[float(item('lines','vernier-main-tick-'+str(i))['x1'])for i in range(15)];ys=[float(item('lines','vernier-tick-'+str(i))['x1'])for i in range(11)];step=xs[1]-xs[0];assert all(abs(xs[i]-xs[0]-i*step)<1e-9 for i in range(15));assert all(abs(ys[i]-ys[0]-i*.9*step)<1e-9 for i in range(11));assert xs[3]<ys[0]<xs[4]and abs((ys[0]-xs[3])/step-.7)<1e-9;assert ys[7]==xs[10]==float(item('lines','vernier-align-7')['x1']);assert '23 mm + 7×0.1 mm = 23.7 mm'in text('vernier-title')
 return dict(id=id,passed=True,vernier_mm=23.7,seventh_line_aligned=True)
