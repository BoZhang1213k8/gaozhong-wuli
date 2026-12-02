"""Protect original questions/unchanged media and synchronize authored sources."""
import hashlib,json,re,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch31-interaction-pilot'
def main():
 source=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch31.json').read_text());html=(ROOT/'site/gaozhong-wuli/ch31/index.html').read_text();embedded=json.loads(re.search(r'const LESSON23 = (.*?);\n',html,re.S).group(1));assert embedded==source
 original=json.loads((OUT/'original-questions.json').read_text());current=[b['question'] for b in source['beats'] if b['kind']=='quiz']+source['practice'];assert len(current)==len(original)==7
 for a,b in zip(original,current):
  for k in ['id','type','options','right']:
   if k in a:assert a[k]==b[k],(a['id'],k)
  boxes=lambda q:[part['box'] for row in q.get('rows',[]) for part in row['parts'] if isinstance(part,dict) and 'box' in part]
  assert boxes(a)==boxes(b)
 narration=json.loads((ROOT/'content/gaozhong-wuli/ch31/narration.zh.json').read_text())['beats'];chapter=(ROOT/'books/gaozhong-wuli/chapters/ch31.md').read_text()
 for beat in source['beats']:
  if beat['id'] in narration:assert narration[beat['id']]==beat['narration']
  if beat['narration']:assert beat['narration'] in chapter,beat['id']
 assert narration['wrap']==source['wrap']['narration'];assert source['wrap']['narration'] in chapter
 cached=json.loads((ROOT/'content/gaozhong-wuli/ch31/narration.zh.timings.json').read_text())['intro']
 runtime=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm');const c={window:{}};vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/ch31/audio/zh/timings.js','utf8'),c);console.log(JSON.stringify(c.window.TIMINGS.intro))"],cwd=ROOT))
 for key in ['dur','marks','cues']:assert cached[key]==runtime[key],key
 protected=json.loads((OUT/'before-implementation-protected.json').read_text());unchanged=[];changed=[]
 for file,h in protected.items():
  actual=hashlib.sha256((ROOT/file).read_bytes()).hexdigest()
  if file.endswith('/intro.mp3'):
   if actual!=h:changed.append(file)
   continue
  assert h==actual,file;unchanged.append(file)
 decoded=[]
 for file in sorted((ROOT/'site/gaozhong-wuli/ch31/audio/zh').glob('*.mp3')):
  subprocess.run(['ffmpeg','-v','error','-i',str(file),'-f','null','-'],check=True,capture_output=True);duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(file)]));decoded.append({'file':file.name,'seconds':duration,'decoded':True})
 assert {v['file'] for v in decoded}=={Path(p).name for p in protected if p.endswith('.mp3')};assert html.count('{ dur: 1, ask:')==2;(OUT/'audio-decode.json').write_text(json.dumps(decoded,indent=2)+'\n');result={'passed':True,'lesson_embedded_matches_source':True,'original_quiz_practice_count':7,'protected_files_unchanged':unchanged,'regenerated_media':changed,'decoded_count':len(decoded),'scope':'source consistency/identity/decode only, not human listening or media playback/classroom approval'};(OUT/'source-consistency.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'passed':True,'original_questions':7,'mp3_decoded':len(decoded)},ensure_ascii=False))
if __name__=='__main__':main()
