"""第十四课冻结版独立终验；仅写自有脚本与独立证据。"""
import ast, hashlib, json, math, os, re, subprocess, sys, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch14-independent'
if not OUT.exists():
    try: OUT.mkdir()
    except FileExistsError: pass
for k in list(os.environ):
    if 'proxy' in k.lower(): os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
CORE=[ROOT/'site/gaozhong-wuli/ch14/index.html',ROOT/'site/gaozhong-wuli/ch14/audio/zh/timings.js',ROOT/'content/gaozhong-wuli/ch14/narration.zh.json']
EXPECTED=['dcd88e4371be8b5e83a8fc3f13ed303f1b3530cd674c458827374665e468c26b','44a23b7273b26bc5ea2d2e386338b164e281f203453f1a0ea919b9fe22d24ef0','5d3bbb628a29b0cc30d73a2d48489e9b6d4d55b52b8270fcf2605fda67f41669']
FILES=CORE+sorted(CORE[1].parent.glob('*.mp3'))+[ROOT/'content/gaozhong-wuli/ch14/narration.zh.timings.json']
def hashes():return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in FILES}
mode='audio' if '--audio' in sys.argv else 'supplement' if '--supplement' in sys.argv else 'audit'
R={'auditor':'inertia-reviewer','mode':mode,'sha_before':hashes(),'checks':[],'failures':[],'geometry':[],'layout':[],'questions':[],'playback':[],'frames':[],'boundaries':['仅Chromium；未Firefox/人工实时听音/全量性能与静止/MP4','教材亲自ViewImage书79—82，书83下节边界','几何读取SVG实际属性及CTM，不采用dataset作为正确性证据','关键帧抽样不等于逐帧穷尽；bbox候选另须人工审图']}
def save():
    R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after']
    R['status']='中断' if 'exception' in R else '自动检查完成，另须人工审图'
    (OUT/f'{mode}.json').write_text(json.dumps(R,ensure_ascii=False,indent=2))
def check(name,ok,detail=None):
    c={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(c)
    if not ok:R['failures'].append(c)
for p,h in zip(CORE,EXPECTED):
    check('授权冻结SHA '+p.name,hashlib.sha256(p.read_bytes()).hexdigest()==h)
    if not R['checks'][-1]['ok']:raise RuntimeError('授权冻结SHA不符')
raw=CORE[1].read_text();T=json.loads(raw[raw.index('{'):raw.rindex('}')+1]);N=json.loads(CORE[2].read_text())['beats'];W=json.loads(FILES[-1].read_text())
def clean(s):return re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
def assigned_string(path,name):
    return next(ast.literal_eval(n.value) for n in ast.parse(path.read_text()).body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in n.targets))
BASE=assigned_string(ROOT/'tools/gaozhong-wuli/ch12_composition_audit.py','DOM')
LAYOUT=assigned_string(ROOT/'tools/gaozhong-wuli/ch12_layout_review.py','GEOMETRY')
SHAPES=r'''()=>{const p=scene.lastElementChild,s=document.getElementById('stage').getCTM().inverse();const pt=(e,x,y)=>{let a=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(s);return [a.x,a.y]};return {circles:[...p.querySelectorAll('circle')].map(e=>({r:+e.getAttribute('r'),center:pt(e,+(e.getAttribute('cx')||0),+(e.getAttribute('cy')||0)),fill:e.getAttribute('fill')})),rects:[...p.querySelectorAll('rect')].map(e=>({width:+e.getAttribute('width'),height:+e.getAttribute('height'),points:[[0,0],[+e.getAttribute('x'),+e.getAttribute('y')],[+e.getAttribute('x')+(+e.getAttribute('width')),+e.getAttribute('y')+(+e.getAttribute('height'))]].map(([x,y])=>pt(e,x,y))})),paths:[...p.querySelectorAll('path')].map(e=>({d:e.getAttribute('d'),stroke:e.getAttribute('stroke'),width:e.getAttribute('stroke-width'),start:e.getTotalLength()?pt(e,e.getPointAtLength(0).x,e.getPointAtLength(0).y):null,end:e.getTotalLength()?pt(e,e.getPointAtLength(e.getTotalLength()).x,e.getPointAtLength(e.getTotalLength()).y):null}))}}'''
SOL=[{'id':'c-ideal','answer':2,'derivation':'减阻实验只能支持减速变慢趋势，零阻力极限仍须理想推理。'}, {'id':'c-brake','answer':2,'derivation':'地面系车减速，上身保持原速度趋势造成相对前倾；惯性非力。'}, {'id':'p-1','answer':['12','4'],'derivation':'惯性系不受力保持4m/s向右，3s位移4×3=12m；末速4m/s。'}, {'id':'p-2','answer':3,'derivation':'同一3kg物体质量不变，速度0到8m/s不改变惯性。'}, {'id':'p-3','answer':2,'derivation':'力改变速度矢量；匀速不需非零合力维持；瞬间v0不能推出无受力。'}, {'id':'p-4','answer':3,'derivation':'静止、匀速、受力加速三者均有惯性。'}, {'id':'p-5','answer':2,'derivation':'惯性以质量量度；4kg乙大于1kg甲，与同速无关。'}]
R['independent_solutions']=SOL
BLUE='#2f6fd0';GREEN='#1f8a5f';ORANGE='#d1741a';RED='#c8402f'
lectures=[b for b in T if b not in ['q1','q2','final1','finish']]
def near(a,b,tol=.05):return len(a)==len(b) and all(abs(x-y)<tol for x,y in zip(a,b))
def vec(d,c):return [v for v in d['base']['vectors'] if v['color']==c and v['visible']]
def sheet(paths,name):
    canvas=Image.new('RGB',(1280,420*math.ceil(len(paths)/2)),'#eeeeee');draw=ImageDraw.Draw(canvas)
    for i,path in enumerate(paths):
        im=Image.open(path).convert('RGB');im.thumbnail((640,396));x=i%2*640;y=i//2*420;canvas.paste(im,(x,y+24));draw.text((x+5,y+5),Path(path).stem,fill='black')
    dest=OUT/(name+'.jpg');canvas.save(dest,quality=92);R['frames'].append(str(dest.relative_to(ROOT)))
def run():
 with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1280,'height':800});errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.type+':'+m.text) if m.type in ('error','warning') else None)
    page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch14/');page.locator('#cover').click();page.evaluate('setPlaying(false);setCaptions(true)');page.evaluate('document.fonts.ready')
    if mode=='supplement':
        def measure(beat,t):
            page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[beat,t]);return page.evaluate(SHAPES)
        mk=T['brake']['marks'];duration=T['brake']['dur']-mk['go']-.4;e=2*(mk['belt']-mk['go'])/duration
        for physical_t in [.2,.5,e-.005,e+.005,1.2,1.6,1.9]:
            h=.002;states=[measure('brake',mk['go']+(physical_t+z)*duration/2) for z in [-h,h]]
            cx=[s['rects'][0]['points'][0][0] for s in states];sx=[next(p for p in s['paths'] if p['width']=='10')['end'][0] for s in states]
            cv=(cx[1]-cx[0])/(2*h);sv=(sx[1]-sx[0])/(2*h);expect=180 if physical_t<e else 180-120*(physical_t-e) if physical_t<2*e else 180-60*physical_t
            check('独立差分车速 '+str(physical_t),abs(cv-(180-60*physical_t))<.04,cv)
            check('独立差分上身速度 '+str(physical_t),abs(sv-expect)<.04,{'actual':sv,'expected':expect,'time':physical_t,'e':e})
        for beat,mark,physical_end,screen_dur,ends in [('incline','go',4,12,[680,880,1130]),('resistance','run',6,9,[])]:
            if beat=='incline':
                L=math.hypot(3,4.5);a=45/L;down=math.sqrt(2*L/a)
                before=measure(beat,T[beat]['marks'][mark]+(down-.00001)/physical_end*screen_dur);after=measure(beat,T[beat]['marks'][mark]+(down+.00001)/physical_end*screen_dur)
                check('斜面底部三轨时间位置连续',all(math.dist(before['circles'][i]['center'],after['circles'][i]['center'])<.02 for i in range(3)))
        frames=[]
        for width,height in [(1280,800),(1920,1080)]:
            page.set_viewport_size({'width':width,'height':height})
            for beat,ts in [('brake',[8,10.7,11,15,20.85]),('frame',[4,9.9,10.3]),('incline',[6,10,14.5]),('law',[T['law']['dur']+.3]),('limit',[T['limit']['dur']+.3]),('inertia',[T['inertia']['dur']+.3])]:
                for t in ts:
                    measure(beat,t);page.wait_for_function('P.audio&&P.audio.readyState>=2');page.evaluate('t=>{P.audio.currentTime=Math.min(t,P.audio.duration-.02);P.t=t;setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(110)
                    d=page.evaluate(LAYOUT);check('补充真实playing CC '+str((width,beat,t)),d['playing'] and d['cc']=='true' and not d['capOverlaps'] and not d['textOverlaps'],d['capOverlaps']+d['textOverlaps']);R['layout'].append(d)
                    path=OUT/f'extra-{width}-{beat}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path);page.evaluate('setPlaying(false)')
        for i in range(0,len(frames),8):sheet(frames[i:i+8],'extra-sheet-'+str(i//8+1))
        page.locator('#segs button').nth(list(T).index('finish')).click();page.wait_for_timeout(650)
        stored=page.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY))')
        check('真实完成进度写入第14课',14 in stored.get('done',[]),stored)
        links=page.evaluate("()=>({finish:document.querySelector('.fin a').href,home:document.getElementById('bHome').href})")
        check('完成卡目录导航正确',links['finish']==links['home'],links)
        check('补充浏览器错警与HTTP',not errors,errors);browser.close();return
    if mode=='audio':
        page.evaluate('setSpeed(1.5)')
        for i,beat in enumerate(T):
            decode=subprocess.run(['ffmpeg','-v','error','-i',str(CORE[1].parent/f'{beat}.mp3'),'-f','null','-'],capture_output=True);check('完整解码 '+beat,decode.returncode==0,decode.stderr.decode())
            page.locator('#segs button').nth(i).focus();page.keyboard.press('Enter');start=time.monotonic();samples=[]
            while time.monotonic()-start<T[beat]['dur']+5:
                s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,playing:P.playing,waiting:P.waiting,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,paused:P.audio.paused,ended:P.audio.ended,src:P.audio.src}:null,caption:document.querySelector('#caption').textContent})");samples.append(s)
                if s['id']!=beat or s['waiting']:break
                page.wait_for_timeout(220)
            current=[s for s in samples if s['id']==beat];adv=[s for s in current if s['audio'] and s['audio']['t']>.2]
            check('完整实际音频播放 '+beat,bool(adv) and max(s['audio']['t'] for s in adv)>T[beat]['dur']-.45 and not any(s['afail'] for s in current),{'max_audio':max((s['audio']['t'] for s in adv),default=0),'last':samples[-1]})
            check('音画时钟同钟 '+beat,all(abs(s['t']-s['audio']['t'])<.65 for s in adv if not s['audio']['ended']))
            check('实播字幕匹配 '+beat,all(s['caption']==('' if beat not in lectures else next((c[1] for c in reversed(T[beat]['cues']) if c[0]<=s['t']+.05),'')) for s in adv if all(abs(s['t']-c[0])>.08 for c in T[beat]['cues'])))
            R['playback'].append({'beat':beat,'wall_seconds':time.monotonic()-start,'samples':samples});save()
        check('浏览器错警与HTTP',not errors,errors);browser.close();return
    for beat,n in N.items():
        plain=re.sub(r'\[\[.*?\]\]','',n)
        check('旁白字幕词缓存 '+beat,clean(plain)==clean(''.join(c[1] for c in T[beat]['cues']))==clean(''.join(w[1] for w in W[beat]['words'])))
        dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(CORE[1].parent/f'{beat}.mp3')]))
        check('MP3时长 '+beat,abs(dur-T[beat]['dur'])<.08)
        for mark in re.findall(r'\[\[(.*?)\]\]',n):
            at=T[beat]['marks'][mark];word=min(W[beat]['words'],key=lambda w:abs(w[0]-at));check('mark词时标 '+beat+'/'+mark,abs(word[0]-at)<.002,word)
    def snap(beat,t):
        page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[beat,t])
        d={'base':page.evaluate(BASE),'shape':page.evaluate(SHAPES)};R['geometry'].append({'beat':beat,'t':t,'dom':d});return d
    def physical(beat,t):
        d=snap(beat,t);s=d['shape'];mk=T[beat]['marks'];texts=d['base']['texts']
        if beat=='resistance':
            tt=6*max(0,min(1,(t-mk['run'])/9));vs=vec(d,ORANGE);fs=vec(d,RED)
            for i,a in enumerate([1,.4,0]):
                u=min(tt,3/a) if a else tt;x=270+35*(3*u-.5*a*u*u);v=max(0,3-a*tt)
                check('阻力同钟实际位置 '+str((t,i)),near(s['rects'][i]['points'][0],[x,[350,500,650][i]]))
                expected=[v*42,0]
                check('速度箭头真实标度 '+str((t,i)),any(near(z['start'],[x,[290,440,590][i]]) and near(z['delta'],expected) for z in vs) if v*42>=6 else not any(abs(z['start'][1]-[290,440,590][i])<.1 for z in vs))
                check('阻力真实方向停后消失 '+str((t,i)),any(near(z['delta'],[-a*70,0]) and abs(z['start'][1]-[332,482,632][i])<.1 for z in fs) if v>0 and a else not any(abs(z['start'][1]-[332,482,632][i])<.1 for z in fs))
        if beat=='incline':
            tt=4*max(0,min(1,(t-mk['go'])/12));L=math.hypot(3,4.5);a=45/L;down=math.sqrt(2*L/a);vb=a*down
            for i,end in enumerate([680,880,1130]):
                if tt<=down:
                    dist=.5*a*tt*tt;expected=[300+60*dist*3/L,280+60*dist*4.5/L]
                else:
                    run=(end-480)/60;ul=math.hypot(run,4.5);ua=45/ul;tau=min(tt-down,vb/ua);dist=vb*tau-.5*ua*tau*tau;expected=[480+60*dist*run/ul,550-60*dist*4.5/ul]
                check('理想斜面质点真实贴轨同钟 '+str((t,i)),near(s['circles'][i]['center'],expected))
                if tt>=3.9:check('斜面真实同高最高点 '+str((t,i)),near(s['circles'][i]['center'],[end,280]))
        if beat=='law':check('无力匀速真实位置 '+str(t),near(s['rects'][1]['points'][0],[300+18*t,630]) and near(s['rects'][0]['points'][0],[380,430]))
        if beat=='limit' and t>mk['flat']:
            check('水平极限持续匀速 '+str(t),near(s['circles'][0]['center'],[280+25*(t-mk['flat']),594]))
        if beat=='change':
            q=max(0,min(1,(t-mk['go'])/8));tt=2*q;angle=math.pi*(1+q);center=[480+120*math.cos(angle),645+120*math.sin(angle)]
            check('加速轨迹和速度真实标度 '+str(t),near(s['rects'][0]['points'][0],[280+70*(tt+.5*tt*tt),400]) and near(vec(d,ORANGE)[0]['delta'],[50*(1+tt),0]))
            v=vec(d,ORANGE)[1];check('转弯真实速度切线等长 '+str(t),near(s['circles'][0]['center'],center) and near(v['start'],center) and near(v['delta'],[-65*math.sin(angle),65*math.cos(angle)]) and abs(sum((center[i]-[480,645][i])*v['delta'][i] for i in [0,1]))<.1)
        if beat=='brake':
            duration=T[beat]['dur']-mk['go']-.4;e=2*(mk['belt']-mk['go'])/duration;tt=2*max(0,min(1,(t-mk['go'])/duration));x=300+180*tt-30*tt*tt;u=max(0,min(e,tt-e));r=30*tt*tt if tt<=e else 30*e*e+60*e*u-30*u*u if tt<2*e else 60*e*e
            torso=next(p for p in s['paths'] if p['width']=='10');foot=next(p for p in s['paths'] if p['d']=='M5 -110L40 -65L45 -25');belt=next(p for p in s['paths'] if p['stroke']==GREEN)
            shoulder=torso['end'];hip=torso['start'];check('车实际轨迹SI读数 '+str(t),near(s['rects'][0]['points'][0],[x,647]) and f't = {tt:.2f} s；车速 = {((180-60*tt)/30):.1f} m/s' in texts)
            check('足部约束随车且躯干刚体95 '+str(t),near(foot['end'],[x+45,622]) and near(hip,[x+5,537]) and abs(math.dist(hip,shoulder)-95)<.04)
            check('上身实际水平轨迹 '+str(t),abs(shoulder[0]-(x+5+r))<.04,{'physical_t':tt,'engage':e,'shoulder':shoulder,'xcar':x,'relative':r})
            check('安全带起效与向后水平力 '+str(t),bool(belt['d'])==(tt>=e) and (near(vec(d,RED)[0]['delta'],[-100,0]) and near(vec(d,RED)[0]['start'],shoulder) if tt>=e else not vec(d,RED)))
            if tt>=e:
                coords=[float(a) for a in re.findall(r'-?\d*\.?\d+(?:e[-+]?\d+)?',belt['d'])];local=[coords[2],coords[3]]
                check('安全带实际肩点相连 '+str(t),near([x+local[0],647+local[1]],shoulder))
        if beat=='frame':
            tt=2*max(0,min(1,(t-mk['go'])/8));paper=s['rects'][0];ball=s['circles'][0];left=paper['points'][1][0];right=paper['points'][2][0]
            check('纸片加速与球真实不动 '+str(t),abs(left-(180+60*tt*tt))<.03 and near(ball['center'],[440,487]))
            check('纸参考真实坐标相对左加速 '+str(t),abs(ball['center'][0]-left-(260-60*tt*tt))<.03)
            check('抽纸全过程球仍贴纸受支持 '+str(t),left<=ball['center'][0]<=right and abs(ball['center'][1]+ball['r']-paper['points'][1][1])<.03)
        return d
    cases={b:{.7,T[b]['dur']/2,T[b]['dur']-.2} for b in lectures}
    for b in lectures:cases[b].update(a+.6 for a in T[b]['marks'].values())
    cases['resistance'].update(T['resistance']['marks']['run']+z for z in [0,2,4.49,4.51,8,9,10])
    cases['incline'].update(T['incline']['marks']['go']+z for z in [0,2,3.4,3.43,3.45,6,9,12])
    cases['change'].update(T['change']['marks']['go']+z for z in [0,2,4,6,8])
    cases['brake'].update([3.202,5,8,10.905,10.907,13,16,18.609,18.611,20.744])
    cases['frame'].update(T['frame']['marks']['go']+z for z in [0,2,4,6,8])
    for beat in lectures:
        frames=[]
        for t in sorted(cases[beat]):
            physical(beat,t);path=OUT/f'physical-{beat}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path)
        sheet(frames,'physical-sheet-'+beat)
    for width,height in [(1280,800),(1920,1080)]:
        page.set_viewport_size({'width':width,'height':height})
        for beat in lectures:
            frames=[];times={min(T[beat]['dur']-.2,c[0]+.5) for c in T[beat]['cues']};times.add(T[beat]['dur']-.2);times.update(a+.5 for a in T[beat]['marks'].values())
            if beat in ['resistance','incline','change','brake','frame','limit','law']:times.update([T[beat]['dur']/2,T[beat]['dur']-.7])
            if beat=='brake':times.update([5,8,10.65,10.95,15,18.7])
            for t in sorted(times):
                page.evaluate('id=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false)}',beat);page.wait_for_function('P.audio&&P.audio.readyState>=2')
                page.evaluate('t=>{P.t=t;evalTo(t);P.audio.currentTime=t;setCaptions(true);setPlaying(true)}',t);page.wait_for_timeout(150)
                d=page.evaluate(LAYOUT);d['viewport']=[width,height];d['requested_t']=t;R['layout'].append(d)
                expect=next((c[1] for c in reversed(T[beat]['cues']) if c[0]<=d['t']+.02),'')
                check('真实playing+CC字幕 '+str(width)+beat+str(t),d['playing'] and d['cc']=='true' and d['captionVisible'] and d['caption']==expect)
                check('字幕正文实际bbox '+str(width)+beat+str(t),not d['capOverlaps'],d['capOverlaps'])
                check('正文实际bbox '+str(width)+beat+str(t),not d['textOverlaps'],d['textOverlaps'])
                path=OUT/f'cc-{width}-{beat}-{t:.3f}.png';page.screenshot(path=str(path));frames.append(path);page.evaluate('setPlaying(false)')
            sheet(frames,f'cc-sheet-{width}-{beat}')
        page.locator('#bRestart').click();qframes=[]
        for beat,sols in [('q1',SOL[:1]),('q2',SOL[1:2]),('final1',SOL[2:])]:
            page.locator('#segs button').nth(list(T).index(beat)).click()
            for sol in sols:
                prompt=page.locator('.prompt').inner_text();ans=sol['answer']
                if isinstance(ans,list):
                    for i,a in enumerate(ans):page.locator('input.box').nth(i).fill(a)
                    page.get_by_role('button',name=re.compile('^检查')).click()
                else:page.locator('button.opt').nth(ans-1).click()
                page.wait_for_timeout(130);page.locator('.fb.ok').wait_for();check('七题真实提交 '+str(width)+sol['id'],True)
                geom=page.evaluate("()=>{let s=document.getElementById('stage').getBoundingClientRect();return {stage:{x:s.x,y:s.y,right:s.right,bottom:s.bottom},items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(e=>{let b=e.getBoundingClientRect();return {text:e.textContent,x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}})}}")
                ss=geom['stage'];check('实际题卡边界 '+str(width)+sol['id'],all(not a['width'] or not a['height'] or a['x']>=ss['x']-1 and a['right']<=ss['right']+1 and a['y']>=ss['y']-1 and a['bottom']<=ss['bottom']+1 for a in geom['items']),geom)
                path=OUT/f'question-{width}-{sol["id"]}.png';page.screenshot(path=str(path));qframes.append(path);R['questions'].append({'viewport':[width,height],'prompt':prompt,'solution':sol,'feedback':page.locator('.fb').inner_text(),'score':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'geometry':geom});page.locator('.card .btn.go').click()
        page.wait_for_timeout(650);check('首次全对完成卡 '+str(width),page.evaluate('Object.keys(SCORE).length===7&&Object.values(SCORE).every(v=>v.right===v.total)') and page.locator('.fin').count()==1)
        path=OUT/f'finish-{width}.png';page.screenshot(path=str(path));qframes.append(path);sheet(qframes,f'questions-sheet-{width}')
        page.locator('#bRestart').click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(0).click();check('错答首次分 '+str(width),page.evaluate("SCORE['c-ideal'].right===0"));page.locator('button.opt').nth(1).click();check('改正不洗分 '+str(width),page.evaluate("SCORE['c-ideal'].right===0") and page.locator('.fb.ok').count()==1)
        page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(1).click();check('回访不洗分 '+str(width),page.evaluate("SCORE['c-ideal'].right===0"))
        page.locator('#bRestart').click();check('重启清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
        page.locator('#segs button').nth(list(T).index('finish')).click();page.wait_for_timeout(650);page.locator('.fin button').click();check('完成卡重播清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
        for beat in lectures:
            t=T[beat]['dur']-.2;direct=snap(beat,t);page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',beat);page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}',t);stepped={'base':page.evaluate(BASE),'shape':page.evaluate(SHAPES)};check('seek步进真实DOM重播 '+str(width)+beat,direct==stepped)
    check('浏览器错警与HTTP',not errors,errors);browser.close()
try:run()
except Exception:R['exception']=traceback.format_exc();print(R['exception'],flush=True)
finally:save()
print(json.dumps({'mode':mode,'checks':len(R['checks']),'failures':len(R['failures']),'sha_unchanged':R['sha_unchanged'],'exception':R.get('exception')},ensure_ascii=False),flush=True)
