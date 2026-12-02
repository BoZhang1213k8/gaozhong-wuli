"""All 22 public control settings: actual SVG geometry, vectors, signed work area and graph INTERVALS, not learning completion."""
import asyncio,hashlib,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch33-interaction-pilot';NUM=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
def near(a,b,scale=1):assert math.isfinite(a) and abs(a-b)<=1e-9*max(scale,abs(b)),(a,b)
def numbers(d):return list(map(float,re.findall(NUM,d)))
async def bounds(stage,label,limit=865):
 state=await stage.evaluate(BOX)
 for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<882,(label,'bounds',a)
 for i,a in enumerate(state['texts']):
  for b in state['texts'][i+1:]:
   xx=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']);yy=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']);assert xx<=1 or yy<=1,(label,'text-overlap',a,b)
 # Check force/velocity shafts do not run through any visible text interior.
 vectors=await stage.locator('[data-vector]').evaluate_all('es=>es.filter(e=>e.getClientRects().length).map(e=>({key:e.dataset.vector,d:e.getAttribute("d")}))')
 for v in vectors:
  q=numbers(v['d'])
  if not q:continue
  assert len(q)==4,(label,v)
  x,y,X,Y=q
  for a in state['texts']:
   for i in range(101):
    u=i/100;px=x+(X-x)*u;py=y+(Y-y)*u
    assert not(a['x']+1<px<a['x']+a['w']-1 and a['y']+1<py<a['y']+a['h']-1),(label,'vector-through-text',v,a)
 return state
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch33-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch33/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for mode,values in [('angle',list(range(0,181,15))),('speed',[i/2 for i in range(9)])]:
    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="angle"?C33LAB.angleLab:C33LAB.speedLab;l.stage();l.ask(()=>{});}',mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('隔离绘图检查不计课堂证据');await card.locator('[data-action=predict]').click()
    for value in values:
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30)
     theta=value if mode=='angle' else 0;v=2 if mode=='angle' else value;end=6/v if v else 3;Fx=0 if theta==90 else 20*math.cos(math.radians(theta));Fy=0 if theta in [0,180] else 20*math.sin(math.radians(theta));drive=-Fx;normal=100-Fy
     slider=card.get_by_role('slider',name='回看时间',exact=True)
     for fraction in [i/16 for i in range(17)]:
      target=end*fraction;raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw)
      stage=page.locator('[data-lab=ch33]');await bounds(stage,(mode,value,fraction));data=await stage.evaluate('p=>({...p.dataset})');t=float(data['time']);near(t,float(raw));x=v*t
      near(float(data['x']),x);near(float(data['v']),v);near(float(data['a']),0);near(float(data['fx']),Fx);near(float(data['fy']),Fy);near(float(data['drive']),drive);near(float(data['normal']),normal);near(float(data['work']),Fx*x);near(float(data['power']),Fx*v);near(float(data['kinetic']),5*v*v);near(float(data['deltaK']),0)
      near(float(await stage.locator('[data-role=cart]').get_attribute('x')),130+100*x)
      assert (data['arrivalTime']=='')==(v==0);assert (data['targetReached']=='true')==(v>0 and t==end)
      for key,dx,dy in [('F',Fx,Fy),('D',drive,0),('mg',0,-100),('N',0,normal),('v',v,0)]:
       shaft=await stage.locator(f'[data-vector="{key}"]').get_attribute('d');head=await stage.locator(f'[data-vector-head="{key}"]').get_attribute('d')
       if abs(dx)<1e-12 and abs(dy)<1e-12:assert not shaft and not head;continue
       q=numbers(shaft);assert len(q)==4;scale=20 if key=='v' else 1.2;tip=numbers(head)[:2];near(tip[0]-q[0],scale*dx);near(tip[1]-q[1],-scale*dy)
      for key,expected,origin in [('W_F',Fx*x,300),('W_D',-Fx*x,650),('W_g',0,300),('W_N',0,650),('W_net',0,300),('deltaK',0,650)]:
       bar=stage.locator(f'[data-energy="{key}"]');near(float(await bar.get_attribute('x')),origin+min(0,.7*expected));near(float(await bar.get_attribute('width')),abs(.7*expected));read=float((await stage.locator(f'[data-energy-read="{key}"]').text_content()).split()[0]);assert abs(read-expected)<=max(1e-10,.01*abs(expected))
      maxrel=maxfull=0
      for key in ['v-t','Fx-x']:
       d=await stage.locator(f'[data-plot="{key}"]').get_attribute('d');q=numbers(d);assert len(q)==3
       # Actual SVG M x y H X segment; test interior, not only endpoints.
       for u in [.25,.5,.75]:
        px=q[0]+(q[2]-q[0])*u;py=q[1]
        actual=(640-py)/30 if key=='v-t' else (580-py)/3;expected=v if key=='v-t' else Fx;full=abs(actual-expected)/(4 if key=='v-t' else 40);rel=abs(actual-expected)/abs(expected) if abs(expected)>1e-9 else 0;maxrel=max(maxrel,rel);maxfull=max(maxfull,full);assert rel<=.01 and full<=.01
        physical=(px-145)/280*end if key=='v-t' else (px-530)/280*6;near(physical,(t if key=='v-t' else x)*u)
      area=numbers(await stage.locator('[data-plot=Fx-x-area]').get_attribute('d'));assert len(area)==5
      near(area[0],530);near(area[1],580);near(area[2],580-3*Fx);near(area[3],530+280*x/6);near(area[4],580)
      # Signed screen area inverted to SI (negative axis orientation restored).
      near((area[3]-area[0])*(580-area[2])/(280/6*3),Fx*x)
      cases.append({'mode':mode,'value':value,'fraction':fraction,'actual_t_s':t,'max_graph_relative_error':maxrel,'max_graph_fullscale_error':maxfull})
      if fraction in [0,.5,1] and (mode=='angle' and value in [60,90,120] or mode=='speed' and value in [0,3.5,4]):
       await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value:g}-{fraction:g}.png')))
    print(name,mode,len(cases),flush=True)
   static=[]
   for fn in ['work','graph','angle','power','conditions']:
    for t in [0,1,4,10]:
     await page.evaluate('([fn,t])=>{P.gen++;clearCards();reset();C33LAB[fn](()=>0,20);evalTo(t);}',[fn,t]);await bounds(page.locator('#scene > g').first,(fn,t),1530);static.append({'scene':fn,'t':t})
    await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+fn+'-layout.png')))
   assert not errors,errors;assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch33-lab.js').read_bytes()).hexdigest();results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'public_control_values':22,'static_scene_states':static,'source_sha256':h,'scope':__doc__});await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),flush=True)
if __name__=='__main__':asyncio.run(main())
