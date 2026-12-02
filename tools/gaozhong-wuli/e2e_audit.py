"""Physics lesson regression. BROWSERS and CHAPTERS optionally select subsets."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = "http://127.0.0.1:8765/gaozhong-wuli/"
SPEC = importlib.util.spec_from_file_location("lesson_template", str(Path.home() / '.workbuddy/skills/papermorph/assets/templates/e2e.py'))
# Reuse the template's JS constants without executing its asyncio.run(main()).
SOURCE = Path(SPEC.origin).read_text().split("async def main():")[0]
ENV = {"__name__": "template_constants"}
exec(SOURCE, ENV)
ANSWERS = {
    "ch01": {"q1": ["1"], "q2": ["3"], "final1": ["2", "2", "3", "2"]},
    "ch02": {"q1": ["=2,4"], "q2": ["2"], "final1": ["3", "1", "2", "=5", "2"]},
    "ch03": {"q1": ["=8.3"], "q2": ["2"], "final1": ["=15", "=20", "2", "1", "=4.8"]},
    "ch04": {"q1": ["=5"], "q2": ["2"], "final1": ["=2", "3", "2", "2", "=2"]},
    "ch05": {"q1": ["=0.1"], "q2": ["2"], "final1": ["=0.02", "=0.4", "2", "1", "=2"]},
    "ch06": {"q1": ["=8"], "q2": ["2"], "final1": ["=6", "=9", "1", "=0", "=2"]},
    "ch07": {"q1": ["=24"], "q2": ["=6"], "final1": ["=9", "=10", "=8", "=24", "2"]},
    "ch08": {"q1": ["1"], "q2": ["=15"], "final1": ["=30", "=45", "3", "=20", "=25"]},
    "ch09": {"q1": ["=8"], "q2": ["=4"], "final1": ["2", "3", "=4", "=200", "3"]},
    "ch10": {"q1": ["=6"], "q2": ["=3"], "final1": ["=4", "2", "=5", "=0.2", "3"]},
    "ch11": {"q1": ["=-6"], "q2": ["2"], "final1": ["3", "=12", "1", "=3", "3"]},
    "ch12": {"q1": ["=5"], "q2": ["2"], "final1": ["=5,11", "2", "=10", "=6,8", "=10"]},
    "ch13": {"q1": ["2"], "q2": ["2"], "final1": ["2", "=10", "=30,18", "=40,30", "=2"]},
    "ch14": {"q1": ["2"], "q2": ["2"], "final1": ["=12,4", "3", "2", "3", "2"]},
    "ch15": {"q1": ["2"], "q2": ["2"], "final1": ["=0.1,1", "2", "=2.5", "2", "2"]},
    "ch16": {"q1": ["2"], "q2": ["2"], "final1": ["=9,3", "=1200", "=1", "=4", "2"]},
    "ch17": {"q1": ["2"], "q2": ["2"], "final1": ["=0.8,2", "=3000,25", "3", "2", "2"]},
    "ch18": {"q1": ["2"], "q2": ["2"], "final1": ["=10,5,10", "=4,16", "=8,13", "=20,40", "2"]},
    "ch19": {"q1": ["2"], "q2": ["2"], "final1": ["=690", "=-1,-3", "=0,1500", "=50,2", "2"]},
}

async def answer(pg, step, wrong=False):
    if step.startswith("="):
        for j, value in enumerate(step[1:].split(",")):
            await pg.locator(".card input.box").nth(j).fill("999" if wrong else value)
        await pg.keyboard.press("Enter")
    else:
        idx = (int(step) % await pg.locator(".card.quiz .opt").count()) if wrong else int(step) - 1
        await pg.locator(".card.quiz .opt").nth(idx).click()

async def main():
    result = []
    async with async_playwright() as pw:
        for browser_name in os.environ.get("BROWSERS", "chromium,firefox").split(","):
            browser = await (pw.firefox.launch(firefox_user_prefs={"media.autoplay.default": 0}) if browser_name == "firefox" else pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"]))
            selected = os.environ.get('CHAPTERS', ','.join(ANSWERS)).split(',')
            for ch in selected:
                groups = ANSWERS[ch]
                page = await browser.new_page(viewport={"width": 1440, "height": 900})
                page.set_default_timeout(15000)
                errors, missing, layout, replay = [], [], [], []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("response", lambda r: missing.append(r.url) if r.status >= 400 and not r.url.endswith("favicon.ico") else None)
                await page.goto(BASE + ch + "/", wait_until="domcontentloaded")
                await page.locator("#bPlay").click()
                await page.wait_for_timeout(1200)
                assert await page.evaluate("P.playing && P.t > .2"), (ch, "playback")
                await page.locator("#bPlay").click()
                ids = await page.evaluate("BEATS.map(b => b.id)")
                asks = await page.evaluate("BEATS.map(b => !!b.ask)")
                for i, bid in enumerate(ids):
                    if asks[i]: continue
                    await page.evaluate("i => seek(i, false)", i)
                    duration = await page.evaluate("P.end")
                    # Direct seeking must equal sequential evaluation at the same frame.
                    for t in [round(duration * .55, 2), round(duration - .3, 2)]:
                        same = await page.evaluate(ENV["SAME_FRAME"], [i, t])
                        replay.append({"beat": bid, "t": t, "same": same})
                        assert same, (ch, bid, t, 'replay mismatch')
                for vw, vh in [(1280, 800), (1920, 1080)]:
                    await page.set_viewport_size({"width": vw, "height": vh})
                    for bid, steps in groups.items():
                        await page.evaluate("i => seek(i, false)", ids.index(bid))
                        for step in steps:
                            await page.locator('.card.quiz').evaluate("el => Promise.all(el.getAnimations().map(a => a.finished))")
                            await page.evaluate("() => document.fonts.ready")
                            metric = await page.evaluate(ENV["CARD"])
                            assert metric["ok"] and metric["bottom"] <= 901 and metric['promptW'] > 400 and metric['lines'] <= 4.1, (ch, bid, vw, metric)
                            layout.append({"beat": bid, "width": vw, **metric})
                            await answer(page, step)
                            assert await page.locator(".card .fb.ok").count() == 1, (ch, bid, step)
                            await page.keyboard.press("Enter")
                assert await page.evaluate("BEATS[P.i].id === 'finish'"), (ch, "finish")
                assert await page.locator(".card.fin").count() == 1
                n = int(ch[2:])
                section_sizes = [4, 4, 5, 6, 4, 4, 5, 5, 4, 5, 5, 4, 5]
                offset = 0
                for chapter_number, size in enumerate(section_sizes, 1):
                    if n <= offset + size:
                        label = '第 %d.%d 节' % (chapter_number, n - offset)
                        break
                    offset += size
                else:
                    raise AssertionError(('invalid lesson number', n))
                if n < max(int(k[2:]) for k in ANSWERS):
                    assert await page.evaluate('CHAPTER.next') == '../ch%02d/' % (n + 1)
                assert await page.locator('#coverK').inner_text() == label
                if ch == 'ch18':
                    assert groups == {'q1':['2'],'q2':['2'],'final1':['=10,5,10','=4,16','=8,13','=20,40','2']}
                    for bid,limit in [('stop',3),('change',5)]:
                        for t in [0,.5,.99,1,1.01,2,3,4,5]:
                            if t>limit: continue
                            row=await page.evaluate('''([bid,t,limit])=>{seek(BEATS.findIndex(b=>b.id===bid),false);const tm=TIMINGS[bid];P.t=bid==='change'?(t<=1?tm.marks.start+t*(tm.marks.enter-tm.marks.start):tm.marks.enter+(t-1)/4*(tm.marks.end-tm.marks.enter)):tm.marks.go+t/limit*(tm.dur-tm.marks.go-.4);evalTo(P.t);const r=scene.lastElementChild,g=r.querySelector('[data-block]'),v=new DOMPoint(0,0).matrixTransform(g.getCTM()).matrixTransform(r.getCTM().inverse());return {x:v.x,y:v.y,text:r.textContent};}''',[bid,t,limit])
                            s=6*t-t*t if bid=='stop' or t<=1 else 5+4*(t-1)-.5*(t-1)**2
                            v=6-2*t if bid=='stop' or t<=1 else 5-t
                            assert abs(row['x']-(250+50*s))<1e-4 and abs(row['y']-450)<1e-4,(ch,bid,'真实CTM连续位置',t,row)
                            assert 't = %.2f s；x = %.2f m；v = %.2f m/s'%(t,s,v) in row['text'],(ch,bid,'物理同钟',t,row)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch17':
                    assert groups == {'q1':['2'],'q2':['2'],'final1':['=0.8,2','=3000,25','3','2','2']}
                    for bid,marker,selector,before,after in [('intro','swap','[data-state-text="rod-length"]','120 cm','1.20 m'),('convert','convert','[data-state-text="mass-conversion"]','m = 600 g','m = 600 g = 0.600 kg')]:
                        for dt,expected in [(-.01,before),(.02,after)]:
                            shown=await page.evaluate('''([bid,marker,selector,dt])=>{seek(BEATS.findIndex(b=>b.id===bid),false);P.t=TIMINGS[bid].marks[marker]+dt;evalTo(P.t);return scene.querySelector(selector).textContent;}''',[bid,marker,selector,dt])
                            assert shown==expected,(ch,'数值单位原子切换',bid,dt,shown)
                    for q in [0,.1,.25,.5,.75,1]:
                        sample=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='motion'),false);P.t=TIMINGS.motion.marks.go+q*(TIMINGS.motion.dur-TIMINGS.motion.marks.go-.4);evalTo(P.t);const g=scene.querySelector('[data-block]');return {x:g.getCTM().e,y:g.getCTM().f,text:scene.textContent};}''',q)
                        t=4*q
                        assert abs(sample['x']-(280+45*t*t))<1e-4 and abs(sample['y']-500)<1e-6,(ch,'实际DOM二次位移',q,sample)
                        assert 't = %.2f s；v = %.2f m/s；x = %.2f m' % (t,3*t,1.5*t*t) in sample['text'],(ch,'数值单位同钟',q,sample)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                # Numeric readouts must follow physical time, including the stopped branch.
                if ch == 'ch06':
                    for bid, marker, seconds, expected in [('model', 'run', 8, 'v = 10.0 m/s'), ('brake', 'calc', 9, 'v = 0.0 m/s')]:
                        await page.evaluate('([bid, marker, seconds]) => { const i = BEATS.findIndex(b => b.id === bid); seek(i, false); P.t = Math.min(P.end - .1, TIMINGS[bid].marks[marker] + seconds); evalTo(P.t); }', [bid, marker, seconds])
                        assert expected in await page.locator('#scene').text_content(), (ch, bid, 'numeric endpoint')
                    for bid, marker, physical_end, animation_seconds in [('model', 'run', 4, 8), ('brake', 'calc', 6, 9)]:
                        for physical_t in [0, .5, 1, 2, 3, 4, 5, 6]:
                            if physical_t > physical_end: continue
                            await page.evaluate('([bid, marker, t]) => { seek(BEATS.findIndex(b => b.id === bid), false); P.t = TIMINGS[bid].marks[marker] + t; evalTo(P.t); }', [bid, marker, physical_t / physical_end * animation_seconds])
                            v = 2 + 2 * physical_t if bid == 'model' else max(0, 12 - 3 * physical_t)
                            assert 'v = %.1f m/s' % v in await page.locator('#scene').text_content(), (ch, bid, physical_t, 'clock/readout mismatch')
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch08':
                    samples = await page.evaluate('''() => { seek(BEATS.findIndex(b => b.id === 'compare'), false); const a = []; for (const q of [0, .25, .5, .75, 1]) { P.t = TIMINGS.compare.marks.go + q * 8; evalTo(P.t); const gs = [...scene.querySelectorAll('g')].filter(g => g._st && [325,470,845,990].includes(g._st.x)); a.push({q, ys: Object.fromEntries(gs.map(g => [g._st.x, g._st.y]))}); } return a; }''')
                    for sample in samples:
                        ys = sample['ys']
                        assert abs(ys['845'] - ys['990']) < .01, (ch, 'vacuum simultaneous', sample)
                        assert ys['470'] <= ys['990'] + .01 and ys['325'] <= ys['470'] + .01, (ch, 'air cannot fall faster than vacuum', sample)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch10':
                    assert ids.index('q1') < ids.index('measure') < ids.index('static'), (ch, 'textbook order')
                    sliding = await page.evaluate('''() => { const a=[]; seek(BEATS.findIndex(b=>b.id==='sliding'),false); const r=TIMINGS.sliding.marks.run, end=TIMINGS.sliding.dur-.3; for(const t of [r-.5,r,r+.5,(r+end)/2,end]) { P.t=t;evalTo(t); const block=[...scene.querySelectorAll('g')].find(g=>g._st&&Math.abs(g._st.y-570)<.01&&g.querySelector('rect'));a.push({t,x:block._st.x,r,end}); } return a; }''')
                    for sample in sliding:
                        q = max(0, min(1, (sample['t']-sample['r'])/(sample['end']-sample['r'])))
                        assert abs(sample['x']-(360+450*q)) < .01, (ch, 'continuous sliding from first description', sample)
                    states = await page.evaluate('''() => {const a=[];seek(BEATS.findIndex(b=>b.id==='belt'),false);for(const dt of [-.5,.5,3.5,7.5]) {P.t=TIMINGS.belt.marks.run+dt;evalTo(P.t);const labels=[...scene.querySelectorAll('text')].filter(e=>getComputedStyle(e).opacity>.5&&e.getAttribute('fill')!==null).map(e=>e.textContent);a.push({dt,labels});}return a;}''')
                    for sample in states:
                        expected = '初态定格' if sample['dt'] < 0 else '末态定格' if sample['dt'] > 7 else '慢放演示'
                        assert any(expected in label for label in sample['labels']), (ch, 'belt freeze state', sample)
                    samples = await page.evaluate('''() => { const a = []; for (const q of [0, .25, .5, .75, 1]) { seek(BEATS.findIndex(b => b.id === 'belt'), false); P.t = TIMINGS.belt.marks.run + 7*q; evalTo(P.t); const block = [...scene.querySelectorAll('g')].find(g => g._st && Math.abs(g._st.y-540)<.01 && g.querySelector('rect')); a.push({q,x:block._st.x,text:scene.textContent}); } return a; }''')
                    for sample in samples:
                        t = .8 * sample['q']
                        assert abs(sample['x'] - (360 + 100*(t+t*t))) < .01, (ch, 'belt position', sample)
                        assert 'v块 = %.2f m/s' % (1+2*t) in sample['text'], (ch, 'belt velocity', sample)
                        assert 1+2*t < 3, (ch, 'relative slip must remain left')
                    for q in [0, .01, .25, .5, 1]:
                        text = await page.evaluate('''q => { seek(BEATS.findIndex(b => b.id === 'static'), false); P.t=TIMINGS.static.marks.run+(TIMINGS.static.dur-TIMINGS.static.marks.run-.4)*q; evalTo(P.t); return scene.textContent; }''', q)
                        assert '推力 = %.1f N；静摩擦 = %.1f N' % (6*q, 6*q) in text, (ch, 'static balance', q)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch11':
                    # 独算：第三定律交换对象并反号；12 N的大小不受两车质量影响。
                    assert groups == {'q1':['=-6'], 'q2':['2'], 'final1':['3','=12','1','=3','3']}
                    for bid in ['intro', 'motion']:
                        for t in [0, .25, .5, .99, 1, 1.01, 1.5, 2]:
                            sample = await page.evaluate('''([bid,t]) => { seek(BEATS.findIndex(b=>b.id===bid),false); P.t=TIMINGS[bid].marks.run+4*t;evalTo(P.t);const g=scene.querySelector('[data-physical-t]');return {a:g.querySelector('[data-person="A"]')._st.x,b:g.querySelector('[data-person="B"]')._st.x,fa:+g.dataset.forceA,fb:+g.dataset.forceB,paths:[...g.querySelectorAll('[data-force]')].map(e=>e.getAttribute('d')),text:g.textContent}; }''', [bid,t])
                            da = .5*t*t if t < 1 else t-.5
                            db = .25*t*t if t < 1 else .5*t-.25
                            assert abs(sample['a']-(660-60*da)) < .001 and abs(sample['b']-(840+60*db)) < .001, (ch,bid,t,'共同物理时钟',sample)
                            assert sample['fa'] == (-40 if t < 1 else 0) and sample['fb'] == -sample['fa'], (ch,bid,t,'力对相反',sample)
                            assert all(bool(d) == (t < 1) for d in sample['paths']), (ch,bid,t,'分离后箭头必须消失',sample)
                            if bid == 'motion':
                                import re
                                shown = re.search(r'v甲 = ([-\d.]+) m/s；v乙 = ([-\d.]+) m/s', sample['text'])
                                assert shown and abs(float(shown[1])+min(t,1))<=.00501 and abs(float(shown[2])-.5*min(t,1))<=.00501, (ch,'两人速度',sample)
                    for t in [0,.25,.5,1,1.5,1.75,2]:
                        sample = await page.evaluate('''t=>{seek(BEATS.findIndex(b=>b.id==='sensor'),false);P.t=TIMINGS.sensor.marks.go+4*t;evalTo(P.t);const g=scene.querySelector('[data-physical-t]');return {a:+g.dataset.forceA,b:+g.dataset.forceB,text:g.textContent,curves:g.querySelectorAll('[data-curve]').length};}''',t)
                        import math
                        expected = 4*math.sin(math.pi*t/2)**2 if t < 2 else 0
                        assert abs(sample['a']-expected) < .00001 and abs(sample['a']+sample['b']) < .00001 and sample['curves']==2, (ch,'传感器镜像力对',t,sample)
                        assert '两路都统一为向右正' in sample['text'] and '甲对乙（乙受力）' in sample['text'] and '乙对甲（甲受力）' in sample['text']
                    for q in [0,.1,.25,.5,.75,1]:
                        sample=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='experiment'),false);P.t=TIMINGS.experiment.marks.go+q*(TIMINGS.experiment.marks.vary-TIMINGS.experiment.marks.go-.4);evalTo(P.t);const g=scene.querySelector('[data-gauge-a]');return {a:+g.dataset.gaugeA,b:+g.dataset.gaugeB};}''',q)
                        assert sample['a']==sample['b'] and 0<=sample['a']<=4, (ch,'双表非负相等',sample)
                    for dt in [-.1,1]:
                        sample=await page.evaluate('''dt=>{seek(BEATS.findIndex(b=>b.id==='application'),false);P.t=TIMINGS.application.marks.air+dt;evalTo(P.t);const f=scene.querySelector('[data-foot]');return {y:f._st.y,arrows:[...f.parentNode.children].filter(e=>e.tagName==='g'&&e!==f).map(e=>e._st?.o)};}''',dt)
                        if dt>0: assert sample['y']==-90 and sample['arrows']==[0,0], (ch,'离地接触力消失',sample)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch12':
                    import math
                    assert groups == {'q1':['=5'], 'q2':['2'], 'final1':['=5,11','2','=10','=6,8','=10']}
                    for q in [0,.1,.25,.5,2/3,.75,.99,1]:
                        sample=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='angle'),false);P.t=TIMINGS.angle.marks.turn+10*q;evalTo(P.t);const g=scene.querySelector('[data-theta]');return {angle:+g.dataset.theta,F:+g.dataset.result,paths:[...g.querySelectorAll('[data-vector="result"]')].map(e=>e.getAttribute('d')),text:g.textContent};}''',q)
                        assert abs(sample['angle']-180*q)<1e-7 and abs(sample['F']-6*math.cos(math.pi*q/2))<1e-7,(ch,'夹角合力同钟',sample)
                        assert all(bool(d)==(q<1) for d in sample['paths']),(ch,'反向相等时合力箭头消失',sample)
                    for q in [0,.25,.5,.75,1]:
                        sample=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='decompose'),false);P.t=TIMINGS.decompose.marks.go+7*q;evalTo(P.t);return {...scene.querySelector('[data-part-ax]').dataset};}''',q)
                        assert abs(float(sample['partAx'])+float(sample['partBx'])-300)<1e-7 and abs(float(sample['partAy'])+float(sample['partBy'])+200)<1e-7,(ch,'分解矢量和固定',sample)
                    for marker,expected in [('two',[1,0]),('one',[0,1])]:
                        sample=await page.evaluate('''marker=>{seek(BEATS.findIndex(b=>b.id==='experiment'),false);P.t=TIMINGS.experiment.marks[marker]+.5;evalTo(P.t);const g=scene.querySelector('[data-rubber-g]');return {G:g.dataset.rubberG,O:g.dataset.rubberO,vis:[...g.querySelectorAll('[data-state]')].map(e=>e._st.o)};}''',marker)
                        assert sample['G']=='400,740' and sample['O']=='580,500' and sample['vis']==expected,(ch,'同固定端同O及二力单力替代',sample)
                    for dt,x in [(-.1,0),(1,90),(2.1,180)]:
                        actual=await page.evaluate('''dt=>{seek(BEATS.findIndex(b=>b.id==='triangle'),false);P.t=TIMINGS.triangle.marks.move+dt;evalTo(P.t);return scene.querySelector('[data-moving]')._st.x;}''',dt)
                        assert abs(actual-x)<1e-6,(ch,'三角形平移不旋转',dt,actual)
                    sample=await page.evaluate('''()=>{seek(BEATS.findIndex(b=>b.id==='slope'),false);const g=scene.querySelector('[data-gravity]');return {G:g.dataset.gravity,a:g.dataset.parallel,b:g.dataset.normal};}''')
                    a=list(map(float,sample['a'].split(',')));b=list(map(float,sample['b'].split(',')))
                    assert abs(a[0]+b[0])<.001 and abs(a[1]+b[1]-240)<.001 and abs(a[0]*b[0]+a[1]*b[1])<.2
                    assert abs(math.hypot(*a)/24-5)<.001 and abs(math.hypot(*b)/24-5*math.sqrt(3))<.001
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch13':
                    assert groups == {'q1':['2'],'q2':['2'],'final1':['2','=10','=30,18','=40,30','=2']}
                    for q in [0,.25,.5,.75,1]:
                        sample=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='state'),false);P.t=TIMINGS.state.marks.run+8*q;evalTo(P.t);return {...scene.querySelector('[data-time]').dataset};}''',q)
                        t=2*q
                        assert abs(float(sample['y'])-(560-240*t+120*t*t))<1e-6 and abs(float(sample['velocity'])-(10-10*t))<1e-6 and float(sample['gravity'])==4,(ch,'上抛同钟且最高点重力非零',sample)
                    for bid in ['intro','slope']:
                        vals=[]
                        for t in [1,3,5,7,9]:
                            vals.append(await page.evaluate('''([bid,t])=>{seek(BEATS.findIndex(b=>b.id===bid),false);P.t=t;evalTo(P.t);return {...scene.querySelector('[data-model]').dataset};}''',[bid,t]))
                        xs=[float(s['x']) for s in vals]
                        for a,b in zip(xs,xs[1:]):assert abs(b-a-(24 if bid=='intro' else -20))<1e-6,(ch,'匀速轨迹不能停住',bid,vals)
                        if bid=='slope':
                            for sample in vals:
                                assert abs(float(sample['y'])-(735-.75*(float(sample['x'])-250)))<1e-6
                                assert float(sample['N'])==16 and float(sample['f'])==12 and float(sample['G'])==20
                            assert abs(-.6*16+.8*12)<1e-8 and abs(.8*16+.6*12-20)<1e-8
                    sample=await page.evaluate('''()=>{seek(BEATS.findIndex(b=>b.id==='combine'),false);return {...scene.querySelector('[data-tension]').dataset};}''')
                    assert float(sample['tension'])==50 and float(sample['horizontal'])==30 and float(sample['weight'])==40 and float(sample['scale'])==6
                    assert 50*.8==40 and 50*.6==30
                    sample=await page.evaluate('''()=>{seek(BEATS.findIndex(b=>b.id==='height'),false);return {...scene.querySelector('[data-base]').dataset};}''')
                    assert float(sample['height'])==float(sample['mu'])*float(sample['base'])==3
                    for dt in [-.1,0,.1,.5]:
                        sample=await page.evaluate('''dt=>{seek(BEATS.findIndex(b=>b.id==='three'),false);P.t=TIMINGS.three.marks.remove+dt;evalTo(P.t);const p=scene.lastElementChild;const g=p.querySelector('[data-force="removed"]');const label=[...p.querySelectorAll('text')].find(e=>e.textContent==='左 3 N');return {force:g?g._st.o:null,label:label._st.o};}''',dt)
                        assert sample['force']==sample['label']==(1 if dt<0 else 0),(ch,'撤力与标签瞬时一致',dt,sample)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch14':
                    import math
                    assert groups == {'q1':['2'],'q2':['2'],'final1':['=12,4','3','2','3','2']}
                    for q in [0,.1,.25,.5,.75,1]:
                        rows=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='resistance'),false);P.t=TIMINGS.resistance.marks.run+9*q;evalTo(P.t);return [...scene.querySelectorAll('[data-model="resistance"]')].map(g=>({...g.dataset,x:g._st.x,y:g._st.y}));}''',q)
                        for row in rows:
                            a=float(row['a']);t=6*q;u=min(t,3/a) if a else t
                            assert abs(row['x']-(270+35*(3*u-.5*a*u*u)))<1e-7 and abs(float(row['velocity'])-max(0,3-a*t))<1e-7,(ch,'阻力位置速度同钟',q,row)
                            assert float(row['force'])==(-a if 3-a*t>0 else 0),(ch,'停止后不再滑动阻力',row)
                    for q in [0,.2,.4,.6,.8,1]:
                        rows=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='incline'),false);P.t=TIMINGS.incline.marks.go+12*q;evalTo(P.t);return [...scene.querySelectorAll('[data-model="incline"]')].map(g=>({...g.dataset,x:g._st.x,y:g._st.y}));}''',q)
                        for row in rows:
                            x=float(row['trackX']);y=float(row['trackY']);end=float(row['end'])
                            expected=280+1.5*(x-300) if row['phase']=='down' else 550-270*(x-480)/(end-480)
                            assert abs(y-expected)<1e-6 and -.0001<=float(row['height'])<=4.5001,(ch,'斜面几何与高度',q,row)
                            assert abs(row['x']-x)<1e-6 and abs(row['y']-y)<1e-6,(ch,'质点中心贴轨',row)
                            if q==1:assert row['phase']=='top' and abs(float(row['height'])-4.5)<1e-6,(ch,'理想同高度',row)
                    for t in [1,3,5,7,9]:
                        row=await page.evaluate('''t=>{seek(BEATS.findIndex(b=>b.id==='law'),false);P.t=t;evalTo(t);const g=scene.querySelector('[data-model="law-uniform"]');return {x:g._st.x,v:+g.dataset.v};}''',t)
                        assert row['x']==300+18*t and row['v']==18,(ch,'无力匀速持续运动',row)
                    for q in [0,.15,.3,.5,.75,1]:
                        row=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='brake'),false);const d=TIMINGS.brake.dur-TIMINGS.brake.marks.go-.4;P.t=TIMINGS.brake.marks.go+d*q;evalTo(P.t);const g=scene.querySelector('[data-engage]');return {...g.dataset,x:g._st.x,bodyRotation:g.querySelector('g')._st?.r,text:g.parentNode.textContent};}''',q)
                        t=2*q;e=float(row['engage']);u=max(0,min(e,t-e));rel=30*t*t if t<=e else 30*e*e+60*e*u-30*u*u if t<2*e else 60*e*e
                        assert abs(row['x']-(300+180*t-30*t*t))<1e-6 and abs(float(row['relative'])-rel)<1e-6,(ch,'刹车同钟',q,row)
                        assert row['belt']==('1' if t>=e else '0') and abs(float(row['angle'])-math.asin(rel/95))<1e-6 and abs(float(row['bodyRotation'])-math.degrees(math.asin(rel/95)))<1e-6,(ch,'安全带与刚体前倾约束',row)
                        assert float(row['bodyVelocity'])>=float(row['carVelocity'])-1e-6 and '车速 = %.1f m/s' % ((180-60*t)/30) in row['text'],(ch,'前倾相对运动方向与速度读数',row)
                    for q in [0,.25,.5,.75,1]:
                        row=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='frame'),false);P.t=TIMINGS.frame.marks.go+8*q;evalTo(P.t);const g=scene.querySelector('[data-paper-x]'),r=g.querySelector('rect'),ball=[...g.parentNode.querySelectorAll('g')].find(e=>e.querySelector(':scope > circle'));return {...g.dataset,transform:g._st.x,left:+r.getAttribute('x'),right:+r.getAttribute('x')+ +r.getAttribute('width'),ballActualX:ball._st.x,ballActualY:ball._st.y};}''',q)
                        assert float(row['ballX'])==row['ballActualX']==440 and row['ballActualY']==487 and row['left']+row['transform']<=440<=row['right']+row['transform'] and abs(float(row['paperX'])-(180+60*(2*q)**2))<1e-6 and abs(float(row['relativeX'])-(260-60*(2*q)**2))<1e-6,(ch,'参考系相对位置及始终纸面支持',row)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch15':
                    import math
                    assert groups == {'q1':['2'],'q2':['2'],'final1':['=0.1,1','2','=2.5','2','2']}
                    for q in [0,.1,.25,.5,.75,1]:
                        row=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='setup'),false);P.t=TIMINGS.setup.marks.go+q*(TIMINGS.setup.dur-TIMINGS.setup.marks.go-.4);evalTo(P.t);const root=scene.lastElementChild,c=root.querySelector('[data-cart]'),h=[...root.querySelectorAll('g')].find(g=>g.querySelector('rect')&&g.querySelector('rect').getAttribute('width')==='44'),rope=root.querySelector('[data-rope]');const cp=new DOMPoint(0,0).matrixTransform(c.getCTM()),hp=new DOMPoint(0,0).matrixTransform(h.getCTM());return {cx:c._st.x,cy:c._st.y,hx:h._st.x,hy:h._st.y,rope:rope.getAttribute('d'),paper:root.querySelector('[data-paper]').getAttribute('d'),dx:hp.x-cp.x,dy:hp.y-cp.y,text:root.textContent};}''',q)
                        dx=110*q*q
                        assert abs(row['cx']-(460+dx))<1e-5 and row['cy']==450 and row['hx']==1100 and abs(row['hy']-(555+dx))<1e-5,(ch,'车与槽码同物理钟同位移',q,row)
                        assert row['rope'].startswith('M') and 'A20 20 0 0 1 1100 470V' in row['rope'] and row['hy']+40<745 and row['cx']+65<1080,(ch,'绳切向连接且不撞地或轮',row)
                        assert '模拟 t = %.2f s' % q in row['text'],(ch,'物理秒读数',row)
                    for q in [0,.25,.5,.75,1]:
                        row=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='friction'),false);P.t=TIMINGS.friction.marks.go+q*(TIMINGS.friction.dur-TIMINGS.friction.marks.go-.4);evalTo(P.t);const c=scene.querySelector('[data-model="compensate"]'),mat=c.getCTM();return {x:c._st.x,y:c._st.y,r:c.parentNode._st.r,a:mat.a,b:mat.b,rect:c.querySelector('circle').getAttribute('cy'),text:scene.lastElementChild.textContent};}''',q)
                        assert abs(row['x']-(200+320*q))<1e-5 and row['y']==-35 and row['r']==3 and abs(row['b']/row['a']-math.tan(math.radians(3)))<1e-5,(ch,'补偿匀速且父变换倾角真实',q,row)
                        assert '无悬挂' in row['text'] and '匀速' in row['text']
                    row=await page.evaluate('''()=>{seek(BEATS.findIndex(b=>b.id==='paper'),false);P.t=P.end-.2;evalTo(P.t);return {xs:[...scene.querySelectorAll('[data-count-point]')].map(e=>+e.getAttribute('cx')),text:scene.lastElementChild.textContent};}''')
                    assert row['xs']==[280,460,700,1000] and [row['xs'][i+1]-row['xs'][i] for i in range(3)]==[180,240,300] and '0.01 /0.10² = 1 m/s²' in row['text'],(ch,'纸带计数位移比及独算',row)
                    for q in [0,.1,.25,.5,.75,1]:
                        row=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='double'),false);P.t=TIMINGS.double.marks.go+q*(TIMINGS.double.dur-TIMINGS.double.marks.go-.4);evalTo(P.t);return [...scene.querySelectorAll('[data-model="double"]')].map(c=>({x:c._st.x,y:c._st.y,time:+c.dataset.time,ctm:c.getCTM().e}));}''',q)
                        assert all(abs(r['x']-(300+100*(i+1)*q*q))<1e-5 and abs(r['time']-2*q)<1e-5 for i,r in enumerate(row)),(ch,'双车同时间零初速匀加速',q,row)
                    for bid,n in [('graphF',5),('graphM',5),('inverse',5)]:
                        row=await page.evaluate('''bid=>{seek(BEATS.findIndex(b=>b.id===bid),false);P.t=P.end-.2;evalTo(P.t);return {points:[...scene.querySelectorAll('[data-data-point]')].map(e=>({x:+e.getAttribute('cx'),y:+e.getAttribute('cy')})),text:scene.lastElementChild.textContent};}''',bid)
                        assert len(row['points'])==n and '模拟' in row['text'] if bid!='inverse' else len(row['points'])==n
                        data=[(.1,.21),(.2,.39),(.3,.61),(.4,.79),(.5,1.01)] if bid=='graphF' else [(.25,.79),(.4,.51),(.5,.39),(.8,.26),(1,.20)]
                        for (x,y),point in zip(data,row['points']):
                            ex=280+650*x/(.5 if bid=='graphF' else 1) if bid!='inverse' else 280+570*(1/x)/4
                            assert abs(point['x']-ex)<1e-5 and abs(point['y']-(620-330*y))<1e-5,(ch,'实际DOM描点与数据映射',bid,point)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                if ch == 'ch16':
                    assert groups == {'q1':['2'],'q2':['2'],'final1':['=9,3','=1200','=1','=4','2']}
                    for bid in ['brake','drive']:
                        for q in [0,.1,.25,.5,.75,1]:
                            row=await page.evaluate('''([bid,q])=>{seek(BEATS.findIndex(b=>b.id===bid),false);P.t=TIMINGS[bid].marks.go+q*(TIMINGS[bid].dur-TIMINGS[bid].marks.go-.4);evalTo(P.t);const r=scene.lastElementChild,c=r.querySelector('[data-car]');const point=new DOMPoint(0,0).matrixTransform(c.getCTM()).matrixTransform(r.getCTM().inverse());return {x:point.x,y:point.y,text:r.textContent,arrows:[...r.querySelector('[data-vector="acceleration"]').querySelectorAll('path')].map(e=>e.getAttribute('d'))};}''',[bid,q])
                            t=(5 if bid=='brake' else 4)*q;v=10-2*t if bid=='brake' else t;x=260+(24*(10*t-t*t) if bid=='brake' else 30*t*t)
                            assert abs(row['x']-x)<1e-4 and abs(row['y']-490)<1e-4,(ch,'汽车真实CTM位置',bid,q,row)
                            assert 'v = %.2f m/s' % v in row['text'] and all(row['arrows']),(ch,'速度与非零加速度同钟',row)
                    for q in [0,.25,.5,.75,1]:
                        row=await page.evaluate('''q=>{seek(BEATS.findIndex(b=>b.id==='train'),false);P.t=TIMINGS.train.marks.go+q*(TIMINGS.train.dur-TIMINGS.train.marks.go-.4);evalTo(P.t);const r=scene.lastElementChild,tr=r.querySelector('[data-train]'),ball=r.querySelector('[data-ball]');const pt=e=>{const a=new DOMPoint(0,0).matrixTransform(e.getCTM()).matrixTransform(r.getCTM().inverse());return [a.x,a.y]};return {train:pt(tr),ball:pt(ball),rope:tr.querySelector('[data-rope]').getAttribute('d'),text:r.textContent};}''',q)
                        assert abs(row['train'][0]-(320+300*q*q))<1e-4 and abs(row['ball'][0]-row['train'][0]-70)<1e-4 and abs(row['ball'][1]-420)<1e-4,(ch,'悬球与列车共同加速',row)
                        assert row['rope']=='M160 -150L70 30' and '已稳定' in row['text'],(ch,'斜绳始终连接稳定状态',row)
                    for dt,expected in [(-.05,[1,0]),(.1,[0,1])]:
                        row=await page.evaluate('''dt=>{seek(BEATS.findIndex(b=>b.id==='components'),false);P.t=TIMINGS.components.marks.parts+dt;evalTo(P.t);const r=scene.lastElementChild;return [...r.children].filter(e=>e.tagName==='g'&&e.querySelector('path')&&e.children.length>1).map(e=>e._st?.o).filter(x=>x!==undefined); }''',dt)
                        assert row[:2]==expected,(ch,'分量替代不重复计力',dt,row)
                    await page.evaluate("i => seek(i, false)", ids.index('finish'))
                assert await page.evaluate("JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY)).done.includes(CHAPTER.number)"), (ch, "progress")
                # Wrong-first-attempt feedback is retained after replay, and restart resets it.
                first = next(iter(groups))
                await page.evaluate("() => { restart(); setPlaying(false); }")
                await page.evaluate("i => seek(i, false)", ids.index(first))
                await answer(page, groups[first][0], wrong=True)
                assert await page.locator(".card .fb.no").count() == 1
                score = await page.evaluate("JSON.stringify(SCORE)")
                await answer(page, groups[first][0])
                await page.evaluate("i => seek(i, false)", ids.index(first))
                assert await page.evaluate("JSON.stringify(SCORE)") == score
                await page.evaluate("() => { restart(); setPlaying(false); }")
                assert await page.evaluate("Object.keys(SCORE).length === 0")
                assert not errors and not missing, (ch, errors, missing)
                row = {"chapter": ch, "browser": browser_name, "questions": sum(map(len, groups.values())), "errors": errors, "missing": missing, "replay": replay, "layout": layout}
                result.append(row)
                print(json.dumps({"chapter": ch, "browser": browser_name, "questions": row["questions"], "replay_mismatches": [r for r in replay if not r["same"]], "status": "passed"}, ensure_ascii=False), flush=True)
                await page.close()
            await browser.close()
    suffix = '-' + os.environ['CHAPTERS'].replace(',', '-') if 'CHAPTERS' in os.environ else ''
    out = ROOT / ("books/gaozhong-wuli/review/e2e-audit-" + os.environ.get("BROWSERS", "chromium,firefox").replace(",", "-") + suffix + ".json")
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    asyncio.run(main())
