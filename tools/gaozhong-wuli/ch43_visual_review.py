"""All actual beats, signed reference boundaries and equipotential zero-work/nonzero-force screenshots; not human hearing or real-device acceptance."""
import asyncio,hashlib,json,os
from pathlib import Path
from PIL import Image,ImageDraw
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH43_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch43-interaction-pilot')));V=O/'visual-review';V.mkdir(parents=True,exist_ok=True)
async def main():
 hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[R/'site/gaozhong-wuli/lib/ch43-lab.js',R/'site/gaozhong-wuli/ch43/index.html']};frames=[]
 async with async_playwright()as pw:
  browser=await pw.chromium.launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch43/');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)')
  async def seek(bid):
   await page.evaluate('id=>{let b=document.querySelector("#ch43-teacher");if(b&&!b.checked)b.click();seek(BEATS.findIndex(b=>b.id===id),false);P.t=P.end-.01;evalTo(P.t)}',bid)
  async def shot(name,**meta):
   await page.screenshot(path=str(V/(name+'.png')));frames.append(dict(file=name+'.png',**meta))
  for i,bid in enumerate(ids):await seek(bid);await page.wait_for_timeout(1500 if bid=='final1'else 100);await shot(f'{i:02d}-{bid}',beat=bid)
  for mode,bid,values in [('reference','a-observe',[-200,-100,-50,0,200]),('equipotential','b-observe',[-90,-45,0,45,90])]:
   await seek(bid)
   for k in['e','f']:await page.locator('#ch43-show-'+k).check()
   for value in values:
    await page.locator('#ch43-parameter').fill(str(value))
    for u in([None]if mode=='reference'else[0,.5,1]):
     if u is not None:await page.locator('#ch43-u').fill(str(u))
     await shot(f'{mode}-{value}-{u}',mode=mode,parameter=value,u=u)
  await page.locator('#ch43-parameter').fill('90');await page.locator('#ch43-u').fill('1')
  for e,f in[(False,True),(True,False),(False,False)]:await page.locator('#ch43-show-e').set_checked(e);await page.locator('#ch43-show-f').set_checked(f);await shot(f'toggle-E-{e}-F-{f}',field=e,force=f)
  await seek('final1');data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch43.json').read_text())
  for q in data['practice']:await lesson.wait_question(page,q);await shot('final1-'+q['id'],question=q['id']);await lesson.answer(page,lesson.step(q))
  await browser.close()
 for start in range(0,len(frames),6):
  sheet=Image.new('RGB',(1440,1416),'#ddd');draw=ImageDraw.Draw(sheet)
  for j,z in enumerate(frames[start:start+6]):
   im=Image.open(V/z['file']).convert('RGB');im.thumbnail((720,450));x=j%2*720;y=j//2*472;sheet.paste(im,(x,y+22));draw.text((x+8,y+4),z['file'],fill='black')
  sheet.save(V/f'sheet-{start//6+1:02}.png')
 assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());(V/'frames.json').write_text(json.dumps(dict(source_hashes=hashes,scope=__doc__,frames=frames),ensure_ascii=False,indent=2)+'\n');print(len(frames),'stills captured')
if __name__=='__main__':asyncio.run(main())
