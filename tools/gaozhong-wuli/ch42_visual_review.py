"""Finite real beat, signed, zero and prescribed-route midpoint/endpoint frames; screenshots are not human listening or minimum-device/classroom acceptance."""
import asyncio,hashlib,json,os
from pathlib import Path
from playwright.async_api import async_playwright
from PIL import Image,ImageDraw
import e2e_volume23 as lesson
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH42_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch42-interaction-pilot')));V=O/'visual-review';V.mkdir(parents=True,exist_ok=True)
async def main():
 hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[R/'site/gaozhong-wuli/lib/ch42-lab.js',R/'site/gaozhong-wuli/ch42/index.html']};frames=[]
 async with async_playwright()as pw:
  browser=await pw.chromium.launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch42/');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)')
  async def seek(bid):await page.evaluate('id=>{Ch42UI.setTeacher(true);seek(BEATS.findIndex(b=>b.id===id),false);P.t=P.end-.01;evalTo(P.t)}',bid)
  async def shot(name,**meta):
   p=V/(name+'.png');await page.screenshot(path=str(p));frames.append(dict(file=p.name,**meta))
  for i,bid in enumerate(ids):
   await seek(bid);await page.wait_for_timeout(1500 if bid=='final1'else 100);await shot(f'{i:02d}-{bid}',beat=bid)
  for mode,bid,values in[('path','a-observe',[-.4,-.2,0,.2,.4]),('charge','b-observe',[-4,-2,0,2,4])]:
   await seek(bid)
   for key in['field','force']:await page.locator('#ch42-show-'+key).check()
   for value in values:
    await page.locator('#ch42-control').fill(str(value))
    for phase in(['start','mid','end']if mode=='path'else['static']):
     await page.evaluate('phase=>{const v=Ch42UI.state.view;v.update(v.model,v.model.mode==="charge"?null:phase==="start"?0:phase==="mid"?.5:1)}',phase);await shot(f'{mode}-{value}-{phase}',mode=mode,control=value,phase=phase)
  await page.locator('#ch42-control').fill('-2')
  for field,force in[(False,True),(True,False),(False,False)]:
   await page.locator('#ch42-show-field').set_checked(field);await page.locator('#ch42-show-force').set_checked(force);await shot(f'toggle-E-{field}-F-{force}',field=field,force=force)
  await seek('final1');data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch42.json').read_text())
  for q in data['practice']:
   await lesson.wait_question(page,q)
   await shot('final1-'+q['id'],question=q['id'])
   await lesson.answer(page,lesson.step(q))
  await browser.close()
 for start in range(0,len(frames),6):
  sheet=Image.new('RGB',(1440,3*472),'#ddd');draw=ImageDraw.Draw(sheet)
  for j,z in enumerate(frames[start:start+6]):
   im=Image.open(V/z['file']).convert('RGB');im.thumbnail((720,450));x=(j%2)*720;y=(j//2)*472;sheet.paste(im,(x,y+22));draw.text((x+8,y+4),z['file'],fill='black')
  sheet.save(V/f'sheet-{start//6+1:02}.png')
 assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());(V/'frames.json').write_text(json.dumps(dict(source_hashes=hashes,scope=__doc__,frames=frames),ensure_ascii=False,indent=2)+'\n');print(len(frames),'stills captured')
if __name__=='__main__':asyncio.run(main())
