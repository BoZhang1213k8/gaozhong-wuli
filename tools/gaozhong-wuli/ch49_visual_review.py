"""Build labelled contact sheets of every captured PNG; creating sheets alone is not visual review."""
from pathlib import Path
import json,argparse
from PIL import Image,ImageDraw,ImageFont

def main(root):
 files=sorted(p for p in root.glob('*.png')if not p.name.startswith('contact-'));out=root/'visual-sheets';out.mkdir(exist_ok=False);records=[]
 for start in range(0,len(files),8):
  group=files[start:start+8];sheet=Image.new('RGB',(1600,4*530),'#e5e5e5');draw=ImageDraw.Draw(sheet)
  for j,p in enumerate(group):
   im=Image.open(p).convert('RGB');im.thumbnail((790,490));x=(j%2)*800;y=(j//2)*530;sheet.paste(im,(x+(790-im.width)//2,y+30));draw.text((x+10,y+9),p.name,fill='black');records.append(dict(file=p.name,sheet=f'contact-{start//8:03}.jpg',slot=j,original_size=Image.open(p).size))
  sheet.save(out/f'contact-{start//8:03}.jpg',quality=90)
 (out/'index.json').write_text(json.dumps(dict(screenshots=len(files),contact_sheets=(len(files)+7)//8,records=records,visual_review_pending=True),ensure_ascii=False,indent=2)+'\n');print(len(files),'screenshots',len(list(out.glob('*.jpg'))),'sheets')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=Path);main(p.parse_args().root)
