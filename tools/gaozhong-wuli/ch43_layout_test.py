"""102 isolated rendered science states and 34 native keyboard parameter settings/browser; no student trial manufacture."""
import asyncio,hashlib,json,math,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch43_csv_checks import expected,metadata,close
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH43_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch43-interaction-pilot')));O.mkdir(parents=True,exist_ok=True)
def nums(s):return[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',s.replace('−','-'),re.I)]
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch43/');await page.wait_for_function('typeof Ch43UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();await page.evaluate('seek(BEATS.findIndex(b=>b.id==="a-predict"),false)');counts=dict(rendered_samples=0,native_keyboard_settings=0,strict_SI_checks=0,legacy_C3_checks=0,exact_semantics=0,vector_geometry=0,position_geometry=0,path_geometry=0,energy_geometry=0,plot_geometry=0);states=[]
 def ck(a,w,kind):close(float(a),w);counts[kind]+=1
 def science(actual,want):
  for k,w in want.items():
   a=actual[k]
   if w is None:assert a is None;counts['exact_semantics']+=1
   elif isinstance(w,str):assert a==w;counts['exact_semantics']+=1
   else:close(a,w);counts['strict_SI_checks']+=1;assert abs(a-w)<=max(1e-8,.01*abs(w));counts['legacy_C3_checks']+=1
 for mode,prefix,values in [('reference','a',[(i-8)*25 for i in range(17)]),('equipotential','b',[(i-8)*45/4 for i in range(17)])]:
  await page.evaluate('id=>{const box=document.querySelector("#ch43-teacher");if(box&&!box.checked)box.click();seek(BEATS.findIndex(b=>b.id===id),false)}',prefix+'-observe');control=page.locator('#ch43-parameter');await control.focus();await control.press('Home')
  for vi,value in enumerate(values):
   if vi:await control.focus();await control.press('ArrowRight')
   assert float(await control.input_value())==value;counts['native_keyboard_settings']+=1
   for u in([None]if mode=='reference'else[0,.25,.5,.75,1]):
    if mode=='equipotential':await page.locator('#ch43-u').fill(str(u))
    d=await page.evaluate('''()=>{const attrs=e=>e?Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])):null;const root=document.querySelector('#ch43-canvas');return{snapshot:Ch43UI.snapshot(),science:attrs(root.querySelector('[data-ch43="science"]')),vectors:['E','F'].map(k=>{const e=root.querySelector('[data-ch43="'+k+'"]');return{kind:k,attrs:attrs(e),shaft:attrs(e.querySelector('[data-part="shaft"]')),head:attrs(e.querySelector('[data-part="head"]')),label:e.querySelector('[data-part="label"]').textContent}}),point:attrs(root.querySelector('[data-ch43="point"]')),path:attrs(root.querySelector('[data-ch43="path"]')),endpoints:[...root.querySelectorAll('[data-endpoint]')].map(attrs),bars:[...root.querySelectorAll('[data-ch43="energy-bar"]')].map(e=>({attrs:attrs(e),rect:attrs(e.tagName.toLowerCase()==='rect'?e:e.querySelector('rect')),text:e.textContent})),plots:['potential','energy'].map(k=>{const e=root.querySelector('[data-ch43="'+k+'-plot"]');return{kind:k,attrs:attrs(e),lines:[...root.querySelectorAll('[data-ch43="'+k+'-line"]')].map(attrs),markers:[...root.querySelectorAll('[data-ch43="'+k+'-marker"]')].map(attrs)}}),readout:document.querySelector('#ch43-readout').textContent,texts:[...root.querySelectorAll('text')].map(e=>e.textContent)}}''')
    m=metadata(mode,value);z=expected(mode,value,u);science(d['snapshot']['model'],m);science(d['snapshot']['sample'],z);assert d['snapshot']['parameter_value']==value
    assert d['science']['data-mode']==mode;assert float(d['science']['data-parameter-value'])==value
    counts['rendered_samples']+=1
    for v in d['vectors']:
     field=v['kind']=='E';w=100 if field else m['Fx_N'];scale=1.4 if field else 7e8;origin=(720,245 if field else 315);assert v['attrs']['data-unit']==('N/C'if field else'N')
     ck(v['attrs']['data-value'],w,'vector_geometry');ck(v['attrs']['data-px-per-unit'],scale,'vector_geometry')
     for key,num in [('x1',origin[0]),('y1',origin[1]),('x2',origin[0]+scale*w),('y2',origin[1])]:ck(v['shaft'][key],num,'vector_geometry')
     ps=nums(v['head']['points']);assert len(ps)==6 and any(abs(ps[i]-(origin[0]+scale*w))<1e-9 and abs(ps[i+1]-origin[1])<1e-9 for i in range(0,6,2));counts['vector_geometry']+=1
    for e in d['endpoints']:
     q=e['data-endpoint'];xx=350+280*(m['Ax_m']if q=='A'else m['Bx_m']);yy=340-280*(m['Ay_m']if q=='A'else m['By_m']);ck(e['cx'],xx,'position_geometry');ck(e['cy'],yy,'position_geometry')
    if mode=='reference':assert d['point']is None
    else:
     ck(d['point']['cx'],350+280*z['x_m'],'position_geometry');ck(d['point']['cy'],340-280*z['y_m'],'position_geometry');ps=[float(d['path'][k])for k in['x1','y1','x2','y2']];want=[350,340,350+280*m['Bx_m'],340-280*m['By_m']];assert len(ps)==4
     for a,w in zip(ps,want):ck(a,w,'path_geometry')
    assert len(d['bars'])==3
    for b in d['bars']:
     a=b['attrs'];key=a['data-quantity'];w=m[key]if key in m else z[key];ck(a['data-value'],w,'energy_geometry');ck(b['rect']['x'],780+min(0,w*2e8),'energy_geometry');ck(b['rect']['width'],abs(w)*2e8,'energy_geometry');ck(b['rect']['height'],13,'energy_geometry')
    for p in d['plots']:
     a=p['attrs'];energy=p['kind']=='energy';assert a['data-unit']==('J'if energy else'V');xmin,xmax,ymin,ymax=[float(a[k])for k in['data-x-min','data-x-max','data-y-min','data-y-max']];left=600 if energy else 120;bottom=670 if energy else 700;height=90 if energy else 120
     def xy(x,y):return left+(x-xmin)*370/(xmax-xmin),bottom-(y-ymin)*height/(ymax-ymin)
     for marker in p['markers']:
      key=marker['data-quantity'];xx=float(marker['data-axis-value']);w=m[key]if key in m else z[key];ck(marker['data-value'],w,'plot_geometry');px,py=xy(xx,w);ck(marker['cx'],px,'plot_geometry');ck(marker['cy'],py,'plot_geometry')
     for line in p['lines']:
      key=line['data-quantity'];ps=nums(line.get('d',line.get('points','')));assert len(ps)%2==0 and len(ps)>=4
      for i in range(0,len(ps),2):
       xx=xmin+(ps[i]-left)*(xmax-xmin)/370
       if mode=='reference':md=metadata(mode,xx);yy=md[key]
       else:zz=expected(mode,value,xx);yy=zz[key]if key in zz else m[key]
       _,want=xy(xx,yy);ck(ps[i+1],want,'plot_geometry')
    states.append(dict(mode=mode,parameter=value,u=u,**d))
 assert counts['rendered_samples']==102 and counts['native_keyboard_settings']==34 and not errors;assert await page.evaluate('Ch43UI.snapshot().trials.filter(t=>t.complete).length')==0;await browser.close();return dict(browser=name,passed=True,counts=counts,states=states,errors=errors,scope=__doc__)
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch43-lab.js',R/'site/gaozhong-wuli/ch43/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'svg-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,r['counts'],flush=True)
 except Exception:
  (O/'svg-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
