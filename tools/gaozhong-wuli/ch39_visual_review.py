"""26 final-beat views, three signed/zero force settings and three static textbook examples; not human listening or minimum-device acceptance."""
import asyncio,hashlib,json,os
from pathlib import Path
from playwright.async_api import async_playwright
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[2];O=Path(os.environ.get('CH39_TEST_OUT',str(R/'books/gaozhong-wuli/review/ch39-interaction-pilot')));V=O/'visual-review';V.mkdir(parents=True,exist_ok=True)
async def main():
 hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[R/'site/gaozhong-wuli/lib/ch39-lab.js',R/'site/gaozhong-wuli/ch39/index.html']};frames=[]
 async with async_playwright()as pw:
  browser=await pw.chromium.launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch39/');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)')
  for i,bid in enumerate(ids):
   await page.evaluate('i=>{Ch39UI.setTeacher(true);seek(i,false);P.t=P.end-.01;evalTo(P.t)}',i);await page.wait_for_timeout(1500 if bid=='final1'else 100);p=V/f'{i:02d}-{bid}.png';await page.screenshot(path=str(p));frames.append({'beat':bid,'file':p.name})
  for value in[-4,0,4]:
   await page.evaluate('()=>seek(10,false)');await page.locator('#ch39-control').fill(str(value));await page.wait_for_timeout(80);p=V/f'B-charge-{value}.png';await page.screenshot(path=str(p));frames.append({'mode':'charge','control':value,'file':p.name})
  await page.evaluate('seek(20,false)')
  for key in['superposition','torsion','atom']:
   await page.locator('#ch39-example-'+key).click();await page.wait_for_timeout(80);p=V/f'example-{key}.png';await page.screenshot(path=str(p));frames.append({'example':key,'file':p.name});await page.locator('#ch39-example-back').click()
  await browser.close()
 for start in range(0,len(frames),8):
  sheet=Image.new('RGB',(1440,4*472),'#ddd');draw=ImageDraw.Draw(sheet)
  for j,z in enumerate(frames[start:start+8]):
   im=Image.open(V/z['file']).convert('RGB');im.thumbnail((720,450));x=(j%2)*720;y=(j//2)*472;sheet.paste(im,(x,y+22));draw.text((x+8,y+4),z['file'],fill='black')
  sheet.save(V/f'sheet-{start//8+1}.png')
 assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());(V/'frames.json').write_text(json.dumps({'source_hashes':hashes,'scope':__doc__,'frames':frames},ensure_ascii=False,indent=2)+'\n');print(len(frames),'stills captured')
if __name__=='__main__':asyncio.run(main())
