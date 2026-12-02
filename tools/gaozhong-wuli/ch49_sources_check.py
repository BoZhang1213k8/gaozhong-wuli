"""Static source consistency and audio decode for ch49; not human hearing, licensing, actual-device or teaching certification."""
from pathlib import Path
import hashlib,json,subprocess,re
R=Path(__file__).resolve().parents[2];O=R/'books/gaozhong-wuli/review/ch49-interaction-pilot'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def fragments(text):
 decoder=json.JSONDecoder();i=text.index('{')+1;out={}
 while True:
  while text[i].isspace()or text[i]==',':i+=1
  if text[i]=='}':return out
  key,i=decoder.raw_decode(text,i)
  while text[i].isspace()or text[i]==':':i+=1
  start=i;_,i=decoder.raw_decode(text,i);out[key]=text[start:i]
def main():
 lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch49.json').read_text());html=(R/'site/gaozhong-wuli/ch49/index.html').read_text();embedded,_=json.JSONDecoder().raw_decode(re.split(r'const\s+LESSON23\s*=\s*',html,maxsplit=1)[1]);assert embedded==lesson
 meta=json.loads((R/'books/gaozhong-wuli/pages-v3/ch49/meta.json').read_text());assert (R/'books/gaozhong-wuli/pages-v3/ch49/book-067.png').read_bytes()==(R/'books/gaozhong-wuli/pages-v3/ch50/book-067.png').read_bytes();assert (R/'books/gaozhong-wuli/pages-v3/ch49/book-067.txt').read_bytes()==(R/'books/gaozhong-wuli/pages-v3/ch50/book-067.txt').read_bytes();assert meta['book_pages']==[62,67]and meta['pdf_pages']==[66,71]and lesson['book_pages']==[62,67]
 q=[b['question']for b in lesson['beats']if'question'in b]+lesson['practice'];original=json.loads((O/'original-questions.json').read_text());assert q==original and len(q)==7
 nar=json.loads((R/'content/gaozhong-wuli/ch49/narration.zh.json').read_text())['beats'];old=json.loads((O/'before-implementation/content/gaozhong-wuli/ch49/narration.zh.json').read_text())['beats'];assert list(nar)==list(old)and len(nar)==12 and lesson['narration_all']==nar
 chapter=(R/'books/gaozhong-wuli/chapters/ch49.md').read_text()
 for key,text in nar.items():assert text in chapter,(key,'full marked narration absent')
 for beat in lesson['beats']:
  if'narration'in beat:assert beat['narration']==nar[beat['id']]
 assert lesson['wrap']['narration']==nar['wrap']and lesson['practiceNarration']==nar['final1']and lesson['finishNarration']==nar['finish']
 changed=[key for key in nar if nar[key]!=old[key]];cache=R/'content/gaozhong-wuli/ch49/narration.zh.timings.json';public=R/'site/gaozhong-wuli/ch49/audio/zh/timings.js';oc=O/'before-implementation'/cache.relative_to(R);op=O/'before-implementation'/public.relative_to(R);blocks=[fragments(p.read_text())for p in [cache,public,oc,op]];cached=json.loads(cache.read_text());runtime,_=json.JSONDecoder().raw_decode(public.read_text()[public.read_text().index('{'):]);assert set(nar)==set(cached)==set(runtime)
 baseline=json.loads((O/'baseline-manifest.json').read_text());decoded=[]
 for key in nar:
  for field in ['dur','marks','cues']:assert cached[key][field]==runtime[key][field],(key,field)
  assert cached[key]['key']and cached[key]['words']
  p=R/f'site/gaozhong-wuli/ch49/audio/zh/{key}.mp3';same=sha(p)==baseline[str(p.relative_to(R))];assert (not same)if key in changed else same,(key,'audio change contract')
  if key not in changed:assert blocks[0][key]==blocks[2][key]and blocks[1][key]==blocks[3][key],(key,'unchanged timing literals drifted')
  subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],capture_output=True,check=True);seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(p)]));assert seconds>0;decoded.append(dict(id=key,decoded=True,seconds=seconds,regenerated=key in changed))
 protected=json.loads((O/'before-protected-all-production.json').read_text());assert len(protected)==1188 and all(sha(R/p)==h for p,h in protected.items())
 ready=json.loads((O/'kernel-ready.json').read_text());prefix=(R/ready['kernel_path']).read_bytes()[:ready['prefix_bytes']];assert hashlib.sha256(prefix).hexdigest()==ready['prefix_sha256']
 result=dict(passed=True,questions_preserved=7,narration_full_text_count=12,changed_beats=changed,unchanged_timing_literals=[k for k in nar if k not in changed],protected_production_files=1188,book_pages=[62,67],pdf_pages=[66,71],prefix_bytes=ready['prefix_bytes'],prefix_sha256=ready['prefix_sha256'],production_js_sha256=sha(R/ready['kernel_path']),html_sha256=sha(R/'site/gaozhong-wuli/ch49/index.html'),scope=__doc__)
 for name,data in [('source-consistency.json',result),('audio-decode.json',decoded)]:
  p=O/name;assert not p.exists(),'Preserve original check before any rerun';p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
