"""Actual SVG geometry, physical plots and all arrow polygons; isolated checks are not classroom evidence."""
import asyncio,hashlib,json,math,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch36_csv_checks import expected,close
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch36-interaction-pilot'
NUMBER=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
def nums(d): return list(map(float,re.findall(NUMBER,d)))
SNAP='''p=>{const inverse=p.getCTM().inverse();const box=e=>{const b=e.getBBox(),m=inverse.multiply(e.getCTM());const a=new DOMPoint(b.x,b.y).matrixTransform(m),z=new DOMPoint(b.x+b.width,b.y+b.height).matrixTransform(m);return{x:Math.min(a.x,z.x),y:Math.min(a.y,z.y),w:Math.abs(z.x-a.x),h:Math.abs(z.y-a.y)}};const visible=e=>{for(let a=e;a&&a!==p.parentElement;a=a.parentElement){let s=getComputedStyle(a);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0)return false}return !!e.getClientRects().length};return{dataset:{...p.dataset},texts:[...p.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,...box(e)})),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d'),dataset:{...e.dataset}})),vectors:[...p.querySelectorAll('[data-vector]')].filter(visible).map(e=>({key:e.dataset.vector,d:e.getAttribute('d'),dataset:{...e.dataset},head:p.querySelector('[data-vector-head="'+e.dataset.vector+'"]').getAttribute('d'),read:p.querySelector('[data-vector-label="'+e.dataset.vector+'"]').textContent})),bars:[...p.querySelectorAll('[data-energy]')].map(e=>({key:e.dataset.energy,x:+e.getAttribute('x'),width:+e.getAttribute('width'),value:+e.dataset.value,scale:+e.dataset.scale,origin:+e.dataset.origin,read:p.querySelector('[data-energy-read="'+e.dataset.energy+'"]').textContent})),particle:{x:+p.querySelector('[data-role=particle]').getAttribute('cx'),y:+p.querySelector('[data-role=particle]').getAttribute('cy')},dots:['v-point','E-point'].map(k=>{const e=p.querySelector('[data-role="'+k+'"]');return{key:k,x:+e.getAttribute('cx'),y:+e.getAttribute('cy')}})}}'''
STATIC_SNAP="""p=>{const inv=p.getCTM().inverse();return{vectors:[],texts:[...p.querySelectorAll('text')].filter(e=>getComputedStyle(e).display!=='none'&&e.getClientRects().length).map(e=>{const b=e.getBBox(),m=inv.multiply(e.getCTM()),a=new DOMPoint(b.x,b.y).matrixTransform(m),z=new DOMPoint(b.x+b.width,b.y+b.height).matrixTransform(m);return{text:e.textContent,x:a.x,y:a.y,w:z.x-a.x,h:z.y-a.y}})}}"""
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
        assert a['x']>=60 and a['x']+a['w']<=limit and a['y']>=0 and a['y']+a['h']<=900,(label,'bounds',a)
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
    n=0;maxabs=0;maxrel=0
    def check(a,b):
        nonlocal n,maxabs,maxrel
        err=abs(a-b);n+=1;maxabs=max(maxabs,err)
        if abs(b)>1e-8:maxrel=max(maxrel,err/abs(b))
        assert err<=max(1e-8,.01*abs(b)),('C3',a,b,err)
    for p in state['plots']:
        q=nums(p['d']);key=p['key'];tend=float(state['dataset']['time']);assert float(p['dataset']['tStart'])==0 and float(p['dataset']['tEnd'])==tend
        if key.startswith('v-t'):
            assert len(q)==4;q=list(zip(q[::2],q[1::2]));a,b=q
            for j in range(65):
                u=j/64;x=a[0]+u*(b[0]-a[0]);y=a[1]+u*(b[1]-a[1]);t=(x-130)/145;check((670-y)/7.5-6,expected(mode,value,max(0,min(2,t)))['v_s'])
            close((a[0]-130)/145,0);close((b[0]-130)/145,tend)
        elif key.startswith('E-t'):
            assert len(q)==6;a,b,c=list(zip(q[::2],q[1::2]));close((a[0]-510)/145,0);close((c[0]-510)/145,tend)
            for j in range(65):
                u=j/64;x=(1-u)**2*a[0]+2*u*(1-u)*b[0]+u*u*c[0];y=(1-u)**2*a[1]+2*u*(1-u)*b[1]+u*u*c[1];t=(x-510)/145;E=(670-y)*180/150+160;check(E,expected(mode,value,max(0,min(2,t)))['E']);assert 160-1e-8<=E<=340+1e-8
        else:raise AssertionError(key)
    return {'graph_comparisons':n,'max_graph_absolute_error':maxabs,'max_graph_relative_error':maxrel}
async def main():
    h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch36-lab.js').read_bytes()).hexdigest();results=[];failure={}
    try:
        async with async_playwright()as pw:
            for name in ['chromium','firefox']:
                browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch36/?beat=1');await page.wait_for_function('typeof C36LAB.drawStage==="function"');cases=[];comparisons=0
                for idx,(mode,values)in enumerate([('force',list(range(21))),('return',[i/4 for i in range(17)])],1):
                    await page.evaluate('i=>{CHAPTER.guardStep=j=>j;seek(i,false)}',idx);card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('隔离绘图验证，不冒充完整学习流程');await card.locator('[data-action=predict]').click()
                    for value in values:
                        await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(20);slider=card.get_by_role('slider',name='回看时间',exact=True)
                        events=await page.evaluate('([mode,v])=>Ch36Lab.createModel(mode,v).events.map(e=>e.t)',[mode,value]);times=sorted(set([i/8 for i in range(17)]+[.123456789,.777777777,1.99999999]+events+[math.nextafter(e,math.inf)for e in events if e<2]))
                        for target in times:
                            raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw)
                            # Exact event buttons restore binary64 identity if native range serializes a neighbor.
                            buttons=card.locator(f'[data-event-time="{target}"]')
                            if target in events and await buttons.count():await buttons.first.click()
                            state=await page.locator('[data-lab=ch36]').evaluate(SNAP);failure={'browser':name,'mode':mode,'control':value,'target':target,'state':state};comparisons+=bounds(state,(mode,value,target));data=state['dataset'];t=float(data['time']);assert abs(t-target)<=32*math.ulp(2.),(t,target);z=expected(mode,value,t)
                            for k in ['s','x','h','v_s','a_s','vx','vy','ax','ay','K0','Ep0','E0','K','Ep','E','deltaK','deltaE','WG','WN','WF','Wnet']:close(float(data[k]),z[k])
                            close(state['particle']['x'],230+6.4*z['s']);close(state['particle']['y'],210+4.8*z['s'])
                            for v in state['vectors']:
                                key=v['key'];
                                if key=='v':
                                    read=v['read'];assert '|v|'in read and 'm/s'in read;close(float(re.search(r'=\s*('+NUMBER+')',read).group(1)),z['speed'])
                                dx=z['vx']if key=='v'else z['ax']if key=='a'else z[key+'_x'];dy=z['vy']if key=='v'else z['ay']if key=='a'else z[key+'_y'];d=v['dataset'];close(float(d['dx']),dx);close(float(d['dy']),dy)
                                if dx==0 and dy==0:assert not v['d']and not v['head'];continue
                                q=nums(v['head']);close(q[0]-float(d['originX']),float(d['scale'])*dx);close(q[1]-float(d['originY']),-float(d['scale'])*dy)
                            for bar in state['bars']:
                                n=z[bar['key']];close(bar['value'],n);close(bar['x'],bar['origin']+min(0,bar['scale']*n));close(bar['width'],abs(bar['scale']*n));assert bar['x']>=250-1e-8 and bar['x']+bar['width']<=600;close(float(bar['read'].split()[0]),n)
                            for dot in state['dots']:
                                x,y=(130+145*t,670-(z['v_s']+6)*7.5)if dot['key']=='v-point'else(510+145*t,670-(z['E']-160)*150/180);close(dot['x'],x);close(dot['y'],y)
                            cases.append({'mode':mode,'control':value,'t':t,**graphs(state,mode,value)})
                            if target in [0,1,2]and value in([0,8,12,14,16,20]if mode=='force'else[0,2,4]):await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value:g}-{target:g}.png')))
                        assert await card.locator('tbody tr').count()==0;await card.locator('[data-action=reset]').click()
                static=[]
                for bid in ['sum','condition','method','applications']:
                    await page.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),false)}',bid);d=await page.evaluate('P.end')
                    for t in [0,d*.5,d-.2]:
                        await page.evaluate('t=>{P.t=t;evalTo(t)}',t);await page.wait_for_timeout(30);state=await page.locator('[data-lab=ch36]').evaluate(SNAP) if await page.locator('[data-lab=ch36]').count() else await page.locator('#scene').evaluate(STATIC_SNAP);failure={'browser':name,'beat':bid,'t':t,'state':state};comparisons+=bounds(state,(bid,t),1530);static.append({'beat':bid,'t':t})
                    await page.screenshot(path=str(OUT/(name+'-'+bid+'-layout.png')))
                results.append({'browser':name,'passed':True,'states':len(cases),'static_states':len(static),'polygon_text_comparisons':comparisons,'max_graph_relative_error':max(c['max_graph_relative_error']for c in cases),'cases':cases,'static':static,'source_sha256':h,'scope':__doc__});await browser.close()
        assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch36-lab.js').read_bytes()).hexdigest();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(x['browser'],x['states'],x['polygon_text_comparisons'])for x in results])
    except Exception:
        failure.update(exception=traceback.format_exc(),source_sha256=h);(OUT/'layout-failure.json').write_text(json.dumps(failure,ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
