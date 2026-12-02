"""Main static sources, media decode and protections. Does not certify human hearing, copyright or teaching efficacy."""
from pathlib import Path
import hashlib,json,subprocess
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch46-interaction-pilot'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def fragments(s):
    decoder=json.JSONDecoder();i=s.index('{')+1;out={}
    while True:
        while s[i].isspace() or s[i]==',':i+=1
        if s[i]=='}':return out
        key,i=decoder.raw_decode(s,i)
        while s[i].isspace()or s[i]==':':i+=1
        start=i;_,i=decoder.raw_decode(s,i);out[key]=s[start:i]
def main():
    lesson=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch46.json').read_text());html=(ROOT/'site/gaozhong-wuli/ch46/index.html').read_text();marker='const LESSON23 = ';assert marker in html
    embedded,_=json.JSONDecoder().raw_decode(html.split(marker,1)[1]);assert embedded==lesson
    meta=json.loads((ROOT/'books/gaozhong-wuli/pages-v3/ch46/meta.json').read_text());assert meta['book_pages']==[44,49] and meta['pdf_pages']==[48,53] and lesson['book_pages']==[44,49]
    q=[b['question']for b in lesson['beats']if'question'in b]+lesson['practice'];assert q==json.loads((OUT/'authorized-questions.json').read_text()) and len(q)==7; oldq=json.loads((OUT/'original-questions.json').read_text()); assert q[1:]==oldq[1:] and q[0]['id']=='c-v2' and '保留两位有效数字' in q[0]['prompt'] and q[0]['rows'][0]['parts']==oldq[0]['rows'][0]['parts']
    nar=json.loads((ROOT/'content/gaozhong-wuli/ch46/narration.zh.json').read_text())['beats'];oldnar=json.loads((OUT/'before-implementation/content/gaozhong-wuli/ch46/narration.zh.json').read_text())['beats'];assert lesson['narration_all']==nar and len(nar)==12 and list(nar)==list(oldnar)
    chapter=(ROOT/'books/gaozhong-wuli/chapters/ch46.md').read_text()
    for key,s in nar.items():assert s in chapter,(key,'full narration missing from chapter')
    for b in lesson['beats']:
        if 'narration'in b:assert b['narration']==nar[b['id']]
    assert lesson['wrap']['narration']==nar['wrap'] and lesson['practiceNarration']==nar['final1'] and lesson['finishNarration']==nar['finish']
    changed=[key for key in nar if nar[key]!=oldnar[key]]
    cache=ROOT/'content/gaozhong-wuli/ch46/narration.zh.timings.json';public=ROOT/'site/gaozhong-wuli/ch46/audio/zh/timings.js';oldcache=OUT/'before-implementation'/cache.relative_to(ROOT);oldpublic=OUT/'before-implementation'/public.relative_to(ROOT)
    cf,ocf,pf,opf=[fragments(p.read_text())for p in [cache,oldcache,public,oldpublic]]
    cached=json.loads(cache.read_text());runtime=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm'),c={window:{}};vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/ch46/audio/zh/timings.js','utf8'),c);console.log(JSON.stringify(c.window.TIMINGS))"],cwd=ROOT));assert set(nar)==set(cached)==set(runtime)
    for key in nar:
        for field in ['dur','marks','cues']:assert cached[key][field]==runtime[key][field],(key,field)
        assert cached[key]['key'] and cached[key]['words']
        if key not in changed:assert cf[key]==ocf[key] and pf[key]==opf[key],(key,'unchanged timing literal changed')
    base=json.loads((OUT/'baseline-manifest.json').read_text());decoded=[]
    for key in nar:
        p=ROOT/f'site/gaozhong-wuli/ch46/audio/zh/{key}.mp3';h=base[str(p.relative_to(ROOT))]
        assert (sha(p)!=h) if key in changed else (sha(p)==h),(key,'MP3 change contract')
        subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],capture_output=True,check=True)
        seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(p)]));assert seconds>0
        decoded.append(dict(id=key,seconds=seconds,decoded=True,regenerated=key in changed))
    protected=json.loads((OUT/'before-protected-production.json').read_text());assert all(sha(ROOT/p)==h for p,h in protected.items())
    ready=json.loads((OUT/'kernel-ready.json').read_text());source=(ROOT/'site/gaozhong-wuli/lib/ch46-lab.js').read_bytes();assert hashlib.sha256(source[:ready['prefix_bytes']]).hexdigest()==ready['prefix_sha256']
    result=dict(passed=True,original_questions_unchanged=6,authorized_c_v2_significant_figures_and_sign_clarification=True,narration_full_text_count=12,changed_beats=changed,unchanged_timing_literal_blocks=[k for k in nar if k not in changed],protected_production_files=len(protected),book_pages=[44,49],pdf_pages=[48,53],kernel_prefix_sha256=ready['prefix_sha256'],production_js_sha256=hashlib.sha256(source).hexdigest(),html_sha256=sha(ROOT/'site/gaozhong-wuli/ch46/index.html'),scope=__doc__)
    (OUT/'source-consistency.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');(OUT/'audio-decode.json').write_text(json.dumps(decoded,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
