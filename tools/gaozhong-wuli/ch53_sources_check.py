"""Static ch53 text/audio/protection consistency; audio decoding is not human hearing or course certification."""
from pathlib import Path
import hashlib,json,subprocess,re,argparse
R=Path(__file__).resolve().parents[2]
M=R/'books/gaozhong-wuli/review/ch53-interaction-pilot'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def fragments(text):
 decoder=json.JSONDecoder();i=text.index('{')+1;out={}
 while True:
  while text[i].isspace()or text[i]==',':i+=1
  if text[i]=='}':return out
  key,i=decoder.raw_decode(text,i)
  while text[i].isspace()or text[i]==':':i+=1
  start=i;_,i=decoder.raw_decode(text,i);out[key]=text[start:i]
def main(out):
 assert not out.exists(),'Keep separate run directories'
 lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch53.json').read_text())
 html=(R/'site/gaozhong-wuli/ch53/index.html').read_text()
 embedded,_=json.JSONDecoder().raw_decode(re.split(r'const\s+LESSON23\s*=\s*',html,maxsplit=1)[1]);assert embedded==lesson
 questions=[b['question']for b in lesson['beats']if'question'in b]+lesson['practice']
 assert questions==json.loads((M/'original-questions.json').read_text())and len(questions)==7
 narpath=Path('content/gaozhong-wuli/ch53/narration.zh.json')
 nar=json.loads((R/narpath).read_text())['beats'];old=json.loads((M/'before'/narpath).read_text())['beats']
 assert list(nar)==list(old)and len(nar)==12 and lesson['narration_all']==nar
 chapter=(R/'books/gaozhong-wuli/chapters/ch53.md').read_text()
 for key,text in nar.items():assert text in chapter,(key,'full marked narration absent')
 for beat in lesson['beats']:
  if'narration'in beat:assert beat['narration']==nar[beat['id']]
 assert lesson['wrap']['narration']==nar['wrap']and lesson['practiceNarration']==nar['final1']and lesson['finishNarration']==nar['finish']
 changed=[key for key in nar if nar[key]!=old[key]];draft_plan=json.loads((M/'narration-draft-001/change-plan.json').read_text());plan={'changed':draft_plan['changed_nine'],'retained':list(draft_plan['preserved_three'])}
 assert set(changed)==set(plan['changed'])and set(nar)-set(changed)==set(plan['retained'])
 cache=Path('content/gaozhong-wuli/ch53/narration.zh.timings.json');public=Path('site/gaozhong-wuli/ch53/audio/zh/timings.js')
 blocks=[fragments(p.read_text())for p in[R/cache,R/public,M/'before'/cache,M/'before'/public]]
 cached=json.loads((R/cache).read_text());runtime,_=json.JSONDecoder().raw_decode((R/public).read_text()[(R/public).read_text().index('{'):]);assert set(nar)==set(cached)==set(runtime)
 baseline=json.loads((M/'before-ch53-production.json').read_text());decoded=[]
 for key in nar:
  for field in['dur','marks','cues']:assert cached[key][field]==runtime[key][field],(key,field)
  assert cached[key]['key']and cached[key]['words']
  wanted_marks=re.findall(r'\[\[([^\]]+)\]\]',nar[key])
  assert set(wanted_marks)==set(cached[key]['marks']),(key,'narration/timing mark names')
  assert all(0<=t<=cached[key]['dur'] for t in cached[key]['marks'].values())
  assert all(0<=t<=cached[key]['dur'] for t,_ in cached[key]['words'])
  rel=Path(f'site/gaozhong-wuli/ch53/audio/zh/{key}.mp3');p=R/rel
  same=sha(p)==baseline[str(rel)]['sha256'];assert(not same)if key in changed else same,(key,'audio change contract')
  if key not in changed:assert blocks[0][key]==blocks[2][key]and blocks[1][key]==blocks[3][key],(key,'retained timing literals')
  subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],capture_output=True,check=True)
  seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(p)]));assert seconds>0
  decoded.append(dict(id=key,decoded=True,seconds=seconds,regenerated=key in changed,sha256=sha(p)))
 protected=json.loads((M/'before-protected-all-production.json').read_text());assert len(protected)==1232
 drift=[p for p,h in protected.items()if not(R/p).exists()or sha(R/p)!=h];assert not drift,drift
 ready=json.loads((M/'kernel-ready.json').read_text());production=R/'site/gaozhong-wuli/lib/ch53-lab.js';prefix=production.read_bytes()[:3164];assert hashlib.sha256(prefix).hexdigest()==ready['prefix_sha256'];assert prefix==(M/'kernel-input-v1/kernel-prefix.js').read_bytes()
 assert lesson['book_pages']==[83,88],lesson['book_pages']
 assert json.loads((R/'books/gaozhong-wuli/pages-v3/ch53/meta.json').read_text())['pdf_pages']==[87,92]
 result=dict(passed=True,questions_preserved=7,narration_full_text_count=12,changed_beats=changed,unchanged_timing_literals=plan['retained'],protected_other_files=1232,protected_scope_note="1218 production plus14 prior tool/science inputs",book_pages=[83,88],source_main_book_pages=[83,88],source_main_pdf_pages=[87,92],prefix_bytes=3164,prefix_sha256=ready['prefix_sha256'],production_js_sha256=sha(production),html_sha256=sha(R/'site/gaozhong-wuli/ch53/index.html'),scope=__doc__)
 out.mkdir(parents=True)
 for name,data in[('source-consistency.json',result),('audio-decode.json',decoded)]: (out/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('out',type=Path);main(p.parse_args().out)
