"""Finite 34-setting isolated production SVG and native range-keyboard checks; not student trials, motion, or minimum-device acceptance."""
import asyncio,hashlib,json,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch39_csv_checks import expected,close
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH39_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch39-interaction-pilot')));O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch39/');await page.wait_for_function('typeof Ch39UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();await page.evaluate('Ch39UI.setTeacher(true)');states=[];counts={'static_settings':0,'strict_dataset_checks':0,'legacy_C3_checks':0,'body_geometry':0,'vector_geometry':0,'chart_coordinates':0,'native_keyboard_settings':0,'displayed_force_readouts':0};c=page.locator('.ch39-control')
 for mode,bid,values in [('distance','a-observe',list(range(40,201,10))),('charge','b-observe',[i/2 for i in range(-8,9)])]:
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid)
  for value in values:
   d=await page.evaluate('''({mode,value})=>{const v=Ch39UI.state.view;v.update(Ch39Lab.model(mode,value));const g=v.g;return{dataset:{...g.dataset},bodies:[...g.querySelectorAll('[data-role^="body-"]')].map(e=>e.getAttribute('transform')),vectors:[...g.querySelectorAll('g[data-role^="force-"]')].map(e=>({display:e.getAttribute('display'),force:e.getAttribute('data-force-N'),origin:e.getAttribute('data-origin-x'),end:e.getAttribute('data-end-x'),shaft:[...['x1','y1','x2','y2']].map(k=>Number(e.querySelector('line').getAttribute(k))),head:e.querySelector('path').getAttribute('d')})),markers:[...v.p.querySelectorAll('[data-role=plot-marker]')].map(e=>({key:e.getAttribute('data-quantity'),x:Number(e.getAttribute('cx')),y:Number(e.getAttribute('cy'))})),paths:[...v.p.querySelectorAll('path[data-quantity]')].map(e=>({key:e.getAttribute('data-quantity'),d:e.getAttribute('d')})),texts:[...v.p.querySelectorAll('text')].map(e=>e.textContent),textBoxes:[...v.p.querySelectorAll('text')].filter(e=>['q₂ / μC','F₂x（右体） / N'].includes(e.textContent)).map(e=>({text:e.textContent,x:e.getBBox().x,y:e.getBBox().y,w:e.getBBox().width,h:e.getBBox().height})),labels:[...g.querySelectorAll('[data-ch39-vector]')].filter(e=>e.tagName==='text').map(e=>({display:e.getAttribute('display'),box:e.getBBox().toJSON?e.getBBox().toJSON():{x:e.getBBox().x,y:e.getBBox().y,width:e.getBBox().width,height:e.getBBox().height}}))}}''',{'mode':mode,'value':value})
   z=expected(mode,value)
   for key,want in z.items():
    if key=='k_N_m2_C2':continue
    if isinstance(want,str):assert d['dataset'][key]==want
    else:
     actual=float(d['dataset'][key]);close(actual,want);counts['strict_dataset_checks']+=1;assert abs(actual-want)<=max(1e-8,.01*abs(want));counts['legacy_C3_checks']+=1
     if want==0:assert actual==0
   positions=[230,230+300*z['r_m']]
   for i,t in enumerate(d['bodies']):
    xy=[float(x)for x in re.findall(r'[-+]?\d*\.?\d+',t)];assert xy==[positions[i],0];counts['body_geometry']+=2
   for i,v in enumerate(d['vectors']):
    force=z['F1x_N'if i==0 else'F2x_N'];end=positions[i]+240*force;close(float(v['force']),force);close(float(v['origin']),positions[i]);close(float(v['end']),end);counts['vector_geometry']+=3
    for actual,want in zip(v['shaft'],[positions[i],260,end,260]):close(actual,want);counts['vector_geometry']+=1
    h=min(9,abs(240*force)*.4);sgn=1 if force>0 else-1;nums=[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',v['head'])]
    for a,w in zip(nums,[end,260,end-sgn*h,260-h*.55,end-sgn*h,260+h*.55]):close(a,w);counts['vector_geometry']+=1
    assert len(nums)==6 and(v['display']=='none')==(force==0)
    label=d['labels'][i];assert(label['display']=='none')==(force==0)
    if force:
     b=label['box'];assert b['y']+b['height']<250 or b['y']>270,'label intersects forcehead row'
   def x(v):return 120+(v-.4)/1.6*850 if mode=='distance'else 120+(v+4)/8*850
   def y(v):return 742-v/.36*180 if mode=='distance'else 742-(v+.22)/.44*180
   for mark in d['markers']:
    close(mark['x'],x(z['r_m']if mode=='distance'else value));close(mark['y'],y(z[mark['key']]));counts['chart_coordinates']+=2
   for p in d['paths']:
    nums=[float(x)for x in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',p['d'])];assert len(nums)==34 and re.sub(r'[^ML]','',p['d'])=='M'+'L'*16
    for j,control in enumerate(values):
     s=expected(mode,control);close(nums[2*j],x(s['r_m']if mode=='distance'else control));close(nums[2*j+1],y(s[p['key']]));counts['chart_coordinates']+=2
   assert any(('F_abs（大小）'if mode=='distance'else'F₁x（左体）')in t and'/ N'in t for t in d['texts'])
   if mode=='charge':
    assert any('F₂x（右体） / N'in t for t in d['texts']);bb=d['textBoxes'];assert len(bb)==2;a,b=bb;assert a['x']+a['w']<=b['x']or b['x']+b['w']<=a['x']or a['y']+a['h']<=b['y']or b['y']+b['h']<=a['y'],'B legend overlaps x-axis label'
   for label,key in [('左体受力 F₁x = ','F1x_N'),('右体受力 F₂x = ','F2x_N'),('各自静电力大小 F_abs = ','F_abs_N')]:
    reading=next(t for t in d['texts']if t.startswith(label));actual=float(reading[len(label):].split(' N')[0]);want=z[key];assert actual==0 if want==0 else abs(actual-want)<=.01*abs(want)and(actual>0)==(want>0);counts['displayed_force_readouts']+=1
   if not z['F_abs_N']:assert any('F_abs = 0 N'in t for t in d['texts'])
   counts['static_settings']+=1;states.append({'mode':mode,'control':value,'rendered':d})
   if value in([40,200]if mode=='distance'else[-4,0,4]):await page.screenshot(path=str(O/f'{name}-svg-{mode}-{value}.png'))
  # Native input keyboard enumerates all seventeen settings; no JS range setter.
  slider=c.locator('#ch39-control');await slider.focus();await slider.press('Home')
  for j,value in enumerate(values):
   if j:await slider.press('ArrowRight')
   assert float(await slider.input_value())==value;z=expected(mode,value);dataset=await page.evaluate('({...Ch39UI.state.view.g.dataset})')
   for k,w in z.items():
    if k=='k_N_m2_C2':continue
    if isinstance(w,str):assert dataset[k]==w
    else:close(float(dataset[k]),w)
   counts['native_keyboard_settings']+=1
  await slider.press('End');assert float(await slider.input_value())==values[-1]
  # Leaving an in-progress observation must cancel it; no delayed ghost row.
  await c.locator('#ch39-run').click();await page.wait_for_timeout(200);await page.evaluate('seek(20,false)');await page.wait_for_timeout(2200);assert await page.evaluate('Ch39UI.state.trials.length')==0
 assert counts['static_settings']==34 and counts['native_keyboard_settings']==34 and not errors;await browser.close();return{'browser':name,'passed':True,'counts':counts,'states':states,'page_errors':errors,'scope':__doc__}
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch39-lab.js',R/'site/gaozhong-wuli/ch39/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'svg-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,r['counts'],flush=True)
 except Exception:
  (O/'svg-failure.json').write_text(json.dumps({'source_hashes':hashes,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
