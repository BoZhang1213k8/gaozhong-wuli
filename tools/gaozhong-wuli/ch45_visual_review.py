"""Late media frames and original practice cards in an actual browser. Teacher navigation only; no completion or model run."""
import asyncio,json,hashlib,os
from pathlib import Path
from PIL import Image,ImageDraw
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
R=Path(__file__).resolve().parents[2];D=Path(os.environ['CH45_TEST_OUT']);V=D/'visual-review';V.mkdir(exist_ok=True)
async def main():
    hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[R/'site/gaozhong-wuli/ch45/index.html',R/'site/gaozhong-wuli/lib/ch45-lab.js']};frames=[]
    async with async_playwright()as pw:
        b=await pw.chromium.launch();p=await b.new_page(viewport=dict(width=1440,height=900));await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch45/');await p.locator('#cover').click();await p.locator('#bPlay').click()
        async def seek(bid,fraction=1):
            await p.evaluate('([bid,f])=>{const t=document.querySelector("#ch45-teacher");if(t&&!t.checked)t.click();seek(BEATS.findIndex(b=>b.id===bid),false);P.t=f===1?P.end-.01:P.end*f;evalTo(P.t)}',[bid,fraction]);await p.wait_for_timeout(550)
        async def shot(name,**data):
            await p.screenshot(path=str(V/(name+'.png')));frames.append(dict(file=name+'.png',**data))
        media=await p.evaluate('BEATS.map(b=>b.id).filter(id=>!id.startsWith("a-")&&!id.startsWith("b-"))')
        for bid in media:
            await seek(bid);await shot(bid,beat=bid,frame='late')
        for f in [.25,.85]:await seek('charge',f);await shot('charge-'+str(f),beat='charge',fraction=f)
        await seek('final1');data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch45.json').read_text())
        for q in data['practice']:
            await lesson.wait_question(p,q);await p.wait_for_timeout(600);await shot('practice-'+q['id'],question=q['id']);await lesson.answer(p,lesson.step(q))
        assert await p.evaluate('Ch45UI.snapshot().trials.filter(t=>t.complete).length')==0;await b.close()
    for start in range(0,len(frames),6):
        sheet=Image.new('RGB',(1440,1416),'#ddd');draw=ImageDraw.Draw(sheet)
        for i,item in enumerate(frames[start:start+6]):
            im=Image.open(V/item['file']).convert('RGB');im.thumbnail((720,450));x=i%2*720;y=i//2*472;sheet.paste(im,(x,y+22));draw.text((x+8,y+4),item['file'],fill='black')
        sheet.save(V/f'sheet-{start//6+1:02}.png')
    assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());(V/'frames.json').write_text(json.dumps(dict(source_hashes=hashes,frames=frames,scope=__doc__),ensure_ascii=False,indent=2)+'\n');print(len(frames),'late frames captured')
if __name__=='__main__':asyncio.run(main())
