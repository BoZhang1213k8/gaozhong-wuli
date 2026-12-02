"""Isolated production SVG renderer against independent inventory fixtures; not 3594 student-operated trials."""
import asyncio,hashlib,json,math,os,re,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch38_csv_checks import expected,close
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch38-interaction-pilot';OUT=Path(os.environ.get('CH38_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True)
BASE='http://127.0.0.1:8765/gaozhong-wuli/ch38/'
def fixtures(mode,value):
 n=value if mode=='transfer'else 4
 ev=[j/17 for j in range(1,2*abs(n)+1)]
 points=sorted(set([i/80 for i in range(81)]+[p for x in ev for p in [math.nextafter(x,-math.inf),x,math.nextafter(x,math.inf)]]))
 out=[]
 for p in points:
  z=expected(mode,value,p);paths=[]
  for key in ['QA_e','QB_e','QC_e','Qt_e']:
   tokens=[120,742-(expected(mode,value,0)[key]+12)/26*190]
   commands='M'
   for e in ev:
    if e>p:break
    tokens.extend([120+850*e,742-(expected(mode,value,e)[key]+12)/26*190]);commands+='HV'
   tokens.append(120+850*p);commands+='H';paths.append({'commands':commands,'values':tokens})
  out.append({'progress':p,'expected':z,'paths':paths})
 return out
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in ['chromium','firefox']:
    browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto(BASE);await page.wait_for_function('typeof Ch38UI!=="undefined"');await page.evaluate('()=>{Ch38UI.setTeacher(true);seek(3,false)}');counts={'states':0,'dataset_checks':0,'path_coordinates':0,'path_commands':0,'electron_icons':0,'carrier_geometry':0,'wide_C3_checks':0};snapshots=[]
    for mode in ['transfer','total']:
     for value in range(-8,9):
      fs=fixtures(mode,value)
      data=await page.evaluate('''({mode,value,points})=>{Ch38UI.stage(mode);const m=Ch38Lab.model(mode,value);return points.map(p=>{Ch38UI.state.view.update(m,p);const g=Ch38UI.state.view.g,carrier=g.querySelector('[data-role=carrier]');return{dataset:{...g.dataset},visible:[...g.querySelectorAll(':scope > circle')].map(e=>e.getAttribute('display')!=='none'),plus:[...g.querySelectorAll('text')].filter(e=>e.textContent==='+').length,carrier:{display:carrier.getAttribute('display'),transform:carrier.getAttribute('transform'),local:carrier.getAttribute('data-local-progress'),dir:carrier.getAttribute('data-direction')},paths:[...g.parentNode.querySelectorAll('path[data-quantity]')].map(e=>e.getAttribute('d')),texts:[...g.parentNode.querySelectorAll('text')].map(e=>e.textContent)}}) }''',{'mode':mode,'value':value,'points':[f['progress']for f in fs]})
      for f,d in zip(fs,data):
       z=f['expected'];s=d['dataset'];assert s['valid']=='true'
       for key,v in z.items():
        actual=s[key]
        if v is None:assert actual=='null',(key,actual)
        elif key=='eventId':assert actual==(v or'null'),(actual,v)
        elif isinstance(v,str):assert actual==v
        elif key.endswith('_C'):
         close(float(actual),v,True);assert abs(float(actual)-v)<=max(1e-8,.01*abs(v));counts['wide_C3_checks']+=1
        else:assert float(actual)==v,(mode,value,key,actual,v)
        counts['dataset_checks']+=1
       assert len(d['visible'])==52 and sum(d['visible'][:26])==z['NA']and sum(d['visible'][26:])==z['NB'];assert d['plus']==32;counts['electron_icons']+=53
       assert(d['carrier']['display']!='none')==bool(z['NC'])
       if z['NC']:
        xy=[float(v)for v in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',d['carrier']['transform'])];local=z['carrierPosition'];close(xy[0],409+279*local if z['n']>0 else 688-279*local);assert xy[1]==286 and float(d['carrier']['local'])==local and int(d['carrier']['dir'])==(1 if z['n']>0 else-1);counts['carrier_geometry']+=4
       for p,ep in zip(d['paths'],f['paths']):
        assert ''.join(re.findall('[A-Za-z]',re.sub(r'e[-+]?\d+','',p)))==ep['commands'],p
        vals=[float(v)for v in re.findall(r'[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?',p)];assert len(vals)==len(ep['values'])
        for actual,want in zip(vals,ep['values']):close(actual,want);counts['path_coordinates']+=1
        counts['path_commands']+=len(ep['commands'])
       for key in ['QA','QB','QC','Qt']:
        v=z[key+'_e'];assert f'{key} = '+('+'if v>0 else'')+str(v)+'e'in d['texts']
        if v:assert any('e-'in t and t.endswith(' C')for t in d['texts'])
       counts['states']+=1
      if value in [-8,0,8]:
       await page.screenshot(path=str(OUT/f'{name}-svg-{mode}-{value}.png'));snapshots.append({'mode':mode,'control':value,'progress':1})
    assert counts['states']==3594 and not errors
    await browser.close();results.append({'browser':name,'passed':True,**counts,'snapshots':snapshots,'errors':errors,'source_sha256':h,'scope':__doc__});(OUT/'svg-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,counts,flush=True)
  assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest()
 except Exception:
  (OUT/'svg-failure.json').write_text(json.dumps({'source_sha256':h,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
