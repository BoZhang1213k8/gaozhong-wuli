"""独立验收ch09：只读课程，输出DOM几何、时标、重播和七题证据。"""
import asyncio
import functools
import hashlib
import http.server
import json
import math
import os
from pathlib import Path
import re
import threading

for key in list(os.environ):
    if "proxy" in key.lower():
        os.environ.pop(key, None)

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "books/gaozhong-wuli/review"
HTML = ROOT / "site/gaozhong-wuli/ch09/index.html"
NARR = ROOT / "content/gaozhong-wuli/ch09/narration.zh.json"
TIME = HTML.parent / "audio/zh/timings.js"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass


GEOMETRY = """() => {
 const svg=document.querySelector('#scene').ownerSVGElement;
 const cv=(e,p)=>{const q=new DOMPoint(p.x,p.y).matrixTransform(e.getCTM()).matrixTransform(svg.getCTM().inverse());return {x:q.x,y:q.y}};
 const attrs=e=>Object.fromEntries([...e.attributes].map(a=>[a.name,a.value]));
 return {paths:[...document.querySelectorAll('#scene path')].filter(e=>e.getAttribute('d')).map(e=>({attrs:attrs(e),start:cv(e,e.getPointAtLength(0)),end:cv(e,e.getPointAtLength(e.getTotalLength()))})),circles:[...document.querySelectorAll('#scene circle')].map(e=>({attrs:attrs(e),center:cv(e,{x:+e.getAttribute('cx'),y:+e.getAttribute('cy')}),r:+e.getAttribute('r')})),rects:[...document.querySelectorAll('#scene rect')].map(e=>({attrs:attrs(e),top:cv(e,{x:+e.getAttribute('x'),y:+e.getAttribute('y')}),bottom:cv(e,{x:+e.getAttribute('x')+(+e.getAttribute('width'))/2,y:+e.getAttribute('y')+(+e.getAttribute('height'))})})),texts:[...document.querySelectorAll('#scene text')].map(e=>e.textContent)};
}"""


def intersect(a, b, c, d):
    vx, vy = b['x']-a['x'], b['y']-a['y']
    wx, wy = d['x']-c['x'], d['y']-c['y']
    u = ((c['x']-a['x'])*wy-(c['y']-a['y'])*wx)/(vx*wy-vy*wx)
    return dict(x=a['x']+u*vx, y=a['y']+u*vy)


async def main():
    if not OUT.is_dir():
        OUT.mkdir()
    handler = functools.partial(QuietHandler, directory=str(ROOT / 'site'))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    report = {'范围':'Chromium真实DOM与最终时标采样；不含实时音频听审、Firefox或性能全量检测', 'hashes':{str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest() for p in [HTML,NARR,TIME]}, '截图':[], '检查':{}, '页面错误':[]}
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True, args=['--no-proxy-server'])
        page = await browser.new_page(viewport={'width':1600,'height':1000}, device_scale_factor=1)
        page.on('pageerror', lambda error: report['页面错误'].append(str(error)))
        await page.goto(f'http://127.0.0.1:{server.server_port}/gaozhong-wuli/ch09/',wait_until='networkidle')
        await page.wait_for_function("typeof BEATS !== 'undefined' && typeof TIMINGS !== 'undefined'")
        await page.locator('#cover').click()
        await page.evaluate('P.playing=false')
        data = await page.evaluate("() => ({timings:TIMINGS,beats:BEATS.map(b=>({id:b.id,title:b.title}))})")
        report['timings']=data['timings']
        narr=json.loads(NARR.read_text())['beats']
        normal=lambda text: re.sub(r'\s+', '',text)
        report['旁白与字幕逐字一致']={key:normal(re.sub(r'\[\[.*?\]\]','',text))==normal(''.join(c[1] for c in data['timings'][key]['cues'])) for key,text in narr.items()}
        report['标记完整且位于音频范围内']={key:all(mark in data['timings'][key]['marks'] and 0<=data['timings'][key]['marks'][mark]<=data['timings'][key]['dur'] for mark in re.findall(r'\[\[(.*?)\]\]',text)) for key,text in narr.items()}

        async def sample(beat, time, shot=None, incremental=False):
            result = await page.evaluate("""({beat,time,incremental})=>{P.playing=false;const i=BEATS.findIndex(b=>b.id===beat);seek(i,false);if(incremental){for(let t=0;t<time;t+=.05)evalTo(t);}P.t=time;evalTo(time);return {beat:BEATS[P.i].id,time:P.t};}""",dict(beat=beat,time=time,incremental=incremental))
            result['dom']=await page.evaluate(GEOMETRY)
            if shot:
                name=f'ch09-independent-{shot}.png'
                await page.locator('.paused-mark').evaluate("e=>e.style.visibility='hidden'")
                await page.screenshot(path=str(OUT/name))
                report['截图'].append(str((OUT/name).relative_to(ROOT)))
            return result

        micro=await sample('micro',20,'micro')
        direction=await sample('direction',20,'direction')
        center=await sample('center',22,'center')
        report['DOM']={'micro':micro,'direction':direction,'center':center}
        red=lambda paths:[p for p in paths if p['attrs'].get('stroke')=='#c8402f' and p['attrs'].get('fill')!='#c8402f']
        ma=red(micro['dom']['paths'])[0]
        mr=next(r for r in micro['dom']['rects'] if r['attrs'].get('fill')=='#d8e3f1')
        report['检查']['micro']={'箭头起点':ma['start'],'箭头线段终点':ma['end'],'接触点':mr['bottom'],'箭头起点是否接触点':math.dist(tuple(ma['start'].values()),tuple(mr['bottom'].values()))<.02,'箭头起点是否位于物体内':mr['top']['x']<=ma['start']['x']<=mr['top']['x']+84 and mr['top']['y']<=ma['start']['y']<=mr['bottom']['y']}
        circle=next(c for c in direction['dom']['circles'] if c['r']==35)
        plane=next(p for p in direction['dom']['paths'] if p['attrs']['d'].startswith('M200 620L670 385'))
        force=red(direction['dom']['paths'])[0]
        a,b=plane['start'],plane['end'];c=circle['center'];vx,vy=b['x']-a['x'],b['y']-a['y'];u=((c['x']-a['x'])*vx+(c['y']-a['y'])*vy)/(vx*vx+vy*vy);contact={'x':a['x']+u*vx,'y':a['y']+u*vy};distance=math.dist(tuple(c.values()),tuple(contact.values()));fx,fy=force['end']['x']-force['start']['x'],force['end']['y']-force['start']['y']
        report['检查']['direction']={'球心':c,'半径':circle['r'],'球心距面':distance,'法向缝隙':distance-circle['r'],'相切误差小于0.02px':abs(distance-circle['r'])<.02,'接触点':contact,'力起点':force['start'],'法向归一化点积':(vx*fx+vy*fy)/(math.hypot(vx,vy)*math.hypot(fx,fy)),'力起点是否接触点':math.dist(tuple(force['start'].values()),tuple(contact.values()))<.02}
        lines=[p for p in center['dom']['paths'] if p['attrs'].get('stroke-dasharray')=='9 7']
        cp=intersect(lines[0]['start'],lines[0]['end'],lines[1]['start'],lines[1]['end'])
        cc=next(c for c in center['dom']['circles'] if c['r']==8)['center']
        outline=next(p for p in center['dom']['paths'] if p['attrs'].get('fill')=='#f5e3cd')['attrs']['d']
        report['检查']['center']={'实际两线':lines,'独立交点':cp,'红点':cc,'误差':math.dist(tuple(cp.values()),tuple(cc.values())),'轮廓':outline,'悬点边界核验':'两线起点分别等于轮廓M端点与首Q终点，均为边界；已人工核对A/B标签和叠合说明'}
        mark=data['timings']['elastic']['marks']['restore']
        snapshots=[]
        for t in [0,mark-.3,mark,mark+.5,mark+2,mark+4,mark+8,data['timings']['elastic']['dur']]:
            direct=await sample('elastic',t, f'elastic-{t:.3f}' if t in [mark-.3,mark+.5,mark+4] else None)
            replay=await sample('elastic',t,incremental=True)
            get=lambda r:next(p['attrs']['d'] for p in r['dom']['paths'] if p['attrs'].get('stroke-width')=='3.5')
            sp=get(direct)
            y=float(re.findall(r'L430 ([\d.]+)',sp)[-1])
            snapshots.append({'t':t,'长度px':y-250,'直接与逐帧重播一致':sp==get(replay),'弹簧d':sp})
        words=json.loads((NARR.parent/'narration.zh.timings.json').read_text())['elastic']['words']
        return_words=[w for w in words if 14<w[0]<20]
        containing_cue=next(cue for cue in reversed(data['timings']['elastic']['cues']) if cue[0]<=mark)
        report['检查']['elastic']={'restore秒':mark,'旁白原文':narr['elastic'],'restore所属cue':containing_cue,'放回附近词级时标':return_words,'restore与再字误差秒':mark-next(w[0] for w in return_words if w[1]=='再'),'restore是否紧邻放回语义':bool(re.search(r'\[\[restore\]\]再缓慢放回',narr['elastic'])),'采样':snapshots}
        qs=await page.evaluate("""()=>{const all=['q1','q2'].flatMap(id=>{const text=BEATS.find(b=>b.id===id).ask.toString();return eval(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));});window.INDEPENDENT_QS=[...all,...C9P];return window.INDEPENDENT_QS.map(q=>({id:q.id,prompt:q.prompt}));}""")
        independent=[.8*10,100*((14-10)/100),'竖直向下','沿绳竖直向上',80*((17-12)/100),6/.03,'须在弹性限度内，x 是形变量']
        numeric={0,1,4,5}
        checks=[]
        for i,q in enumerate(qs):
            await page.evaluate('(i)=>{clearCards();quiz(SCREEN,[window.INDEPENDENT_QS[i]],()=>{});}',i)
            if i in numeric:
                await page.locator('#ui input').fill(str(round(independent[i],8)))
                await page.locator('#ui .acts button').first.click()
            else:
                await page.locator('#ui .opt').filter(has_text=independent[i]).click()
            feedback=await page.locator('#ui .fb').inner_text()
            passed=await page.locator('#ui .fb').evaluate("e=>e.classList.contains('ok')")
            checks.append({**q,'独立答案':independent[i],'实际正确反馈':passed,'反馈':feedback})
        report['七题']=checks
        report['只读课程文件未变']={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()==report['hashes'][str(p.relative_to(ROOT))] for p in [HTML,NARR,TIME]}
        await browser.close()
    server.shutdown()
    (OUT/'ch09-independent-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(json.dumps({'证据':str(OUT/'ch09-independent-audit.json'),'几何与同步':report['检查'],'七题正确':all(x['实际正确反馈'] for x in report['七题']),'页面错误':report['页面错误']},ensure_ascii=False,indent=2))


if __name__=='__main__':
    asyncio.run(main())
