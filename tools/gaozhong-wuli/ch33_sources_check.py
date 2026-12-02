"""Identity, source/timing consistency and media decoding; not human listening or classroom acceptance."""
import hashlib,json,re,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]; OUT=ROOT/'books/gaozhong-wuli/review/ch33-interaction-pilot'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 lesson=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch33.json').read_text());html=(ROOT/'site/gaozhong-wuli/ch33/index.html').read_text()
 embedded=json.loads(re.search(r'const LESSON23 = (.*?);\n',html,re.S).group(1)); assert lesson==embedded
 assert lesson['book_pages']==[74,78]
 questions=[b['question'] for b in lesson['beats'] if b.get('question')]+lesson['practice'];old=json.loads((OUT/'original-questions.json').read_text());assert len(old)==len(questions)==7
 boxes=lambda q:[p['box'] for row in q.get('rows',[]) for p in row['parts'] if isinstance(p,dict) and 'box' in p]
 for a,b in zip(old,questions):
  for k in ['id','type','options','right']:assert a.get(k)==b.get(k),(a['id'],k)
  assert boxes(a)==boxes(b)
 narration=json.loads((ROOT/'content/gaozhong-wuli/ch33/narration.zh.json').read_text())['beats'];chapter=(ROOT/'books/gaozhong-wuli/chapters/ch33.md').read_text()
 oldn=json.loads((OUT/'before-implementation/content/gaozhong-wuli/ch33/narration.zh.json').read_text())['beats']
 for beat in lesson['beats']:
  if beat['id'] in narration:assert narration[beat['id']]==beat['narration'],beat['id']
  if beat['narration']:assert beat['narration'] in chapter,beat['id']
 assert narration['wrap']==lesson['wrap']['narration'] and narration['wrap'] in chapter
 cached=json.loads((ROOT/'content/gaozhong-wuli/ch33/narration.zh.timings.json').read_text());oldt=json.loads((OUT/'before-implementation/content/gaozhong-wuli/ch33/narration.zh.timings.json').read_text())
 runtime=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm'),c={window:{}};vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/ch33/audio/zh/timings.js','utf8'),c);console.log(JSON.stringify(c.window.TIMINGS))"],cwd=ROOT))
 changed=[k for k in narration if narration[k]!=oldn[k]];assert set(cached)==set(oldt)==set(runtime)==set(narration)
 for bid in cached:
  for k in ['dur','marks','cues']:assert cached[bid][k]==runtime[bid][k],(bid,k)
  assert cached[bid]['words'] and cached[bid]['key']
  if bid not in changed:assert cached[bid]==oldt[bid],bid
 protected=json.loads((OUT/'before-implementation-protected.json').read_text());unchanged=[];regenerated=[]
 for f,h in protected.items():
  p=ROOT/f
  if p.suffix=='.mp3' and p.stem in changed:assert sha(p)!=h,(f,'changed narration requires changed audio');regenerated.append(f)
  else:assert sha(p)==h,f;unchanged.append(f)
 decoded=[]
 for p in sorted((ROOT/'site/gaozhong-wuli/ch33/audio/zh').glob('*.mp3')):
  subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],check=True,capture_output=True)
  duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(p)]));decoded.append({'file':p.name,'seconds':duration,'decoded':True})
 assert len(decoded)==12 and len(re.findall(r'\{\s*dur\s*:\s*1\s*,\s*ask\s*:',html))==2
 result={'passed':True,'original_questions':7,'book_pages':[74,78],'changed_beats':changed,'decoded_count':12,'unchanged_files':unchanged,'regenerated_media':regenerated,'source_sha256':sha(ROOT/'site/gaozhong-wuli/lib/ch33-lab.js'),'scope':__doc__}
 (OUT/'audio-decode.json').write_text(json.dumps(decoded,ensure_ascii=False,indent=2)+'\n');(OUT/'source-consistency.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
