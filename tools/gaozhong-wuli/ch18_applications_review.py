"""第18课独立终验；冻结课件只读，所有结果写独审目录。"""
import ast
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import time
import traceback
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch18-independent'
OUT.mkdir(exist_ok=True)
FREEZE=ROOT/'books/gaozhong-wuli/review/ch18/freeze.json'
F=json.loads(FREEZE.read_text())
EXPECTED_FREEZE='ceebe9973c183fb1f081759a411699c7e3ff84cbff8c18e429a47d1ed67f1b84'
PROTECTED={**F['course_sha256'],**F['protected_sha256'],**F['evidence_sha256']}
MODE=sys.argv[1] if len(sys.argv)>1 else 'audit'
for k in list(os.environ):
    if 'proxy' in k.lower(): os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
def hashes(): return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in PROTECTED}
raw=(ROOT/'site/gaozhong-wuli/ch18/audio/zh/timings.js').read_text()
T=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
N=json.loads((ROOT/'content/gaozhong-wuli/ch18/narration.zh.json').read_text())['beats']
W=json.loads((ROOT/'content/gaozhong-wuli/ch18/narration.zh.timings.json').read_text())
LECTURES=[b for b in T if b not in ['q1','q2','final1','finish']]
R={'mode':MODE,'auditor':'ch18-independent-current-session','sha_before':hashes(),'checks':[],'failures':[],'geometry':[],'layout':[],'questions':[],'replay':[],'playback':[],'sheets':[],'warnings':[],'errors':[]}
def check(name,ok,detail=None):
    item={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(item)
    if not ok: R['failures'].append(item)
def save():
    R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after']==PROTECTED
    (OUT/(MODE+'.json')).write_text(json.dumps(R,ensure_ascii=False,indent=2))
def assigned(path,name):
    return next(ast.literal_eval(n.value) for n in ast.parse((ROOT/path).read_text()).body if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id==name for x in n.targets))
LAYOUT=assigned('tools/gaozhong-wuli/ch12_layout_review.py','GEOMETRY')
DOM=r'''()=>{const p=scene.lastElementChild,inv=document.getElementById('stage').getCTM().inverse();const pt=(e,x,y)=>{const z=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(inv);return [z.x,z.y]};const vis=e=>{let o=1;for(let a=e;a&&a!==scene.parentElement;a=a.parentElement){let s=getComputedStyle(a);o*=+s.opacity;if(s.display==='none'||s.visibility==='hidden'||o<.1)return false;}return true};const point=(e)=>{const v=(e.getAttribute('d')||'').match(/M\s*([-+\d.e]+)[, ]+([-+\d.e]+)/i);return v?pt(e,+v[1],+v[2]):null};const vector=e=>{const paths=[...e.querySelectorAll('path')];return {id:e.getAttribute('data-vector')||e.getAttribute('data-force'),visible:vis(e),start:paths.length?point(paths[0]):null,end:paths.length>1?point(paths[1]):null,ds:paths.map(x=>x.getAttribute('d'))}};return {texts:[...p.querySelectorAll('text')].filter(vis).map(e=>e.textContent),blocks:[...p.querySelectorAll('[data-block],[data-incline-body]')].map(e=>{let r=e.querySelector('rect');return {id:e.getAttribute('data-block')||'incline',origin:pt(e,0,0),corners:r?[[+r.getAttribute('x'),+r.getAttribute('y')],[+r.getAttribute('x')+ +r.getAttribute('width'),+r.getAttribute('y')],[+r.getAttribute('x')+ +r.getAttribute('width'),+r.getAttribute('y')+ +r.getAttribute('height')],[+r.getAttribute('x'),+r.getAttribute('y')+ +r.getAttribute('height')]].map(([x,y])=>pt(r,x,y)):[]}}),vectors:[...p.querySelectorAll('[data-vector],[data-force]')].map(vector),circles:[...p.querySelectorAll('[data-cylinder]')].map(e=>({center:pt(e,+e.getAttribute('cx'),+e.getAttribute('cy')),r:+e.getAttribute('r')})),paths:[...p.querySelectorAll('path')].filter(vis).map(e=>({d:e.getAttribute('d'),matrix:[e.getCTM().a,e.getCTM().b,e.getCTM().c,e.getCTM().d,e.getCTM().e,e.getCTM().f]})),forceGroups:[...p.querySelectorAll('[data-forces]')].map(e=>({id:e.getAttribute('data-forces'),visible:vis(e)}))}}'''
SOL=[
{'id':'c-boundary','answer':2,'derivation':'有限力跃变改变a，无碰撞冲量则v连续，位置连续。'},
{'id':'c-inverse','answer':2,'derivation':'沿坡下正，重力分量mg sinθ正，阻力R负；mg sinθ−R=ma。'},
{'id':'p-1','answer':['10','5','10'],'derivation':'垂直6和8合力hypot=10N；a10/2=5；零初速2s位移0.5×5×4=10m。'},
{'id':'p-2','answer':['4','16'],'derivation':'减速度大小μg=2；t8/2=4；x8²/(2×2)=16。'},
{'id':'p-3','answer':['8','13'],'derivation':'v边界6−2×1=4，x1=6−1=5；第二段x2=4²/2=8；总13m。'},
{'id':'p-4','answer':['20','40'],'derivation':'a=2(8−2×2)/4=2；R=5×10×.6−5×2=20；N=5×10×.8=40，第三定律给压力40N。'},
{'id':'p-5','answer':2,'derivation':'左法线向右上，右法线向左上；竖直和不变、水平差须增，左增右减；临界右N=0，a=g/√3。'}]
R['independent_solutions']=SOL
R['textbook_images_personally_viewed']=[f'books/gaozhong-wuli/review/textbook-ch09/official/page-{i:04d}.png' for i in range(101,106)]
def sheet(paths,name):
    for j in range(0,len(paths),6):
        chunk=paths[j:j+6];can=Image.new('RGB',(1600,530*math.ceil(len(chunk)/2)),'#eeeeee');dr=ImageDraw.Draw(can)
        for i,p in enumerate(chunk):
            im=Image.open(p).convert('RGB');im.thumbnail((800,500));x=i%2*800;y=i//2*530;can.paste(im,(x,y+28));dr.text((x+4,y+4),p.stem,fill='black')
        dest=OUT/f'{name}-{j//6+1}.jpg';can.save(dest,quality=94);R['sheets'].append(str(dest.relative_to(ROOT)))
def close(a,b,tol=.001):return abs(a-b)<tol
def scalar(v):return math.hypot(v['end'][0]-v['start'][0],v['end'][1]-v['start'][1]) if v['start'] and v['end'] else 0
def run():
    check('授权冻结包SHA',hashlib.sha256(FREEZE.read_bytes()).hexdigest()==EXPECTED_FREEZE)
    check('520课程保护证据文件SHA',R['sha_before']==PROTECTED,{'course':len(F['course_sha256']),'protected':len(F['protected_sha256']),'evidence':len(F['evidence_sha256'])})
    if R['failures']:raise RuntimeError('冻结身份不符，禁止审课')
    check('15拍11讲授7题15媒体',len(T)==15 and len(LECTURES)==11 and len(SOL)==7 and len(list((ROOT/'site/gaozhong-wuli/ch18/audio/zh').glob('*.mp3')))==15)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        R['browser']=browser.version
        page=browser.new_page(viewport={'width':1280,'height':800})
        page.on('pageerror',lambda e:R['errors'].append(str(e)))
        page.on('console',lambda m:R['warnings' if m.type=='warning' else 'errors'].append(m.text) if m.type in ('warning','error') else None)
        page.on('response',lambda r:R['errors'].append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch18/');page.locator('#cover').click();page.evaluate('setPlaying(false);setCaptions(true)');page.evaluate('document.fonts.ready')
        def snap(b,t):
            page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[b,t]);d=page.evaluate(DOM);R['geometry'].append({'beat':b,'t':t,'dom':d});return d
        def shot(name):
            p=OUT/(name+'.png');page.screenshot(path=str(p));return p
        if MODE=='audio':
            page.evaluate('setSpeed(1.5)')
            for width,height in [(1280,800),(1920,1080)]:
                page.set_viewport_size({'width':width,'height':height})
                for bid in T:
                    if width==1280:
                        cmd=['ffmpeg','-v','error','-i',str(ROOT/f'site/gaozhong-wuli/ch18/audio/zh/{bid}.mp3'),'-f','null','-'];dec=subprocess.run(cmd,capture_output=True);check('完整MP3解码 '+bid,dec.returncode==0 and not dec.stderr,{'cmd':cmd,'exit':dec.returncode,'stderr':dec.stderr.decode()})
                    page.locator('#segs button').nth(list(T).index(bid)).focus();page.keyboard.press('Enter');start=time.monotonic();samples=[];images=[];last_snap=-10;targets=sorted({.7,T[bid]['dur']-.2,*(c[0]+.5 for c in T[bid]['cues']),*(v+.2 for v in T[bid]['marks'].values())});captured=set()
                    while time.monotonic()-start<T[bid]['dur']+8:
                        s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,waiting:P.waiting,playing:P.playing,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,paused:P.audio.paused,ended:P.audio.ended,error:P.audio.error?.code||null}:null,cc:document.getElementById('bCC').getAttribute('aria-pressed'),caption:document.getElementById('caption').textContent})")
                        s['wall']=time.monotonic()-start;samples.append(s)
                        if s['id']!=bid or s['waiting']:break
                        if s['audio'] and s['audio']['t']>.15 and s['playing']:
                            d=page.evaluate(LAYOUT);d.update({'viewport':[width,height],'audio':s['audio']});R['layout'].append(d)
                            check('真实全段CC字幕布局 '+str((width,bid,round(s['t'],2))),not d['capOverlaps'] and not d['textOverlaps'],{'cap':d['capOverlaps'],'text':d['textOverlaps']})
                            expected=next((c[1] for c in reversed(T[bid]['cues']) if c[0]<=d['t']+.03),'')
                            if all(abs(d['t']-c[0])>.12 for c in T[bid]['cues']):check('真实字幕内容 '+str((width,bid,round(s['t'],2))),d['caption']==(expected if bid in LECTURES else ''))
                            for j,t in enumerate(targets):
                                if j not in captured and s['t']>=min(t,T[bid]['dur']-.05):
                                    captured.add(j);images.append(shot(f'playing-{width}-{bid}-{s["t"]:.3f}'));break
                        page.wait_for_timeout(150)
                    active=[s for s in samples if s['id']==bid and s['audio']];first=active[0] if active else None;maximum=max((s['audio']['t'] for s in active),default=0)
                    check('从零真实完整媒体 '+str((width,bid)),first and first['audio']['t']<.35 and maximum>=T[bid]['dur']-.15 and not any(s['afail'] or s['audio']['error'] for s in active),{'first':first,'maximum':maximum,'expected':T[bid]['dur']})
                    check('媒体时钟随墙钟推进 '+str((width,bid)),len(active)>2 and any(active[i+1]['audio']['t']>active[i]['audio']['t']+.03 for i in range(len(active)-1)))
                    check('实际音画时钟 '+str((width,bid)),all(abs(s['t']-s['audio']['t'])<.65 for s in active if s['audio']['t']>.15 and not s['audio']['ended']))
                    R['playback'].append({'viewport':[width,height],'beat':bid,'wall_seconds':time.monotonic()-start,'samples':samples,'captured_targets':len(captured),'target_count':len(targets)});sheet(images,f'playing-sheet-{width}-{bid}');save();print('played',width,bid,len(active),'failures',len(R['failures']),flush=True)
            browser.close();return
        for bid,n in N.items():
            clean=lambda s:re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
            plain=re.sub(r'\[\[.*?\]\]','',n)
            check('旁白字幕词缓存一致 '+bid,clean(plain)==clean(''.join(c[1] for c in T[bid]['cues']))==clean(''.join(w[1] for w in W[bid]['words'])))
            duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(ROOT/f'site/gaozhong-wuli/ch18/audio/zh/{bid}.mp3')]))
            check('媒体实际时长 '+bid,close(duration,T[bid]['dur'],.08))
            for mark in re.findall(r'\[\[(.*?)\]\]',n):check('词触发点 '+bid+'/'+mark,min(abs(w[0]-T[bid]['marks'][mark]) for w in W[bid]['words'])<.002)
        physical_images=[]
        def time_at(b,t):
            m=T[b]['marks']
            if b=='change':return m['start']+(m['enter']-m['start'])*t if t<=1 else m['enter']+(m['end']-m['enter'])*(t-1)/4
            if b=='stop':return m['go']+(T[b]['dur']-m['go']-.4)*t/3
            return m['go']+(m['calc']-m['go']-.3)*t/2
        for bid,ts in [('stop',[0,.3,1,2,2.9,3,3.05]),('change',[0,.3,.999,1,1.001,2,3,4.9,5,5.05]),('inverse',[0,.25,1,1.75,2,2.05])]:
            for tt in ts:
                d=snap(bid,time_at(bid,tt));t=max(0,min(2 if bid=='inverse' else 5 if bid=='change' else 3,tt))
                if bid=='inverse':x=2*t+1.5*t*t;v=2+3*t;expected=[400+20*x,385+15*x];scale=25
                elif bid=='change' and t>=1:u=t-1;x=5+4*u-.5*u*u;v=4-u;expected=[250+50*x,450];scale=50
                else:x=6*t-t*t;v=6-2*t;expected=[250+50*x,450];scale=50
                actual=d['blocks'][0]['origin'];check('物理CTM位移 '+str((bid,tt)),all(close(a,e,.0002) for a,e in zip(actual,expected)),{'actual':actual,'expected':expected})
                numbers=[]
                for text in d['texts']:
                    if text.startswith('t = '):numbers=[float(z) for z in re.findall(r'[-+]?\d+\.?\d*',text)]
                check('显示时钟位移速度 '+str((bid,tt)),len(numbers)==3 and all(close(a,e,.0052) for a,e in zip(numbers,[t,x,v])),numbers)
                if bid=='inverse':
                    corners=d['blocks'][0]['corners'];check('斜面底边相切且无穿入 '+str(tt),all(close(y-(.75*x+85),0,.001) for x,y in corners[2:]) and all(y<=.75*x+85+.001 for x,y in corners),corners)
                if bid=='change' and .999<=tt<=1.001:check('交界加速度归属 '+str(tt),any(('a = -2' if tt<1 else 'a = -1') in s for s in d['texts']),d['texts'])
                physical_images.append(shot(f'physics-{bid}-{tt:.3f}'))
            for t in ([.4,1.5,2.5] if bid=='stop' else [.4,1.5,3,4.5] if bid=='change' else [.3,1,1.7]):
                h=.05;ds=[snap(bid,time_at(bid,t+z))['blocks'][0]['origin'] for z in [-h,0,h]]
                direction=[.8,.6] if bid=='inverse' else [1,0];xs=[sum(q*z for q,z in zip(d,direction))/scale for d in ds];vel=(xs[2]-xs[0])/(2*h);acc=(xs[2]-2*xs[1]+xs[0])/h**2
                ev=2+3*t if bid=='inverse' else 4-(t-1) if bid=='change' and t>=1 else 6-2*t;ea=3 if bid=='inverse' else -1 if bid=='change' and t>=1 else -2
                check('CTM一阶差分 '+str((bid,t)),close(vel,ev,.002),{'actual':vel,'expected':ev});check('CTM二阶差分 '+str((bid,t)),close(acc,ea,.003),{'actual':acc,'expected':ea})
        for name,target in [('start',[0,0,6]),('enter',[1,5,4]),('end',[5,13,0])]:
            d=snap('change',T['change']['marks'][name]);nums=next([float(z) for z in re.findall(r'[-+]?\d+\.?\d*',s)] for s in d['texts'] if s.startswith('t = '));check('旁白精确标记同步 '+name,nums==target,nums)
        for bid,t in [('force',T['force']['dur']-.1),('slope',8),('slope',T['slope']['dur']-.1),('pressure',T['pressure']['dur']-.1)]:
            d=snap(bid,t);vs=[v for v in d['vectors'] if v['visible']]
            if bid=='slope':
                expected={'gravity':[0,200],'support':[96,-128],'resistance':[-48,-36],'parallel':[96,72],'normal':[-96,128]}
                for v in vs:
                    delta=[b-a for a,b in zip(v['start'],v['end'])];check('真实受力箭头端点 '+v['id']+str(t),all(close(a,b,.001) for a,b in zip(delta,expected[v['id']])),v)
                check('分量替代原力 '+str(t),[v['id'] for v in vs]==(['gravity','support','resistance'] if t<13 else ['parallel','normal','support','resistance']),[v['id'] for v in vs])
            elif bid=='pressure':
                deltas=[[b-a for a,b in zip(v['start'],v['end'])] for v in vs];check('支持压力等长反向法线',deltas==[[96,-128],[-96,128]],deltas);check('压力作用点位于斜面',close(vs[1]['start'][1],.75*vs[1]['start'][0]+62.5),vs[1])
            physical_images.append(shot(f'physics-{bid}-{t:.3f}'))
        for fraction in [0,.25,.5,.75,1,1.02]:
            t=T['contact']['marks']['grow']+fraction*(T['contact']['marks']['limit']-T['contact']['marks']['grow']-.3);d=snap('contact',t);q=max(0,min(1,fraction));a=10/math.sqrt(3)*q;nl=20/math.sqrt(3)+2*a;nr=20/math.sqrt(3)-2*a;vectors={v['id']:v for v in d['vectors']}
            check('左支持真实长度 '+str(fraction),close(scalar(vectors['left-contact']),6*nl,.001),vectors['left-contact']);check('右支持真实长度 '+str(fraction),close(scalar(vectors['right-contact']),6*nr,.001),vectors['right-contact']);check('共同加速度箭头 '+str(fraction),close(scalar(vectors['contact-acceleration']),30*a,.001))
            for i,j in [(0,1),(0,2),(1,2)]:check('圆筒真实相切 '+str((fraction,i,j)),close(math.dist(d['circles'][i]['center'],d['circles'][j]['center']),120,.001))
            physical_images.append(shot(f'physics-contact-{fraction:.2f}'))
        sheet(physical_images,'physical-sheet')
        for bid in LECTURES:
            for t in [T[bid]['dur']/2,T[bid]['dur']-.1]:
                direct=snap(bid,t);page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid);page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}',t);stepped=page.evaluate(DOM)
                check('重建与逐步重播 '+str((bid,t)),direct==stepped);R['replay'].append({'beat':bid,'t':t,'equal':direct==stepped})
        for width,height in [(1280,800),(1920,1080)]:
            page.set_viewport_size({'width':width,'height':height});page.locator('#bRestart').click();frames=[]
            for bid,solutions in [('q1',SOL[:1]),('q2',SOL[1:2]),('final1',SOL[2:])]:
                page.locator('#segs button').nth(list(T).index(bid)).click()
                for sol in solutions:
                    page.locator('.prompt').wait_for();page.wait_for_timeout(500);prompt=page.locator('.prompt').inner_text();ans=sol['answer']
                    if isinstance(ans,list):
                        for i in range(len(ans)):page.locator('input.box').nth(i).fill('999')
                        page.get_by_role('button',name=re.compile('^检查')).click()
                    else:page.locator('button.opt').nth(0).click()
                    page.locator('.fb.no').wait_for();score_wrong=page.evaluate('JSON.parse(JSON.stringify(SCORE))');check('每题真实错答 '+str((width,sol['id'])),True)
                    if isinstance(ans,list):
                        for i,a in enumerate(ans):page.locator('input.box').nth(i).fill(a)
                        page.get_by_role('button',name=re.compile('^检查')).click()
                    else:page.locator('button.opt').nth(ans-1).click()
                    page.locator('.fb.ok').wait_for();page.wait_for_timeout(600);check('每题真实改对且首分不洗 '+str((width,sol['id'])),page.evaluate('JSON.stringify(SCORE)')==json.dumps(score_wrong,separators=(',',':')))
                    geom=page.evaluate("()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,text:e.textContent}};return {stage:box(document.getElementById('stage')),items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(box)}}")
                    st=geom['stage'];check('题卡反馈边界 '+str((width,sol['id'])),all(not q['width'] or not q['height'] or q['x']>=st['x']-1 and q['right']<=st['right']+1 and q['y']>=st['y']-1 and q['bottom']<=st['bottom']+1 for q in geom['items']),geom)
                    frames.append(shot(f'question-{width}-{sol["id"]}'));R['questions'].append({'viewport':[width,height],'id':sol['id'],'prompt':prompt,'answer':ans,'feedback':page.locator('.fb').inner_text(),'score_first_wrong':score_wrong,'score_after_correct':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'geometry':geom});page.locator('.card .btn.go').click()
            page.wait_for_timeout(600);check('七题完成卡 '+str(width),page.locator('.fin').count()==1 and page.evaluate('Object.keys(SCORE).length===7'));frames.append(shot(f'finish-{width}'));sheet(frames,f'questions-sheet-{width}')
            stored=page.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY))');check('第18课完成进度 '+str(width),18 in stored.get('done',[]),stored)
            links=page.evaluate("()=>({finish:document.querySelector('.fin a').href,home:document.getElementById('bHome').href})");check('完成卡回目录导航 '+str(width),links['finish']==links['home'],links)
            page.keyboard.press('r');check('完成卡R重播清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(0).click();page.locator('.fb.no').wait_for();page.locator('button.opt').nth(1).click();page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(1).click();check('离开回访保留首错 '+str(width),page.evaluate("SCORE['c-boundary'].right===0"));page.locator('#bRestart').click();check('重启清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
        check('页面资源脚本零错误',not R['errors'],R['errors']);browser.close()
try:run()
except Exception:R['exception']=traceback.format_exc();print(R['exception'],flush=True)
finally:save()
print(json.dumps({'mode':MODE,'checks':len(R['checks']),'failures':len(R['failures']),'exception':R.get('exception'),'sha_unchanged':R['sha_unchanged'],'geometry':len(R['geometry']),'layout':len(R['layout']),'questions':len(R['questions']),'replay':len(R['replay']),'playback':len(R['playback']),'sheets':len(R['sheets'])},ensure_ascii=False),flush=True)
