"""Isolated all-control SVG/event/curve sweep; never counts as learning completion."""
import asyncio,hashlib,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch32-interaction-pilot'
NUM=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
C=299792458.

async def bounds(stage,label,limit=865):
    state=await stage.evaluate(BOX)
    for a in state['texts']:
        assert a['x']>=60 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<882,(label,'bounds',a)
    for i,a in enumerate(state['texts']):
        for b in state['texts'][i+1:]:
            xx=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x'])
            yy=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y'])
            assert xx<=1 or yy<=1,(label,'overlap',a,b)
    return state

def near(a,b,scale=1):
    assert abs(a-b)<=1e-10*max(abs(b),scale),(a,b)

async def main():
    h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch32-lab.js').read_bytes()).hexdigest()
    results=[]
    async with async_playwright() as pw:
        for name in ['chromium','firefox']:
            browser=await getattr(pw,name).launch()
            page=await browser.new_page(viewport={'width':1440,'height':900})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch32/?beat=1')
            await page.locator('.inquiry-card').wait_for()
            cases=[]
            for mode in ['clock','ruler']:
                await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="clock"?C32LAB.clockLab:C32LAB.rulerLab;l.stage();l.ask(()=>{});}',mode)
                card=page.locator('.inquiry-card')
                await card.locator('input[type=radio]').first.check()
                await card.get_by_role('textbox',name='预测理由',exact=True).fill('隔离绘图检查不计课堂证据')
                await card.locator('[data-action=predict]').click()
                for i in range(11):
                    beta=i/10;valid=i<10
                    await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{beta:g}')
                    await card.locator('[data-action=run]').click();await page.wait_for_timeout(25)
                    g=1/math.sqrt(1-beta*beta) if valid else None
                    end=(g*2e-9 if mode=='clock' else 2e-9) if valid else 0
                    slider=card.get_by_role('slider',name='回看时间',exact=True)
                    assert await slider.get_attribute('step')=='any'
                    phases=sorted([k/16 for k in range(17)]+([.5-1e-8,.5+1e-8] if mode=='clock' else [])) if valid else [0]
                    for fraction in phases:
                        t=end*fraction
                        await slider.fill(await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',t))
                        stage=page.locator('[data-lab=ch32]');await bounds(stage,(mode,beta,fraction))
                        data=await stage.evaluate('p=>({...p.dataset})')
                        assert data['mode']==mode and data['valid']==str(valid).lower()
                        near(float(data['time']),t,1e-9)
                        near(float(data['geometricScale']),300)
                        plots=await stage.evaluate('p=>[...p.querySelectorAll("[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))')
                        trail=await stage.locator('[data-role=trajectory]').get_attribute('d')
                        head=stage.locator('[data-role=velocity]');shaft=stage.locator('[data-role=velocity-shaft]')
                        if not valid:
                            assert all(not p['d'] for p in plots) and not trail
                            assert data['gamma']==data['tau']==data['length']==data['vx']==data['vy']==''
                            assert await head.evaluate('e=>getComputedStyle(e).visibility')=='hidden'
                            cases.append({'mode':mode,'beta':beta,'valid':False,'t_s':0,'max_graph_relative_error':0,'max_graph_fullscale_error':0})
                            continue
                        v=beta*C;t=float(data['time']);tau=t/g
                        near(float(data['gamma']),g);near(float(data['tau']),tau,1e-9)
                        if mode=='clock':
                            photon=stage.locator('circle').first
                            near(float(await photon.get_attribute('cx')),125+300*v*t)
                            near(float(await photon.get_attribute('cy')),420-300*C*min(t,end-t)/g)
                            for j in range(2):
                                mirror=stage.locator('[data-role=clock-mirrors] path').nth(j)
                                nums=list(map(float,re.findall(NUM,await mirror.get_attribute('d'))))
                                near(nums[0]+20,125+300*v*t);near(nums[1],420-j*300*C*1e-9)
                            points=list(map(float,re.findall(NUM,trail)))
                            assert len(points)==(6 if t>end/2 else 4)
                            expected_times=[0,end/2,t] if t>end/2 else [0,t]
                            for j,q in enumerate(expected_times):
                                near(points[2*j],125+300*v*q)
                                near(points[2*j+1],420-300*C*min(q,end-q)/g)
                            reflection=t==end/2
                            vx=v;vy=None if reflection else (1 if t<end/2 else -1)*C/g
                            assert data['length']==''
                        else:
                            body=stage.locator('[data-role=ruler-body]')
                            near(float(await body.get_attribute('x')),125+300*v*t)
                            near(float(await body.get_attribute('width')),300/g)
                            near(float(await body.get_attribute('height')),90)
                            near(float(data['length']),1/g)
                            near(float(data['rearX']),v*t);near(float(data['frontX']),v*t+1/g)
                            near(float(data['deltaTPrime']),-beta/C,1e-9)
                            near(float(data['badDeltaT']),g*beta/C,1e-9)
                            near(float(data['badDeltaX']),g)
                            assert not trail
                            reflection=False;vx=v;vy=0
                        near(float(data['vx']),vx,C)
                        if reflection:
                            assert data['vy']=='' and await head.evaluate('e=>getComputedStyle(e).visibility')=='hidden'
                        else:
                            near(float(data['vy']),vy,C)
                            d=await head.get_attribute('d')
                            if math.hypot(vx,vy)==0:assert not d and not await shaft.get_attribute('d')
                            else:
                                tip=list(map(float,d.split('L')[0][1:].split()))
                                near(tip[0],690+60*vx/C);near(tip[1],370-60*vy/C)
                                near(math.hypot(tip[0]-690,tip[1]-370),60*math.hypot(vx,vy)/C)
                        maxrel=maxfull=0
                        for plot in plots:
                            nums=list(map(float,re.findall(NUM,plot['d'])))
                            assert len(nums)>=2 and len(nums)%2==0
                            base=140 if plot['key'] in ['tau','L'] else 515
                            lo=-4 if plot['key'] in ['tPrime','tPrimeFront'] else 0
                            hi=2 if plot['key'] in ['tau','tPrime','tPrimeFront'] else 1 if plot['key']=='L' else 1.5
                            for j in range(0,len(nums)-2,2):
                                x1,y1,x2,y2=nums[j:j+4]
                                for u in [.25,.5,.75]:
                                    xx=x1+(x2-x1)*u;yy=y1+(y2-y1)*u
                                    tt=(xx-base)/240*end;actual=(825-yy)/100*(hi-lo)+lo
                                    expected=tt/g*1e9 if plot['key']=='tau' else 1/g if plot['key']=='L' else v*tt if plot['key']=='x' else tt/g*1e9-(beta/C*1e9 if plot['key']=='tPrimeFront' else 0)
                                    full=abs(actual-expected)/(hi-lo);relative=abs(actual-expected)/abs(expected) if abs(expected)>1e-8*(hi-lo) else 0
                                    maxrel=max(maxrel,relative);maxfull=max(maxfull,full)
                                    assert full<=.01 and relative<=.01,(mode,beta,fraction,plot['key'],tt,full,relative)
                        cases.append({'mode':mode,'beta':beta,'valid':True,'t_s':t,'phase_fraction':fraction,'max_graph_relative_error':maxrel,'max_graph_fullscale_error':maxfull,'reflection':reflection})
                        if fraction in [0,.5,1] and beta in [0,.6,.8,.9]:
                            await page.locator('.paused-mark').evaluate('e=>e.style.display="none"')
                            await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{beta:g}-{fraction:g}.png')))
                print(name,mode,len(cases),flush=True)
            static=[]
            for fn in ['postulate','time','length','conditions']:
                for t in [0,1,4,10]:
                    await page.evaluate('([fn,t])=>{P.gen++;clearCards();reset();C32LAB[fn](()=>0,20);evalTo(t);}',[fn,t])
                    await page.wait_for_timeout(50);await bounds(page.locator('#scene > g').first,(fn,t),1530)
                    static.append({'scene':fn,'t':t})
                await page.locator('.paused-mark').evaluate('e=>e.style.display="none"')
                await page.screenshot(path=str(OUT/(name+'-'+fn+'-layout.png')))
            await page.evaluate('()=>{P.gen++;clearCards();reset();C32LAB.limit()}');await bounds(page.locator('#scene > g').first,'limit',1530)
            assert not errors,errors
            assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch32-lab.js').read_bytes()).hexdigest()
            results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'public_control_values':22,'static_scene_states':static,'source_sha256':h,'scope':__doc__})
            await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
            print(name,len(cases),flush=True)

if __name__=='__main__':asyncio.run(main())
