"""第十六课授权冻结版独立终验，仅写自有证据与脚本。"""
import ast, hashlib, json, math, os, re, subprocess, sys, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch16-independent'
for k in list(os.environ):
    if 'proxy' in k.lower():os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
F=json.loads((ROOT/'books/gaozhong-wuli/review/ch16/freeze.json').read_text());PROTECTED={**F['course_sha256'],**F['protected_sha256']}
CORE={'site/gaozhong-wuli/ch16/index.html':'a0ee4fdcc7b193b00b58bc72462d6bdce70c78488242136214d49cee8ec0455e','site/gaozhong-wuli/ch16/audio/zh/timings.js':'e34ac42a23d468c9650f07319fd562f60c71eb431ad829ed70402df5f7d4279a','content/gaozhong-wuli/ch16/narration.zh.json':'8ff07dd7d88ef6f8d1577bd46c5037ecb83e7274002067f1e4951ad0d61dc80e'}
def hashes():return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in PROTECTED}
mode='audio' if '--audio' in sys.argv else 'supplement' if '--supplement' in sys.argv else 'audit'
R={'auditor':'second-law-reviewer','mode':mode,'authorized_sha256':CORE,'sha_before':hashes(),'checks':[],'failures':[],'geometry':[],'layout':[],'questions':[],'playback':[],'replay':[],'sheets':[]}
def check(name,ok,detail=None):
    c={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(c)
    if not ok:R['failures'].append(c)
def save():
    R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after'];R['status']='测试异常须调查' if 'exception' in R else '自动完成，尚须人工审图及合并结论'
    (OUT/f'{mode}.json').write_text(json.dumps(R,ensure_ascii=False,indent=2))
def assigned(path,name):return next(ast.literal_eval(n.value) for n in ast.parse((ROOT/path).read_text()).body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in n.targets))
BASE=assigned('tools/gaozhong-wuli/ch12_composition_audit.py','DOM');LAYOUT=assigned('tools/gaozhong-wuli/ch12_layout_review.py','GEOMETRY')
DOM=r'''()=>{const p=scene.lastElementChild,inv=document.getElementById('stage').getCTM().inverse(),pt=(e,x,y)=>{let z=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(inv);return [z.x,z.y]},cir=e=>({center:pt(e,+e.getAttribute('cx'),+e.getAttribute('cy')),bottom:pt(e,+e.getAttribute('cx'),+e.getAttribute('cy')+ +e.getAttribute('r')),r:+e.getAttribute('r')});let train=p.querySelector('[data-train]'),ball=p.querySelector('[data-ball]'),pivot=p.querySelector('[data-pivot]'),rope=p.querySelector('[data-rope]');return {cars:[...p.querySelectorAll('[data-car]')].map(e=>({origin:pt(e,0,0),wheels:[...e.querySelectorAll('circle')].map(cir)})),train:train?{origin:pt(train,0,0),wheels:[...train.children].filter(e=>e.tagName==='circle'&&+e.getAttribute('r')===22).map(cir),ball:pt(ball,0,0),pivot:cir(pivot).center,rope:{length:rope.getTotalLength(),start:pt(rope,rope.getPointAtLength(0).x,rope.getPointAtLength(0).y),end:pt(rope,rope.getPointAtLength(rope.getTotalLength()).x,rope.getPointAtLength(rope.getTotalLength()).y)}}:null,reference:[...p.querySelectorAll('[data-angle-reference]')].map(e=>({d:e.getAttribute('d'),dash:e.getAttribute('stroke-dasharray')}))}}'''
raw=(ROOT/'site/gaozhong-wuli/ch16/audio/zh/timings.js').read_text();T=json.loads(raw[raw.index('{'):raw.rindex('}')+1]);N=json.loads((ROOT/'content/gaozhong-wuli/ch16/narration.zh.json').read_text())['beats'];W=json.loads((ROOT/'content/gaozhong-wuli/ch16/narration.zh.timings.json').read_text());lectures=[b for b in T if b not in ['q1','q2','final1','finish']]
SOL=[{'id':'c-direction','answer':2,'derivation':'F向左则a向左，v向右与a反向，此刻速率减小；力不维持速度。'},{'id':'c-train','answer':2,'derivation':'球在地面系与车同向加速，T与mg矢量和水平向右，不是相对车静止就平衡。'},{'id':'p-1','answer':['9','3'],'derivation':'向右正，15−6=9 N；a=9/3=3 m/s²，均向右。'},{'id':'p-2','answer':['1200'],'derivation':'a=(0−8)/4=−2 m/s²；f=600×2=1200 N，只到首次停止。'},{'id':'p-3','answer':['1'],'derivation':'(1800−1200)/600=1 m/s²向前，不能用1800/600。'},{'id':'p-4','answer':['4'],'derivation':'竖直Tcosθ=mg，水平Tsinθ=ma，θ对竖直，a=10×.4=4 m/s²。'},{'id':'p-5','answer':2,'derivation':'定质量惯性系a同合外力，v瞬时零不约束a为零，相对加速车静止不意味着平衡。'}];R['independent_solutions']=SOL
RED='#c8402f';ORAN='#c77a22'
def near(a,b,tol=.003):return len(a)==len(b) and all(abs(x-y)<tol for x,y in zip(a,b))
def clean(s):return re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
def sheet(paths,name):
    for j in range(0,len(paths),8):
        chunk=paths[j:j+8];canvas=Image.new('RGB',(1280,420*math.ceil(len(chunk)/2)),'#eee');draw=ImageDraw.Draw(canvas)
        for i,path in enumerate(chunk):
            im=Image.open(path).convert('RGB');im.thumbnail((640,396));x=i%2*640;y=i//2*420;canvas.paste(im,(x,y+24));draw.text((x+4,y+4),path.stem,fill='black')
        dest=OUT/f'{name}-{j//8+1}.jpg';canvas.save(dest,quality=93);R['sheets'].append(str(dest.relative_to(ROOT)))
def run():
    for p,h in PROTECTED.items():check('全部55冻结保护SHA '+p,R['sha_before'][p]==h)
    for p,h in CORE.items():check('main直接授权核心SHA '+p,R['sha_before'][p]==h)
    for p,h in F['evidence_sha256'].items():check('制作证据只核SHA '+p,hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h)
    if R['failures']:raise RuntimeError('授权或保护不符，停止')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1280,'height':800});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.type+':'+m.text) if m.type in ('error','warning') else None);page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch16/');page.locator('#cover').click();page.evaluate('setPlaying(false);setCaptions(true)');page.evaluate('document.fonts.ready')
        def snap(b,t):
            page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[b,t]);d={'shape':page.evaluate(DOM),'base':page.evaluate(BASE)};R['geometry'].append({'beat':b,'t':t,'dom':d});return d
        def measure(b,physical_t):
            end={'brake':5,'drive':4,'train':2}[b];go=T[b]['marks']['go'];return snap(b,go+physical_t/end*max(1,T[b]['dur']-go-.4))
        if mode=='audio':
            page.evaluate('setSpeed(1.5)')
            for i,b in enumerate(T):
                dec=subprocess.run(['ffmpeg','-v','error','-i',str(ROOT/f'site/gaozhong-wuli/ch16/audio/zh/{b}.mp3'),'-f','null','-'],capture_output=True);check('完整MP3解码 '+b,dec.returncode==0,dec.stderr.decode())
                page.locator('#segs button').nth(i).focus();page.keyboard.press('Enter');start=time.monotonic();samples=[]
                while time.monotonic()-start<T[b]['dur']+5:
                    s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,waiting:P.waiting,playing:P.playing,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,paused:P.audio.paused,ended:P.audio.ended,error:P.audio.error?.code||null}:null,caption:document.getElementById('caption').textContent})");samples.append(s)
                    if s['id']!=b or s['waiting']:break
                    page.wait_for_timeout(70)
                adv=[s for s in samples if s['id']==b and s['audio'] and s['audio']['t']>.15];first=next((s for s in samples if s['id']==b and s['audio']),None)
                check('真实从零完整播放 '+b,bool(adv) and first['audio']['t']<.3 and max(s['audio']['t'] for s in adv)>T[b]['dur']-.15 and not any(s['afail'] or s['audio']['error'] for s in adv),{'first':first,'max':max((s['audio']['t'] for s in adv),default=0),'dur':T[b]['dur']})
                check('音画时钟 '+b,all(abs(s['t']-s['audio']['t'])<.65 for s in adv if not s['audio']['ended']))
                check('实际播放字幕 '+b,all(s['caption']==('' if b not in lectures else next((c[1] for c in reversed(T[b]['cues']) if c[0]<=s['t']+.03),'')) for s in adv if all(abs(s['t']-c[0])>.1 for c in T[b]['cues'])))
                R['playback'].append({'beat':b,'wall_seconds':time.monotonic()-start,'samples':samples});save()
            check('浏览器错警HTTP',not errors,errors);browser.close();return
        if mode=='supplement':
            for b,scale,acc,end in [('brake',24,-2,5),('drive',60,1,4),('train',30,5,2)]:
                for tt in [.25,end/2,end-.25]:
                    h=.1;ds=[measure(b,tt+off) for off in [-h,0,h]];get=lambda d:d['shape']['train']['origin'][0] if b=='train' else d['shape']['cars'][0]['origin'][0];xs=list(map(get,ds));v=(xs[2]-xs[0])/(2*h);a=(xs[2]-2*xs[1]+xs[0])/h**2
                    expected_v=(10-2*tt)*scale if b=='brake' else tt*acc*scale
                    check('真实CTM独立差分速度 '+str((b,tt)),abs(v-expected_v)<.03,{'actual':v,'expected':expected_v});check('真实CTM独立二阶差分加速度 '+str((b,tt)),abs(a-acc*scale)<.05,{'actual':a,'expected':acc*scale})
            page.locator('#segs button').nth(list(T).index('finish')).click();page.wait_for_timeout(650);page.keyboard.press('r');check('完成卡真实键R清分',page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            for b,t,w,h in [('brake',T['brake']['dur']-.2,1920,1080),('drive',T['drive']['marks']['go']+.05,1280,800),('train',T['train']['dur']-.2,1920,1080),('components',T['components']['marks']['parts']+.5,1280,800)]:
                page.set_viewport_size({'width':w,'height':h});snap(b,t);page.wait_for_function('P.audio&&P.audio.readyState>=2');page.evaluate('t=>{P.audio.currentTime=t;P.t=t;setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(150);d=page.evaluate(LAYOUT);R['layout'].append(d);check('重点真实playing CC '+b,d['playing'] and d['cc']=='true' and not d['capOverlaps'] and not d['textOverlaps']);path=OUT/f'detail-{w}-{b}.png';page.screenshot(path=str(path));R['sheets'].append(str(path.relative_to(ROOT)));page.evaluate('setPlaying(false)')
            check('补充浏览器错警HTTP',not errors,errors);browser.close();return
        for b,n in N.items():
            plain=re.sub(r'\[\[.*?\]\]','',n);check('旁白cue词缓存 '+b,clean(plain)==clean(''.join(c[1] for c in T[b]['cues']))==clean(''.join(w[1] for w in W[b]['words'])))
            dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(ROOT/f'site/gaozhong-wuli/ch16/audio/zh/{b}.mp3')]))
            check('时标音频时长 '+b,abs(dur-T[b]['dur'])<.08)
            for mark in re.findall(r'\[\[(.*?)\]\]',n):check('mark词起点 '+b+'/'+mark,min(abs(w[0]-T[b]['marks'][mark]) for w in W[b]['words'])<.002)
        def physical(b,t):
            d=snap(b,t);s=d['shape'];v=[z for z in d['base']['vectors'] if z['visible']];go=T[b]['marks'].get('go',0);q=max(0,min(1,(t-go)/max(1,T[b]['dur']-go-.4)))
            if b in ['brake','drive']:
                tt=(5 if b=='brake' else 4)*q;vel=10-2*tt if b=='brake' else tt;acc=-2 if b=='brake' else 1;x=260+(24*(10*tt-tt*tt) if b=='brake' else 30*tt*tt)
                check('汽车真实同钟CTM '+str((b,t)),near(s['cars'][0]['origin'],[x,490]));check('汽车真实轮地接触 '+str((b,t)),all(abs(z['bottom'][1]-525)<.003 for z in s['cars'][0]['wheels']))
                for name,expected in [('velocity',[14*vel,0]),('acceleration',[45*acc,0])]:
                    a=next((z for z in v if z['id']==name),None);check('运动箭头真实端点 '+str((b,t,name)),near(a['delta'],expected) if math.hypot(*expected)>=6 else a is None)
                texts=d['base']['texts'];check('实际物理读数 '+str((b,t)),any(f't = {tt:.2f} s；v = {vel:.2f} m/s；a = {acc:.1f} m/s²'==z for z in texts))
                forces=[z for z in v if near(z['start'],[1040,330])];targets=[[0,-160],[0,160],[-32,0]]+([[48,0]] if b=='drive' else [])
                check('汽车全部真实力统一50N每px '+str((b,t)),len(forces)==len(targets) and all(any(near(z['delta'],tar) for z in forces) for tar in targets))
                check('汽车不越首次停车与边界 '+str((b,t)),vel>=0 and x+64<=1190)
            if b=='train':
                tt=2*q;tr=s['train'];x=320+75*tt*tt;ball=[x+70,420];pivot=[x+160,240]
                check('车球悬点同钟同移 '+str(t),near(tr['origin'],[x,390]) and near(tr['ball'],ball) and near(tr['pivot'],pivot));check('绳端点与长度 '+str(t),near(tr['rope']['start'],pivot) and near(tr['rope']['end'],ball) and abs(tr['rope']['length']-math.sqrt(40500))<.003)
                delta=[pivot[j]-ball[j] for j in [0,1]];check('θ对竖直tan为.5 '+str(t),abs(delta[0]/(-delta[1])-.5)<.0001)
                forces=[z for z in v if near(z['start'],ball)];check('球两真实力竖直平衡水平右 '+str(t),len(forces)==2 and any(near(z['delta'],[0,120]) for z in forces) and any(near(z['delta'],[60,-120]) for z in forces));check('车轮接地且未出轨 '+str(t),all(abs(w['bottom'][1]-602)<.003 and w['center'][0]+w['r']<1180 for w in tr['wheels']))
            if b=='components':
                m=T[b]['marks'];forces=[z for z in v if near(z['start'],[500,450])];deltas=[z['delta'] for z in forces]
                if t>m['real']+.5 and t<m['parts']:check('分解前两真实力 '+str(t),len(forces)==2 and any(near(z,[120,-240]) for z in deltas) and any(near(z,[0,240]) for z in deltas))
                if t>m['parts']+.02:check('分量替代不重复T '+str(t),len(forces)==3 and all(any(near(z,e) for z in deltas) for e in [[120,0],[0,-240],[0,240]]) and not any(near(z,[120,-240]) for z in deltas));check('蓝虚线保留角度参考 '+str(t),len(s['reference'])==1 and s['reference'][0]['dash']=='7 6')
            if b=='law' and t>T[b]['marks']['direction']+.5:check('6N与3N真实矢量和 '+str(t),any(near(z['delta'],[240,0]) for z in v) and any(near(z['delta'],[-120,0]) for z in v))
            return d
        for b in lectures:
            ts={.7,T[b]['dur']/2,T[b]['dur']+.3};ts.update(x+.5 for x in T[b]['marks'].values())
            if b in ['intro','brake','drive','train']:
                go=T[b]['marks']['go'];dur=max(1,T[b]['dur']-go-.4);ts.update(go+dur*f for f in [0,.25,.5,.75,1]);ts.add(go-.02)
            frames=[]
            for t in sorted(ts):
                physical(b,t);path=OUT/f'physics-{b}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path)
            sheet(frames,'physics-sheet-'+b)
        for width,height in [(1280,800),(1920,1080)]:
            page.set_viewport_size({'width':width,'height':height})
            for b in lectures:
                ts={min(T[b]['dur']-.2,c[0]+.5) for c in T[b]['cues']};ts.update(x+.5 for x in T[b]['marks'].values());ts.add(T[b]['dur']+.3)
                if b in ['intro','brake','drive','train']:
                    go=T[b]['marks']['go'];dur=max(1,T[b]['dur']-go-.4);ts.update(go+dur*f for f in [0,.25,.5,.75,1]);ts.add(go-.02)
                frames=[]
                for t in sorted(ts):
                    page.evaluate('id=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false)}',b);page.wait_for_function('P.audio&&P.audio.readyState>=2');page.evaluate('t=>{P.t=t;evalTo(t);P.audio.currentTime=Math.min(t,P.audio.duration-.02);setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(150)
                    d=page.evaluate(LAYOUT);d['viewport']=[width,height];d['requested_t']=t;R['layout'].append(d);expect=next((c[1] for c in reversed(T[b]['cues']) if c[0]<=d['t']+.02),'')
                    check('真实playing CC字幕 '+str((width,b,t)),d['playing'] and d['cc']=='true' and d['captionVisible'] and d['caption']==expect);check('字幕安全区实际bbox '+str((width,b,t)),not d['capOverlaps'],d['capOverlaps']);check('文字实际bbox '+str((width,b,t)),not d['textOverlaps'],d['textOverlaps'])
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
                    page.wait_for_timeout(130);page.locator('.fb.ok').wait_for();check('七题真实正确提交 '+str(width)+sol['id'],True)
                    g=page.evaluate("()=>{let s=document.getElementById('stage').getBoundingClientRect();return {stage:{x:s.x,y:s.y,right:s.right,bottom:s.bottom},items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(e=>{let b=e.getBoundingClientRect();return {text:e.textContent,x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}})}}");ss=g['stage'];check('题卡真实边界 '+str(width)+sol['id'],all(not a['width'] or not a['height'] or a['x']>=ss['x']-1 and a['right']<=ss['right']+1 and a['y']>=ss['y']-1 and a['bottom']<=ss['bottom']+1 for a in g['items']),g)
                    path=OUT/f'question-{width}-{sol["id"]}.png';page.screenshot(path=str(path));frames.append(path);R['questions'].append({'viewport':[width,height],'prompt':prompt,'solution':sol,'feedback':page.locator('.fb').inner_text(),'score':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'geometry':g});page.locator('.card .btn.go').click()
            page.wait_for_timeout(650);check('七题全对完成卡 '+str(width),page.evaluate('Object.keys(SCORE).length===7&&Object.values(SCORE).every(v=>v.right===v.total)') and page.locator('.fin').count()==1)
            path=OUT/f'finish-{width}.png';page.screenshot(path=str(path));frames.append(path);sheet(frames,f'questions-sheet-{width}')
            stored=page.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY))');check('完成进度写16 '+str(width),16 in stored.get('done',[]),stored);links=page.evaluate("()=>({finish:document.querySelector('.fin a').href,home:document.getElementById('bHome').href})");check('完成卡目录导航 '+str(width),links['finish']==links['home'],links)
            page.locator('#bRestart').click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(0).click();check('首错保分 '+str(width),page.evaluate("SCORE['c-direction'].right===0"));page.locator('button.opt').nth(1).click();check('改对不洗分 '+str(width),page.evaluate("SCORE['c-direction'].right===0") and page.locator('.fb.ok').count()==1)
            page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(1).click();check('回访不洗分 '+str(width),page.evaluate("SCORE['c-direction'].right===0"));page.locator('#bRestart').click();check('重启清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            page.locator('#segs button').nth(list(T).index('finish')).click();page.wait_for_timeout(650);page.locator('.fin button').click();check('完成卡按钮重播清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            for b in lectures:
                t=T[b]['dur']-.2;direct=snap(b,t);page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',b);page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}',t);stepped={'shape':page.evaluate(DOM),'base':page.evaluate(BASE)};check('seek步进实际DOM确定性 '+str(width)+b,direct==stepped);R['replay'].append({'viewport':[width,height],'beat':b,'t':t,'equal':direct==stepped})
        check('浏览器错警HTTP',not errors,errors);browser.close()
try:run()
except Exception:R['exception']=traceback.format_exc();print(R['exception'],flush=True)
finally:save()
print(json.dumps({'mode':mode,'checks':len(R['checks']),'failures':len(R['failures']),'exception':R.get('exception'),'sha_unchanged':R['sha_unchanged'],'geometry':len(R['geometry']),'layout':len(R['layout']),'questions':len(R['questions']),'playbacks':len(R['playback']),'sheets':len(R['sheets'])},ensure_ascii=False),flush=True)
