"""All 40 public controls: actual SVG intervals/trajectory/vectors/energy bars. Isolated rendering, NOT learning evidence."""
import asyncio,hashlib,json,math,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch34-interaction-pilot';NUM=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
SNAP='''p=>{const pm=p.getCTM();const box=e=>{const b=e.getBBox(),m=e.getCTM();return {x:b.x+(m.e-pm.e)/pm.a,y:b.y+(m.f-pm.f)/pm.d,w:b.width,h:b.height}};const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';return {dataset:{...p.dataset},texts:[...p.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,...box(e)})),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d'),opacity:getComputedStyle(e).opacity})),vectors:[...p.querySelectorAll('[data-vector]')].map(e=>({key:e.dataset.vector,d:e.getAttribute('d'),dataset:{...e.dataset},head:p.querySelector('[data-vector-head="'+e.dataset.vector+'"]').getAttribute('d')})),bars:[...p.querySelectorAll('[data-energy]')].map(e=>({key:e.dataset.energy,x:+e.getAttribute('x'),width:+e.getAttribute('width'),value:+e.dataset.value,read:p.querySelector('[data-energy-read="'+e.dataset.energy+'"]').textContent})),particle:{x:+p.querySelector('[data-role=particle]').getAttribute('cx'),y:+p.querySelector('[data-role=particle]').getAttribute('cy')},zero:p.querySelector('[data-role=zero-plane]').getAttribute('d'),dots:['vy-point','ep-point'].map(k=>{const e=p.querySelector('[data-role="'+k+'"]');return {key:k,x:+e.getAttribute('cx'),y:+e.getAttribute('cy')}})}}'''
def nums(d):return list(map(float,re.findall(NUM,d)))
def near(a,b):assert math.isfinite(a) and abs(a-b)<=1e-9*max(1,abs(b)),(a,b)
def oracle(A,Z,t):
 u=t/4;y=4-9*u*u+6*u**3+16*A*u*u*(1-u)**2;vy=((-18+32*A)*u+(18-96*A)*u*u+64*A*u**3)/4;ay=((-18+32*A)+2*(18-96*A)*u+192*A*u*u)/16
 return {'x':t,'y':y,'vx':1,'vy':vy,'speed':math.hypot(1,vy),'ax':0,'ay':ay,'gx':0,'gy':-20,'dx':0,'dy':20+2*ay,'fnetX':0,'fnetY':2*ay,'ep0':20*(4-Z),'ep':20*(y-Z),'deltaEp':20*(y-4),'wg':20*(4-y),'wd':vy*vy-20*(4-y),'wnet':vy*vy,'kinetic':1+vy*vy,'deltaK':vy*vy}
def bounds(state,label,limit=850):
 for a in state['texts']:assert a['x']>=70 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<=900,(label,'bounds',a)
 for i,a in enumerate(state['texts']):
  for b in state['texts'][i+1:]:
   xx=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']);yy=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']);assert xx<=1 or yy<=1,(label,'text-overlap',a,b)
 for v in state.get('vectors',[]):
  q=nums(v['d'])
  if not q:continue
  assert len(q)==4,(label,v)
  x,y,X,Y=q
  for a in state['texts']:
   for i in range(101):
    u=i/100;px=x+(X-x)*u;py=y+(Y-y)*u
    assert not(a['x']+1<px<a['x']+a['w']-1 and a['y']+1<py<a['y']+a['h']-1),(label,'vector-through-text',v,a)
def graphs(state,A,Z):
 maxrel=0;maxabs=0;n=0
 def check(actual,expected):
  nonlocal maxrel,maxabs,n
  e=abs(actual-expected);maxabs=max(maxabs,e);n+=1
  if abs(expected)>1e-8:maxrel=max(maxrel,e/abs(expected))
  assert e<=max(1e-8,.01*abs(expected)),('C3',actual,expected,e)
 for plot in state['plots']:
  key=plot['key'];q=nums(plot['d'])
  if key.startswith('vy-t'):
   assert len(q)==8 and 'C' in plot['d'];x0,y0,x1,y1,x2,y2,x3,y3=q
   for i in range(65):
    u=i/64;px=(1-u)**3*x0+3*(1-u)**2*u*x1+3*(1-u)*u*u*x2+u**3*x3;py=(1-u)**3*y0+3*(1-u)**2*u*y1+3*(1-u)*u*u*y2+u**3*y3;t=(px-120)/65
    check((670-py)/28,oracle(A,Z,t)['vy'])
  elif key.startswith('Ep-y'):
   assert len(q)==4 and 'L' in plot['d'];x0,y0,x1,y1=q
   for i in range(33):
    u=i/32;px=x0+(x1-x0)*u;py=y0+(y1-y0)*u;check((680-py)/.45,20*((px-500)/42-Z))
  elif key=='trajectory':
   assert len(q)>=1602;points=list(zip(q[::2],q[1::2]))
   for (x0,y0),(x1,y1) in zip(points,points[1:]):
    for u in [.25,.5,.75]:
     px=x0+(x1-x0)*u;py=y0+(y1-y0)*u;t=(px-125)/40;check((445-py)/40,oracle(A,Z,t)['y'])
 return {'max_graph_relative_error':maxrel,'max_graph_absolute_SI_error':maxabs,'interval_predicates':n}
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest();results=[];failure={}
 try:
  async with async_playwright() as pw:
   for name in ['chromium','firefox']:
    browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch34/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
    for mode,values in [('path',[i/16 for i in range(33)]),('reference',list(range(7)))]:
     await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="path"?C34LAB.pathLab:C34LAB.referenceLab;l.stage();l.ask(()=>{});}',mode)
     card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('隔离绘图测试不计课堂实测');await card.locator('[data-action=predict]').click()
     for value in values:
      await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30)
      A=value if mode=='path' else 1;Z=0 if mode=='path' else value;slider=card.get_by_role('slider',name='回看时间',exact=True);turn=2*(1-.5625/A) if A>.5625 else None;times=sorted(set([i/4 for i in range(17)]+([turn] if turn is not None else [])))
      for target in times:
       raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw);stage=page.locator('[data-lab=ch34]');state=await stage.evaluate(SNAP);failure={'browser':name,'mode':mode,'value':value,'target':target,'state':state};bounds(state,(mode,value,target));data=state['dataset'];t=float(data['time']);near(t,target);expected=oracle(A,Z,t)
       for k,b in expected.items():near(float(data[k]),b)
       near(state['particle']['x'],125+40*t);near(state['particle']['y'],445-40*expected['y']);zero=nums(state['zero']);near(zero[1],445-40*Z)
       for v in state['vectors']:
        key=v['key'];dx=1 if key=='v' else 0;dy={'G':-20,'D':expected['dy'],'Fnet':2*expected['ay'],'v':expected['vy'],'a':expected['ay']}[key];d=v['dataset'];near(float(d['dx']),dx);near(float(d['dy']),dy)
        if dx==0 and dy==0:assert not v['d'] and not v['head'];continue
        q=nums(v['head']);near(q[0]-float(d['originX']),float(d['scale'])*dx);near(q[1]-float(d['originY']),-float(d['scale'])*dy)
       for b in state['bars']:
        v=expected[{'Ep0':'ep0','Ep':'ep','deltaEp':'deltaEp','Wg':'wg'}[b['key']]];origin=285 if b['key'] in ['Ep0','Ep'] else 655;near(b['value'],v);near(b['x'],origin+min(0,.4*v));near(b['width'],abs(.4*v));read=float(b['read'].split()[0]);assert abs(read-v)<=max(1e-8,.01*abs(v))
       graph=graphs(state,A,Z);cases.append({'mode':mode,'value':value,'target_t_s':target,'actual_t_s':t,**graph})
       if target in [0,2,4] and (mode=='path' and value in [.5,.5625,.625,1,2] or mode=='reference' and value in [0,4,6]):
        await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value:g}-{target:g}.png')))
      await card.locator('[data-action=reset]').click()
     print(name,mode,len(cases),flush=True)
    static=[]
    for fn in ['formula','change','reference','system','conditions']:
     for t in [0,1,4,10]:
      await page.evaluate('([fn,t])=>{P.gen++;clearCards();reset();C34LAB[fn](()=>0,20);evalTo(t);}',[fn,t]);stage=page.locator('[data-lab=ch34]');state=await stage.evaluate(SNAP);failure={'browser':name,'scene':fn,'t':t,'state':state};bounds(state,(fn,t),1530);static.append({'scene':fn,'t':t})
     await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+fn+'-layout.png')))
    assert not errors,errors;assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest();results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'public_control_values':40,'static_scene_states':static,'source_sha256':h,'scope':__doc__});await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),flush=True)
 except Exception as e:
  failure.update(error=str(e),traceback=traceback.format_exc(),source_sha256_at_start=h,source_sha256_at_failure=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest());(OUT/'layout-failure.json').write_text(json.dumps(failure,ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
