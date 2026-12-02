"""第十三课冻结版独立只读审核；只写本脚本和独立证据。"""
import ast, hashlib, json, math, os, re, subprocess, sys, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageOps, ImageDraw
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch13-independent'
if not OUT.exists(): OUT.mkdir()
for k in list(os.environ):
    if 'proxy' in k.lower(): os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
CORE=[ROOT/'site/gaozhong-wuli/ch13/index.html',ROOT/'site/gaozhong-wuli/ch13/audio/zh/timings.js',ROOT/'content/gaozhong-wuli/ch13/narration.zh.json']
EXPECTED=['17dbf12dd203d5f59049ee2097c5dc8923bc00af010e2176e1005c23a9bce19f','7669a338e44366ba02654c07ca4ad626a1fcf21898e4e912db59b8f9cb7db7ea','f74ad632fea805f0a465271294bdc4397f7543ead64da3d724fd03f74037c702']
FILES=CORE+list(CORE[1].parent.glob('*.mp3'))+[ROOT/'content/gaozhong-wuli/ch13/narration.zh.timings.json']
def hashes(): return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in FILES}
mode='audio' if '--audio' in sys.argv else 'supplement' if '--supplement' in sys.argv else 'audit'
R={'auditor':'equilibrium-reviewer','mode':mode,'sha_before':hashes(),'checks':[],'failures':[],'geometry':[],'layout':[],'questions':[],'playback':[],'frames':[],'boundaries':['Chromium实测；未实时听审、未Firefox、未全量性能、未导出MP4','真实DOM箭杆起点和箭尖量向量；bbox只作候选，另实看截图','教材已实看书72—75，章末书76—77不当正文']}
def save():
    R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after']
    R['status']='中断' if 'exception' in R else '自动检查完成，另须人工审图'
    (OUT/f'{mode}.json').write_text(json.dumps(R,ensure_ascii=False,indent=2))
def check(name,ok,detail=None):
    c={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(c)
    if not ok:R['failures'].append(c)
for p,h in zip(CORE,EXPECTED):
    if hashlib.sha256(p.read_bytes()).hexdigest()!=h:raise RuntimeError('冻结SHA不符 '+str(p))
raw=CORE[1].read_text();T=json.loads(raw[raw.index('{'):raw.rindex('}')+1]);N=json.loads(CORE[2].read_text())['beats']
W=json.loads(FILES[-1].read_text())
def clean(s):return re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
if mode=='audit':
    for beat,n in N.items():
        plain=re.sub(r'\[\[.*?\]\]','',n)
        check('旁白字幕词缓存 '+beat,clean(plain)==clean(''.join(c[1] for c in T[beat]['cues']))==clean(''.join(w[1] for w in W[beat]['words'])))
        dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(CORE[1].parent/f'{beat}.mp3')]))
        check('MP3时长 '+beat,abs(dur-T[beat]['dur'])<.08,{'actual':dur,'timings':T[beat]['dur']})
        decode=subprocess.run(['ffmpeg','-v','error','-i',str(CORE[1].parent/f'{beat}.mp3'),'-f','null','-'],capture_output=True)
        check('完整解码 '+beat,decode.returncode==0,decode.stderr.decode())
        for mark in re.findall(r'\[\[(.*?)\]\]',n):
            at=T[beat]['marks'][mark];nearest=min(W[beat]['words'],key=lambda w:abs(w[0]-at))
            check('mark词时标 '+beat+'/'+mark,abs(nearest[0]-at)<.002,{'at':at,'word':nearest})
R['independent_solutions']=[{'id':'c-remove','answer':2,'derivation':'原ΣF=0，撤向右8N后剩余=-F撤=左8N。'},{'id':'c-components','answer':2,'derivation':'分量替代G不重复计入；无额外垂面力时N=Gcosθ。'},{'id':'p-1','answer':2,'derivation':'保持匀速直线意味着速度矢量不变；最高点瞬时零与匀速率曲线均不满足。'},{'id':'p-2','answer':['10'],'derivation':'右6、上8合力sqrt(36+64)=10N右上，第三力10N左下。'},{'id':'p-3','answer':['30','18'],'derivation':'下挂物24N静止，Tcosθ=24，T=30；H=Tsinθ=18。'},{'id':'p-4','answer':['40','30'],'derivation':'G50，N=50×.8=40；f=50×.6=30，沿面向上。'},{'id':'p-5','answer':['2'],'derivation':'已滑动匀速Gsinθ=μGcosθ，h/b=.4，b5故h2m；不保证静止启动。'}]
def assigned_string(path,name):
    tree=ast.parse(path.read_text())
    return next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in n.targets))
DOM=assigned_string(ROOT/'tools/gaozhong-wuli/ch12_composition_audit.py','DOM')
LAYOUT=assigned_string(ROOT/'tools/gaozhong-wuli/ch12_layout_review.py','GEOMETRY')
BLUE='#2f6fd0';GREEN='#1f8a5f';ORANGE='#d1741a';RED='#c8402f'
lectures=[k for k in T if k not in ['q1','q2','final1','finish']]
def near(a,b,tol=.04):return len(a)==len(b) and all(abs(x-y)<tol for x,y in zip(a,b))
def vectors(d,c):return [v for v in d['vectors'] if v['visible'] and v['color']==c]
def sheet(paths,name):
    thumbw=640;thumbh=420;cols=2;rows=math.ceil(len(paths)/cols)
    canvas=Image.new('RGB',(cols*thumbw,rows*thumbh),'#eeeeee');draw=ImageDraw.Draw(canvas)
    for i,path in enumerate(paths):
        im=Image.open(path).convert('RGB');im.thumbnail((thumbw,thumbh-24));x=(i%cols)*thumbw;y=(i//cols)*thumbh
        canvas.paste(im,(x,y+24));draw.text((x+5,y+5),Path(path).stem,fill='black')
    dest=OUT/(name+'.jpg');canvas.save(dest,quality=90);R['frames'].append(str(dest.relative_to(ROOT)))

def run():
 with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1280,'height':800});errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.type+':'+m.text) if m.type in ('error','warning') else None)
    page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch13/');page.locator('#cover').click();page.evaluate('setPlaying(false);setCaptions(true)');page.evaluate('document.fonts.ready')
    if mode=='supplement':
        frames=[]
        for width,height in [(1280,800),(1920,1080)]:
            page.set_viewport_size({'width':width,'height':height})
            cases=[('state',T['state']['marks']['run']+x) for x in [2,4,6,8]]+[('three',T['three']['marks']['remove']+x) for x in [-.15,.02,.5]]+[('slope',x) for x in [16,20,24,27.4]]
            for beat,t in cases:
                page.evaluate('id=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false)}',beat);page.wait_for_function('P.audio&&P.audio.readyState>=2')
                page.evaluate('t=>{P.t=t;evalTo(t);P.audio.currentTime=t;setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(80)
                d=page.evaluate(LAYOUT);d['viewport']=[width,height];R['layout'].append(d)
                check('补充动作真实playing与CC '+str(width)+beat+str(t),d['playing'] and d['cc']=='true' and d['captionVisible'] and not d['capOverlaps'] and not d['textOverlaps'],d)
                path=OUT/f'extra-{width}-{beat}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path);page.evaluate('setPlaying(false)')
            page.locator('#segs button').nth(14).click();page.wait_for_timeout(650);path=OUT/f'finish-{width}.png';page.screenshot(path=str(path));frames.append(path);check('补充完成卡 '+str(width),page.locator('.fin').count()==1)
        for i in range(0,len(frames),8):sheet(frames[i:i+8],'extra-sheet-'+str(i//8+1))
        check('浏览器错警',not errors,errors);browser.close();return
    if mode=='audio':
        for i,beat in enumerate(T):
            page.locator('#segs button').nth(i).focus();page.keyboard.press('Enter');start=time.monotonic();samples=[]
            while time.monotonic()-start<T[beat]['dur']+5:
                s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,playing:P.playing,waiting:P.waiting,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,ready:P.audio.readyState,paused:P.audio.paused,ended:P.audio.ended,src:P.audio.src}:null,caption:document.querySelector('#caption').textContent})")
                samples.append(s)
                if s['id']!=beat or s['waiting']:break
                page.wait_for_timeout(300)
            current=[s for s in samples if s['id']==beat];advanced=[s for s in current if s['audio'] and s['audio']['t']>0]
            check('完整实际音频播放 '+beat,bool(advanced) and max(s['audio']['t'] for s in advanced)>T[beat]['dur']-.5 and not any(s['afail'] for s in current),{'last':samples[-1],'max_audio':max((s['audio']['t'] for s in advanced),default=0)})
            check('真实播放时钟与音频同钟 '+beat,all(abs(s['t']-s['audio']['t'])<.7 for s in advanced if not s['audio']['ended']))
            R['playback'].append({'beat':beat,'wall_seconds':time.monotonic()-start,'samples':samples});save()
        check('浏览器错警',not errors,errors);browser.close();return
    def snap(beat,t):
        page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[beat,t])
        d=page.evaluate(DOM);R['geometry'].append({'beat':beat,'t':t,'dom':d});return d
    for beat in lectures:
        ts={.8,T[beat]['dur']/2,T[beat]['dur']-.2}
        ts.update(at+.8 for at in T[beat]['marks'].values())
        if beat=='three':ts.update(T[beat]['marks']['remove']+x for x in [-.001,0,.001,.03])
        if beat=='state':ts.update(T[beat]['marks']['run']+x for x in [0,2,4,6,8])
        if beat in ['intro','slope']:ts.update([1,5,10,15,T[beat]['dur']-.2])
        frames=[];positions=[]
        for t in sorted(ts):
            d=snap(beat,t)
            if beat=='condition':
                a,b,c=[vectors(d,col)[0] for col in [BLUE,GREEN,ORANGE]]
                check('共点3/4/5向量同标度 '+str(t),near(a['delta'],[180,0]) and near(b['delta'],[0,-240]) and near(c['delta'],[-180,240]) and near(a['start'],b['start']) and near(b['start'],c['start']))
                if t>T[beat]['marks']['sum']+.6:
                    aa,bb,cc=[vectors(d,col)[1] for col in [BLUE,GREEN,ORANGE]]
                    check('三力真实闭合 '+str(t),near(aa['end'],bb['start']) and near(bb['end'],cc['start']) and near(cc['end'],aa['start']),[aa,bb,cc])
            if beat=='three':
                removed=bool(vectors(d,BLUE));label='左 3 N' in d['texts'];expect=t<T[beat]['marks']['remove']
                check('撤力箭头标签恰时同步 '+str(t),removed==label==expect,{'removed':removed,'label':label,'expect':expect})
                g,o=vectors(d,GREEN)[0],vectors(d,ORANGE)[0]
                check('撤力剩余真实合力 '+str(t),near([g['delta'][i]+o['delta'][i] for i in [0,1]],[180,0]))
            if beat in ['method','combine']:
                a,b,c=[vectors(d,col)[0] for col in [BLUE,GREEN,ORANGE]]
                check('悬绳方向标度三力和 '+beat+str(t),near(a['delta'],[-180,-240]) and near(b['delta'],[180,0]) and near(c['delta'],[0,240]) and abs(math.hypot(*a['delta'])/6-50)<.01)
                check('悬绳实际绳方向 '+beat+str(t),any(p['d']=='M335 220L560 520H1030M560 520V680' for p in d['paths']) and near(a['start'],[560,520]))
                if beat=='combine' and t>T[beat]['marks']['sum']+.6:check('T加H竖直向上40 '+str(t),near(vectors(d,RED)[0]['delta'],[0,-240]))
            if beat=='orthogonal' and t>T[beat]['marks']['part']+.6:
                bs=vectors(d,BLUE);check('正交替代T分量 '+str(t),len(bs)==3 and near(bs[1]['delta'],[-180,0]) and near(bs[2]['delta'],[0,-240]) and near([bs[1]['delta'][i]+bs[2]['delta'][i] for i in [0,1]],bs[0]['delta']))
            if beat=='state':
                q=max(0,min(1,(t-T[beat]['marks']['run'])/8));actual=2*q
                data=page.evaluate("()=>{const p=scene.lastElementChild,c=p.querySelector('circle'),m=c.getCTM(),s=document.getElementById('stage').getCTM().inverse();const q=new DOMPoint(+c.getAttribute('cx'),+c.getAttribute('cy')).matrixTransform(m).matrixTransform(s);return {x:q.x,y:q.y,text:[...p.querySelectorAll('text')].map(x=>x.textContent)}}")
                check('上抛真实位置读数同钟 '+str(t),abs(data['y']-(560-240*actual+120*actual**2))<.04 and f't = {actual:.2f} s；v = {10-10*actual:.2f} m/s' in data['text'],data)
                check('上抛重力始终非零向下 '+str(t),near(vectors(d,ORANGE)[0]['delta'],[0,120]))
            if beat=='slope':
                a,b,c=[vectors(d,col)[0] for col in [ORANGE,BLUE,GREEN]]
                check('斜面三力实际向量标度及零和 '+str(t),near(a['delta'],[0,140]) and near(b['delta'],[-67.2,-89.6]) and near(c['delta'],[67.2,-50.4]) and near([sum(v['delta'][i] for v in [a,b,c]) for i in [0,1]],[0,0]))
                contact=page.evaluate("()=>{const r=scene.lastElementChild.querySelector('[data-model=slope] rect');return [-45,45].map(x=>{let p=new DOMPoint(x,0).matrixTransform(r.getCTM()).matrixTransform(document.getElementById('stage').getCTM().inverse());return [p.x,p.y]})}")
                check('物块真实底边贴面 '+str(t),all(abs(y-(735-.75*(x-250)))<.04 for x,y in contact),contact)
                positions.append((t,a['start']))
                if t>T[beat]['marks']['part']+.6:
                    parts=vectors(d,ORANGE)[1:];check('重力替代分量矢量和 '+str(t),len(parts)==2 and near([sum(v['delta'][i] for v in parts) for i in [0,1]],a['delta']))
            if beat=='intro':
                pos=page.evaluate("()=>{let e=scene.lastElementChild.querySelector('[data-model] circle');let p=new DOMPoint(+e.getAttribute('cx'),+e.getAttribute('cy')).matrixTransform(e.getCTM()).matrixTransform(document.getElementById('stage').getCTM().inverse());return [p.x,p.y]}");positions.append((t,pos))
            if beat=='height':check('滑道真实三角形4比3 '+str(t),any(p['d']=='M530 690H1150V225L530 690' for p in d['paths']))
            path=OUT/f'physical-{beat}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path)
        if positions:
            velocity=[(12,0) if beat=='intro' else (-10,7.5)][0]
            for (t1,p1),(t2,p2) in zip(positions,positions[1:]):check('全段匀速真实位移 '+beat+str(t2),near([p2[i]-p1[i] for i in [0,1]],[velocity[i]*(t2-t1) for i in [0,1]]),{'t':[t1,t2],'p':[p1,p2]})
        sheet(frames,'physical-sheet-'+beat)
    for width,height in [(1280,800),(1920,1080)]:
        page.set_viewport_size({'width':width,'height':height})
        for beat in lectures:
            frames=[];times={min(T[beat]['dur']-.2,c[0]+.5) for c in T[beat]['cues']};times.add(T[beat]['dur']-.2);times.update(a+.8 for a in T[beat]['marks'].values())
            for t in sorted(times):
                page.evaluate('id=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false)}',beat);page.wait_for_function('P.audio&&P.audio.readyState>=2')
                page.evaluate('t=>{P.t=t;evalTo(t);P.audio.currentTime=t;setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(145)
                d=page.evaluate(LAYOUT);d['viewport']=[width,height];d['requested_t']=t;R['layout'].append(d)
                expect=next((c[1] for c in reversed(T[beat]['cues']) if c[0]<=d['t']+.05),'')
                check('真实playing+CC字幕 '+str(width)+beat+str(t),d['playing'] and d['cc']=='true' and d['captionVisible'] and d['caption']==expect,{'caption':d['caption'],'expect':expect,'t':d['t']})
                check('字幕与正文真实bbox无交叠 '+str(width)+beat+str(t),not d['capOverlaps'],d['capOverlaps'])
                check('正文真实bbox无交叠 '+str(width)+beat+str(t),not d['textOverlaps'],d['textOverlaps'])
                path=OUT/f'cc-{width}-{beat}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path);page.evaluate('setPlaying(false)')
            sheet(frames,f'cc-sheet-{width}-{beat}')
        page.locator('#bRestart').click();qframes=[]
        for beat,sols in [('q1',R['independent_solutions'][:1]),('q2',R['independent_solutions'][1:2]),('final1',R['independent_solutions'][2:])]:
            page.locator('#segs button').nth(list(T).index(beat)).click()
            for sol in sols:
                prompt=page.locator('.prompt').inner_text();ans=sol['answer']
                if isinstance(ans,list):
                    for i,a in enumerate(ans):page.locator('input.box').nth(i).fill(a)
                    page.get_by_role('button',name=re.compile('^检查')).click()
                else:page.locator('button.opt').nth(ans-1).click()
                page.wait_for_timeout(100)
                if page.locator('.fb.ok').count()!=1:
                    info={'sol':sol,'prompt':page.locator('.prompt').inner_text(),'feedback':page.locator('.fb').inner_text(),'inputs':page.locator('input.box').evaluate_all('(es)=>es.map(e=>e.value)'),'state':page.evaluate('({i:P.i,t:P.t,waiting:P.waiting})')}
                    page.screenshot(path=str(OUT/'diagnostic-submit.png'));print('提交诊断',json.dumps(info,ensure_ascii=False),flush=True)
                page.locator('.fb.ok').wait_for();check('真实提交反馈 '+str(width)+sol['id'],True)
                geom=page.evaluate("()=>{let s=document.getElementById('stage').getBoundingClientRect();return {stage:{x:s.x,y:s.y,right:s.right,bottom:s.bottom},items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(e=>{let b=e.getBoundingClientRect();return {text:e.textContent,x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}})}}")
                s=geom['stage'];check('题卡边界 '+str(width)+sol['id'],all(not a['width'] or not a['height'] or a['x']>=s['x']-1 and a['right']<=s['right']+1 and a['y']>=s['y']-1 and a['bottom']<=s['bottom']+1 for a in geom['items']),geom)
                path=OUT/f'question-{width}-{sol["id"]}.png';page.screenshot(path=str(path));qframes.append(path)
                R['questions'].append({'width':width,'prompt':prompt,'solution':sol,'feedback':page.locator('.fb').inner_text(),'score':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'geometry':geom})
                page.locator('.card .btn.go').click()
        check('七题首次全对 '+str(width),page.evaluate('Object.keys(SCORE).length===7&&Object.values(SCORE).every(v=>v.right===v.total)') and page.locator('.fin').count()==1)
        sheet(qframes,f'questions-sheet-{width}')
        page.locator('#bRestart').click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(0).click()
        check('错答首试 '+str(width),page.evaluate("SCORE['c-remove'].right===0"));page.locator('button.opt').nth(1).click();check('改正不洗分 '+str(width),page.evaluate("SCORE['c-remove'].right===0") and page.locator('.fb.ok').count()==1)
        page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(1).click();check('回访不洗分 '+str(width),page.evaluate("SCORE['c-remove'].right===0"))
        page.locator('#bRestart').click();check('重启清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
        page.locator('#segs button').nth(list(T).index('finish')).click();page.locator('.fin button').click();check('完成卡重播清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
        for beat in lectures:
            t=T[beat]['dur']-.2;direct=snap(beat,t)
            page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',beat)
            page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}',t)
            stepped=page.evaluate(DOM);check('seek重播实际DOM一致 '+str(width)+beat,direct==stepped)
    check('浏览器错警',not errors,errors);browser.close()
try:run()
except Exception as e:R['exception']=traceback.format_exc();print(R['exception'])
finally:save()
print(json.dumps({'mode':mode,'checks':len(R['checks']),'failures':len(R['failures']),'sha_unchanged':R['sha_unchanged'],'exception':R.get('exception')},ensure_ascii=False))
