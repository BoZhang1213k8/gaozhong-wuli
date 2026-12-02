"""Actual DOM arrowhead polygons versus visible text interiors; supplemental to shaft/layout/C3 checks."""
import asyncio,hashlib,json
from pathlib import Path
from playwright.async_api import async_playwright
from ch34_layout_test import SNAP,nums
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch34-interaction-pilot'
def intersects(a,b):
 axes=[]
 for poly in [a,b]:
  for p,q in zip(poly,poly[1:]+poly[:1]):axes.append((p[1]-q[1],q[0]-p[0]))
 for x,y in axes:
  pa=[x*i+y*j for i,j in a];pb=[x*i+y*j for i,j in b]
  if max(pa)<=min(pb) or max(pb)<=min(pa):return False
 return True
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();page=await b.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch34/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[];count=0
   for mode,values in [('path',[i/16 for i in range(33)]),('reference',list(range(7)))]:
    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="path"?C34LAB.pathLab:C34LAB.referenceLab;l.stage();l.ask(()=>{});}',mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('独立补充箭头边界检测不计学习证据');await card.locator('[data-action=predict]').click()
    for value in values:
     A=value if mode=='path' else 1;await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{value:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(25);slider=card.get_by_role('slider',name='回看时间',exact=True)
     times=[i/4 for i in range(17)];turn=2*(1-.5625/A) if A>.5625 else None
     if turn is not None:times.append(turn)
     if A:times.append(max(0,min(4,4*(192*A-36)/(384*A)))) # exact quadratic ay extremum, not sample grid only
     for t in sorted(set(times)):
      raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',t);await slider.fill(raw);s=await page.locator('[data-lab=ch34]').evaluate(SNAP)
      for v in s['vectors']:
       q=nums(v['head'])
       if not q:continue
       assert len(q)==6;triangle=list(zip(q[::2],q[1::2]))
       for text in s['texts']:
        x,y,w,he=(text[k] for k in ['x','y','w','h'])
        if w<=2 or he<=2:continue
        rect=[(x+1,y+1),(x+w-1,y+1),(x+w-1,y+he-1),(x+1,y+he-1)];count+=1
        assert not intersects(triangle,rect),(name,mode,value,t,v,text)
      cases.append({'mode':mode,'value':value,'t':t})
     await card.locator('[data-action=reset]').click()
   results.append({'browser':name,'passed':True,'states':len(cases),'polygon_text_comparisons':count,'cases':cases,'source_sha256':h,'scope':__doc__});await b.close()
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest();(OUT/'vector-head-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],r['states'],r['polygon_text_comparisons']) for r in results])
if __name__=='__main__':asyncio.run(main())
