"""Source/media identity checks only; not human listening or classroom acceptance."""
import hashlib,json,re,subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch32-interaction-pilot'

def main():
    source=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch32.json').read_text())
    html=(ROOT/'site/gaozhong-wuli/ch32/index.html').read_text()
    embedded=json.loads(re.search(r'const LESSON23 = (.*?);\n',html,re.S).group(1))
    assert embedded==source
    assert source['book_pages']==[65,70]
    original=json.loads((OUT/'original-questions.json').read_text())
    current=[b['question'] for b in source['beats'] if b['kind']=='quiz']+source['practice']
    assert len(original)==len(current)==7
    for a,b in zip(original,current):
        for key in ['id','type','options','right']:
            if key in a:assert a[key]==b[key],(a['id'],key)
        boxes=lambda q:[part['box'] for row in q.get('rows',[]) for part in row['parts'] if isinstance(part,dict) and 'box' in part]
        assert boxes(a)==boxes(b)
    narration=json.loads((ROOT/'content/gaozhong-wuli/ch32/narration.zh.json').read_text())['beats']
    chapter=(ROOT/'books/gaozhong-wuli/chapters/ch32.md').read_text()
    for beat in source['beats']:
        if beat['id'] in narration:assert narration[beat['id']]==beat['narration']
        if beat['narration']:assert beat['narration'] in chapter,beat['id']
    assert narration['wrap']==source['wrap']['narration'] and narration['wrap'] in chapter
    cached=json.loads((ROOT/'content/gaozhong-wuli/ch32/narration.zh.timings.json').read_text())
    runtime=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm'),c={window:{}};vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/ch32/audio/zh/timings.js','utf8'),c);console.log(JSON.stringify(c.window.TIMINGS))"],cwd=ROOT))
    changed_beats=['intro','time','limit']
    original_cached=json.loads((OUT/'before-implementation/content/gaozhong-wuli/ch32/narration.zh.timings.json').read_text())
    original_narration=json.loads((OUT/'before-implementation/content/gaozhong-wuli/ch32/narration.zh.json').read_text())['beats']
    assert set(cached)==set(original_cached)==set(runtime)
    for beat in cached:
        for key in ['dur','marks','cues']:assert cached[beat][key]==runtime[beat][key],(beat,key)
        assert cached[beat]['words'] and cached[beat]['key']
        if beat not in changed_beats:
            assert cached[beat]==original_cached[beat],beat
            assert narration[beat]==original_narration[beat],beat
    protected=json.loads((OUT/'before-implementation-protected.json').read_text())
    unchanged=[];changed=[]
    for file,h in protected.items():
        actual=hashlib.sha256((ROOT/file).read_bytes()).hexdigest()
        if Path(file).name in [beat+'.mp3' for beat in changed_beats]:
            assert actual!=h,file;changed.append(file)
        else:
            assert actual==h,file;unchanged.append(file)
    decoded=[]
    for file in sorted((ROOT/'site/gaozhong-wuli/ch32/audio/zh').glob('*.mp3')):
        subprocess.run(['ffmpeg','-v','error','-i',str(file),'-f','null','-'],check=True,capture_output=True)
        seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(file)]))
        decoded.append({'file':file.name,'seconds':seconds,'decoded':True})
    assert {v['file'] for v in decoded}=={Path(p).name for p in protected if p.endswith('.mp3')}
    assert len(decoded)==12 and len(re.findall(r'\{\s*dur\s*:\s*1\s*,\s*ask\s*:',html))==2
    (OUT/'audio-decode.json').write_text(json.dumps(decoded,indent=2)+'\n')
    result={'passed':True,'original_questions':7,'book_pages':[65,70],'embedded_matches_source':True,'unchanged_files':unchanged,'regenerated_media':changed,'decoded_count':12,'source_runtime_changed_beat_timing_matches':changed_beats,'scope':__doc__}
    (OUT/'source-consistency.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'passed':True,'original_questions':7,'decoded':12,'changed_beats':changed_beats}))

if __name__=='__main__':main()
