"""Finite 34-setting isolated production SVG/native range checks; not student trials or device acceptance."""
import asyncio,hashlib,json,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch40_csv_checks import expected,close
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH40_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch40-interaction-pilot')));O.mkdir(parents=True,exist_ok=True)
def numbers(s):return[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',s,re.I)]
def dataset_check(d,z):
 n=0
 for k,w in z.items():
  a=d[k]
  if w is None:assert a=='null',(k,a)
  elif type(w)is bool:assert a==str(w).lower(),(k,a,w)
  elif isinstance(w,str):assert a==w,(k,a,w)
  else:
   a=float(a);close(a,w);assert abs(a-w)<=max(1e-8,.01*abs(w));n+=1
   if w==0:assert a==0
   else:assert(a>0)==(w>0)
 return n
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch40/');await page.wait_for_function('typeof Ch40UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();await page.evaluate('Ch40UI.setTeacher(true)');states=[];c=page.locator('#ui');counts=dict(static_settings=0,strict_dataset_checks=0,legacy_C3_checks=0,exact_semantic_fields=0,vector_geometry=0,chart_coordinates=0,native_keyboard_settings=0,displayed_readouts=0)
 for mode,bid in[('probe','a-observe'),('source','b-observe')]:
  values=[i/2 for i in range(-8,9)];await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid);await c.locator('#ch40-show-field-vectors').check();await c.locator('#ch40-show-force-vectors').check()
  for value in values:
   d=await page.evaluate('''({mode,value})=>{const v=Ch40UI.state.view;v.update(Ch40Lab.model(mode,value));const g=v.g;return{dataset:{...g.dataset},vectors:[...g.querySelectorAll('g[data-ch40-vector]')].map(e=>({quantity:e.getAttribute('data-ch40-vector'),display:e.getAttribute('display'),attributes:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),shaft:[...['x1','y1','x2','y2']].map(k=>Number(e.querySelector('line').getAttribute(k))),head:e.querySelector('path').getAttribute('d'),text:e.textContent})),markers:[...v.p.querySelectorAll('[data-role=plot-marker]')].map(e=>({key:e.getAttribute('data-quantity'),x:Number(e.getAttribute('cx')),y:Number(e.getAttribute('cy'))})),paths:[...v.p.querySelectorAll('path[data-quantity]')].map(e=>({key:e.getAttribute('data-quantity'),d:e.getAttribute('d')})),texts:[...v.p.querySelectorAll('text')].map(e=>e.textContent),readouts:[...v.p.querySelectorAll('[data-role$="readout"]')].map(e=>({role:e.getAttribute('data-role'),text:e.textContent})),textBoxes:[...v.p.querySelectorAll('text')].map(e=>({text:e.textContent,x:e.getBBox().x,y:e.getBBox().y,w:e.getBBox().width,h:e.getBBox().height}))}}''',{'mode':mode,'value':value})
   z=expected(mode,value);n=dataset_check(d['dataset'],z);counts['strict_dataset_checks']+=n;counts['legacy_C3_checks']+=n;counts['exact_semantic_fields']+=len(z)-n
   assert len(d['vectors'])==2
   for v in d['vectors']:
    field=v['quantity']=='field';quantity=z['Ex_N_per_C'if field else'Fx_N'];scale=(.08 if field else 2e7)if mode=='probe'else(.002 if field else 1e6);ox=560;oy=220 if field else 320;end=ox+scale*quantity
    for a,w in zip(v['shaft'],[ox,oy,end,oy]):close(a,w);counts['vector_geometry']+=1
    assert(v['display']=='none')==(quantity==0)
    if quantity:
     ns=numbers(v['head']);assert len(ns)==6;close(ns[0],end);close(ns[1],oy);assert(ns[2]<end)==(quantity>0)and(ns[4]<end)==(quantity>0);counts['vector_geometry']+=4
   assert any('同一P' in t or '同一 P'in t for t in d['texts'])
   # Domains and mappings must match the explicitly frozen UI contract; independent science values above are not read from it.
   contract=json.loads((R/'books/gaozhong-wuli/review/ch40-interaction-pilot/ui-contract.json').read_text());plots=contract['geometry']['plots']
   def xy(control,quantity):
    p=next(p for p in plots if p['quantity']==quantity);xx=p['x_range'];yy=p['y_range'];domain=contract['plot_contract']['domain'][mode][quantity];lo,hi=domain['min'],domain['max'];return xx[0]+(control+4)/8*(xx[1]-xx[0]),lambda v:yy[1]-(v-lo)/(hi-lo)*(yy[1]-yy[0])
   assert len(d['markers'])==len(d['paths'])==2
   for m in d['markers']:
    x,y=xy(value,m['key']);close(m['x'],x);close(m['y'],y(z[m['key']]));counts['chart_coordinates']+=2
   for path in d['paths']:
    ns=numbers(path['d']);assert len(ns)==34 and re.sub(r'[^ML]','',path['d'])=='M'+'L'*16
    for j,control in enumerate(values):
     x,y=xy(control,path['key']);close(ns[j*2],x);close(ns[j*2+1],y(expected(mode,control)[path['key']]));counts['chart_coordinates']+=2
   # Readout string structure is checked after final UI contract binding, with <=1% rather than the numerical floor.
   for role,key,label,unit in[('field-readout','Ex_N_per_C','Ex','N/C'),('field-readout','E_abs_N_per_C','E_abs','N/C'),('force-readout','Fx_N','Fx','N'),('force-readout','F_abs_N','F_abs','N')]:
    row=next(r for r in d['readouts']if r['role']==role);match=re.search(re.escape(label)+r'\s*=\s*([-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?)\s*'+re.escape(unit),row['text'],re.I);assert match,row;actual=float(match.group(1));want=z[key];assert actual==0 if want==0 else abs(actual-want)<=.01*abs(want)and(actual>0)==(want>0);counts['displayed_readouts']+=1
   ratio=next(r for r in d['readouts']if r['role']=='quotient-readout')['text']
   if z['Fx_over_q_N_per_C']is None:assert '未定义'in ratio
   else:
    match=re.search(r'=\s*([-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?)\s*N/C',ratio,re.I);assert match,ratio;actual=float(match.group(1));want=z['Fx_over_q_N_per_C'];assert actual==0 if want==0 else abs(actual-want)<=.01*abs(want)and(actual>0)==(want>0)
   counts['displayed_readouts']+=1;counts['static_settings']+=1;states.append(dict(mode=mode,control=value,rendered=d))
   if value in[-4,0,4]:await page.screenshot(path=str(O/f'{name}-svg-{mode}-{value}.png'))
  slider=c.locator('#ch40-control');await slider.focus();await slider.press('Home')
  for j,value in enumerate(values):
   if j:await slider.press('ArrowRight')
   assert float(await slider.input_value())==value;dataset_check(await page.evaluate('({...Ch40UI.state.view.g.dataset})'),expected(mode,value));counts['native_keyboard_settings']+=1
  await slider.press('End');assert float(await slider.input_value())==4
  await c.locator('#ch40-run').click();await page.wait_for_timeout(200);await page.evaluate('seek(BEATS.findIndex(b=>b.id==="review"),false)');await page.wait_for_timeout(2200);assert await page.evaluate('Ch40UI.state.trials.length')==0
 assert counts['static_settings']==counts['native_keyboard_settings']==34 and not errors;await browser.close();return dict(browser=name,passed=True,counts=counts,states=states,page_errors=errors,scope=__doc__)
async def main():
 hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[R/'site/gaozhong-wuli/lib/ch40-lab.js',R/'site/gaozhong-wuli/ch40/index.html']};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'svg-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,r['counts'],flush=True)
 except Exception:
  (O/'svg-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
