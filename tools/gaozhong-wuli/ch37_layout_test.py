"""Bounded actual SVG checks: all public controls, acquisition availability, vectors and SI graph geometry."""
import asyncio,hashlib,json,math,re,traceback,os
from pathlib import Path
from playwright.async_api import async_playwright
from ch37_csv_checks import expected,close
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch37-interaction-pilot'
OUT=Path(os.environ.get('CH37_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True)
NUMBER=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
def nums(d):return list(map(float,re.findall(NUMBER,d or '')))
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
        assert a['x']>=0 and a['x']+a['w']<=limit and a['y']>=0 and a['y']+a['h']<=900,(label,'bounds',a)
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
        q=[q[0],q[1],q[0],q[2]]if len(q)==3 else q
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

SNAP='''p=>{const inverse=p.getCTM().inverse();const box=e=>{const b=e.getBBox(),m=inverse.multiply(e.getCTM());const a=new DOMPoint(b.x,b.y).matrixTransform(m),z=new DOMPoint(b.x+b.width,b.y+b.height).matrixTransform(m);return{x:Math.min(a.x,z.x),y:Math.min(a.y,z.y),w:Math.abs(z.x-a.x),h:Math.abs(z.y-a.y)}};const visible=e=>{for(let a=e;a&&a!==p.parentElement;a=a.parentElement){let s=getComputedStyle(a);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0)return false}return !!e.getClientRects().length};return{dataset:{...p.dataset},texts:[...p.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,...box(e)})),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d'),dataset:{...e.dataset}})),vectors:[...p.querySelectorAll('[data-vector]')].filter(visible).map(e=>({key:e.dataset.vector,d:e.getAttribute('d'),dataset:{...e.dataset},head:p.querySelector('[data-vector-head="'+e.dataset.vector+'"]').getAttribute('d'),read:p.querySelector('[data-vector-label="'+e.dataset.vector+'"]').textContent})),bars:[...p.querySelectorAll('[data-energy]')].map(e=>({key:e.dataset.energy,x:+e.getAttribute('x'),width:+e.getAttribute('width'),value:+e.dataset.value,scale:+e.dataset.scale,origin:+e.dataset.origin,read:p.querySelector('[data-energy-read="'+e.dataset.energy+'"]').textContent})),particle:{x:+p.querySelector('[data-role=particle]').getAttribute('cx'),y:+p.querySelector('[data-role=particle]').getAttribute('cy')},raw:[...p.querySelectorAll('[data-role=raw-dot]')].filter(visible).map(e=>({i:+e.dataset.dotIndex,x:+e.getAttribute('cx'),y:+e.getAttribute('cy'),dataset:{...e.dataset}})),estimates:[...p.querySelectorAll('[data-estimate-point]')].filter(visible).map(e=>({key:e.dataset.estimatePoint,i:+e.dataset.dotIndex,x:+e.getAttribute('cx'),y:+e.getAttribute('cy'),dataset:{...e.dataset}}))}}'''
STATIC_SNAP='''p=>{const inv=p.getCTM().inverse();const visible=e=>{for(let a=e;a&&a!==p.parentElement;a=a.parentElement){let s=getComputedStyle(a);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0)return false}return !!e.getClientRects().length};return{vectors:[],texts:[...p.querySelectorAll('text')].filter(visible).map(e=>{const b=e.getBBox(),m=inv.multiply(e.getCTM()),a=new DOMPoint(b.x,b.y).matrixTransform(m),z=new DOMPoint(b.x+b.width,b.y+b.height).matrixTransform(m);return{text:e.textContent,x:a.x,y:a.y,w:z.x-a.x,h:z.y-a.y}})}}'''

def truth(mode,value,t):
    d=value/1000 if mode=='origin' else .1;tau=d+t;p=5*tau*tau;u=10*tau;k=.1*u*u;ep=2*(3-p);initial=10*d*d
    return dict(t=t,tau=tau,y_down=p,y_record0=5*d*d,dy_record=p-5*d*d,h=3-p,u=u,vx=0,vy=-u,ax=0,ay=-10,K=k,Ep=ep,E=k+ep,K_record0=initial,E0=6,WG_record=2*(p-5*d*d),Wnet_record=2*(p-5*d*d),deltaK_record=k-initial,deltaE=k+ep-6)

def graphs(state,mode,value):
    n=0;maxabs=0;maxrel=0;t=float(state['dataset']['time']);available=[i for i in range(1,20)if(i+1)/50<=t];r=.02/(.02 if mode=='origin' else value/1000);va=10*((value/1000 if mode=='origin' else .1)+.02)*r
    def check(a,b):
        nonlocal n,maxabs,maxrel
        err=abs(a-b);n+=1;maxabs=max(maxabs,err)
        if abs(b)>1e-8:maxrel=max(maxrel,err/abs(b))
        assert err<=max(1e-8,.01*abs(b)),('C3-SI',a,b,err)
    for p in state['plots']:
        q=nums(p['d']);key=p['key'];close(float(p['dataset']['tStart']),0);close(float(p['dataset']['tEnd']),t)
        assert int(p['dataset']['availableCount'])==len(available)
        pairs=list(zip(q[::2],q[1::2]))
        if key=='v-true-t':
            assert len(pairs)==2;close((pairs[0][0]-100)/700,0);close((pairs[-1][0]-100)/700,t)
            for j in range(65):
                a=j/64;x=pairs[0][0]+a*(pairs[1][0]-pairs[0][0]);y=pairs[0][1]+a*(pairs[1][1]-pairs[0][1]);tt=max(0,min(.4,(x-100)/700));check((665-y)/20,truth(mode,value,tt)['u'])
        else:
            assert key in ['v-est-t','deltaK-est-gh','naiveK-gh'] and len(pairs)==len(available)
            for point,i in zip(pairs,available):
                e=expected(mode,value,i);x,y=point
                if key=='v-est-t':check((x-100)/700,e['t_s']);check((665-y)/20,e['v_est_m_s'])
                else:check((x-490)/20,e['gh_J_kg']);check((665-y)*48/200,e['delta_K_est_J_kg'if key=='deltaK-est-gh'else'naive_K_est_J_kg'])
            # Linear links are only guides between available discrete points, never extra measurements.
            for a,b in zip(pairs,pairs[1:]):
                for j in range(17):
                    f=j/16;x=a[0]+f*(b[0]-a[0]);y=a[1]+f*(b[1]-a[1])
                    if key=='v-est-t':check((665-y)/20,truth(mode,value,(x-100)/700)['u']*r)
                    else:check((665-y)*48/200,((x-490)/20)*r*r+(0 if key=='deltaK-est-gh'else .5*va*va))
    return {'graph_comparisons':n,'max_graph_absolute_error':maxabs,'max_graph_relative_error':maxrel}

async def main():
    h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();results=[];failure={}
    try:
        async with async_playwright()as pw:
            for name in ['chromium','firefox']:
                browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch37/?beat=1');await page.wait_for_function('typeof C37LAB.drawStage==="function"');cases=[];comparisons=0
                for idx,(mode,values)in enumerate([('origin',list(range(0,201,25))),('clock',[10+i*2.5 for i in range(13)])],1):
                    await page.evaluate('i=>{CHAPTER.guardStep=j=>j;seek(i,false)}',idx);c=page.locator('.inquiry-card');await c.locator('input[type=radio]').first.check();await c.get_by_role('textbox',name='预测理由',exact=True).fill('隔离绘图核对，不作为完整教学闭环');await c.locator('[data-action=predict]').click();await c.locator('.ex-task summary').click();await c.locator('[data-action=vectors]').check()
                    for value in values:
                        print(name,'layout',mode,value,flush=True);await c.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await c.locator('[data-action=run]').click();await page.wait_for_function('document.querySelector(".inquiry-card").dataset.running==="false"');slider=c.get_by_role('slider',name='回看时间',exact=True);await c.locator('[data-role=events]').evaluate('e=>e.open=true')
                        events=[i/50 for i in range(21)];times=sorted(set(events+[.001234567,.039999999,.040000001,.123456789,.399999999]+[math.nextafter(e,math.inf)for e in [.02,.04,.38] ]))
                        for target in times:
                            raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw)
                            if target in events:await c.locator(f'[data-dot-index="{events.index(target)}"]').click()
                            state=await page.locator('[data-lab=ch37]').evaluate(SNAP);failure={'browser':name,'mode':mode,'control':value,'target':target,'state':state};comparisons+=bounds(state,(mode,value,target));data=state['dataset'];t=float(data['time']);assert abs(t-target)<=32*math.ulp(.4),(t,target);z=truth(mode,value,t)
                            for k,e in z.items():close(float(data[k]),e)
                            close(state['particle']['x'],110);close(state['particle']['y'],195+55*z['y_down'])
                            rawids=[i for i in range(21)if i/50<=t];ids=[i for i in range(1,20)if(i+1)/50<=t]
                            assert [q['i']for q in state['raw']]==rawids;assert int(data['availableCount'])==len(ids)
                            for dot in state['raw']:
                                e=expected(mode,value,dot['i']);close(dot['x'],250);close(dot['y'],195+80*e['raw_position_m']);close(float(dot['dataset']['position']),e['raw_position_m'])
                            for key in ['v-est','deltaK-est','naiveK']:
                                dots=[q for q in state['estimates']if q['key']==key];assert [q['i']for q in dots]==ids
                                for dot in dots:
                                    e=expected(mode,value,dot['i']);d=dot['dataset'];close(float(d['availableAt']),e['available_at_s']);assert float(d['availableAt'])<=t;close(float(d['acquisitionTime']),e['t_s'])
                                    x,y=(100+700*e['t_s'],665-20*e['v_est_m_s'])if key=='v-est'else(490+20*e['gh_J_kg'],665-200*e['delta_K_est_J_kg'if key=='deltaK-est'else'naive_K_est_J_kg']/48)
                                    close(dot['x'],x);close(dot['y'],y)
                            assert len(state['vectors'])==3
                            for vec in state['vectors']:
                                key=vec['key'];mag=z['u']if key=='v'else 2 if key=='G'else 10;d=vec['dataset'];close(float(d['dx']),0);close(float(d['dy']),-mag);close(float(re.search(NUMBER,vec['read']).group()),mag)
                                if mag==0:assert not vec['d']and not vec['head'];continue
                                q=nums(vec['head']);close(q[0],float(d['originX']));close(q[1]-float(d['originY']),float(d['scale'])*mag)
                            for bar in state['bars']:
                                close(bar['value'],z[bar['key']]);close(bar['x'],110);close(bar['width'],45*z[bar['key']]);close(float(bar['read'].split()[0]),z[bar['key']]);assert bar['x']+bar['width']<=380+1e-8
                            cases.append({'mode':mode,'control':value,'t':t,'raw_dots':len(rawids),'available_estimates':len(ids),**graphs(state,mode,value)})
                            if target in [0,.04,.4]and value in([0,100,200]if mode=='origin'else[10,20,40]):await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value:g}-{target:g}.png')))
                        await c.locator('[data-action=reset]').click()
                static=[]
                for bid in ['intro','principle','speed','compare','error','methodcard','review','wrap','finish']:
                    await page.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),false)}',bid);d=await page.evaluate('P.end')
                    for t in [0,d*.5,d-.2]:
                        await page.evaluate('t=>{P.t=t;evalTo(t)}',t);await page.wait_for_timeout(20);state=await page.locator('#scene').evaluate(STATIC_SNAP);failure={'browser':name,'beat':bid,'t':t,'state':state};comparisons+=bounds(state,(bid,t),1530);static.append({'beat':bid,'t':t})
                    await page.screenshot(path=str(OUT/(name+'-'+bid+'-layout.png')))
                results.append({'browser':name,'passed':True,'states':len(cases),'static_states':len(static),'polygon_text_comparisons':comparisons,'max_graph_relative_error':max(c['max_graph_relative_error']for c in cases),'cases':cases,'static':static,'source_sha256':h,'scope':__doc__});await browser.close()
        assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],r['states'])for r in results])
    except Exception:
        failure.update(exception=traceback.format_exc(),source_sha256=h);(OUT/'layout-failure.json').write_text(json.dumps(failure,ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
