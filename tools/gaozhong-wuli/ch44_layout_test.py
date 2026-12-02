"""102 rendered science states plus 34 native keyboard settings per browser; geometry vs independent equations, no student trial manufacture."""
import asyncio,hashlib,json,math,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch44_csv_checks import expected,metadata,close,normalized
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH44_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch44-interaction-pilot')));O.mkdir(parents=True,exist_ok=True)
def nums(s):return[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',s.replace('−','-'),re.I)]
async def run(pw,name):
 b=await getattr(pw,name).launch();p=await b.new_page(viewport={'width':1440,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch44/');await p.wait_for_function('typeof Ch44UI!=="undefined"');await p.locator('#cover').click();await p.locator('#bPlay').click();await p.evaluate('seek(BEATS.findIndex(b=>b.id==="a-predict"),false)');counts=dict(rendered_samples=0,native_keyboard_settings=0,strict_SI_checks=0,legacy_C3_checks=0,exact_semantics=0,normalized_strict_SI_checks=0,vector_geometry=0,endpoint_or_position_geometry=0,projection_geometry=0,energy_geometry=0,plot_geometry=0);states=[]
 def ck(a,w,kind):close(float(a),w);counts[kind]+=1
 def science(actual,want):
  assert set(actual)==set(want)
  for k,w in want.items():
   a=actual[k]
   if w is None:assert a is None;counts['exact_semantics']+=1
   elif isinstance(w,str):assert a==w;counts['exact_semantics']+=1
   else:close(a,w);counts['strict_SI_checks']+=1;assert abs(a-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_checks']+=1
 for mode,prefix,values in [('projection','a',[k*45/4 for k in range(17)]),('acceleration','b',[k/200 for k in range(4,21)])]:
  a=prefix=='a';await p.evaluate('id=>{let e=document.querySelector("#ch44-teacher");if(e&&!e.checked)e.click();seek(BEATS.findIndex(b=>b.id===id),false)}',prefix+'-observe');control=p.locator('#ch44-parameter');await control.focus();await control.press('Home')
  for j,c in enumerate(values):
   if j:await control.focus();await control.press('ArrowRight')
   assert float(await control.input_value())==c;counts['native_keyboard_settings']+=1
   for u in([None]if a else[0,.25,.5,.75,1]):
    if not a:await p.locator('#ch44-u').fill(str(u))
    d=await p.evaluate('''()=>{const attrs=e=>e?Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])):null,r=document.querySelector('#ch44-canvas'),s=r.querySelector('[data-ch44="science"]');return{snapshot:Ch44UI.snapshot(),science:attrs(s),vectors:[...s.querySelectorAll('[data-part="shaft"]')].map(e=>({kind:e.parentElement.getAttribute('data-ch44'),attrs:attrs(e.parentElement),shaft:attrs(e),head:attrs(e.parentElement.querySelector('[data-part="head"]')),label:e.parentElement.querySelector('[data-part="label"]').textContent})),endpoints:[...s.querySelectorAll('[data-endpoint]')].map(attrs),point:attrs(s.querySelector('[data-ch44="point"]')),initial:attrs(s.querySelector('[data-ch44="initial-point"]')),link:attrs(s.querySelector('[data-ch44="endpoint-link"]')),projection:attrs(s.querySelector('[data-ch44="projection"]')),equipotentials:[...s.querySelectorAll('[data-ch44="equipotential"]')].map(attrs),bars:[...s.querySelectorAll('[data-ch44="energy-bar"]')].map(attrs),plots:[...s.querySelectorAll('[data-ch44$="-plot"]')].map(e=>({kind:e.getAttribute('data-ch44').slice(0,-5),attrs:attrs(e),lines:[...e.querySelectorAll('path')].map(attrs),markers:[...e.querySelectorAll('circle')].map(attrs)})),time:attrs(s.querySelector('[data-ch44="scientific-time"]')),readout:document.querySelector('#ch44-readout').textContent,texts:[...s.querySelectorAll('text')].map(e=>e.textContent)}}''')
    m=metadata(mode,c);z=expected(mode,c,None if a else u*(c/20));science(d['snapshot']['model'],m);science(d['snapshot']['sample'],z);counts['rendered_samples']+=1
    assert d['science']['data-mode']==mode;ck(d['science']['data-parameter-value'],c,'exact_semantics');assert d['snapshot']['u']==u
    if not a:counts['normalized_strict_SI_checks']+=normalized(d['snapshot']['sample'],c);ck(d['time']['data-t-s'],z['t_s'],'exact_semantics');ck(d['time']['data-t-hit-s'],c/20,'exact_semantics')
    configs={'E':(m['Ex_N_per_C'],1.4 if a else .016,700 if a else 720,240 if a else 215,'N/C'),'F':(m['Fx_N'],7e8 if a else 2e12,700 if a else 720,330 if a else 280,'N')}
    if not a:configs.update(v=(z['vx_m_per_s'],4,720,345,'m/s'),a=(z['ax_m_per_s2'],.004,720,410,'m/s²'))
    assert len(d['vectors'])==len(configs)
    for v in d['vectors']:
     w,scale,x,y,unit=configs[v['kind']];assert v['attrs']['data-unit']==unit;ck(v['attrs']['data-value'],w,'vector_geometry');ck(v['attrs']['data-px-per-unit'],scale,'vector_geometry')
     for key,want in [('x1',x),('y1',y),('x2',x+scale*w),('y2',y)]:ck(v['shaft'][key],want,'vector_geometry')
     if w==0:assert v['head']is None;counts['vector_geometry']+=1
     else:
      ps=nums(v['head']['points']);assert len(ps)==6 and any(abs(ps[i]-(x+scale*w))<1e-8 and abs(ps[i+1]-y)<1e-8 for i in range(0,6,2));counts['vector_geometry']+=1
    assert len(d['endpoints'])==2
    for e in d['endpoints']:
     endpoint=e['data-endpoint'];xx=m['Ax_m']if endpoint=='A'else m['Bx_m'];yy=m['Ay_m']if endpoint=='A'else m['By_m'];ck(e['data-x-m'],xx,'endpoint_or_position_geometry')
     if a:ck(e['cx'],335+400*xx,'endpoint_or_position_geometry');ck(e['cy'],390-400*yy,'endpoint_or_position_geometry')
     else:ck(e['x'],150+3600*xx-4,'endpoint_or_position_geometry');ck(e['data-px-per-m'],3600,'endpoint_or_position_geometry')
    if a:
     assert d['point']is None and d['time']is None
     for attr,w in [('x1',335),('y1',390),('x2',335+400*m['Bx_m']),('y2',390-400*m['By_m'])]:ck(d['link'][attr],w,'projection_geometry')
     for attr,w in [('x1',335),('y1',407),('x2',335+400*m['delta_x_m']),('y2',407),('data-delta-x-m',m['delta_x_m'])]:ck(d['projection'][attr],w,'projection_geometry')
     assert len(d['equipotentials'])==5
     for e,x in zip(d['equipotentials'],[-.4,-.2,0,.2,.4]):ck(e['x1'],335+400*x,'projection_geometry');ck(e['data-phi-V'],100-100*x,'projection_geometry')
    else:
     ck(d['point']['cx'],150+3600*z['x_m'],'endpoint_or_position_geometry');ck(d['point']['cy'],305,'endpoint_or_position_geometry');ck(d['initial']['cx'],150,'endpoint_or_position_geometry');ck(d['initial']['cy'],305,'endpoint_or_position_geometry')
    assert len(d['bars'])==3
    for bar in d['bars']:
     key=bar['data-quantity'];w=m[key]if key in m else z[key];scale=4e8 if a else 8e13;zero=470 if a else 150
     for key,want in [('data-value',w),('data-px-per-J',scale),('x',zero+min(0,w*scale)),('width',abs(w)*scale),('height',12)]:ck(bar[key],want,'energy_geometry')
     assert bar['data-unit']=='J'
    assert len(d['plots'])==2
    for plot in d['plots']:
     kind=plot['kind'];attr=plot['attrs'];xd=(-.4,.4)if a else(0,.005)if kind=='vt'else(0,.1);yd=(-40,40)if kind=='u-dx'else(60,140)if a else(0,40)if kind=='vt'else(0,200)
     assert [float(attr[k])for k in['data-x-min','data-x-max','data-y-min','data-y-max']]==[*xd,*yd];assert '/ m' in attr['data-x-label']or'/ s'in attr['data-x-label'];assert attr['data-y-label']in['UAB / V','φ / V','vₓ / (m/s)']
     x0=140 if kind in['u-dx','vt']else 610;top=520 if a else 553;height=145 if a else 112
     def xy(x,y):return x0+(x-xd[0])*350/(xd[1]-xd[0]),top+height-(y-yd[0])*height/(yd[1]-yd[0])
     for marker in plot['markers']:
      key=marker['data-quantity'];w=m[key]if key in m else z[key];xx=m['delta_x_m']if kind=='u-dx'else m['Bx_m']if a else z['t_s']if kind=='vt'else z['x_m'];px,py=xy(xx,w)
      for key,want in [('data-axis-value',xx),('data-value',w),('cx',px),('cy',py)]:ck(marker[key],want,'plot_geometry')
     assert len(plot['lines'])==len(plot['markers'])==1
     line=plot['lines'][0];ps=nums(line['d']);assert len(ps)==(162 if kind=='vt'else 4)
     for i in range(0,len(ps),2):
      xx=xd[0]+(ps[i]-x0)*(xd[1]-xd[0])/350;yy=100*xx if kind=='u-dx'else 100-100*xx if a else(800/c)*xx if kind=='vt'else 200-(200/c)*xx;_,want=xy(xx,yy);ck(ps[i+1],want,'plot_geometry')
    states.append(dict(mode=mode,parameter=c,u=u,**d))
 assert counts['rendered_samples']==102 and counts['native_keyboard_settings']==34 and not errors;assert await p.evaluate('Ch44UI.snapshot().trials.filter(t=>t.complete).length')==0;await b.close();return dict(browser=name,passed=True,counts=counts,states=states,errors=errors,scope=__doc__)
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch44-lab.js',R/'site/gaozhong-wuli/ch44/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};out=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    d=await run(pw,name);assert all(hashlib.sha256((R/q).read_bytes()).hexdigest()==h for q,h in hashes.items());d['source_hashes']=hashes;out.append(d);(O/'svg-results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(name,d['counts'],flush=True)
 except Exception:
  (O/'svg-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
