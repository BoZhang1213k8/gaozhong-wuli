"""ch10独立只读验收：实测DOM、时标、七题与确定性重播，保留证据。"""
import asyncio
import hashlib
import json
import math
import os
from pathlib import Path
import re

for key in list(os.environ):
    if 'proxy' in key.lower():
        os.environ.pop(key, None)
os.environ['NO_PROXY'] = '127.0.0.1,localhost'

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review'
HTML = ROOT / 'site/gaozhong-wuli/ch10/index.html'
NARR = ROOT / 'content/gaozhong-wuli/ch10/narration.zh.json'
REPORT = OUT / 'ch10-independent-audit.json'
FROZEN = sorted(set(list(HTML.parent.rglob('*')) + list(NARR.parent.rglob('*')) + list((ROOT/'site/gaozhong-wuli/lib').glob('*')) + [ROOT/'site/gaozhong-wuli/index.html', ROOT/'books/gaozhong-wuli/style.json',ROOT/'books/gaozhong-wuli/chapters/ch10.md']))
FROZEN = [p for p in FROZEN if p.is_file()]

def hashes():
    return {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest() for p in FROZEN}

GEOMETRY = """() => {
 const svg=document.querySelector('#scene').ownerSVGElement;
 const cv=(e,x,y)=>{const q=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(svg.getCTM().inverse());return {x:q.x,y:q.y}};
 const attrs=e=>Object.fromEntries([...e.attributes].map(a=>[a.name,a.value]));
 const opacity=e=>{let o=1;for(let p=e;p&&p!==svg;p=p.parentElement)o*=Number(getComputedStyle(p).opacity);return o};
 const all=s=>[...document.querySelectorAll('#scene '+s)].filter(e=>opacity(e)>.001);
 return {paths:all('path').filter(e=>e.getAttribute('d')).map(e=>({attrs:attrs(e),start:cv(e,e.getPointAtLength(0).x,e.getPointAtLength(0).y),end:cv(e,e.getPointAtLength(e.getTotalLength()).x,e.getPointAtLength(e.getTotalLength()).y)})),rects:all('rect').map(e=>({attrs:attrs(e),top:cv(e,+e.getAttribute('x'),+e.getAttribute('y')),bottom:cv(e,+e.getAttribute('x')+(+e.getAttribute('width'))/2,+e.getAttribute('y')+(+e.getAttribute('height')))})),circles:all('circle').map(e=>({attrs:attrs(e),center:cv(e,+e.getAttribute('cx'),+e.getAttribute('cy'))})),texts:all('text').map(e=>({text:e.textContent,opacity:opacity(e)}))};
}"""

async def main():
    report = {'范围':'独立阅读教材书页60—63、全HTML/旁白/时标、12关键帧和运动拼图；Chromium两尺寸DOM/七题/重播。未实时听审，未Firefox，未全课性能测试。','SHA256前':hashes(),'检查':{},'DOM':{},'七题':[],'截图':[],'页面错误':[],'控制台错误':[],'失败请求':[],'新阻断':[],'P2非阻断':[]}
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(headless=True,args=['--no-proxy-server'])
            page = await browser.new_page(viewport={'width':1600,'height':1000},device_scale_factor=1)
            page.on('pageerror',lambda e:report['页面错误'].append(str(e)))
            page.on('console',lambda m:report['控制台错误'].append(m.text) if m.type=='error' else None)
            page.on('response',lambda r:report['失败请求'].append({'url':r.url,'status':r.status}) if r.status>=400 else None)
            await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch10/?independent-audit=1',wait_until='networkidle')
            await page.wait_for_function("typeof BEATS !== 'undefined' && typeof TIMINGS !== 'undefined'")
            await page.locator('#cover').click()
            await page.evaluate('P.playing=false;P.audio?.pause()')
            data = await page.evaluate('()=>({timings:TIMINGS,beats:BEATS.map(b=>({id:b.id,title:b.title}))})')
            report['时标']=data
            narr = json.loads(NARR.read_text())['beats']
            cache=json.loads((NARR.parent/'narration.zh.timings.json').read_text())
            normal=lambda text:re.sub(r'\s+','',text)
            report['检查']['旁白字幕全文一致']={key:normal(re.sub(r'\[\[.*?\]\]','',text))==normal(''.join(c[1] for c in data['timings'][key]['cues'])) for key,text in narr.items()}
            report['检查']['mark完整且有对应词级时间']={key:{mark:{'时间':data['timings'][key]['marks'].get(mark),'在音频内':0<=data['timings'][key]['marks'].get(mark,-1)<=data['timings'][key]['dur'],'最近词':min(cache[key]['words'],key=lambda w:abs(w[0]-data['timings'][key]['marks'].get(mark,-1)))} for mark in re.findall(r'\[\[(.*?)\]\]',text)} for key,text in narr.items()}
            report['检查']['代码mark全部存在']={f'{beat}:{mark}':mark in data['timings'][beat]['marks'] for beat,body in re.findall(r"\['(\w+)','[^']*',\(m,D\)=>\{(.*?)(?=\n\s*\[')",HTML.read_text(),re.S) for mark in re.findall(r"m\('([^']+)'",body) if not mark.startswith('w')}
            async def sample(beat,time,shot=None,incremental=False):
                await page.evaluate("""({beat,time,incremental})=>{P.playing=false;seek(BEATS.findIndex(b=>b.id===beat),false);P.audio?.pause();if(incremental){for(let t=0;t<time;t+=1/60)evalTo(t)}P.t=time;evalTo(time)}""",dict(beat=beat,time=time,incremental=incremental))
                result=await page.evaluate(GEOMETRY)
                if shot:
                    name=f'ch10-independent-round2-{shot}.png'
                    await page.locator('.paused-mark').evaluate("e=>e.style.visibility='hidden'")
                    await page.screenshot(path=str(OUT/name))
                    report['截图'].append(str((OUT/name).relative_to(ROOT)))
                return result
            def block(dom):
                return next(r for r in dom['rects'] if r['attrs'].get('fill')=='#dae5f1')
            def shafts(dom,color):
                return [p for p in dom['paths'] if p['attrs'].get('stroke')==color and p['attrs'].get('fill')!=color and p['attrs'].get('stroke-width')=='5']
            def tip(dom,color):
                return [p for p in dom['paths'] if p['attrs'].get('fill')==color][0]['start']
            def text(dom):
                return [t['text'] for t in dom['texts']]
            for beat in [b['id'] for b in data['beats'] if b['id'] not in ['q1','q2','final1','finish']]:
                dom=await sample(beat,data['timings'][beat]['dur'])
                report['DOM'][beat]=dom
            sliding=[]
            sm=data['timings']['sliding']['marks']['run']
            sd=data['timings']['sliding']['dur']-sm-.3
            for q in [0,.25,.5,.75,1]:
                dom=await sample('sliding',sm+sd*q,'sliding' if q==.5 else None)
                b=block(dom)
                red,green=shafts(dom,'#c8402f')[0],shafts(dom,'#1f8a5f')[0]
                rt,gt=tip(dom,'#c8402f'),tip(dom,'#1f8a5f')
                sliding.append({'q':q,'块底':b['bottom'],'独算块中心x':360+450*q,'两力全长px':[rt['x']-red['start']['x'],green['start']['x']-gt['x']],'摩擦起点在接触面':abs(green['start']['y']-b['bottom']['y'])<1e-6,'水平位移符合匀速':abs(b['bottom']['x']-(360+450*q))<1e-6})
            report['检查']['滑动匀速水平平衡']=sliding
            st=[]
            st0=data['timings']['static']['marks']['run']
            std=data['timings']['static']['dur']-st0-.4
            for q in [0,.01,.05,.25,.5,.75,1]:
                dom=await sample('static',st0+std*q,'static-critical' if q==1 else None)
                b=block(dom);red=shafts(dom,'#c8402f');green=shafts(dom,'#1f8a5f')
                r={'q':q,'独算F及f':6*q,'块底':b['bottom'],'数值文本':[t for t in text(dom) if t.startswith('推力 =')],'木块位置恒定':abs(b['bottom']['x']-650)<1e-6,'两力均存在':bool(red and green)}
                if red and green:
                    r['两力全长px']=[tip(dom,'#c8402f')['x']-red[0]['start']['x'],green[0]['start']['x']-tip(dom,'#1f8a5f')['x']]
                    r['独算25px每N']=all(abs(L-150*q)<1e-6 for L in r['两力全长px'])
                st.append(r)
            report['检查']['静摩擦按需到临界']=st
            formula=await sample('formula',24,'formula')
            blue=shafts(formula,'#2f6fd0')[0]; b=block(formula)
            report['检查']['正压力与按压']={'支持力起点':blue['start'],'接触点':b['bottom'],'支持力从接触点垂直向上':blue['start']==b['bottom'] and blue['end']['y']<blue['start']['y'],'基准独算N':2*10,'基准独算f':.2*2*10,'向下6N独算N':2*10+6,'向下6N独算f':.2*(2*10+6),'example实际文字':text(report['DOM']['example'])}
            belt=[]
            bt0=data['timings']['belt']['marks']['run']
            for q in [0,.125,.25,.5,.75,1]:
                dom=await sample('belt',bt0+7*q,'belt-end' if q==1 else None)
                b=block(dom);t=.8*q;g=shafts(dom,'#1f8a5f')[0]
                marks=[p for p in dom['paths'] if p['attrs'].get('d')=='M0 0l28 0']
                row={'q':q,'物理t':t,'块底':b['bottom'],'独算x米':t+t*t,'独算v':1+2*t,'独算a':4/2,'独算相对速度':1+2*t-3,'实际时钟':[s for s in text(dom) if s.startswith('t =')],'实际带纹x':[p['start']['x'] for p in marks],'带纹同钟300px每秒':all(abs(p['start']['x']-(210+(i*80+300*t)%880))<1e-6 for i,p in enumerate(marks)),'块位移符合x=v0t+at²/2':abs(b['bottom']['x']-(360+100*(t+t*t)))<1e-6,'摩擦右且从接触点起':g['start']==b['bottom'] and g['end']['x']>g['start']['x']}
                belt.append(row)
            report['检查']['传送带同物理时钟']=belt
            replay=[]
            for beat,ts in {'sliding':[0,sm,sm+sd*.5,sm+sd], 'static':[0,st0,st0+std/2,st0+std,data['timings']['static']['dur']], 'belt':[0,bt0,bt0+3.5,bt0+7,bt0+7.2,data['timings']['belt']['dur']], 'measure':[0,14.605,15.205,16], 'wrap':[0,2.105,4.809,10.013,15.408,22.488]}.items():
                for t in ts:
                    direct=await sample(beat,t)
                    step=await sample(beat,t,incremental=True)
                    replay.append({'beat':beat,'t':t,'直接seek与60fps逐帧结果一致':direct==step})
            report['检查']['确定性重播']=replay
            report['检查']['实验图像']={'画面文字':text(report['DOM']['measure']),'实际数据点':[c['center'] for c in report['DOM']['measure']['circles']],'独算数据':[{'N':n,'f':.2*n,'x':300+20*n,'y':740-48*.2*n} for n in [10,20,30]],'不混F-t/f-t':'实际为f-N模拟数据图；无起滑后定量F-t曲线；旁白明确不把起滑峰值当匀速读数。'}
            # 答案由题干物理独立推导，不从data-ans或choice索引读取。
            answers=[{'beat':'q1','answer':str(.2*30),'derive':'f=μN=.2×30=6 N'}, {'beat':'q2','answer':'3','derive':'仍静止，水平平衡f=F=3 N<6 N'}, {'beat':'final1','answer':str(.2*2*10),'derive':'N=mg=20 N，f=.2×20=4 N'}, {'answer':'向右','derive':'v块相对带=1-3=-2 m/s，摩擦向右'}, {'answer':'5','derive':'仍静止，f=F=5 N，方向左，不取6 N'}, {'answer':str(5/25),'derive':'μ=f/N=5/25=.2，无单位'}, {'answer':'静摩擦按需要调整，但有上限','derive':'静摩擦由约束需要决定且不超过最大值'}]
            for viewport in [{'width':1280,'height':800},{'width':1920,'height':1080}]:
                await page.set_viewport_size(viewport)
                for i,item in enumerate(answers):
                    if 'beat' in item:
                        await sample(item['beat'],0)
                    prompt=await page.locator('#ui .prompt').inner_text()
                    bounds=await page.locator('#ui .quiz').bounding_box()
                    options=await page.locator('#ui .opt').all_inner_texts()
                    if options:
                        await page.locator('#ui .opt').filter(has_text=item['answer']).click()
                    else:
                        await page.locator('#ui input').fill(item['answer'])
                        await page.locator('#ui .acts button').first.click()
                    ok=await page.locator('#ui .fb').evaluate("e=>e.classList.contains('ok')")
                    report['七题'].append({'尺寸':viewport,'序号':i+1,'实际题干':prompt,'实际选项':options,'独立答案':item['answer'],'独立推导':item['derive'],'实际正确反馈':ok,'反馈':await page.locator('#ui .fb').inner_text(),'题卡边界':bounds})
                    if i in [2,3,4,5]:
                        await page.locator('#ui .acts .go').click()
            await page.set_viewport_size({'width':1600,'height':1000})
            semantic=[]
            for beat,times in {'sliding':[.5,sm-.1,sm,sm+.2,sm+2,24.655,data['timings']['sliding']['dur']-.5,data['timings']['sliding']['dur']], 'static':[0,st0,.5,7.054,17.168,st0+std,data['timings']['static']['dur']], 'belt':[.5,8.240,bt0-.1,bt0,bt0+.2,bt0+3.5,bt0+7,bt0+7.2,23.533,data['timings']['belt']['dur']]}.items():
                rows=[]
                for t in times:
                    dom=await sample(beat,t,f'{beat}-semantic-{t:.3f}' if t in [.5,7.054,8.240,bt0+3.5,bt0+7.2] else None)
                    rows.append({'t':t,'块底':block(dom)['bottom'],'水平力箭头数':len(shafts(dom,'#c8402f'))+len(shafts(dom,'#1f8a5f')),'数值文字':[s for s in text(dom) if s.startswith(('推力 =','t ='))],'状态标注':[s for s in text(dom) if any(w in s for w in ['初态','慢放演示','末态定格','达到 6 N'])],'带纹x':[p['start']['x'] for p in dom['paths'] if p['attrs'].get('d')=='M0 0l28 0']})
                semantic.append({'beat':beat,'实际采样':rows})
            report['检查']['描述动作时刻与DOM']=semantic
            await sample('finish',0)
            report['检查']['finish实际内容']=await page.locator('#ui').inner_text()
            ids=[b['id'] for b in data['beats']]
            order_ok=ids.index('q1')+1==ids.index('measure') and ids.index('measure')+1==ids.index('static')
            report['教材核对']={'教材页':'首轮直接查看官方page-0064—0067，书页60—63；本轮不重复抽取教材','实际顺序':ids,'顺序已闭环':order_ok,'未展开':'流体及教材传感器F-t细节未作完整模拟，不外推为已验证。'}
            sem={s['beat']:s['实际采样'] for s in semantic}
            srows=sem['sliding']; brows=sem['belt']; strows=sem['static']
            report['返修闭环断言']={
                'sliding在图中cue起匀速且连续到D减0.3':all(r['水平位移符合匀速'] for r in sliding) and srows[4]['块底']['x']>srows[3]['块底']['x'] and srows[-2]['块底']['x']>srows[5]['块底']['x'],
                'sliding前段明确初态示意':'运动初态示意' in srows[0]['状态标注'],
                'static从首句开始按需增力且末6N':strows[3]['数值文字']!=strows[1]['数值文字'] and all(r['木块位置恒定'] for r in st) and all(r.get('独算25px每N',True) for r in st) and '推力 = 6.0 N；静摩擦 = 6.0 N' in strows[-1]['数值文字'],
                'belt初态定格有准确状态标注':'初态定格：速度 / 受力分析' in brows[0]['状态标注'] and brows[0]['块底']['x']==360,
                'belt中段慢放标注且同物理时钟':'慢放演示：7 s 演示 0.8 s' in brows[5]['状态标注'] and all(r['带纹同钟300px每秒'] and r['块位移符合x=v0t+at²/2'] for r in belt),
                'belt末态定格后位置不变且标注存在':all(r['块底']['x']==504 and '末态定格（t = 0.80 s）' in r['状态标注'] for r in brows[-3:]),
                'measure已移q1后static前':order_ok,
                '七题两尺寸14题全部正确':len(report['七题'])==14 and all(q['实际正确反馈'] for q in report['七题']),
                '全部采样重播一致':all(r['直接seek与60fps逐帧结果一致'] for r in replay),
                '14段旁白字幕一致':all(report['检查']['旁白字幕全文一致'].values()),
                'mark均在音频内且词时误差小于0.001s':all(m['在音频内'] and abs(m['时间']-m['最近词'][0])<.001 for marks in report['检查']['mark完整且有对应词级时间'].values() for m in marks.values())
            }
            report['人工画面复核']={'已查看':'修后ch10-sheet-1/2/3.jpg共12帧及ch10/repaired-motion.jpg；另本轮独立截图','结论':'修后初态/演示/末态状态区分明确，未见返修引入的文字遮挡、接触几何或定量模型问题；初态带纹未初始化如P2记录，不隐藏残留。','fixed':['P1滑动描述先于动作：run与图中cue12.691对齐，450px匀速持续至D-.3，不在旧run处重置。','P1静摩擦前段非零推力描述但F0：旁白改从零缓增，run.101开始持续至D-.4，末态临界6N。','P1传送带无标注定格：旁白和画面均标初态分析、run12.347慢放、19.347之后末态定格。','教材顺序：measure现位于q1后static前。','定义限定：新增粗糙接触面及非零μ上下文。']}
            report['新阻断']=[]
            report['P2非阻断']=[{'主题':'极小非零力箭头被共用6px阈值隐藏，沿用首轮非阻断裁决','当前区间':[st0,st0+.04*std],'证据':'F<.24N时数值非零但两支箭头一起隐藏；数值/平衡正确，不改共用库。'},{'主题':'传送带初态纹理未初始化，run时才进入带面','位置':'belt .5/8.24/12.247s，index.html:18','证据':{'初态纹理初始化正确':brows[0]['带纹x']==[210+80*i for i in range(11)],'初态纹理x':brows[0]['带纹x'],'run瞬间纹理x':brows[3]['带纹x']},'影响':'初态定格时纹理在SVG左上角(0,0)叠为一小段，到run跳入带面；状态/速度/位移/方向模型正确，不恢复P1声画同步阻断。','最小建议':'仅本章创建marks后按x210+80i,y580初始化一次，不改共用库，不改变物理时钟。'}]
            failed=[name for name,ok in report['返修闭环断言'].items() if not ok]
            report['复验结论']='返修闭环与已测回归通过；非全平台/实时听审认证' if not failed else '复验未通过：'+','.join(failed)
            await browser.close()
    except Exception as exc:
        report['审计运行异常']=repr(exc)
        raise
    finally:
        report['SHA256后']=hashes()
        report['只读文件SHA全部不变']=report['SHA256前']==report['SHA256后']
        # 这是原始独立证据，绝不因运行结束自动授予课程通过状态。
        report['审计状态']=report.get('复验结论','运行未完成，不得作为通过报告')
        if report.get('审计运行异常') or not report['只读文件SHA全部不变']:
            report['审计状态']='复验异常或冻结文件变化，不得作为通过报告'
        REPORT.write_text(json.dumps(report,ensure_ascii=False,indent=2))
        print(json.dumps({'证据':str(REPORT),'七题实际正确数':sum(q['实际正确反馈'] for q in report['七题']),'重播一致数':sum(r['直接seek与60fps逐帧结果一致'] for r in report['检查'].get('确定性重播',[])),'SHA不变':report['只读文件SHA全部不变'],'页面错误':report['页面错误'],'异常':report.get('审计运行异常')},ensure_ascii=False))

if __name__=='__main__':
    asyncio.run(main())
