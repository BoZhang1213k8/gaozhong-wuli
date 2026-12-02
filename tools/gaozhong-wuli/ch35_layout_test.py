"""Actual SVG geometry, physical plots and all arrow polygons; isolated checks are not classroom evidence."""
import asyncio,hashlib,json,math,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch35_csv_checks import expected,close
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch35-interaction-pilot'
NUMBER=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
def nums(d): return list(map(float,re.findall(NUMBER,d)))
SNAP='''p=>{const inverse=p.getCTM().inverse();const box=e=>{const b=e.getBBox(),m=inverse.multiply(e.getCTM());const a=new DOMPoint(b.x,b.y).matrixTransform(m),z=new DOMPoint(b.x+b.width,b.y+b.height).matrixTransform(m);return{x:Math.min(a.x,z.x),y:Math.min(a.y,z.y),w:Math.abs(z.x-a.x),h:Math.abs(z.y-a.y)}};const visible=e=>{for(let a=e;a&&a!==p.parentElement;a=a.parentElement){let s=getComputedStyle(a);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0)return false}return !!e.getClientRects().length};return{dataset:{...p.dataset},texts:[...p.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,...box(e)})),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d'),dataset:{...e.dataset}})),vectors:[...p.querySelectorAll('[data-vector]')].filter(visible).map(e=>({key:e.dataset.vector,d:e.getAttribute('d'),dataset:{...e.dataset},head:p.querySelector('[data-vector-head="'+e.dataset.vector+'"]').getAttribute('d')})),bars:[...p.querySelectorAll('[data-energy]')].map(e=>({key:e.dataset.energy,x:+e.getAttribute('x'),width:+e.getAttribute('width'),value:+e.dataset.value,read:p.querySelector('[data-energy-read="'+e.dataset.energy+'"]').textContent})),particle:{x:+p.querySelector('[data-role=particle]').getAttribute('x'),y:+p.querySelector('[data-role=particle]').getAttribute('y')},dots:['v-point','K-point'].map(k=>{const e=p.querySelector('[data-role="'+k+'"]');return{key:k,x:+e.getAttribute('cx'),y:+e.getAttribute('cy')}})}}'''
def intersects(a,b):
    for poly in [a,b]:
        for p,q in zip(poly,poly[1:]+poly[:1]):
            x,y=p[1]-q[1],q[0]-p[0]
            A=[x*i+y*j for i,j in a]; B=[x*i+y*j for i,j in b]
            if max(A)<=min(B) or max(B)<=min(A): return False
    return True

def bounds(state,label,limit=850):
    comparisons=0
    for a in state['texts']:
        assert a['x']>=70 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<=900,(label,'bounds',a)
    for i,a in enumerate(state['texts']):
        for b in state['texts'][i+1:]:
            dx=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x'])
            dy=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y'])
            assert dx<=1 or dy<=1,(label,'text-overlap',a,b)
    for v in state.get('vectors',[]):
        q=nums(v['d']);head=nums(v['head'])
        if not q:
            assert not head
            continue
        assert len(q)==4 and len(head)==6,(label,v)
        x,y,X,Y=q; triangle=list(zip(head[::2],head[1::2]))
        for a in state['texts']:
            for n in range(101):
                u=n/100;px=x+(X-x)*u;py=y+(Y-y)*u
                assert not(a['x']+1<px<a['x']+a['w']-1 and a['y']+1<py<a['y']+a['h']-1),(label,'shaft-through-text',v,a)
            if a['w']>2 and a['h']>2:
                x0,y0,w,h=(a[k] for k in ['x','y','w','h'])
                rect=[(x0+1,y0+1),(x0+w-1,y0+1),(x0+w-1,y0+h-1),(x0+1,y0+h-1)]
                comparisons+=1
                assert not intersects(triangle,rect),(label,'head-through-text',v,a)
    return comparisons

def graphs(state,mode,value):
    maxrel=maxabs=0;count=0
    def check(actual,wanted):
        nonlocal maxrel,maxabs,count
        error=abs(actual-wanted);maxabs=max(maxabs,error);count+=1
        if abs(wanted)>1e-8: maxrel=max(maxrel,error/abs(wanted))
        assert error<=max(1e-8,.01*abs(wanted)),('C3',actual,wanted,error)
    for plot in state['plots']:
        q=nums(plot['d']);key=plot['key']
        if key.startswith('v-t'):
            assert len(q)>=2 and len(q)%2==0
            points=list(zip(q[::2],q[1::2]))
            for x,y in points: check((680-y)/10-6,expected(mode,value,(x-130)/72.5)['vx'])
            for (x,y),(X,Y) in zip(points,points[1:]):
                for n in range(65):
                    u=n/64;t=(x+(X-x)*u-130)/72.5
                    check((680-(y+(Y-y)*u))/10-6,expected(mode,value,t)['vx'])
            close((points[0][0]-130)/72.5,0)
            close((points[-1][0]-130)/72.5,4 if key=='v-t' else float(state['dataset']['time']))
        elif key.startswith('K-v'):
            assert len(q) in [2,6],(key,plot)
            if len(q)==2:
                check((680-q[1])/1.6,((q[0]-510)/18.125-6)**2)
                assert key=='K-v-progress' and plot['dataset']['degenerate']=='true'
            else:
                assert 'Q' in plot['d'];x,y,cx,cy,X,Y=q
                for n in range(129):
                    u=n/128;px=(1-u)**2*x+2*(1-u)*u*cx+u*u*X;py=(1-u)**2*y+2*(1-u)*u*cy+u*u*Y
                    check((680-py)/1.6,((px-510)/18.125-6)**2)
                close((x-510)/18.125-6,-6 if key=='K-v' else (value if mode=='speed' else 2))
                close((X-510)/18.125-6,10 if key=='K-v' else float(state['dataset']['vx']))
        else: raise AssertionError(('unverified plot',plot))
    return {'max_graph_relative_error':maxrel,'max_graph_absolute_SI_error':maxabs,'interval_predicates':count}

async def main():
    h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch35-lab.js').read_bytes()).hexdigest()
    results=[];failure={}
    try:
        async with async_playwright() as pw:
            for name in ['chromium','firefox']:
                browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900})
                await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch35/?beat=1');await page.locator('.inquiry-card').wait_for()
                cases=[];comparisons=0
                for mode,values in [('speed',[i/4 for i in range(17)]),('force',[i/2 for i in range(-8,9)])]:
                    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="speed"?C35LAB.speedLab:C35LAB.forceLab;l.stage();l.ask(()=>{});}',mode)
                    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('隔离图形与箭头测试，不计真实学习证据');await card.locator('[data-action=predict]').click()
                    for value in values:
                        await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30)
                        slider=card.get_by_role('slider',name='回看时间',exact=True)
                        event=value if mode=='speed' else -4/value if value<0 else None
                        times=sorted(set([i/4 for i in range(17)]+([event] if event is not None and 0<=event<=4 else [])))
                        for target in times:
                            raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw)
                            state=await page.locator('[data-lab=ch35]').evaluate(SNAP);failure={'browser':name,'mode':mode,'value':value,'target':target,'state':state}
                            comparisons+=bounds(state,(mode,value,target));data=state['dataset'];t=float(data['time']);close(t,target);z=expected(mode,value,t)
                            for key,field in [('x','x'),('vx','vx'),('speed','speed'),('ax','ax'),('k0','K0'),('k','K'),('deltaK','deltaK'),('wnet','Wnet'),('wbrake','Wbrake'),('wpull','Wpull'),('distance','distance'),('fx','F_pull_x'),('friction','f_x'),('fnet','Fnet_x')]:close(float(data[key]),z[field])
                            close(state['particle']['x']+8,100+(z['x']+8)*21.25);close(state['particle']['y'],235)
                            for v in state['vectors']:
                                key=v['key'];dx=z['vx'] if key=='v' else z['ax'] if key=='a' else z[{'G':'G_x','N':'N_x','F_pull':'F_pull_x','f':'f_x','Fnet':'Fnet_x'}[key]]
                                dy=-20 if key=='G' else 20 if key=='N' else 0
                                a=v['dataset'];close(float(a['dx']),dx);close(float(a['dy']),dy)
                                if dx==0 and dy==0:assert not v['d'] and not v['head'];continue
                                q=nums(v['head']);close(q[0]-float(a['originX']),float(a['scale'])*dx);close(q[1]-float(a['originY']),-float(a['scale'])*dy)
                            for bar in state['bars']:
                                n=z[bar['key']];close(bar['value'],n);close(bar['x'],250+min(0,4.9*n));close(bar['width'],abs(4.9*n));assert abs(float(bar['read'].split()[0])-n)<=max(1e-8,.01*abs(n))
                            for dot in state['dots']:
                                X,Y=(130+72.5*t,680-(z['vx']+6)*10) if dot['key']=='v-point' else (510+(z['vx']+6)*18.125,680-z['K']*1.6)
                                close(dot['x'],X);close(dot['y'],Y)
                            result=graphs(state,mode,value);cases.append({'mode':mode,'control':value,'t':t,**result})
                            if target in [0,2,4] and value in ([0,2,4] if mode=='speed' else [-4,-2,-1,0,4]):
                                await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value:g}-{target:g}.png')))
                        assert await card.locator('tbody tr').count()==0
                        await card.locator('[data-action=reset]').click()
                static=[]
                for bid in ['formula','theorem','brake','process']:
                    await page.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),false)}',bid)
                    duration=await page.evaluate('P.end')
                    for t in [0,duration*.5,duration-.2]:
                        await page.evaluate('t=>{P.t=t;evalTo(t)}',t);await page.wait_for_timeout(25)
                        state=await page.locator('[data-lab=ch35]').evaluate(SNAP);failure={'browser':name,'beat':bid,'t':t,'state':state}
                        comparisons+=bounds(state,(bid,t),1530);static.append({'beat':bid,'t':t})
                    await page.screenshot(path=str(OUT/(name+'-'+bid+'-layout.png')))
                results.append({'browser':name,'passed':True,'states':len(cases),'static_states':len(static),'polygon_text_comparisons':comparisons,'max_graph_relative_error':max(x['max_graph_relative_error'] for x in cases),'cases':cases,'static':static,'source_sha256':h,'scope':__doc__});await browser.close()
        assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch35-lab.js').read_bytes()).hexdigest()
        (OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
        print([(x['browser'],x['states'],x['polygon_text_comparisons']) for x in results])
    except Exception:
        failure['exception']=traceback.format_exc();failure['source_sha256']=h
        (OUT/'layout-failure.json').write_text(json.dumps(failure,ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
