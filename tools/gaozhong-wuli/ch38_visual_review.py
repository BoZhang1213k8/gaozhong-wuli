"""26 actual Chromium final-beat stills plus three in-transit views; visual review aid, not human hearing or minimum-device acceptance."""
import asyncio,hashlib,json,os
from pathlib import Path
from playwright.async_api import async_playwright
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH38_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch38-interaction-pilot')));V=O/'visual-review';V.mkdir(parents=True,exist_ok=True)
async def main():
 h=hashlib.sha256((R/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest();frames=[]
 async with async_playwright()as pw:
  browser=await pw.chromium.launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch38/');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)')
  for i,bid in enumerate(ids):
   await page.evaluate('i=>{CHAPTER.guardStep=j=>j;seek(i,false);P.t=P.end-.01;evalTo(P.t)}',i);await page.wait_for_timeout(1500 if bid=='final1'else 100);p=V/f'{i:02d}-{bid}.png';await page.screenshot(path=str(p));frames.append({'beat':bid,'file':p.name})
  for mode,n,p,label in [('transfer',4,1.5/17,'A-positive-in-C'),('transfer',-4,1.5/17,'A-negative-in-C'),('total',0,5/17,'B-third-departure')]:
   await page.evaluate('mode=>{CHAPTER.guardStep=j=>j;seek(mode==="transfer"?3:10,false)}',mode);c=page.locator('.inquiry-card');await c.locator('[data-role=control]').fill(str(n));await c.locator('#ch38-run').click();await page.wait_for_function('!Ch38UI.state.running');
   if mode=='total':await c.locator('[data-event-id=depart-3]').click()
   else:
    slider=c.locator('[data-role=progress]');serial=await slider.evaluate('(e,p)=>{const q=e.cloneNode();q.value=String(p);return q.value}',p);await slider.fill(serial)
   await page.wait_for_timeout(100);path=V/(label+'.png');await page.screenshot(path=str(path));frames.append({'view':label,'file':path.name})
  await browser.close()
 for start in range(0,len(frames),8):
  subset=frames[start:start+8];sheet=Image.new('RGB',(1440,4*472),'#ddd');draw=ImageDraw.Draw(sheet)
  for j,z in enumerate(subset):
   im=Image.open(V/z['file']).convert('RGB');im.thumbnail((720,450));x=(j%2)*720;y=(j//2)*472;sheet.paste(im,(x,y+22));draw.text((x+8,y+4),z['file'],fill='black')
  sheet.save(V/f'sheet-{start//8+1}.png')
 assert h==hashlib.sha256((R/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest();(V/'frames.json').write_text(json.dumps({'source_sha256':h,'scope':__doc__,'frames':frames},indent=2)+'\n');print('29 stills captured')
if __name__=='__main__':asyncio.run(main())
