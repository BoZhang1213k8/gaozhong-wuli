"""Finite dual-browser SVG scientific samples and geometry, native slider keys and readouts; not actual-device or teaching-effect acceptance."""
import asyncio,hashlib,json,math,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch41_csv_checks import expected,metadata,close
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch41-interaction-pilot';O=Path(os.environ.get('CH41_TEST_OUT',str(M)));O.mkdir(parents=True,exist_ok=True)
def numbers(s):return [float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',s.replace('−','-'),re.I)]
def mapping(v,domain,pixels):return pixels[0]+(v-domain[0])/(domain[1]-domain[0])*(pixels[1]-pixels[0])
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch41/');await page.wait_for_function('typeof Ch41UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();await page.evaluate('Ch41UI.setTeacher(true)');states=[];counts=dict(rendered_samples=0,strict_dataset_checks=0,legacy_C3_checks=0,exact_semantic_fields=0,vector_geometry=0,chart_coordinates=0,trajectory_coordinates=0,particle_positions=0,energy_geometry=0,native_keyboard_settings=0,visible_numerical_readouts=0)
 for mode,bid,values in[('shield','a-observe',list(range(-4000,4001,500))),('particle','b-observe',[i/2 for i in range(-8,9)])]:
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid)
  for key in(['applied','induced','net']if mode=='shield'else['field','force']):await page.locator('#ch41-show-'+key).check()
  for value in values:
   for fraction in([0]if mode=='shield'else[0,.25,.5,.75,1]):
    d=await page.evaluate('''({mode,value,fraction})=>{const v=Ch41UI.state.view,m=Ch41Lab.model(mode,value);v.update(m,mode==='shield'?null:m.t_end_s*fraction);const attrs=e=>Object.fromEntries([...e.attributes].map(a=>[a.name,a.value]));return{sample:v.sample,dataset:{...v.g.dataset},vectors:[...v.g.querySelectorAll('g[data-ch41-vector]')].map(e=>({kind:e.getAttribute('data-ch41-vector'),attrs:attrs(e),shaft:attrs(e.querySelector('[data-role=shaft]')),head:e.querySelector('[data-role=head]').getAttribute('d'),label:e.querySelector('[data-role=vector-label]').textContent})),body:v.body?attrs(v.body):null,trajectory:v.trajectory?v.trajectory.getAttribute('d'):null,plots:[...v.p.querySelectorAll('[data-ch41-plot]')].map(e=>({attrs:attrs(e),paths:[...e.querySelectorAll('[data-role=plot-line]')].map(p=>({quantity:p.getAttribute('data-quantity'),d:p.getAttribute('d')})),markers:[...e.querySelectorAll('[data-role=plot-marker]')].map(attrs)})),energy:[...v.p.querySelectorAll('[data-ch41-energy]')].map(e=>({attrs:attrs(e),bar:attrs(e.querySelector('[data-role=energy-bar]')),text:e.querySelector('[data-role=energy-readout]').textContent})),readouts:[v.readout.textContent,v.secondRead.textContent],readoutSample:JSON.parse(v.readout.getAttribute('data-sample')),textBoxes:[...v.p.querySelectorAll('text')].map(e=>({text:e.textContent,x:e.getBBox().x,y:e.getBBox().y,w:e.getBBox().width,h:e.getBBox().height}))}}''',dict(mode=mode,value=value,fraction=fraction))
    t=None if mode=='shield'else metadata(mode,value)['t_end_s']*fraction;z=expected(mode,value,t);counts['rendered_samples']+=1
    for k,w in z.items():
     a=d['dataset'][k];v=d['sample'][k];assert d['readoutSample'][k]==v
     if w is None:assert a=='null'and v is None;counts['exact_semantic_fields']+=1
     elif type(w)is bool:assert a==str(w).lower()and type(v)is bool and v==w;counts['exact_semantic_fields']+=1
     elif isinstance(w,str):assert a==v==w;counts['exact_semantic_fields']+=1
     else:close(float(a),w);close(v,w);counts['strict_dataset_checks']+=1;assert abs(float(a)-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_checks']+=1
    assert len(d['vectors'])==(3 if mode=='shield'else 2)
    for v in d['vectors']:
     a=v['attrs'];quantity=a['data-quantity'];w=z[quantity];kind=v['kind']
     if mode=='shield':x,y={'applied':(735,230),'induced':(735,315),'net':(735,400)}[kind];scale=.05;endx,endy=x+scale*w,y;unit='N/C'
     else:x,y=(855,245)if kind=='field'else(950,405);scale=.08 if kind=='field'else 2e7;endx,endy=x,y-scale*w;unit='N/C'if kind=='field'else'N'
     assert a['data-unit']==unit;close(float(a['data-value']),w);close(float(a['data-scale-px-per-unit']),scale)
     for key,want in zip(['x1','y1','x2','y2'],[x,y,endx,endy]):close(float(v['shaft'][key]),want);counts['vector_geometry']+=1
     for key,want in [('data-origin-x',x),('data-origin-y',y),('data-end-x',endx),('data-end-y',endy)]:close(float(a[key]),want);counts['vector_geometry']+=1
     assert(a.get('display')=='none')==(w==0)
     if w==0:assert v['head']==''
     else:
      head=numbers(v['head']);assert len(head)==6;close(head[0],endx);close(head[1],endy)
      if mode=='shield':assert(head[2]<endx)==(w>0)and(head[4]<endx)==(w>0)
      else:assert(head[3]>endy)==(w>0)and(head[5]>endy)==(w>0)
      counts['vector_geometry']+=4
      displayed=numbers(v['label'].split('=')[-1])[0];assert abs(displayed-w)<=.01*abs(w);assert(displayed>0)==(w>0);counts['visible_numerical_readouts']+=1
    assert len(d['plots'])==1
    plot=d['plots'][0];a=plot['attrs'];xd=(-4000,4000)if mode=='shield'else(0,.6);yd=(-4500,4500)if mode=='shield'else(-.2,.2);xx=(180,945)if mode=='shield'else(160,500);yy=(755,590)if mode=='shield'else(775,625)
    for key,want in zip(['data-x-min','data-x-max','data-y-min','data-y-max','data-x-left','data-x-right','data-y-top','data-y-bottom'],[*xd,*yd,*xx,yy[1],yy[0]]):close(float(a[key]),want)
    for marker in plot['markers']:
     k=marker['data-quantity'];close(float(marker['cx']),mapping(value if mode=='shield'else t,xd,xx));close(float(marker['cy']),mapping(z[k],yd,yy));counts['chart_coordinates']+=2
    for path in plot['paths']:
     coords=numbers(path['d']);k=path['quantity'];n=17 if mode=='shield'else 81;assert len(coords)==2*n and re.sub('[^ML]','',path['d'])=='M'+'L'*(n-1)
     for i in range(n):
      cx=-4000+500*i if mode=='shield'else t*i/80;zz=expected(mode,cx)if mode=='shield'else expected(mode,value,cx);close(coords[2*i],mapping(cx,xd,xx));close(coords[2*i+1],mapping(zz[k],yd,yy));counts['chart_coordinates']+=2
    if mode=='shield':assert d['body']is None and d['trajectory']is None and not d['energy']
    else:
     close(float(d['body']['cx']),220+900*z['x_m']);close(float(d['body']['cy']),337-900*z['y_m']);counts['particle_positions']+=2;coords=numbers(d['trajectory']);assert len(coords)==162
     for i in range(81):
      st=t*i/80;zz=expected(mode,value,st);close(coords[2*i],220+900*zz['x_m']);close(coords[2*i+1],337-900*zz['y_m']);counts['trajectory_coordinates']+=2
     assert len(d['energy'])==3
     for e in d['energy']:
      key=e['attrs']['data-ch41-energy'];w=z[key];y={'K_J':638,'delta_K_J':698,'W_electric_J':758}[key];assert e['attrs']['data-unit']=='J'
      for key2,want in [('x',650),('y',y),('height',18),('width',w*300/1.3e-6)]:close(float(e['bar'][key2]),want);counts['energy_geometry']+=1
      displayed=numbers(e['text'].split('=')[-1])[0]
      if w==0:assert displayed==0
      else:assert abs(displayed-w)<=.01*abs(w)and displayed>0
      counts['visible_numerical_readouts']+=1
    assert all('NaN'not in txt and'undefined'not in txt and'Infinity'not in txt for txt in d['readouts'])
    states.append(dict(mode=mode,control=value,fraction=fraction,**d))
  # Native keyboard reaches every exact-domain setting without scientific runs.
  control=page.locator('#ch41-control');await control.focus();await control.press('Home')
  for i,value in enumerate(values):
   if i:await control.press('ArrowRight')
   assert float(await control.input_value())==value;assert await page.evaluate('Ch41UI.state.view.model.control')==value;counts['native_keyboard_settings']+=1
 assert await page.evaluate('Ch41UI.state.trials.length')==0;assert not errors;await browser.close();return dict(browser=name,passed=True,counts=counts,states=states,page_errors=errors,scope=__doc__)
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch41-lab.js',R/'site/gaozhong-wuli/ch41/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);r['source_hashes']=hashes;assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());results.append(r);(O/'svg-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,r['counts'],flush=True)
 except Exception:
  (O/'svg-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
