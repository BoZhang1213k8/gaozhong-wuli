"""第十五课授权冻结版独立审核；只写自有证据。"""
import ast, hashlib, json, math, os, re, subprocess, sys, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch15-independent'
for k in list(os.environ):
    if 'proxy' in k.lower():os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
FREEZE=json.loads((ROOT/'books/gaozhong-wuli/review/ch15/freeze.json').read_text())
PROTECTED={**FREEZE['all_frozen_sha256'],**FREEZE['protection_sha256']}
CORE={'site/gaozhong-wuli/ch15/index.html':'cd6fcd72a869494c017c28108c2d17e9104a922109d7da2f45388788d62c8758','site/gaozhong-wuli/ch15/audio/zh/timings.js':'62e87bebbd9b833bcb406c144c3c314a60f274169af201f1bfd03ab203438a4f','content/gaozhong-wuli/ch15/narration.zh.json':'3f4fd075a9ad7ff4061a94942c4cfc407e71f1db4246da2d8fd1faebfb63d69c'}
def hashes():return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in PROTECTED}
mode='audio' if '--audio' in sys.argv else 'supplement' if '--supplement' in sys.argv else 'audit'
R={'auditor':'acceleration-experiment-reviewer','mode':mode,'sha_before':hashes(),'checks':[],'failures':[],'geometry':[],'layout':[],'questions':[],'playback':[],'sheets':[],'boundaries':['仅Chromium，未Firefox','实际解码播放不是人工实时听音','关键帧抽样而非逐帧穷尽，bbox自动检查不代替人工审图','未全量性能/静止段与MP4']}
def check(name,ok,detail=None):
    c={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(c)
    if not ok:R['failures'].append(c)
def save():
    R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after'];R['status']='测试异常，须调查' if 'exception' in R else '自动检查完成，须合并人工审图'
    (OUT/f'{mode}.json').write_text(json.dumps(R,ensure_ascii=False,indent=2))
def assigned(path,name):return next(ast.literal_eval(n.value) for n in ast.parse((ROOT/path).read_text()).body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in n.targets))
BASE=assigned('tools/gaozhong-wuli/ch12_composition_audit.py','DOM');LAYOUT=assigned('tools/gaozhong-wuli/ch12_layout_review.py','GEOMETRY')
DOM=r'''()=>{let p=scene.lastElementChild,inv=document.getElementById('stage').getCTM().inverse();const pt=(e,x,y)=>{let z=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(inv);return [z.x,z.y]};const paths=[...p.querySelectorAll('path')].map(e=>{let l=e.getTotalLength();return {d:e.getAttribute('d'),stroke:e.getAttribute('stroke'),width:e.getAttribute('stroke-width'),length:l,start:l?pt(e,e.getPointAtLength(0).x,e.getPointAtLength(0).y):null,end:l?pt(e,e.getPointAtLength(l).x,e.getPointAtLength(l).y):null,samples:l?[0,.25,.5,.75,1].map(q=>{let z=e.getPointAtLength(l*q);return pt(e,z.x,z.y)}):[],rope:e.hasAttribute('data-rope'),paper:e.hasAttribute('data-paper')}});return {carts:[...p.querySelectorAll('[data-cart]')].map(e=>({origin:pt(e,0,0),wheels:[...e.querySelectorAll('circle')].map(w=>({center:pt(w,+w.getAttribute('cx'),+w.getAttribute('cy')),bottom:pt(w,+w.getAttribute('cx'),+w.getAttribute('cy')+ +w.getAttribute('r'))}))})),circles:[...p.querySelectorAll('circle')].map(e=>({center:pt(e,+(e.getAttribute('cx')||0),+(e.getAttribute('cy')||0)),r:+e.getAttribute('r'),data:e.hasAttribute('data-data-point'),count:e.getAttribute('data-count-point')})),paths,texts:[...p.querySelectorAll('text')].map(e=>({text:e.textContent,point:pt(e,+(e.getAttribute('x')||0),+(e.getAttribute('y')||0))})),rects:[...p.querySelectorAll('rect')].map(e=>({width:+e.getAttribute('width'),height:+e.getAttribute('height'),corner:pt(e,+(e.getAttribute('x')||0),+(e.getAttribute('y')||0))}))}}'''
raw=(ROOT/'site/gaozhong-wuli/ch15/audio/zh/timings.js').read_text();T=json.loads(raw[raw.index('{'):raw.rindex('}')+1]);N=json.loads((ROOT/'content/gaozhong-wuli/ch15/narration.zh.json').read_text())['beats'];W=json.loads((ROOT/'content/gaozhong-wuli/ch15/narration.zh.timings.json').read_text())
lectures=[b for b in T if b not in ['q1','q2','final1','finish']]
SOL=[{'id':'c-compensate','answer':2,'derivation':'不挂槽码保留纸带，轻推后匀速表明沿轨道重力分量抵消阻力。'},{'id':'c-inverse','answer':2,'derivation':'a对1/M近过原点线性才支持反比，单调下降并不充分。'},{'id':'p-1','answer':['0.1','1'],'derivation':'原始间隔1/50=.02s，T=5×.02=.1s；相邻位移差.01m，a=.01/.1²=1m/s²。'},{'id':'p-2','answer':2,'derivation':'控制拉力近似不变，只变车载总质量，并复核阻力补偿及m≪M。'},{'id':'p-3','answer':['2.5'],'derivation':'零初速、匀加速、等时，a乙/a甲=x乙/x甲=.50/.20=2.5。'},{'id':'p-4','answer':2,'derivation':'悬挂物向下加速，mg−T>0；m≪M且理想绳轮下可T≈mg。'},{'id':'p-5','answer':2,'derivation':'一般x=v₀t+at²/2，未知非零v₀不得删初速度项。'}];R['independent_solutions']=SOL
F=[(.1,.21),(.2,.39),(.3,.61),(.4,.79),(.5,1.01)];M=[(.25,.79),(.4,.51),(.5,.39),(.8,.26),(1,.2)]
def near(a,b,tol=.002):return len(a)==len(b) and all(abs(x-y)<tol for x,y in zip(a,b))
def clean(s):return re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
def sheet(paths,name):
    for j in range(0,len(paths),8):
        chunk=paths[j:j+8];canvas=Image.new('RGB',(1280,420*math.ceil(len(chunk)/2)),'#eeeeee');draw=ImageDraw.Draw(canvas)
        for i,path in enumerate(chunk):
            im=Image.open(path).convert('RGB');im.thumbnail((640,396));x=i%2*640;y=i//2*420;canvas.paste(im,(x,y+24));draw.text((x+4,y+4),path.stem,fill='black')
        dest=OUT/f'{name}-{j//8+1}.jpg';canvas.save(dest,quality=93);R['sheets'].append(str(dest.relative_to(ROOT)))
def run():
    for p,h in PROTECTED.items():check('全部冻结保护SHA '+p,R['sha_before'][p]==h)
    for p,h in CORE.items():check('main授权核心SHA '+p,R['sha_before'][p]==h)
    if R['failures']:raise RuntimeError('授权或保护SHA不一致，停止')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1280,'height':800});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.type+':'+m.text) if m.type in ('error','warning') else None);page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch15/');page.locator('#cover').click();page.evaluate('setPlaying(false);setCaptions(true)');page.evaluate('document.fonts.ready')
        if mode=='supplement':
            def measure(b,t):
                page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[b,t]);d=page.evaluate(DOM);R['geometry'].append({'beat':b,'t':t,'shape':d});return d
            for b,endtime in [('intro',2),('setup',1),('friction',2),('double',2)]:
                start=T[b]['marks']['go'];duration=max(1,T[b]['dur']-start-.4)
                for tt in [.2,.7,endtime-.1]:
                    h=.002;ds=[measure(b,start+(tt+z)/endtime*duration) for z in [-h,h]]
                    for i in range(len(ds[0]['carts'])):
                        vel=[(ds[1]['carts'][i]['origin'][j]-ds[0]['carts'][i]['origin'][j])/(2*h) for j in [0,1]]
                        expected=[120*tt,0] if b=='intro' else [220*tt,0] if b=='setup' else [160*math.cos(math.radians(3)),160*math.sin(math.radians(3))] if b=='friction' else [50*(i+1)*tt,0]
                        check('实际CTM差分速度 '+str((b,tt,i)),near(vel,expected,.08),{'actual':vel,'expected':expected})
            for q in [0,.5,1]:
                start=T['setup']['marks']['go'];duration=T['setup']['dur']-start-.4;d=measure('setup',start+q*duration);rope=next(p for p in d['paths'] if p['rope']);dx=110*q*q
                check('实际直绳段620 '+str(q),abs((1080-rope['start'][0])+(rope['end'][1]-470)-620)<.002)
                tangent=page.evaluate("()=>{let e=scene.lastElementChild.querySelector('[data-rope]'),a=1080-e.getPointAtLength(0).x,L=e.getTotalLength();const z=t=>{let p=e.getPointAtLength(t);return [p.x,p.y]};return {top:z(a),afterTop:z(a+.1),right:z(a+Math.PI*10),beforeRight:z(a+Math.PI*10-.1),end:z(L),last:z(L-.1)}}")
                check('实际圆弧切入点及切线 '+str(q),near(tangent['top'],[1080,450],.01) and abs(tangent['afterTop'][1]-450)<.01 and tangent['afterTop'][0]>1080)
                check('实际圆弧切出点及切线 '+str(q),near(tangent['right'],[1100,470],.01) and abs(tangent['beforeRight'][0]-1100)<.01 and tangent['beforeRight'][1]<470)
            for b in ['graphF','graphM','inverse']:
                d=measure(b,T[b]['dur']-.1);ticks=[z for z in d['texts'] if abs(z['point'][0]-262)<.002 and re.fullmatch(r'[\d.]+',z['text'])]
                check('纵轴实际等分度 '+b,len(ticks)==5 and all(abs(z['point'][1]-(628-330*float(z['text'])))<.002 for z in ticks))
            text=' '.join(N.values());check('先通电后释放明确表述','先给计时器通电，再释放小车' in text);check('误差与模拟边界明确','模拟数据' in text and '合理误差' in text and '近似不变' in N['graphM'])
            for b,t,width,height in [('setup',T['setup']['dur']-.2,1920,1080),('friction',T['friction']['dur']-.2,1280,800),('inverse',T['inverse']['dur']-.2,1920,1080),('paper',T['paper']['dur']-.2,1280,800)]:
                page.set_viewport_size({'width':width,'height':height});measure(b,t);page.wait_for_function('P.audio&&P.audio.readyState>=2');page.evaluate('t=>{P.audio.currentTime=t;P.t=t;setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(150);d=page.evaluate(LAYOUT);R['layout'].append(d);check('重点全尺寸playing CC '+b,d['playing'] and d['cc']=='true' and not d['capOverlaps'] and not d['textOverlaps']);page.screenshot(path=str(OUT/f'detail-{width}-{b}.png'));page.evaluate('setPlaying(false)')
            check('补充浏览器错警HTTP',not errors,errors);browser.close();return
        if mode=='audio':
            page.evaluate('setSpeed(1.5)')
            for i,b in enumerate(T):
                dec=subprocess.run(['ffmpeg','-v','error','-i',str(ROOT/f'site/gaozhong-wuli/ch15/audio/zh/{b}.mp3'),'-f','null','-'],capture_output=True);check('完整解码 '+b,dec.returncode==0,dec.stderr.decode())
                page.locator('#segs button').nth(i).focus();page.keyboard.press('Enter');start=time.monotonic();samples=[]
                while time.monotonic()-start<T[b]['dur']+5:
                    s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,waiting:P.waiting,playing:P.playing,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,paused:P.audio.paused,ended:P.audio.ended,error:P.audio.error?.code||null}:null,caption:document.getElementById('caption').textContent})");samples.append(s)
                    if s['id']!=b or s['waiting']:break
                    page.wait_for_timeout(70)
                adv=[s for s in samples if s['id']==b and s['audio'] and s['audio']['t']>.15]
                check('从零实际播放至末端 '+b,bool(adv) and max(s['audio']['t'] for s in adv)>T[b]['dur']-.15 and not any(s['afail'] or s['audio']['error'] for s in adv),{'max':max((s['audio']['t'] for s in adv),default=0),'duration':T[b]['dur'],'first':samples[0]})
                check('音画同钟 '+b,all(abs(s['t']-s['audio']['t'])<.65 for s in adv if not s['audio']['ended']))
                check('实播字幕匹配 '+b,all(s['caption']==('' if b not in lectures else next((c[1] for c in reversed(T[b]['cues']) if c[0]<=s['t']+.03),'')) for s in adv if all(abs(s['t']-c[0])>.1 for c in T[b]['cues'])))
                R['playback'].append({'beat':b,'wall_seconds':time.monotonic()-start,'samples':samples});save()
            check('音频浏览器错警HTTP',not errors,errors);browser.close();return
        for b,n in N.items():
            plain=re.sub(r'\[\[.*?\]\]','',n);check('旁白cue词缓存 '+b,clean(plain)==clean(''.join(c[1] for c in T[b]['cues']))==clean(''.join(w[1] for w in W[b]['words'])))
            dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(ROOT/f'site/gaozhong-wuli/ch15/audio/zh/{b}.mp3')]))
            check('时标音频时长 '+b,abs(dur-T[b]['dur'])<.08)
            for mark in re.findall(r'\[\[(.*?)\]\]',n):check('mark词起点 '+b+'/'+mark,min(abs(w[0]-T[b]['marks'][mark]) for w in W[b]['words'])<.002)
        def snap(b,t):
            page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[b,t]);d={'shape':page.evaluate(DOM),'base':page.evaluate(BASE)};R['geometry'].append({'beat':b,'t':t,'dom':d});return d
        def physical(b,t):
            d=snap(b,t);s=d['shape'];mk=T[b]['marks'];q=max(0,min(1,(t-mk.get('go',0))/max(1,T[b]['dur']-mk.get('go',0)-.4)))
            if b=='intro':check('开场车同钟二次位移 '+str(t),near(s['carts'][0]['origin'],[330+240*q*q,540]))
            if b=='setup':
                dx=110*q*q;rope=next(p for p in s['paths'] if p['rope']);paper=next(p for p in s['paths'] if p['paper']);hook=[525+dx,450];end=[1100,535+dx]
                check('车与槽码同钟同位移 '+str(t),near(s['carts'][0]['origin'],[460+dx,450]) and near(next(r['corner'] for r in s['rects'] if r['width']==44),[1078,555+dx]))
                check('绳两端连接和切向路径 '+str(t),near(rope['start'],hook) and near(rope['end'],end) and re.search(r'H1080A20 20 0 0 1 1100 470V',rope['d']) is not None)
                check('绳总长含圆弧 '+str(t),abs(rope['length']-(620+10*math.pi))<.02,{'actual':rope['length'],'straight':620,'arc':10*math.pi})
                check('纸带连车且车槽码不碰边界 '+str(t),near(paper['end'],[405+dx,463]) and 460+dx+65<1060 and 555+dx+40<745)
                check('实际轮底贴水平轨 '+str(t),all(abs(w['bottom'][1]-485)<.002 for w in s['carts'][0]['wheels']))
            if b=='friction' and t>=mk['go']:
                a=math.radians(3);x=200+320*q;point=lambda x,y:[250+x*math.cos(a)-y*math.sin(a),430+x*math.sin(a)+y*math.cos(a)]
                check('3度父变换下匀速轨迹 '+str(t),near(s['carts'][0]['origin'],point(x,-35)))
                check('倾斜父变换轮底贴轨 '+str(t),all(near(w['bottom'],point(x+off,0)) for w,off in zip(s['carts'][0]['wheels'],[-33,33])))
                check('补偿拖纸带无悬挂 '+str(t),near(next(p for p in s['paths'] if p['paper'])['end'],point(x-55,-22)) and not any(p['rope'] for p in s['paths']) and not any(r['width']==44 for r in s['rects']))
            if b=='double':
                tt=2*q
                for i,a in enumerate([1,2]):check('双车同钟零初速匀加速 '+str((t,i)),near(s['carts'][i]['origin'],[300+25*a*tt*tt,390+165*i]))
                if tt>.01:check('双车实际位移比 '+str(t),abs((s['carts'][1]['origin'][0]-300)/(s['carts'][0]['origin'][0]-300)-2)<.002)
            if b=='paper':
                dots=sorted([c for c in s['circles'] if c['r'] in [2.5,6]],key=lambda c:c['center'][0]);check('原始及计数点共16个 '+str(t),len(dots)==16)
                for i,c in enumerate(dots):
                    tt=i*.02;check('原始点同钟匀加速 '+str((t,i)),near(c['center'],[280+6000*(.25*tt+.5*tt*tt),400]))
                counts=[c['center'][0] for c in dots if c['count'] is not None];check('计数点间距180240300 '+str(t),near([counts[i+1]-counts[i] for i in range(3)],[180,240,300]))
            if b in ['graphF','graphM','inverse']:
                data=F if b=='graphF' else M;w=570 if b=='inverse' else 650;xmax=.5 if b=='graphF' else 4 if b=='inverse' else 1
                for i,(x,y) in enumerate(data):
                    xx=1/x if b=='inverse' else x;check('实际描点坐标 '+str((b,t,i)),near([c for c in s['circles'] if c['data']][i]['center'],[280+w*xx/xmax,620-330*y]))
                texts=[z['text'] for z in s['texts']];label='F /N' if b=='graphF' else '(1/M) /kg⁻¹' if b=='inverse' else 'M /kg';check('图轴实际物理量单位 '+b,label in texts and 'a /(m·s⁻²)' in texts)
                ticks=[z for z in s['texts'] if abs(z['point'][1]-654)<.002 and re.fullmatch(r'[\d.]+',z['text'])];check('横轴等分度真实坐标 '+b,all(abs(z['point'][0]-(280+w*float(z['text'])/xmax))<.002 for z in ticks) and len(ticks)>=4)
                trend=next(p for p in s['paths'] if p['stroke']=='#1f8a5f');expected=[280+w,290 if b!='inverse' else 356]
                if b!='graphM':check('趋势线近原点及斜率 '+b,near(trend['start'],[280,620]) and near(trend['end'],expected))
                check('模拟数据相对理想关系误差 '+b,all(abs(y-(2*x if b=='graphF' else .2/x))<=.011 for x,y in data))
            if b=='force' and t>mk['less']+.5:
                vs=[v for v in d['base']['vectors'] if v['visible']];check('槽码上拉下重箭头真实方向 '+str(t),any(near(v['start'],[970,430]) and near(v['end'],[970,335]) for v in vs) and any(near(v['start'],[970,450]) and near(v['end'],[970,590]) for v in vs))
            return d
        for b in lectures:
            ts={.7,T[b]['dur']/2,T[b]['dur']+.3};ts.update(min(T[b]['dur']+.3,x+.5) for x in T[b]['marks'].values())
            if b in ['intro','setup','friction','double']:
                start=T[b]['marks']['go'];dur=max(1,T[b]['dur']-start-.4);ts.update(start+dur*f for f in [0,.25,.5,.75,1]);ts.add(start-.02)
            frames=[]
            for t in sorted(ts):
                physical(b,t);path=OUT/f'physics-{b}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path)
            sheet(frames,'physics-sheet-'+b)
        for width,height in [(1280,800),(1920,1080)]:
            page.set_viewport_size({'width':width,'height':height})
            for b in lectures:
                ts={min(T[b]['dur']-.2,c[0]+.5) for c in T[b]['cues']};ts.update(x+.5 for x in T[b]['marks'].values());ts.add(T[b]['dur']+.3)
                if b in ['intro','setup','friction','double']:
                    start=T[b]['marks']['go'];dur=max(1,T[b]['dur']-start-.4);ts.update(start+dur*f for f in [0,.25,.5,.75,1]);ts.add(start-.02)
                frames=[]
                for t in sorted(ts):
                    page.evaluate('id=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false)}',b);page.wait_for_function('P.audio&&P.audio.readyState>=2')
                    page.evaluate('t=>{P.t=t;evalTo(t);P.audio.currentTime=Math.min(t,P.audio.duration-.02);setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(150)
                    d=page.evaluate(LAYOUT);d['viewport']=[width,height];d['requested_t']=t;R['layout'].append(d);expect=next((c[1] for c in reversed(T[b]['cues']) if c[0]<=d['t']+.02),'')
                    check('真实playing CC字幕 '+str((width,b,t)),d['playing'] and d['cc']=='true' and d['captionVisible'] and d['caption']==expect)
                    check('字幕安全区实际bbox '+str((width,b,t)),not d['capOverlaps'],d['capOverlaps']);check('文字实际bbox '+str((width,b,t)),not d['textOverlaps'],d['textOverlaps'])
                    path=OUT/f'cc-{width}-{b}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path);page.evaluate('setPlaying(false)')
                sheet(frames,f'cc-sheet-{width}-{b}')
            page.locator('#bRestart').click();frames=[]
            for b,sols in [('q1',SOL[:1]),('q2',SOL[1:2]),('final1',SOL[2:])]:
                page.locator('#segs button').nth(list(T).index(b)).click()
                for sol in sols:
                    prompt=page.locator('.prompt').inner_text();ans=sol['answer']
                    if isinstance(ans,list):
                        for i,a in enumerate(ans):page.locator('input.box').nth(i).fill(a)
                        page.get_by_role('button',name=re.compile('^检查')).click()
                    else:page.locator('button.opt').nth(ans-1).click()
                    page.wait_for_timeout(130);page.locator('.fb.ok').wait_for();check('七题真实作答 '+str(width)+sol['id'],True)
                    g=page.evaluate("()=>{let s=document.getElementById('stage').getBoundingClientRect();return {stage:{x:s.x,y:s.y,right:s.right,bottom:s.bottom},items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(e=>{let b=e.getBoundingClientRect();return {text:e.textContent,x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}})}}");ss=g['stage'];check('题卡实际边界 '+str(width)+sol['id'],all(not a['width'] or not a['height'] or a['x']>=ss['x']-1 and a['right']<=ss['right']+1 and a['y']>=ss['y']-1 and a['bottom']<=ss['bottom']+1 for a in g['items']),g)
                    path=OUT/f'question-{width}-{sol["id"]}.png';page.screenshot(path=str(path));frames.append(path);R['questions'].append({'viewport':[width,height],'prompt':prompt,'solution':sol,'feedback':page.locator('.fb').inner_text(),'score':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'geometry':g});page.locator('.card .btn.go').click()
            page.wait_for_timeout(650);check('七题全对完成卡 '+str(width),page.evaluate('Object.keys(SCORE).length===7&&Object.values(SCORE).every(v=>v.right===v.total)') and page.locator('.fin').count()==1)
            path=OUT/f'finish-{width}.png';page.screenshot(path=str(path));frames.append(path);sheet(frames,f'questions-sheet-{width}')
            stored=page.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY))');check('完成进度写15 '+str(width),15 in stored.get('done',[]),stored)
            links=page.evaluate("()=>({finish:document.querySelector('.fin a').href,home:document.getElementById('bHome').href})");check('完成卡目录导航 '+str(width),links['finish']==links['home'],links)
            page.locator('#bRestart').click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(0).click();check('首错留分 '+str(width),page.evaluate("SCORE['c-compensate'].right===0"));page.locator('button.opt').nth(1).click();check('改对不洗分 '+str(width),page.evaluate("SCORE['c-compensate'].right===0") and page.locator('.fb.ok').count()==1)
            page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(1).click();check('回访不洗分 '+str(width),page.evaluate("SCORE['c-compensate'].right===0"));page.locator('#bRestart').click();check('重启清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            page.locator('#segs button').nth(list(T).index('finish')).click();page.wait_for_timeout(650);page.locator('.fin button').click();check('完成卡重播清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            for b in lectures:
                t=T[b]['dur']-.2;direct=snap(b,t);page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',b);page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}',t);stepped={'shape':page.evaluate(DOM),'base':page.evaluate(BASE)};check('seek步进真实DOM重播 '+str(width)+b,direct==stepped)
        check('浏览器错警HTTP',not errors,errors);browser.close()
try:run()
except Exception:R['exception']=traceback.format_exc();print(R['exception'],flush=True)
finally:save()
print(json.dumps({'mode':mode,'checks':len(R['checks']),'failures':len(R['failures']),'exception':R.get('exception'),'sha_unchanged':R['sha_unchanged'],'geometry':len(R['geometry']),'layout':len(R['layout']),'questions':len(R['questions']),'playbacks':len(R['playback']),'sheets':len(R['sheets'])},ensure_ascii=False),flush=True)
