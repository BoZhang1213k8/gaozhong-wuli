"""第11课独立只读审计：真实DOM、题干独算、时序与重播证据。"""
import asyncio
import hashlib
import json
import math
import os
import re
from pathlib import Path

for key in list(os.environ):
    if 'proxy' in key.lower():
        os.environ.pop(key, None)
os.environ['NO_PROXY'] = '127.0.0.1,localhost'
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'books/gaozhong-wuli/review'
HTML = ROOT/'site/gaozhong-wuli/ch11/index.html'
NARR = ROOT/'content/gaozhong-wuli/ch11/narration.zh.json'
FILES = sorted(p for p in set([*HTML.parent.rglob('*'), *NARR.parent.rglob('*'), *(ROOT/'site/gaozhong-wuli/lib').glob('*'), ROOT/'site/gaozhong-wuli/index.html', ROOT/'books/gaozhong-wuli/style.json', ROOT/'books/gaozhong-wuli/chapters/ch11.md']) if p.is_file())
def hashes():
    return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in FILES}
GEOM = """()=>{
 const svg=document.querySelector('#scene').ownerSVGElement;
 const cv=(e,x,y)=>{const q=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(svg.getCTM().inverse());return {x:q.x,y:q.y}};
 const op=e=>{let o=1;for(let a=e;a&&a!==svg;a=a.parentElement)o*=Number(getComputedStyle(a).opacity);return o};
 const attrs=e=>Object.fromEntries([...e.attributes].map(a=>[a.name,a.value]));
 const all=s=>[...document.querySelectorAll('#scene '+s)].filter(e=>op(e)>.001);
 return {data:all('[data-physical-t],[data-gauge-a]').map(e=>({...e.dataset})),persons:all('[data-person]').map(e=>({id:e.dataset.person,pos:cv(e,0,0)})),paths:all('path').map(e=>{const d=e.getAttribute('d');return {attrs:attrs(e),start:d?cv(e,e.getPointAtLength(0).x,e.getPointAtLength(0).y):null,end:d?cv(e,e.getPointAtLength(e.getTotalLength()).x,e.getPointAtLength(e.getTotalLength()).y):null}}),rects:all('rect').map(e=>({attrs:attrs(e),bottom:cv(e,+e.getAttribute('x')+(+e.getAttribute('width'))/2,+e.getAttribute('y')+(+e.getAttribute('height'))),center:cv(e,+e.getAttribute('x')+(+e.getAttribute('width'))/2,+e.getAttribute('y')+(+e.getAttribute('height'))/2)})),circles:all('circle').map(e=>({attrs:attrs(e),center:cv(e,+e.getAttribute('cx'),+e.getAttribute('cy'))})),foot:all('[data-foot]').map(e=>cv(e,0,0)),texts:all('text').map(e=>e.textContent)};
}"""
def near(a,b,tol=.001):
    return abs(a-b)<tol

def shafts(dom,color):
    return [p for p in dom['paths'] if p['attrs'].get('stroke')==color and p['attrs'].get('stroke-width')=='5' and p['attrs'].get('fill')!=color and p['start']]

async def main():
    report={'范围':'实读教材64—67页、全HTML/旁白/完整词级缓存、三张关键帧拼图和24运动帧；Chromium真实DOM、两尺寸7题及逐帧重播。未实时听审、未Firefox、未全课性能测试。','SHA前':hashes(),'断言':{},'模型':{},'题目':[],'重播':[],'时序':{},'截图':[],'页面错误':[],'控制台错误':[],'控制台警告':[],'资源失败':[],'P1':[],'非阻断':[]}
    try:
        async with async_playwright() as pw:
            browser=await pw.chromium.launch(headless=True,args=['--no-proxy-server'])
            page=await browser.new_page(viewport={'width':1600,'height':1000})
            page.on('pageerror',lambda e:report['页面错误'].append(str(e)))
            page.on('console',lambda m:report['控制台错误' if m.type=='error' else '控制台警告'].append(m.text) if m.type in ['error','warning'] else None)
            page.on('response',lambda r:report['资源失败'].append({'url':r.url,'status':r.status}) if r.status>=400 else None)
            await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch11/?independent=1',wait_until='networkidle')
            await page.locator('#cover').click()
            await page.evaluate('setPlaying(false)')
            data=await page.evaluate('()=>({timings:TIMINGS,beats:BEATS.map(b=>({id:b.id,title:b.title}))})')
            timings=data['timings']; report['时标']=data
            narr=json.loads(NARR.read_text())['beats']
            cache=json.loads((NARR.parent/'narration.zh.timings.json').read_text())
            normal=lambda s:re.sub(r'\s+','',s)
            report['断言']['14段旁白字幕一致']=all(normal(re.sub(r'\[\[.*?\]\]','',s))==normal(''.join(c[1] for c in timings[b]['cues'])) for b,s in narr.items())
            report['词缓存']={b:{'词数':len(v['words']),'时长':v['dur'],'词时间单调':all(v['words'][i][0]<=v['words'][i+1][0] for i in range(len(v['words'])-1))} for b,v in cache.items()}
            report['标记词级']={b:{m:{'时间':timings[b]['marks'][m],'最近词':min(cache[b]['words'],key=lambda w:abs(w[0]-timings[b]['marks'][m]))} for m in re.findall(r'\[\[(.*?)\]\]',s)} for b,s in narr.items()}
            async def sample(beat,t,shot=False,step=False):
                await page.evaluate("""({beat,t,step})=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===beat),false);P.audio?.pause();if(step)for(let u=0;u<t;u+=1/60)evalTo(u);P.t=t;evalTo(t)}""",dict(beat=beat,t=t,step=step))
                dom=await page.evaluate(GEOM)
                if shot:
                    name=f'ch11-independent-{beat}-{t:.3f}.png'
                    await page.locator('.paused-mark').evaluate("e=>e.style.visibility='hidden'")
                    await page.screenshot(path=str(OUT/name))
                    report['截图'].append(str((OUT/name).relative_to(ROOT)))
                return dom
            # 从F=ma与运动学独立计算，不读取制作端答案或审计结论。
            for beat in ['intro','motion']:
                rows=[]; run=timings[beat]['marks']['run']
                for t in [0,.25,.5,.999,1,1.01,1.2,1.5,2]:
                    dom=await sample(beat,run+4*t,shot=t in [.5,1.2,2])
                    vals=dom['data'][0]; pos={p['id']:p['pos']['x'] for p in dom['persons']}
                    xa=660+60*((-40/40)*t*t/2 if t<1 else -.5-(t-1))
                    xb=840+60*((40/80)*t*t/2 if t<1 else .25+.5*(t-1))
                    force=[float(vals['forceA']),float(vals['forceB'])]
                    arrows=[p for p in dom['paths'] if p['attrs'].get('data-force') and p['attrs'].get('stroke-width')=='5']
                    rows.append({'物理t':t,'DOM':vals,'位置':pos,'独算位置':[xa,xb],'位置正确':near(pos['A'],xa) and near(pos['B'],xb),'力正确':force==([-40,40] if t<1 else [0,0]),'力箭头从同点引出或全清零':all(p['start'] and near(p['start']['x'],750) and near(p['start']['y'],450) for p in arrows) if t<1 else all(not p['attrs'].get('d') for p in arrows),'时钟文字':[s for s in dom['texts'] if s.startswith('t =')],'状态':[s for s in dom['texts'] if any(z in s for z in ['定格','慢放：'])],'双臂':[p for p in dom['paths'] if p['attrs'].get('stroke-width')=='7']})
                initial=await sample(beat,.5)
                report['模型'][beat]={'采样':rows,'初态':initial,'初态零力':float(initial['data'][0]['forceA'])==float(initial['data'][0]['forceB'])==0}
                report['断言'][beat+'同钟动力学及力箭头']=all(r['位置正确'] and r['力正确'] and r['力箭头从同点引出或全清零'] for r in rows)
            run=timings['sensor']['marks']['go']; rows=[]
            for t in [0,.25,.5,1,1.5,1.75,2]:
                dom=await sample('sensor',run+4*t,shot=t in [.5,1,2]); v=dom['data'][0]; F=4*math.sin(math.pi*t/2)**2 if t<2 else 0
                curves=[p for p in dom['paths'] if p['attrs'].get('data-curve')]
                rows.append({'物理t':t,'独算F':F,'DOM':v,'数值正确':near(float(v['forceA']),F) and near(float(v['forceB']),-F),'曲线端点':curves,'端点同钟':all(near(p['end']['x'],290+350*t) and near(p['end']['y'],510-45*(F if p['attrs']['data-curve']=='A-on-B' else -F),.051) for p in curves),'文字':dom['texts']})
            report['模型']['sensor']=rows
            report['断言']['sensor分量与端点独算']=all(r['数值正确'] and r['端点同钟'] for r in rows)
            report['断言']['sensor对象刻度正向说明']=all(s in rows[-1]['文字'] for s in ['甲对乙（乙受力）','乙对甲（甲受力）','统一向右正','非仪器各自正读数','F /N','t /s','-4','-2','0','2','4','0.5','1','1.5'])
            rows=[]
            for t in [0,11.582,13,15,17.2,18.7,18.852,20,21.852,27]:
                dom=await sample('experiment',t,shot=t in [0,17.2,27]); v=dom['data'][0]
                rows.append({'节拍t':t,'DOM':v,'指针':[p for p in dom['paths'] if p['attrs'].get('stroke')=='#c8402f'],'文字':dom['texts']})
            report['模型']['experiment']=rows
            report['断言']['双表非负始终等读数且停稳说明']=all(float(r['DOM']['gaugeA'])==float(r['DOM']['gaugeB'])>=0 for r in rows) and float(rows[-1]['DOM']['gaugeA'])==2 and any(float(r['DOM']['gaugeA'])==4 for r in rows) and any('每次停稳' in s for s in rows[-1]['文字'])
            report['断言']['双表指针读数一致']=all(all(near(p['start']['x'],385+i*350+50*float(r['DOM']['gaugeA'])) for i,p in enumerate(r['指针'])) for r in rows)
            bal=[]
            for t in [1,9,9.4,23]:
                dom=await sample('balance',t,shot=t in [1,23]); bal.append({'t':t,'DOM':dom})
            report['模型']['balance']=bal
            final=bal[-1]['DOM']; r=shafts(final,'#c8402f')[0]; g=shafts(final,'#1f8a5f')[0]
            report['断言']['反作用接触同点反向']=r['start']==g['start']=={'x':650,'y':555} and r['end']['y']<555<g['end']['y']
            dom=await sample('analyze',20,shot=True); block=next(r for r in dom['rects'] if r['attrs'].get('fill')=='#dbe7f5')
            G=shafts(dom,'#2f6fd0')[0]; N=shafts(dom,'#c8402f')[0]; f=shafts(dom,'#1f8a5f')[0]
            report['模型']['analyze']=dom
            report['断言']['斜面单对象三力几何']=len(shafts(dom,'#2f6fd0'))+len(shafts(dom,'#c8402f'))+len(shafts(dom,'#1f8a5f'))==3 and near(block['bottom']['y'],650-.4*(block['bottom']['x']-220)) and N['start']==f['start']==block['bottom'] and near(G['start']['x'],block['center']['x']) and near(G['start']['y'],block['center']['y']) and near(G['end']['x'],G['start']['x']) and G['end']['y']>G['start']['y'] and near((N['end']['x']-N['start']['x'])-.4*(N['end']['y']-N['start']['y']),0,.01) and near((f['end']['y']-f['start']['y'])+.4*(f['end']['x']-f['start']['x']),0,.01)
            rows=[]; air=timings['application']['marks']['air']
            for t in [1,air-.01,air,air+.01,air+.35,air+.7,25]:
                dom=await sample('application',t,shot=t in [1,air+.35,25]); arrows=shafts(dom,'#c8402f')+shafts(dom,'#1f8a5f'); labels=[s for s in dom['texts'] if s in ['地对脚：向前静摩擦','脚对地：向后静摩擦']]
                rows.append({'t':t,'足部':dom['foot'],'箭头':arrows,'标签':labels,'正确':(len(arrows)==2 and len(labels)==2 and all(p['start']=={'x':650,'y':555} for p in arrows)) if t<air else not arrows and not labels})
            report['模型']['application']=rows
            report['断言']['脚离地双箭头与标签同时清零']=all(r['正确'] for r in rows) and rows[-1]['足部'][0]['y']==-90
            # 直接跳转与60fps逐帧走到相同时刻，比较完整可见DOM。
            for beat,times in {'intro':[0,9.171,11.171,13.171,17.171,22], 'experiment':[0,11.582,15.753,18.852,20.5,22], 'sensor':[0,10.893,12.893,14.893,18.893], 'motion':[0,10.536,12.536,14.536,15.336,18.536,32], 'balance':[0,1,9.069,9.4,25], 'analyze':[0,.6,16.11,27], 'application':[0,1,14.374,14.375,14.725,15.075,25], 'wrap':[0,1.8,6.5,10.6,14.5,20]}.items():
                for t in times:
                    direct=await sample(beat,t); stepped=await sample(beat,t,step=True)
                    report['重播'].append({'beat':beat,'t':t,'一致':direct==stepped})
            report['断言']['全部直接seek与逐帧重播一致']=all(r['一致'] for r in report['重播'])
            # 独立答案只由题干推导，选项按实际文字定位。
            answers=[{'beat':'q1','answer':str(-6),'推导':'统一右正，反作用分量为−(+6)=−6 N'}, {'beat':'q2','answer':'物块对桌面的压力','推导':'桌面对物块→交换施受物体→物块对桌面'}, {'beat':'final1','answer':'任何时刻等大反向、共线，作用于不同物体','推导':'第三定律不限静止，两个力无时间先后'}, {'answer':str(12),'推导':'同刻接触力为一对相互作用，大小均12 N'}, {'answer':'小球对地球的引力','推导':'地球对球→球对地球，同为引力'}, {'answer':str(-(-3)),'推导':'同空间右正，反作用分量−(−3)=+3 N'}, {'answer':'重力、斜面对木块的支持力和静摩擦力','推导':'只列木块所受力，排除木块给斜面的压力与摩擦'}]
            for viewport in [{'width':1280,'height':800},{'width':1920,'height':1080}]:
                await page.set_viewport_size(viewport)
                for i,item in enumerate(answers):
                    if 'beat' in item: await sample(item['beat'],0)
                    prompt=await page.locator('#ui .prompt').inner_text(); bounds=await page.locator('#ui .quiz').bounding_box(); options=await page.locator('#ui .opt').all_inner_texts()
                    if options: await page.locator('#ui .opt').filter(has_text=item['answer']).click()
                    else:
                        await page.locator('#ui input').fill(item['answer']); await page.locator('#ui .acts button').first.click()
                    ok=await page.locator('#ui .fb').evaluate("e=>e.classList.contains('ok')")
                    report['题目'].append({'尺寸':viewport,'序号':i+1,'实际题干':prompt,'实际选项':options,'独立答案':item['answer'],'推导':item['推导'],'实际正确反馈':ok,'反馈':await page.locator('#ui .fb').inner_text(),'题卡':bounds,'题卡在视口内':bounds['x']>=0 and bounds['y']>=0 and bounds['x']+bounds['width']<=viewport['width']+1 and bounds['y']+bounds['height']<=viewport['height']+1})
                    if i in [2,3,4,5]: await page.locator('#ui .acts .go').click()
            report['断言']['两尺寸14次答题正确且卡片在视口']=len(report['题目'])==14 and all(r['实际正确反馈'] and r['题卡在视口内'] for r in report['题目'])
            await page.set_viewport_size({'width':1600,'height':1000})
            for beat in ['pair','law','wrap']:
                await sample(beat,timings[beat]['dur'],shot=True)
            # 首次错答不能因改正而追补首次成绩；重启清分。
            await page.evaluate('restart();setPlaying(false)')
            await sample('q1',0)
            await page.locator('#ui input').fill('6')
            await page.locator('#ui .acts button').first.click()
            wrong=await page.locator('#ui .fb').evaluate("e=>e.classList.contains('no')")
            await page.locator('#ui input').fill('-6')
            await page.locator('#ui .acts button').first.click()
            retry=await page.locator('#ui .fb').evaluate("e=>e.classList.contains('ok')")
            score=await page.evaluate('SCORE')
            await page.evaluate('restart();setPlaying(false)')
            reset=await page.evaluate('SCORE')
            report['答题回归']={'错答反馈':wrong,'改正反馈':retry,'改正后首次成绩':score,'重启成绩':reset}
            report['断言']['首次错答保留且重启清分']=wrong and retry and score['c-sign']['right']==0 and reset=={}
            # 采集真正描述动作的词，不仅检查mark是否存在。
            for beat,terms in {'intro':['分开','以后','不再'], 'experiment':['停稳','四','减小','二'], 'motion':['第一','秒','分离','归零','匀速'], 'application':['离开','同时','消失'], 'sensor':['上方','下方','镜像'], 'balance':['现在','换图']}.items():
                report['时序'][beat]=[w for w in cache[beat]['words'] if any(s in w[1] for s in terms)]
            report['人工时序判读']={'intro':'run9.171起慢放，13.171物理t=1双力归零；词“分开以后”13.903，画面提前约0.732秒，属于已说明的慢放过程，无反向矛盾。','experiment':'11.582起分次停稳模拟，17.078起4N平台，词“四牛”17.717；18.852起减小，20.852起2N平台，词“二”19.605先说目标值；读数平台与调节省略的说明充分，非动态跳变解释。','sensor':'10.893—18.893描出0—2秒模拟；上方/下方13.520/15.536时两路均可见，镜像22.334时完整镜像已完成。','motion':'10.536—18.536以4倍慢放演示，14.536物理t=1力清零；分离15.536/归零17.054/匀速17.997均处于真实零力匀速阶段，第一秒12.270处仍接触。29.898末态说明与画面一致。','application':'14.375开始抬脚并同时隐藏两力与标签；离开14.847时脚已上移，消失17.232时脚离地且没有残留。','balance':'9.069换图起、9.269完成；现在9.069/换图9.426对应转换；两图分别同物体平衡和不同物体相互作用。','边界':'这是旁白全文/词级缓存与DOM时刻对照，不是实际扬声器实时听审。'}
            report['人工画面复核']={'已实看':'三张全课关键帧拼图、24动作帧拼图，以及独立斜面20s、互推12.536s、sensor14.893s、脚离地14.725s、双表17.2s、平衡1s截图。','结论':'浅色板书和对象标注明确，关键箭头不穿文字，接触面几何与力对归属一致；没有发现本轮P1或必须返修问题。'}
            report['非阻断']=[{'主题':'叙述与动作并非逐词同帧','证据':'intro分离画面比“分开以后”早约0.732s，motion比“分离”早约1.000s，详见人工时序判读。','裁决':'慢放提示和统一物理时钟已明确；动作发生后才叙述分离，不构成物理反向或错误末态，不要求返修。'},{'主题':'互推结束点接触几何','证据':'t=1两手端点仍同点，随后物理0.2s逐步收臂分开；此时力已同时归零。','裁决':'无接触压力时允许刚分离瞬间同点；后续双手间距增长，速度与力连续阶段定义明确，不作为阻断。'}]
            report['断言']['无expect标签']='rel="expect"' not in HTML.read_text() and "rel='expect'" not in HTML.read_text()
            await sample('finish',0);report['完成卡']=await page.locator('#ui').inner_text()
            report['断言']['页面控制台及资源均无报错']=not any(report[k] for k in ['页面错误','控制台错误','控制台警告','资源失败'])
            await browser.close()
    except Exception as e:
        report['异常']=repr(e)
        raise
    finally:
        report['SHA后']=hashes();report['冻结SHA全不变']=report['SHA前']==report['SHA后']
        report['失败断言']=[k for k,v in report['断言'].items() if not v]
        report['结论']='独立终验已测范围通过；无P1。未实时听审、Firefox或全课性能测试，不作全平台保证。' if '异常' not in report and not report['失败断言'] and report['冻结SHA全不变'] else '存在异常、失败断言或冻结变化，不能作为通过证据'
        (OUT/'ch11-independent-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
        print(json.dumps({'异常':report.get('异常'),'断言':report['断言'],'冻结SHA全不变':report['冻结SHA全不变'],'证据':str(OUT/'ch11-independent-audit.json')},ensure_ascii=False))

if __name__=='__main__':
    asyncio.run(main())
