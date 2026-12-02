"""All public controls and 16-phase SVG sweep; isolated drawing, not learning completion."""
import asyncio,json,math,re,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch31-interaction-pilot';NUM=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
async def bounds(stage,label,limit=865):
 state=await stage.evaluate(BOX)
 for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<882,(label,'bounds',a)
 for i,a in enumerate(state['texts']):
  for b in state['texts'][i+1:]:
   xx=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']);yy=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']);assert xx<=1 or yy<=1,(label,'overlap',a,b)
 for a in state['vectors']:
  if a['role'] in ['velocity','velocity-shaft','force','force-shaft','acceleration','acceleration-shaft'] and a['d']:assert a['x']>=65 and a['x']+a['w']<=865 and a['y']>265 and a['y']+a['h']<533,(label,'vector',a)
 return state

def bezier(a,b,c,d,u):return (1-u)**3*a+3*(1-u)**2*u*b+3*(1-u)*u*u*c+u**3*d
async def main():
 source=(ROOT/'site/gaozhong-wuli/lib/ch31-lab.js').read_bytes();h=hashlib.sha256(source).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();p=await browser.new_page(viewport={'width':1440,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch31/?beat=1');await p.locator('.inquiry-card').wait_for();cases=[]
   for mode,values in [('launch',[i/10 for i in range(13)]),('sync',[(i+1)/10 for i in range(16)])]:
    await p.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="launch"?C31LAB.launchLab:C31LAB.syncLab;l.stage();l.ask(()=>{});}',mode);card=p.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('独立绘图检查不计课堂证据');await card.locator('[data-action=predict]').click()
    for value in values:
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await card.locator('[data-action=run]').click();await p.wait_for_timeout(25);s=await p.evaluate('([v,m])=>C31LAB.model(v,m)',[value,mode]);slider=card.get_by_role('slider',name='回看时间',exact=True);await slider.evaluate('e=>e.step="any"');n=16 if s['valid'] else 0
     for k in range(n+1):
      t=s['end']*k/16 if s['valid'] else 0;await slider.evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t);stage=p.locator('[data-lab=ch31]');actual=float(await stage.get_attribute('data-time'));assert abs(actual-t)<1e-8;t=actual;await bounds(stage,(mode,value,k));z=await p.evaluate('([v,m,t])=>C31LAB.sample(C31LAB.model(v,m),t)',[value,mode,t]);scale=2.8e-6 if mode=='launch' else 1.25e-6;x=360+scale*z['x'];y=440-scale*z['y'];ball=stage.locator('[data-role=ball]');assert abs(float(await ball.get_attribute('cx'))-x)<1e-8 and abs(float(await ball.get_attribute('cy'))-y)<1e-8
      plots=await stage.evaluate('p=>[...p.querySelectorAll("[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))');maxerr=0;maxrel=0
      if not s['valid']:
       assert all(not v['d'] for v in plots);assert await stage.get_attribute('data-energy-k')=='';cases.append({'mode':mode,'value':value,'t':actual,'valid':False,'max_graph_fullscale_error':0,'max_graph_relative_error_nonzero':0});continue
      for role,keys,factor,origin in [('velocity',('vx','vy'),.004,(x,y)),('force',('Fx','Fy'),.006,(x,y)),('acceleration',('ax','ay'),6,(740,430))]:
       d=await stage.locator('[data-role='+role+']').get_attribute('d');vx,vy=z[keys[0]],z[keys[1]]
       if math.hypot(vx,vy)*factor<.0001:assert not d;continue
       tip=list(map(float,d.split('L')[0][1:].split()));assert abs(tip[0]-origin[0]-factor*vx)<1e-7 and abs(tip[1]-origin[1]+factor*vy)<1e-7
      kr=float(await stage.locator('[data-role=K-bar]').get_attribute('width'));ur=float(await stage.locator('[data-role=U-bar]').get_attribute('width'));assert abs(kr-z['K']*1.8e-9)<1e-8 and abs(ur+z['U']*1.8e-9)<1e-8
      nums=list(map(float,re.findall(NUM,await stage.locator('[data-role=force-read]').text_content())))[:2]
      for v,expected in zip(nums,[math.hypot(z['Fx'],z['Fy']),math.hypot(z['ax'],z['ay'])]):assert abs(v-expected)<=.01*abs(expected)+1e-10
      if mode=='sync':
       marker=stage.locator('[data-role=meridian-marker]');a=2*math.pi*t/86164.0905;assert abs(float(await marker.get_attribute('cx'))-360-s['R']*scale*math.cos(a))<1e-8 and abs(float(await marker.get_attribute('cy'))-440+s['R']*scale*math.sin(a))<1e-8
      trajectory=list(map(float,re.findall(NUM,await stage.locator('[data-role=trajectory]').get_attribute('d'))));assert len(trajectory)>=2 and (len(trajectory)-2)%6==0;trajectory_times=await p.evaluate('([v,m,t])=>{const s=C31LAB.model(v,m);return Array.from({length:401},(_,i)=>C31LAB.sample(s,i===400?s.end:s.end*i/400).t).filter(q=>q<t).concat([t])}',[value,mode,t]);assert (len(trajectory)-2)//6==len(trajectory_times)-1;px,py=trajectory[:2];trajectory_samples=[]
      for j,i in enumerate(range(2,len(trajectory),6)):
       x1,y1,x2,y2,x3,y3=trajectory[i:i+6]
       for u in [.25,.5,.75]:trajectory_samples.append([trajectory_times[j]+u*(trajectory_times[j+1]-trajectory_times[j]),(bezier(px,x1,x2,x3,u)-360)/scale,(440-bezier(py,y1,y2,y3,u))/scale])
       px,py=x3,y3
      expected_trajectory=await p.evaluate('([v,m,ts])=>{const s=C31LAB.model(v,m);return ts.map(t=>{const z=C31LAB.sample(s,t);return [z.x,z.y]})}',[value,mode,[a for a,b,c in trajectory_samples]]);trajectory_error=0
      for (tt,xx,yy),(ex,ey) in zip(trajectory_samples,expected_trajectory):
       err=math.hypot(xx-ex,yy-ey)/s['r0'];trajectory_error=max(trajectory_error,err);assert err<=.01,(mode,value,k,'trajectory',tt,err)
      for plot in plots:
       nums=list(map(float,re.findall(NUM,plot['d'])));assert len(nums)>=2 and (len(nums)-2)%6==0;px,py=nums[:2];samples=[];base=140 if plot['key']=='vx' else 505;vmax=14000 if plot['key']=='vx' else 6e7 if plot['key']=='r' else 7
       for i in range(2,len(nums),6):
        x1,y1,x2,y2,x3,y3=nums[i:i+6]
        for u in [.25,.5,.75]:
         xx=bezier(px,x1,x2,x3,u);yy=bezier(py,y1,y2,y3,u);samples.append([s['end']*(xx-base)/240,(795-yy)*vmax/40])
        px,py=x3,y3
       expected=await p.evaluate('([v,m,ts,key])=>{const s=C31LAB.model(v,m);return ts.map(t=>C31LAB.sample(s,t)[key])}',[value,mode,[a for a,b in samples],plot['key']])
       for (tt,v),ref in zip(samples,expected):
        err=abs(v-ref)/vmax;rel=abs(v-ref)/abs(ref) if abs(ref)>1e-6*vmax else 0;maxerr=max(maxerr,err);maxrel=max(maxrel,rel);assert err<=.01 and rel<=.01,(mode,value,k,plot['key'],tt,err,rel)
      cases.append({'mode':mode,'value':value,'t':actual,'phase_fraction':k/16,'valid':True,'max_graph_fullscale_error':maxerr,'max_graph_relative_error_nonzero':maxrel,'max_trajectory_error_initial_radius':trajectory_error})
      if k in [0,4,8,12,16] and value in [.5,.7,1,1.1,1.2,1.6]:await p.locator('.paused-mark').evaluate('e=>e.style.display="none"');await p.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value:g}-{k}.png')))
    print(name,mode,len(cases),flush=True)
   statics=[]
   for fn in ['first','second','orbit','weightless']:
    for t in [0,1,4,10]:
     await p.evaluate('([fn,t])=>{P.gen++;clearCards();reset();C31LAB[fn](()=>0,20);evalTo(t);}',[fn,t]);await p.wait_for_timeout(100);await bounds(p.locator('#scene > g').first,(fn,t),1530)
    await p.locator('.paused-mark').evaluate('e=>e.style.display="none"');await p.screenshot(path=str(OUT/(name+'-'+fn+'-layout.png')));statics.append(fn)
   assert not errors,errors;assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch31-lab.js').read_bytes()).hexdigest();results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'all_slider_values':29,'static_scenes':statics,'source_sha256':h,'scope':'isolated 16-phase SVG sweep of all 29 public control values, not learning completion; nonzero graph relative tolerance 1%, near-zero fullscale tolerance 1%'});await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),flush=True)
if __name__=='__main__':asyncio.run(main())
