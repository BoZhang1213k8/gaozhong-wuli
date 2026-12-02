"""Isolated SVG/equation geometry, 34 native range-keyboard settings/browser. Does not manufacture student trials."""
import asyncio,hashlib,json,math,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch42_csv_checks import expected,metadata,close
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH42_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch42-interaction-pilot')));O.mkdir(parents=True,exist_ok=True)
def numbers(s):return [float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',s.replace('−','-'),re.I)]
def xyplot(a,x,y):return(float(a['data-x-left'])+(x-float(a['data-x-min']))/(float(a['data-x-max'])-float(a['data-x-min']))*(float(a['data-x-right'])-float(a['data-x-left'])),float(a['data-y-bottom'])-(y-float(a['data-y-min']))/(float(a['data-y-max'])-float(a['data-y-min']))*(float(a['data-y-bottom'])-float(a['data-y-top'])))
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch42/');await page.wait_for_function('typeof Ch42UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();counts=dict(rendered_samples=0,native_keyboard_settings=0,strict_SI_checks=0,legacy_C3_checks=0,exact_semantics=0,vector_geometry=0,energy_geometry=0,position_geometry=0,route_geometry=0,trail_geometry=0,plot_geometry=0,visible_readouts=0);states=[]
 def check(a,b,category):close(float(a),b);counts[category]+=1
 def reading(text,w):
  n=numbers(text);assert len(n)==1,(text,w);a=n[0]
  if w==0:assert a==0,(text,w)
  else:assert abs(a-w)<=.01*abs(w)and(a>0)==(w>0),(text,w)
  counts['visible_readouts']+=1
 for mode,prefix,values in [('path','a',[(i-8)/20 for i in range(17)]),('charge','b',[(i-8)/2 for i in range(17)])]:
  await page.evaluate('bid=>{Ch42UI.setTeacher(true);seek(BEATS.findIndex(b=>b.id===bid),false)}',prefix+'-observe');control=page.locator('#ch42-control');await control.focus();await control.press('Home')
  for vi,value in enumerate(values):
   if vi:await control.press('ArrowRight')
   assert float(await control.input_value())==value;assert await page.evaluate('Ch42UI.state.view.model.control')==value;counts['native_keyboard_settings']+=1
   for u in([0,.25,.5,.75,1]if mode=='path'else[None]):
    d=await page.evaluate('''({mode,value,u})=>{const v=Ch42UI.state.view;v.update(Ch42Lab.model(mode,value),u);const attrs=e=>e?Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])):null;return{sample:v.sample,dataset:{...v.g.dataset},vectors:[...v.g.querySelectorAll('[data-ch42-vector]')].map(e=>({kind:e.getAttribute('data-ch42-vector'),attrs:attrs(e),shaft:attrs(e.querySelector('[data-role=shaft]')),head:attrs(e.querySelector('[data-role=head]')),label:e.querySelector('[data-role=vector-label]').textContent})),body:attrs(v.body),route:attrs(v.route),trail:attrs(v.trail),plots:[...v.p.querySelectorAll('[data-ch42-plot]')].map(e=>({attrs:attrs(e),paths:[...e.querySelectorAll('[data-role=plot-line]')].map(p=>({quantity:p.getAttribute('data-quantity'),d:p.getAttribute('d')})),markers:[...e.querySelectorAll('[data-role=plot-marker]')].map(attrs)})),energy:[...v.g.querySelectorAll('[data-ch42-energy]')].map(e=>({attrs:attrs(e),bar:attrs(e.querySelector('[data-role=energy-bar]')),text:e.querySelector('[data-role=energy-readout]').textContent})),readout:v.readout.textContent,readoutSample:JSON.parse(v.readout.getAttribute('data-sample')),texts:[...v.g.querySelectorAll('text')].map(e=>({text:e.textContent,x:e.getBBox().x,y:e.getBBox().y,w:e.getBBox().width,h:e.getBBox().height}))}}''',dict(mode=mode,value=value,u=u))
    z=expected(mode,value,u);md=metadata(mode,value);counts['rendered_samples']+=1
    for k,w in z.items():
     a=d['dataset'][k];s=d['sample'][k];assert d['readoutSample'][k]==s
     if w is None:assert a=='null'and s is None;counts['exact_semantics']+=1
     elif type(w)is bool:assert a==str(w).lower()and type(s)is bool and s==w;counts['exact_semantics']+=1
     elif isinstance(w,str):assert a==s==w;counts['exact_semantics']+=1
     else:close(float(a),w);close(s,w);counts['strict_SI_checks']+=2;assert abs(float(a)-w)<=max(1e-8,.01*abs(w))and abs(s-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_checks']+=2
    x=160+900*(z['x_m']if mode=='path'else .2);y=300-250*(z['y_m']if mode=='path'else 0)
    for key,w in [('cx',x),('cy',y),('data-x-m',z['x_m']if mode=='path'else .2),('data-y-m',z['y_m']if mode=='path'else 0)]:check(d['body'][key],w,'position_geometry')
    if mode=='path':
     route=numbers(d['route']['d']);want=[160,300,430,300-250*value,700,300];assert len(route)==len(want)
     for a,w in zip(route,want):check(a,w,'route_geometry')
     trail=numbers(d['trail']['d']);want=[160,300]+([430,300-250*value]if u>.5 else[])+[x,y];assert len(trail)==len(want),(trail,want)
     for a,w in zip(trail,want):check(a,w,'trail_geometry')
    assert len(d['vectors'])==2
    for v in d['vectors']:
     a=v['attrs'];field=v['kind']=='field';w=1000 if field else z['F_x_N'];origin=(790,220)if field else(875,340);scale=.12 if field else 2e7
     assert a['data-unit']==('N/C'if field else'N')and a['data-direction']==('positive-x'if w>0 else'negative-x'if w<0 else'none')
     for key,num in [('data-value',w),('data-origin-x',origin[0]),('data-origin-y',origin[1]),('data-scale-px-per-unit',scale),('data-end-x',origin[0]+scale*w),('data-end-y',origin[1])]:check(a[key],num,'vector_geometry')
     if w==0:assert a.get('display')=='none' or 'display: none'in a.get('style','');continue
     for key,num in [('x1',origin[0]),('y1',origin[1]),('x2',origin[0]+scale*w),('y2',origin[1])]:check(v['shaft'][key],num,'vector_geometry')
     points=numbers(v['head']['d']);assert len(points)==6
     assert any(abs(points[i]-(origin[0]+scale*w))<1e-9 and abs(points[i+1]-origin[1])<1e-9 for i in range(0,6,2));counts['vector_geometry']+=1
     reading(v['label'].split('=')[-1].strip().split(' ')[0],w)
    assert len(d['energy'])==3
    for e in d['energy']:
     a=e['attrs'];q=a['data-ch42-energy'];w=z[q]
     if w is None:assert a['data-value']=='null';assert e['bar'].get('display')=='none'or'display: none'in e['bar'].get('style','');continue
     assert a['data-unit']=='J'
     for key,num in [('data-value',w),('data-zero-x',550),('data-scale-px-per-J',8e7),('data-end-x',550+8e7*w)]:check(a[key],num,'energy_geometry')
     for key,num in [('x',min(550,550+8e7*w)),('width',abs(w)*8e7),('height',14)]:check(e['bar'][key],num,'energy_geometry')
     reading(e['text'].split('=')[-1].replace('J','').strip(),w)
    assert len(d['plots'])==(1 if mode=='path'else 2)
    for p in d['plots']:
     a=p['attrs'];kind=a['data-ch42-plot'];qvalues={'path-energy':['W_A_to_u_J','Ep_J','delta_Ep_J'],'charge-energy':['Ep_J'],'charge-potential':['phi_V']}[kind];assert len(p['paths'])==len(qvalues)
     for line in p['paths']:
      q=line['quantity'];assert q in qvalues;pts=numbers(line['d']);assert len(pts)%2==0 and len(pts)>=2
      if mode=='path':
       uu=[u*i/80 for i in range(81)];wants=[xyplot(a,v,expected(mode,value,v)[q])for v in uu]
      else:wants=[xyplot(a,v,expected(mode,v,None)[q])for v in [(i-8)/2 for i in range(17)]]
      assert len(pts)==2*len(wants),(kind,q,len(pts),len(wants))
      for i,(xx,yy)in enumerate(wants):check(pts[2*i],xx,'plot_geometry');check(pts[2*i+1],yy,'plot_geometry')
     for marker in p['markers']:
      q=marker['data-quantity'];xx,yy=xyplot(a,u if mode=='path'else value,z[q]);check(marker['cx'],xx,'plot_geometry');check(marker['cy'],yy,'plot_geometry')
    states.append(dict(mode=mode,control=value,u=u,**d))
 assert counts['rendered_samples']==102 and counts['native_keyboard_settings']==34 and not errors
 assert await page.evaluate('Ch42UI.state.trials.length')==0;await browser.close();return dict(browser=name,passed=True,counts=counts,states=states,errors=errors,scope=__doc__)
async def main():
 hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[R/'site/gaozhong-wuli/lib/ch42-lab.js',R/'site/gaozhong-wuli/ch42/index.html']};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'svg-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,r['counts'],flush=True)
 except Exception:
  (O/'svg-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
