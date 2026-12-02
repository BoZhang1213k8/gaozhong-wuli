"""Source/media consistency and all-file decode; no human hearing, legal or classroom certification."""
import hashlib,json,re,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch38-interaction-pilot'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def fragments(s):
 decoder=json.JSONDecoder();i=s.index('{')+1;out={}
 while True:
  while s[i].isspace()or s[i]==',':i+=1
  if s[i]=='}':break
  key,n=decoder.raw_decode(s,i);i=n
  while s[i].isspace()or s[i]==':':i+=1
  start=i;_,i=decoder.raw_decode(s,i);out[key]=s[start:i]
 return out

def main():
 lesson=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch38.json').read_text());html=(ROOT/'site/gaozhong-wuli/ch38/index.html').read_text();embedded=json.loads(re.search(r'const LESSON23 = (.*?);\n',html,re.S).group(1));assert lesson==embedded and lesson['book_pages']==[2,5]
 questions=[b['question']for b in lesson['beats']if 'question'in b]+lesson['practice'];old=json.loads((OUT/'original-questions.json').read_text());assert old==questions and len(questions)==7
 np=ROOT/'content/gaozhong-wuli/ch38/narration.zh.json';nar=json.loads(np.read_text())['beats'];oldn=json.loads((OUT/'before-implementation/content/gaozhong-wuli/ch38/narration.zh.json').read_text())['beats'];chapter=(ROOT/'books/gaozhong-wuli/chapters/ch38.md').read_text()
 assert lesson['narration_all']==nar and embedded['narration_all']==nar
 for b in lesson['beats']:assert b['narration']==nar[b['id']]and b['narration']in chapter,b['id']
 for key,text in nar.items():assert text in chapter,key
 assert nar['wrap']==lesson['wrap']['narration']and nar['wrap']in chapter
 changed=[k for k in nar if nar[k]!=oldn[k]];tp=ROOT/'content/gaozhong-wuli/ch38/narration.zh.timings.json';raw=tp.read_text();oldraw=(OUT/'before-implementation/content/gaozhong-wuli/ch38/narration.zh.timings.json').read_text();cached=json.loads(raw);oldt=json.loads(oldraw);newfrag,oldfrag=fragments(raw),fragments(oldraw)
 runtime=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm'),c={window:{}};vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/ch38/audio/zh/timings.js','utf8'),c);console.log(JSON.stringify(c.window.TIMINGS));"],cwd=ROOT))
 runtime_raw=(ROOT/'site/gaozhong-wuli/ch38/audio/zh/timings.js').read_text();old_runtime_raw=(OUT/'before-implementation/site/gaozhong-wuli/ch38/audio/zh/timings.js').read_text()
 runtime_frag,old_runtime_frag=fragments(runtime_raw),fragments(old_runtime_raw)
 assert set(cached)==set(oldt)==set(nar);assert set(runtime)==set(nar)
 for k in cached:
  for f in ['dur','marks','cues']:assert cached[k][f]==runtime[k][f],(k,f)
  assert cached[k]['key']and cached[k]['words']
  if k not in changed:assert cached[k]==oldt[k]and newfrag[k]==oldfrag[k]and runtime_frag[k]==old_runtime_frag[k],k
 protected=json.loads((OUT/'before-implementation-protected.json').read_text());unchanged=[];regenerated=[]
 for f,h in protected.items():
  p=ROOT/f
  if p.suffix=='.mp3'and p.stem in changed:assert sha(p)!=h;regenerated.append(f)
  else:assert sha(p)==h,f;unchanged.append(f)
 decoded=[]
 for p in sorted((ROOT/'site/gaozhong-wuli/ch38/audio/zh').glob('*.mp3')):
  subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],check=True,capture_output=True);dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(p)]));decoded.append({'file':p.name,'seconds':dur,'decoded':True})
 assert len(decoded)==12
 result={'passed':True,'original_questions':7,'book_pages':[2,5],'changed_beats':changed,'unchanged_source_timing_raw_fragments':[k for k in nar if k not in changed],'decoded_count':12,'unchanged_files':unchanged,'regenerated_media':regenerated,'source_sha256':sha(ROOT/'site/gaozhong-wuli/lib/ch38-lab.js'),'scope':__doc__}
 (OUT/'audio-decode.json').write_text(json.dumps(decoded,ensure_ascii=False,indent=2)+'\n');(OUT/'source-consistency.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
