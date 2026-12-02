"""第十二课独立只读审计；只产生自己的证据。"""
import os, sys, json, re, math, hashlib, subprocess, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]
REVIEW=ROOT/'books/gaozhong-wuli/review'
OUT=REVIEW/'ch12-independent-audit.json'
URL='http://127.0.0.1:8765/gaozhong-wuli/ch12/'
for k in list(os.environ):
    if 'proxy' in k.lower(): os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
CORE={'index':ROOT/'site/gaozhong-wuli/ch12/index.html','timings':ROOT/'site/gaozhong-wuli/ch12/audio/zh/timings.js','narration':ROOT/'content/gaozhong-wuli/ch12/narration.zh.json'}
EXPECTED={'index':'5ed76e580229e75645e354bbd3ad81dff79a230638bc2c6e35f43b8e28fa2569','timings':'bd6c6397634dab1812af2f0132bf193dca3a0275c9cc44d2cc494386b92dfa87','narration':'ca95658ceaa1517c5ad9bce1152b4b5c1c1f41683a19baaa417828612cf7c144'}
ALL=list(CORE.values())+list((ROOT/'site/gaozhong-wuli/ch12/audio/zh').glob('*.mp3'))+[ROOT/'content/gaozhong-wuli/ch12/narration.zh.timings.json']
def hashes(): return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in ALL}
R={'auditor':'composition-final-reviewer','revision':'最终冻结版；替代旧冻结撤销造成的中断结论','sha_before':hashes(),'checks':[],'failures':[],'questions':[],'geometry':[],'frames':[],'replay':[],'playback':[],'boundaries':['Chromium独立实测；未实时听审，音频以解码/实际时钟/字幕/词级缓存比对','未Firefox、未全量性能、未MP4','七题按最终实际题干独立求解，p-4已明确α从x正向量起']}
def save():
    R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after']
    R['status']='终验完成' if 'exception' not in R else '审计中断，不得用作课程失败结论'
    R['final_verdict']='已测范围通过' if not R['failures'] and not R['issues'] and R['sha_unchanged'] else '不通过，需返修复验' if 'exception' not in R else None
    OUT.write_text(json.dumps(R,ensure_ascii=False,indent=2))
def check(name,ok,detail=None):
    item={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(item)
    if not ok: R['failures'].append(item)
def clean(s): return re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
N=json.loads(CORE['narration'].read_text())['beats']
TS=CORE['timings'].read_text();T=json.loads(TS[TS.index('{'):TS.rindex('}')+1])
W=json.loads((ROOT/'content/gaozhong-wuli/ch12/narration.zh.timings.json').read_text())
R['independent_solutions']=[
 {'id':'c-perpendicular','derivation':'实际题干：右3 N、上4 N，垂直，sqrt(3²+4²)=5 N','answer':['5']},
 {'id':'c-no-double-count','derivation':'分量是重力等效替代，不是三个力；垂面分量朝面内，支持力由面施加且方向不同','answer':'选2'},
 {'id':'p-1','derivation':'8和3 N：180°差的绝对值5 N，0°和11 N','answer':['5','11']},
 {'id':'p-2','derivation':'取右正，9−4=+5 N，向右','answer':'选2'},
 {'id':'p-3','derivation':'垂直6/8 N，sqrt(36+64)=10 N','answer':['10']},
 {'id':'p-4','derivation':'实际题干明确α是与水平向右x正向夹角，右上力两分量均正；Fx=10×0.6=+6 N、Fy=10×0.8=+8 N，sqrt(6²+8²)=10 N','answer':['6','8']},
 {'id':'p-5','derivation':'20 N重力在30°斜面沿面投影=20sin30°=10 N，向下','answer':['10']},
]
for k,p in CORE.items(): check('冻结SHA '+k,hashlib.sha256(p.read_bytes()).hexdigest()==EXPECTED[k])
for beat,n in N.items():
    plain=re.sub(r'\[\[.*?\]\]','',n)
    cues=''.join(c[1] for c in T[beat]['cues'])
    words=''.join(w[1] for w in W[beat]['words'])
    dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(ROOT/f'site/gaozhong-wuli/ch12/audio/zh/{beat}.mp3')]))
    info={'beat':beat,'dur':T[beat]['dur'],'mp3_duration':dur,'marks':T[beat]['marks'],'word_count':len(W[beat]['words']),'cue_count':len(T[beat]['cues'])}
    check(beat+' 旁白字幕文本',clean(plain)==clean(cues),info)
    check(beat+' 词级缓存文本',clean(plain)==clean(words),{'旁白':clean(plain),'词级':clean(words)})
    check(beat+' 音频时长',abs(dur-T[beat]['dur'])<.08,info)
    for mark in re.findall(r'\[\[(.*?)\]\]',n):
        at=T[beat]['marks'][mark]
        nearest=min(W[beat]['words'],key=lambda v:abs(v[0]-at))
        check(beat+' mark '+mark,abs(nearest[0]-at)<.002,{'mark':at,'word':nearest})
R['issues']=[{'severity':'P2','beats':['intro','experiment','parallelogram','triangle','angle','decompose','slope'],'file':'site/gaozhong-wuli/ch12/index.html:12-21','description':'CC开启时底部字幕覆盖关键结论或公式；1280×800和1920×1080均复现，experiment结论、parallelogram勾股公式和slope垂面分量公式影响最明确。','fix':'仅本页将底部关键文本调整到字幕安全区，逐段检查与相邻文字不形成新重叠。','evidence':'books/gaozhong-wuli/review/ch12-independent-caption-live.png'}]
R['source_review']={'pages':['textbook-ch09/official/page-0072.png','textbook-ch09/official/page-0073.png','textbook-ch09/official/page-0074.png','textbook-ch09/official/page-0075.png'],'printed_pages':'68—71','scope':'共点力与等效替代、GE/GO橡皮条实验、同标度平行四边形、无约束多分解、矢量标量、一般合力范围；自编3/4/5例题替代教材32/44例题，正交与斜面为本节练习所涉拓展。','fixed_old_findings':['p-4明确α与x正向的夹角','实验明确弹性范围与静止读数','分解明确指定两不平行方向才确定分量']}

def mark(beat,key,offset=0): return T[beat]['marks'][key]+offset
def end(beat): return T[beat]['dur']-.1
def around(beat,key): return [mark(beat,key,-.02),mark(beat,key),mark(beat,key,.02)]

DOM="""() => {
 const p=scene.lastElementChild;
 const visible=e=>{for(let a=e;a&&a!==scene;a=a.parentElement){const s=getComputedStyle(a);if(+s.opacity<.02||s.display==='none'||s.visibility==='hidden')return false;}return true;};
 const point=(e,x,y)=>{const a=new DOMPoint(x,y).matrixTransform(e.getCTM()),b=a.matrixTransform(document.getElementById('stage').getCTM().inverse());return [b.x,b.y];};
 const vec=[];
 for(const shaft of p.querySelectorAll('path')){
  const head=shaft.nextElementSibling;
  if(!head||head.tagName!=='path'||!/^M[-.\\d]+[ ,]+[-.\\d]+L/.test(shaft.getAttribute('d')||'')||!head.getAttribute('d')?.endsWith('Z')||shaft.getAttribute('stroke')!==head.getAttribute('fill'))continue;
  const a=(shaft.getAttribute('d').match(/-?\\d*\\.?\\d+(?:e[-+]?\\d+)?/ig)||[]).map(Number),b=(head.getAttribute('d').match(/-?\\d*\\.?\\d+(?:e[-+]?\\d+)?/ig)||[]).map(Number);
  const start=point(shaft,a[0],a[1]),end=point(head,b[0],b[1]);
  vec.push({color:shaft.getAttribute('stroke'),start,end,delta:[end[0]-start[0],end[1]-start[1]],visible:visible(shaft),id:shaft.dataset.vector||shaft.parentElement.dataset.vector||null,shaft:shaft.getAttribute('d'),head:head.getAttribute('d')});
 }
 return {data:{...p.dataset},vectors:vec,texts:[...p.querySelectorAll('text')].filter(visible).map(e=>e.textContent),states:[...p.querySelectorAll('[data-state]')].map(e=>({state:e.dataset.state,visible:visible(e),gauges:[...e.querySelectorAll('[data-gauge]')].map(g=>g.dataset.gauge)})),paths:[...p.querySelectorAll('path')].map(e=>({d:e.getAttribute('d'),stroke:e.getAttribute('stroke'),fill:e.getAttribute('fill'),visible:visible(e),id:e.dataset.vector})),moving:p.querySelector('[data-moving]')?.getAttribute('transform')||null};
}"""
def near(a,b,tol=.03): return len(a)==len(b) and all(abs(x-y)<tol for x,y in zip(a,b))
def visible_vec(d,color): return [v for v in d['vectors'] if v['color']==color and v['visible']]
COLORS={'blue':'#2f6fd0','green':'#1f8a5f','red':'#c8402f'}
def snap(page,beat,t,shot=False):
    page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[beat,t])
    page.wait_for_timeout(35)
    d=page.evaluate(DOM);R['geometry'].append({'beat':beat,'t':t,'dom':d})
    if shot:
        path=REVIEW/f'ch12-independent-{beat}-{t:.3f}.png';page.screenshot(path=str(path));R['frames'].append(str(path.relative_to(ROOT)))
    return d

def card_geom(page,label):
    d=page.evaluate("""()=>{const c=document.querySelector('.card'),s=document.querySelector('#stage').getBoundingClientRect();return {stage:{x:s.x,y:s.y,right:s.right,bottom:s.bottom},items:[...c.querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(e=>{const r=e.getBoundingClientRect();return {cls:e.className,text:e.textContent,box:{x:r.x,y:r.y,right:r.right,bottom:r.bottom},visible:r.width>0&&r.height>0}}),prompt:document.querySelector('.prompt').textContent}}""")
    check('题卡边界 '+label,all(not i['visible'] or i['box']['x']>=d['stage']['x']-1 and i['box']['right']<=d['stage']['right']+1 and i['box']['y']>=d['stage']['y']-1 and i['box']['bottom']<=d['stage']['bottom']+1 for i in d['items']),d)
    return d

def answer(page,solution,label):
    before=card_geom(page,label+' 作答前')
    ans=solution['answer']
    if isinstance(ans,list):
        boxes=page.locator('input.box')
        for i,v in enumerate(ans): boxes.nth(i).fill(v)
        page.keyboard.press('Enter')
    else: page.locator('button.opt').nth(1).click()
    page.wait_for_timeout(80)
    check('真实正确反馈 '+label,page.locator('.fb.ok').count()==1,{'feedback':page.locator('.fb').inner_text()})
    after=card_geom(page,label+' 作答后')
    path=REVIEW/f'ch12-independent-question-{label}.png';page.screenshot(path=str(path))
    R['questions'].append({'label':label,'prompt':before['prompt'],'derivation':solution['derivation'],'answer':ans,'score':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'feedback':page.locator('.fb').inner_text(),'screenshot':str(path.relative_to(ROOT)),'geometry':after})

def run():
 with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1280,'height':800})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.type+':'+m.text) if m.type in ('error','warning') else None)
    page.goto(URL);page.locator('#cover').click();page.locator('#bPlay').click()
    # 真实DOM几何，而非相信自报dataset；以箭杆起点与箭头尖提取完整向量。
    sample_times={'intro':around('intro','go')+[end('intro')],'equivalent':around('equivalent','replace')+[end('equivalent')],'experiment':around('experiment','two')+around('experiment','one')+[end('experiment')],'parallelogram':[mark('parallelogram','go',.7),mark('parallelogram','edge',.7),mark('parallelogram','sum',.7),end('parallelogram')],'triangle':[mark('triangle','move',dt) for dt in (0,1,2)]+[mark('triangle','sum',.7),end('triangle')],'angle':[mark('angle','turn',dt) for dt in (0,2.5,5,10*2/3,10*5/6,9.9999,10)]+[end('angle')],'decompose':[mark('decompose','go',dt) for dt in (0,1.75,3.5,5.25,7)]+[mark('decompose','effect',5),end('decompose')],'orthogonal':[mark('orthogonal','go',.7),mark('orthogonal','part',-.03),mark('orthogonal','part',.8),end('orthogonal')],'slope':[mark('slope','go',.7),mark('slope','part',-.03),mark('slope','part',.8),end('slope')],'wrap':[mark('wrap','w'+str(i),.8) for i in range(1,5)]+[end('wrap')]}
    for beat,ts in sample_times.items():
      for t in ts:
        d=snap(page,beat,t,shot=(t==ts[0] or t==ts[len(ts)//2] or t==ts[-1]))
        if beat in ('experiment','equivalent','intro'):
          if beat=='experiment':
            active=[s for s in d['states'] if s['visible']]
            check('实验单双力互斥 '+str(t),len(active)==(0 if t<mark('experiment','two') else 1),active)
            if active: check('实验测力计数量 '+str(t),len(active[0]['gauges'])==(2 if t<mark('experiment','one') else 1),active)
            rubber=[p for p in d['paths'] if p['stroke']=='#d1741a' and p['d']=='M400 740L580 500']
            check('实验GO固定 '+str(t),len(rubber)==1,rubber)
            if t>=mark('experiment','one'):
              red=visible_vec(d,COLORS['red'])[0]
              check('替代F与GO共线及标度 '+str(t),near(red['start'],[580,500]) and near(red['delta'],[180,-240]),red)
          count=len([v for v in d['vectors'] if v['visible'] and v['color'] in COLORS.values()])
          check(beat+' 可见力计数 '+str(t),count==(0 if beat=='experiment' and t<mark('experiment','two') else 2 if beat=='experiment' and t<mark('experiment','one') or beat=='intro' and t<mark('intro','go') or beat=='equivalent' and t<mark('equivalent','replace') else 1),{'count':count})
        if beat in ('parallelogram','orthogonal') and t>mark(beat,'sum' if beat=='parallelogram' else 'part',.6):
          vs=[visible_vec(d,COLORS[c])[0] for c in ('blue','green','red')]
          a,b,r=vs
          check(beat+' 同起点与真实向量和 '+str(t),near(a['start'],b['start']) and near(a['start'],r['start']) and near([a['delta'][i]+b['delta'][i] for i in (0,1)],r['delta']),vs)
          check(beat+' 3/4/5同标度 '+str(t),all(abs(math.hypot(*v['delta'])-n*60)<.03 for v,n in zip(vs,[3,4,5])),vs)
        if beat=='triangle':
          a,b=[visible_vec(d,COLORS[c])[0] for c in ('blue','green')]
          check('三角形不旋转不缩放 '+str(t),near(a['delta'],[180,0]) and near(b['delta'],[0,-240]),[a,b])
          if t>=mark('triangle','move',2): check('三角形首尾相接 '+str(t),near(a['end'],b['start']),[a,b])
          if t>mark('triangle','sum',.6): check('三角形合力首尾方向 '+str(t),near(visible_vec(d,COLORS['red'])[0]['start'],a['start']) and near(visible_vec(d,COLORS['red'])[0]['end'],b['end']),d['vectors'])
        if beat=='angle':
          a,b=[visible_vec(d,COLORS[c])[0] for c in ('blue','green')]
          q=min(1,max(0,(t-mark('angle','turn'))/10));theta=math.pi*q
          check('夹角真实两力恒长 '+str(t),abs(math.hypot(*a['delta'])-180)<.03 and abs(math.hypot(*b['delta'])-180)<.03,[a,b])
          actual=math.acos(max(-1,min(1,sum(x*y for x,y in zip(a['delta'],b['delta']))/180**2)))
          check('夹角真实角度 '+str(t),abs(actual-theta)<.0001,{'expected':theta,'actual':actual})
          rr=visible_vec(d,COLORS['red'])
          if q==1:
            check('180度无合力箭头 '+str(t),not rr and all(not p['d'] for p in d['paths'] if p['id']=='result'),d)
          else:
            check('合力向量和 '+str(t),len(rr)==1 and near(rr[0]['delta'],[a['delta'][0]+b['delta'][0],a['delta'][1]+b['delta'][1]]),rr)
        if beat=='decompose':
          a,b,r=[visible_vec(d,COLORS[c])[0] for c in ('blue','green','red')]
          determinant=a['delta'][0]*b['delta'][1]-a['delta'][1]*b['delta'][0]
          check('非退化分解且矢量和固定 '+str(t),abs(determinant)>5000 and near(r['delta'],[300,-200]) and near([a['delta'][i]+b['delta'][i] for i in (0,1)],r['delta']),{'determinant':determinant,'vectors':[a,b,r]})
        if beat=='slope' and t>mark('slope','part',.6):
          a,b,g=[visible_vec(d,COLORS[c])[0] for c in ('blue','green','red')]
          dot=sum(x*y for x,y in zip(a['delta'],b['delta']))
          check('斜面分量实际长度方向和正交 '+str(t),abs(dot)<.05 and near(a['delta'],[-103.923,60]) and near(b['delta'],[103.923,180]) and near(g['delta'],[0,240]),[a,b,g])
          check('斜面分力合成重力 '+str(t),near([a['delta'][i]+b['delta'][i] for i in (0,1)],g['delta']),[a,b,g])
    # 每节拍的源码语义/旁白/字幕与实际首中末帧，检查字幕真实输出。
    page.evaluate('setCaptions(true)')
    for i,(beat,tm) in enumerate(T.items()):
      d=snap(page,beat,max(.7,tm['dur']-.1),shot=True)
      cue=page.locator('#caption').inner_text()
      expected='' if beat in ('q1','q2','final1','finish') else tm['cues'][-1][1]
      check(beat+' 实际字幕末句或全屏题卡按引擎设计隐藏',cue==expected,{'actual':cue,'expected':expected,'note':'全屏题卡已有文字，公共引擎有意隐藏字幕，不属于课程失败'})
      R.setdefault('beat_review',[]).append({'beat':beat,'marks':tm['marks'],'end_texts':d['texts'],'end_caption':cue})
    # 双尺寸：题卡导航均真实点击；每题填写/点击并真实提交，不调用评分API。
    for width,height in [(1280,800),(1920,1080)]:
      page.set_viewport_size({'width':width,'height':height});page.locator('#bRestart').click()
      for beat,solutions in [('q1',R['independent_solutions'][0:1]),('q2',R['independent_solutions'][1:2]),('final1',R['independent_solutions'][2:])]:
        index=list(T).index(beat);page.locator('#segs button').nth(index).click()
        for j,solution in enumerate(solutions):
          answer(page,solution,f'{width}-{beat}-{j+1}')
          page.locator('.card .btn.go').click()
      check('完成卡 '+str(width),page.locator('.fin').count()==1,{'text':page.locator('.fin').inner_text(),'score':page.evaluate('JSON.parse(JSON.stringify(SCORE))')})
      check('完成七题首次全对 '+str(width),len(page.evaluate('Object.keys(SCORE)'))==7 and page.evaluate('Object.values(SCORE).every(v=>v.right===v.total)'),page.evaluate('JSON.parse(JSON.stringify(SCORE))'))
    # 错答、改正、回访不洗分、重启清分。
    page.locator('#bRestart').click();page.locator('#segs button').nth(5).click()
    page.locator('input.box').fill('7');page.keyboard.press('Enter')
    check('首次错答记录',page.evaluate("SCORE['c-perpendicular'].right===0"),page.evaluate('JSON.parse(JSON.stringify(SCORE))'))
    page.locator('input.box').fill('5');page.keyboard.press('Enter')
    check('改正不洗首次分',page.evaluate("SCORE['c-perpendicular'].right===0") and page.locator('.fb.ok').count()==1)
    page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(5).click()
    page.locator('input.box').fill('5');page.keyboard.press('Enter')
    check('导航回访不洗首次分',page.evaluate("SCORE['c-perpendicular'].right===0"))
    page.locator('#bRestart').click();check('真实重启清分',page.evaluate('Object.keys(SCORE).length===0') and page.evaluate('P.i===0'))
    # 完成卡重播与目录链接。
    page.locator('#segs button').nth(13).click();page.locator('.fin button').click()
    check('完成卡真实重播清分',page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
    check('目录锚点',page.locator('#bHome').get_attribute('href')=='../#ch12',page.locator('#bHome').get_attribute('href'))
    # 重建seek与逐步时间推进必须给出相同DOM（不写P答案/评分）。
    for beat,t in [('experiment',mark('experiment','two',1)),('experiment',mark('experiment','one',1)),('triangle',mark('triangle','move',1)),('angle',mark('angle','turn',5)),('angle',mark('angle','turn',10)),('decompose',mark('decompose','go',3.5)),('slope',mark('slope','part',1)),('orthogonal',mark('orthogonal','part',1))]:
      direct=snap(page,beat,t)
      page.evaluate('id=>{seek(BEATS.findIndex(b=>b.id===id),false)}',beat)
      for s in range(1,int(t*20)+1): page.evaluate('t=>{P.t=t;evalTo(t)}',s/20)
      page.evaluate('t=>{P.t=t;evalTo(t)}',t)
      stepped=page.evaluate(DOM)
      check('直接seek/步进重播 '+beat+str(t),direct==stepped,{'direct':direct,'stepped':stepped} if direct!=stepped else None)
      R['replay'].append({'beat':beat,'t':t,'same':direct==stepped})
    # 每个节拍实际音频播放；有题处等待是真实等待，不模拟音频成功。
    page.evaluate('setCaptions(true)')
    if '--reuse-audio' in sys.argv:
      previous=json.loads(OUT.read_text())
      assert previous['sha_before']==R['sha_before'] and previous['sha_unchanged']
      R['playback']=previous['playback']
      audio_checks=[c for c in previous['checks'] if c['name'].startswith(('实际音频播放 ','题卡音频完后等待 '))]
      assert len(R['playback'])==14 and len(audio_checks)==18 and all(c['ok'] for c in audio_checks)
      R['checks'].extend(audio_checks);R['playback_reuse']='同一冻结SHA上一轮真实14段音频全程实测，纠正全屏题卡字幕预期后复用；不虚称再次播放'
    for index,beat in ([] if '--reuse-audio' in sys.argv else enumerate(T)):
      page.locator('#segs button').nth(index).focus();page.keyboard.press('Enter')
      initial=time.monotonic();samples=[]
      while time.monotonic()-initial<T[beat]['dur']+4:
        s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,waiting:P.waiting,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,ready:P.audio.readyState,paused:P.audio.paused,src:P.audio.src}:null,caption:document.querySelector('#caption').textContent})")
        samples.append(s)
        if s['id']!=beat or s['waiting']: break
        page.wait_for_timeout(400)
      current=[s for s in samples if s['id']==beat]
      check('实际音频播放 '+beat,any(s['audio'] and s['audio']['t']>1 for s in current) and not any(s['afail'] for s in current),{'samples':len(samples),'last':samples[-1]})
      if beat in ('q1','q2','final1','finish'):
        check('题卡音频完后等待 '+beat,samples[-1]['waiting'],samples[-1])
      R['playback'].append({'beat':beat,'wall_seconds':round(time.monotonic()-initial,3),'samples':samples})
    R['browser_errors']=errors;check('浏览器错误/警告为空',not errors,errors)
    R['caption_overlap']=[]
    for width,height in [(1280,800),(1920,1080)]:
      page.set_viewport_size({'width':width,'height':height})
      for beat in ['intro','experiment','parallelogram','triangle','angle','decompose','orthogonal','slope','wrap']:
        snap(page,beat,end(beat)-.4)
        page.locator('#bPlay').click();page.wait_for_timeout(60)
        d=page.evaluate('''()=>{const c=caption.getBoundingClientRect();const visible=e=>{for(let a=e;a&&a!==scene;a=a.parentElement)if(+getComputedStyle(a).opacity<.1)return false;return true};return {beat:BEATS[P.i].id,t:P.t,playing:P.playing,caption:caption.textContent,overlap:[...scene.lastElementChild.querySelectorAll('text')].filter(visible).map(e=>{const r=e.getBoundingClientRect(),w=Math.min(r.right,c.right)-Math.max(r.x,c.x),h=Math.min(r.bottom,c.bottom)-Math.max(r.y,c.y);return {text:e.textContent,intersection:[w,h]}}).filter(e=>e.intersection[0]>5&&e.intersection[1]>3)}}''')
        R['caption_overlap'].append({'viewport':[width,height],**d})
        check('CC安全区 '+str(width)+' '+beat,not d['overlap'],d)
        if d['overlap']:
          path=REVIEW/f'ch12-independent-caption-{width}-{beat}.png';page.screenshot(path=str(path));R['frames'].append(str(path.relative_to(ROOT)))
    browser.close()
try:
    if any(hashlib.sha256(p.read_bytes()).hexdigest()!=EXPECTED[k] for k,p in CORE.items()):
        raise RuntimeError('冻结SHA不符，禁止继续浏览器终验；等待主协调重新授权')
    run()
except Exception as e:
    R['exception']=traceback.format_exc();check('审计执行完整',False,str(e))
finally:
    save()
print(json.dumps({'evidence':str(OUT),'checks':len(R['checks']),'failures':R['failures'],'issues':R['issues'],'sha_unchanged':R['sha_unchanged']},ensure_ascii=False,indent=2))
